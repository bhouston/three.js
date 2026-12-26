import { DoubleSide, FloatType, HalfFloatType, IndirectStorageBufferAttribute, LinearFilter, MeshBasicNodeMaterial, NearestFilter, NoBlending, RendererUtils, RenderTarget, StorageBufferAttribute, StorageTexture, Vector2, Vector3 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, atomicAdd, atomicLoad, atomicOr, atomicStore, atomicSub, cos, cubeTexture, dot, exp2, float, floatBitsToUint, floor, hash, instanceIndex, int, invocationLocalIndex, ivec2, ivec3, log2, max, min, normalWorld, normalize, packHalf2x16, packSnorm4x8, positionWorld, select, sin, sqrt, step, storage, texture, texture3D, textureStore, uint, uintBitsToFloat, uniform, unpackHalf2x16, unpackSnorm4x8, uvec2, uvec3, uvec4, vec2, vec3, vec4, workgroupArray, workgroupBarrier, workgroupId } from 'three/tsl';

import { VXGIVolume } from './vxgi/VXGIVolume.js';
import { clipmapLevel } from './vxgi/VXGIConeTracer.js';

const CASCADES = 4;
const LODS = 6;

// Every cascade doubles the probe spacing, and has four times the directions and ray length of the previous one.
const THETA = [ 4, 8, 16, 32 ];
const DIRECTIONS = THETA.map( theta => 2 * theta * theta );
const RAY_LENGTH = 1.6;

// A level of detail reaches REACH probes from the camera, which bounds the probes that can exist to a small grid.
const REACH = 28;
const GRID = [ 0, 1, 2, 3 ].map( n => 2 * ( Math.ceil( REACH / 2 ** n ) + 2 ) );

const WORKGROUP = 32;
const TILE = 8; // 6x6 octahedral texels and their border
const TILES = 128;

const META = 5; // cell, coordinates, state, ray count, ray cursor
const DEPOSIT = 5; // red, green, blue, hits, rays

const BUSY = 0x80000000;
const RAY = 64; // fixed point of a ray
const RADIANCE = 1024; // fixed point of radiance
const MAX_RADIANCE = 64;

// The number of frames a direction averages, and the number of rays if it receives less than one per frame.
const MAX_HISTORY = 64;

// Keeps the fixed point sums of a direction below 32 bits.
const MAX_RAYS = 16384;

// The number of bounces per update unless `progressive` is set.
const BOUNCES = 3;

const _center = /*@__PURE__*/ new Vector3();
const _size = /*@__PURE__*/ new Vector2();
const _view = { enabled: true, fullWidth: 0, fullHeight: 0, offsetX: 0, offsetY: 0, width: 0, height: 0 };
let _rendererState;

/**
 * Sparse probes in four cascades, stored in world space.
 *
 * @private
 */
class ProbeCascades {

	constructor( spacing, capacities, name, weights ) {

		this.name = name;
		this.weights = weights;
		this.capacities = capacities;
		this.pointCount = 0;

		this.spacing = uniform( spacing );
		this.center = uniform( new Vector3() );
		this.reset = uniform( false, 'bool' );
		this.frame = uniform( 0, 'uint' );
		this.history = uniform( MAX_HISTORY );
		this.lifetime = uniform( 60, 'uint' );

		// one buffer holds the grids of probe indices, the free and active probes and their metadata

		let size = 1 + CASCADES;
		const allocate = count => ( size += count ) - count;

		this._cells = GRID.map( axis => allocate( LODS * axis ** 3 ) );
		this._free = capacities.map( allocate );
		this._active = capacities.map( allocate );
		this._meta = capacities.map( capacity => allocate( capacity * META ) );

		const state = new Uint32Array( size );

		for ( let n = 0; n < CASCADES; n ++ ) {

			state[ 1 + n ] = BUSY + capacities[ n ]; // offset, so that it can not underflow

			for ( let i = 0; i < capacities[ n ]; i ++ ) state[ this._free[ n ] + i ] = capacities[ n ] - 1 - i;

		}

		size = 0;
		this._deposits = capacities.map( ( capacity, n ) => allocate( capacity * DIRECTIONS[ n ] * DEPOSIT ) );
		this._depositAttribute = new StorageBufferAttribute( size, 1, Uint32Array );

		size = 0;
		this._merged = capacities.map( ( capacity, n ) => n === 0 ? 0 : allocate( capacity * DIRECTIONS[ n ] / 4 ) );
		this._mergedAttribute = new StorageBufferAttribute( size, 2, Uint32Array );

		this._stateAttribute = new StorageBufferAttribute( state, 1 );
		this._pointAttribute = null;
		this._clearIndirect = new IndirectStorageBufferAttribute( new Uint32Array( [ 0, 1, 1 ] ), 1 );
		this._indirect = capacities.map( () => new IndirectStorageBufferAttribute( new Uint32Array( [ 0, 1, 1 ] ), 1 ) );

		this.state = storage( this._stateAttribute, 'uint' ).toAtomic();
		this.deposits = storage( this._depositAttribute, 'uint' ).toAtomic();
		this.points = null;
		this.prepareNodes = [];
		this.mergeNodes = [];

		const irradiance = new StorageTexture( TILES * TILE, Math.ceil( capacities[ 0 ] / TILES ) * TILE );
		irradiance.name = name + '.Irradiance';
		irradiance.type = HalfFloatType;
		irradiance.minFilter = irradiance.magFilter = LinearFilter;
		irradiance.generateMipmaps = false;
		this.irradiance = irradiance;

	}

	// The points that create the probes and trace the rays.

	setPointCount( count ) {

		this._disposePoints();

		this.pointCount = count;
		this._pointAttribute = new StorageBufferAttribute( count, 4, Uint32Array );
		this.points = storage( this._pointAttribute, 'uvec4' );

		const cascades = [ 0, 1, 2, 3 ];

		this.prepareNodes = [
			...cascades.map( n => this._createMaintain( n ) ),
			this._createInsert(),
			this._createClear(),
			this._createCount(),
			...cascades.map( n => this._createOrder( n ) ).reverse()
		];

		this.mergeNodes = cascades.map( n => this._createMerge( n ) ).reverse();

	}

	dispose() {

		this._disposePoints();

		for ( const attribute of [ this._stateAttribute, this._depositAttribute, this._mergedAttribute, this._clearIndirect, ...this._indirect ] ) attribute.dispose();

		this.irradiance.dispose();

	}

	_disposePoints() {

		if ( this._pointAttribute !== null ) this._pointAttribute.dispose();

		for ( const node of [ ...this.prepareNodes, ...this.mergeNodes ] ) node.dispose();

	}

	// The level of detail at a position, and the blend towards the next one at its border.

	getLOD( position ) {

		const offset = abs( position.sub( this.center ) );
		const extent = max( offset.x, offset.y, offset.z ).div( this.spacing.mul( REACH ) ).toConst();
		const lod = max( log2( max( extent, 1e-6 ) ).ceil(), 0 ).toConst();
		const blend = select( lod.lessThan( LODS - 1 ), extent.div( exp2( lod ) ).sub( 0.9 ).div( 0.1 ).saturate(), 0 );

		return { lod: int( lod ), blend, inside: lod.lessThan( LODS ) };

	}

	// Encodes a surface point, which picks one of the two levels of detail at a border at random.

	packPoint( position, normal, seed ) {

		const { lod, blend, inside } = this.getLOD( position );
		const picked = lod.add( select( hash( seed ).lessThan( blend ), 1, 0 ) );
		const bits = packSnorm4x8( vec4( normal, 0 ) ).bitAnd( uint( 0xffffff ) ).bitOr( uint( picked.add( 1 ) ).shiftLeft( uint( 24 ) ) );

		return uvec4( floatBitsToUint( position.x ), floatBitsToUint( position.y ), floatBitsToUint( position.z ), select( inside, bits, uint( 0 ) ) );

	}

	readPoint( index ) {

		const point = this.points.element( index ).toConst();

		return {
			position: vec3( uintBitsToFloat( point.x ), uintBitsToFloat( point.y ), uintBitsToFloat( point.z ) ).toConst(),
			normal: normalize( unpackSnorm4x8( point.w ).xyz ).toConst(),
			lod: int( point.w.shiftRight( uint( 24 ) ) ).sub( 1 ).toConst()
		};

	}

	getSpacing( n, lod ) {

		return this.spacing.mul( 2 ** n ).mul( exp2( float( lod ) ) );

	}

	getCell( n, lod, coords ) {

		const axis = GRID[ n ];
		const wrapped = coords.mod( axis ).add( axis ).mod( axis ).toConst();

		return uint( lod.mul( axis ** 3 ).add( wrapped.x ).add( wrapped.y.mul( axis ) ).add( wrapped.z.mul( axis * axis ) ).add( this._cells[ n ] ) );

	}

	// The index of the probe in a cell, or -1.

	findProbe( n, lod, coords, load = this._load ) {

		return int( load( this.getCell( n, lod, coords ) ).bitAnd( uint( BUSY - 1 ) ) ).sub( 1 );

	}

	// The irradiance divided by PI, premultiplied by the known part of the hemisphere in alpha.

	sampleIrradiance( position, normal, load = this._load ) {

		const { lod, blend, inside } = this.getLOD( position );

		const l1 = normal.div( dot( abs( normal ), vec3( 1 ) ) ).toConst();
		const folded = vec2( l1.y.abs().oneMinus().mul( select( l1.x.greaterThanEqual( 0 ), 1, - 1 ) ), l1.x.abs().oneMinus().mul( select( l1.y.greaterThanEqual( 0 ), 1, - 1 ) ) );
		const uv = select( l1.z.lessThan( 0 ), folded, l1.xy ).mul( 0.5 ).add( 0.5 ).mul( TILE - 2 ).add( 1 ).toConst();

		const map = texture( this.irradiance );
		const sum = vec4( 0 ).toVar();

		Loop( { start: int( 0 ), end: select( inside, int( 2 ), int( 0 ) ), type: 'int', name: 'l' }, ( { l } ) => {

			const levelWeight = select( l.equal( 0 ), blend.oneMinus(), blend ).toConst();

			If( levelWeight.greaterThan( 0 ), () => {

				const level = lod.add( l ).toConst();
				const local = position.div( this.getSpacing( 0, level ) ).sub( 0.5 ).toConst();
				const base = floor( local ).toConst();
				const fraction = local.sub( base ).toConst();

				Loop( { start: int( 0 ), end: int( 8 ), type: 'int', name: 'corner' }, ( { corner } ) => {

					const offset = getCorner( corner ).toConst();
					const probe = this.findProbe( 0, level, ivec3( base ).add( offset ), load ).toConst();

					If( probe.greaterThanEqual( 0 ), () => {

						const tile = vec2( float( probe.mod( TILES ) ), float( probe.div( TILES ) ) ).mul( TILE );
						const tap = map.sample( tile.add( uv ).div( vec2( this.irradiance.width, this.irradiance.height ) ) ).level( 0 );

						sum.addAssign( tap.mul( getWeight( fraction, offset ) ).mul( levelWeight ) );

					} );

				} );

			} );

		} );

		return sum;

	}

	_load = index => atomicLoad( this.state.element( index ) );

	_getMeta( n, probe, field ) {

		return this.state.element( uint( probe ).mul( META ).add( this._meta[ n ] + field ) );

	}

	// The world coordinates of a probe in its cascade, restored from their lower ten bits.

	_getCoords( n, probe, lod ) {

		const packed = atomicLoad( this._getMeta( n, probe, 1 ) ).toConst();
		const wrapped = ivec3( int( packed.bitAnd( uint( 1023 ) ) ), int( packed.shiftRight( uint( 10 ) ).bitAnd( uint( 1023 ) ) ), int( packed.shiftRight( uint( 20 ) ) ) );
		const center = ivec3( floor( this.center.div( this.getSpacing( n, lod ) ) ) ).toConst();
		const offset = ( a ) => wrapped[ a ].sub( center[ a ] ).add( 512 ).bitAnd( 1023 ).sub( 512 );

		return { center, coords: center.add( ivec3( offset( 'x' ), offset( 'y' ), offset( 'z' ) ) ).toConst() };

	}

	_getLOD( state ) {

		return int( state.shiftRight( uint( 1 ) ).bitAnd( uint( 7 ) ) );

	}

	// frees the probes that were not seen for a while or left the grid

	_createMaintain( n ) {

		const args = storage( this._indirect[ n ], 'uint' ).toAtomic();

		return Fn( () => {

			If( instanceIndex.equal( uint( 0 ) ), () => {

				atomicStore( args.element( uint( 0 ) ), uint( 0 ) );
				if ( n === 0 ) atomicStore( storage( this._clearIndirect, 'uint' ).toAtomic().element( uint( 0 ) ), uint( 0 ) );

			} );

			const state = atomicLoad( this._getMeta( n, instanceIndex, 2 ) ).toConst();

			If( state.notEqual( uint( 0 ) ), () => {

				const { center, coords } = this._getCoords( n, instanceIndex, this._getLOD( state ) );
				const offset = abs( coords.sub( center ) ).toConst();
				const isOutside = max( offset.x, max( offset.y, offset.z ) ).greaterThanEqual( GRID[ n ] / 2 );

				atomicStore( this._getMeta( n, instanceIndex, 3 ), uint( 0 ) );

				If( this.reset.or( isOutside ).or( this.frame.sub( state.shiftRight( uint( 4 ) ) ).greaterThan( this.lifetime ) ), () => {

					atomicStore( this.state.element( atomicLoad( this._getMeta( n, instanceIndex, 0 ) ) ), uint( 0 ) );
					atomicStore( this._getMeta( n, instanceIndex, 2 ), uint( 0 ) );

					const top = atomicAdd( this.state.element( uint( 1 + n ) ), uint( 1 ) ).toConst();
					atomicStore( this.state.element( top.sub( uint( BUSY ) ).add( uint( this._free[ n ] ) ) ), instanceIndex );

				} );

			} );

		} )().compute( this.capacities[ n ] ).setName( `${ this.name } / Maintain ${ n }` );

	}

	// creates the nearest probe of every cascade at each point

	_createInsert() {

		const args = storage( this._clearIndirect, 'uint' ).toAtomic();

		return Fn( () => {

			const { position, lod } = this.readPoint( instanceIndex );

			If( lod.greaterThanEqual( 0 ), () => {

				for ( let n = 0; n < CASCADES; n ++ ) {

					const coords = ivec3( floor( position.div( this.getSpacing( n, lod ) ) ) ).toConst();
					const index = this.getCell( n, lod, coords ).toConst();
					const cell = this.state.element( index );

					// the first invocation that marks an empty cell owns it

					If( atomicLoad( cell ).equal( uint( 0 ) ), () => {

						If( atomicOr( cell, uint( BUSY ) ).equal( uint( 0 ) ), () => {

							const freeTop = this.state.element( uint( 1 + n ) );
							const top = atomicSub( freeTop, uint( 1 ) ).toConst();

							If( top.greaterThan( uint( BUSY ) ), () => {

								const probe = atomicLoad( this.state.element( top.sub( uint( BUSY + 1 ) ).add( uint( this._free[ n ] ) ) ) ).toConst();
								const wrapped = coords.bitAnd( ivec3( 1023 ) ).toConst();

								atomicStore( this._getMeta( n, probe, 0 ), index );
								atomicStore( this._getMeta( n, probe, 1 ), uint( wrapped.x ).bitOr( uint( wrapped.y ).shiftLeft( uint( 10 ) ) ).bitOr( uint( wrapped.z ).shiftLeft( uint( 20 ) ) ) );
								atomicStore( this._getMeta( n, probe, 2 ), this.frame.shiftLeft( uint( 4 ) ).bitOr( uint( lod ).shiftLeft( uint( 1 ) ) ).bitOr( uint( 1 ) ) );
								atomicStore( this._getMeta( n, probe, 3 ), uint( 0 ) );

								// Reuse the active list until Order. The low two bits of each aligned offset hold the cascade.
								const slot = atomicAdd( args.element( uint( 0 ) ), uint( 1 ) ).toConst();
								const start = this._getDeposit( n, probe, uint( 0 ) );
								atomicStore( this.state.element( slot.add( uint( this._active[ 0 ] ) ) ), start.bitOr( uint( n ) ) );
								atomicStore( cell, probe.add( uint( 1 ) ) );

							} ).Else( () => {

								atomicAdd( freeTop, uint( 1 ) );
								atomicStore( cell, uint( 0 ) );

							} );

						} );

					} );

				}

			} );

		} )().compute( this.pointCount ).setName( `${ this.name } / Insert` );

	}

	// Clear the history of each new probe with a whole workgroup before tracing.

	_createClear() {

		const threads = 128;
		const deposits = storage( this._depositAttribute, 'uint' );

		return Fn( () => {

			const entry = atomicLoad( this.state.element( workgroupId.x.add( uint( this._active[ 0 ] ) ) ) ).toConst();
			const start = entry.bitAnd( uint( 0xfffffffc ) ).toConst();
			const length = uint( DIRECTIONS[ 0 ] * DEPOSIT ).shiftLeft( entry.bitAnd( uint( 3 ) ).mul( uint( 2 ) ) ).toConst();

			Loop( { start: invocationLocalIndex, end: length, type: 'uint', update: threads, condition: '<' }, ( { i } ) => {

				deposits.element( start.add( i ) ).assign( uint( 0 ) );

			} );

		} )().compute( this._clearIndirect, [ threads ] ).setName( `${ this.name } / Clear` );

	}

	_createCount() {

		return Fn( () => {

			const { position, lod } = this.readPoint( instanceIndex );

			If( lod.greaterThanEqual( 0 ), () => {

				for ( let n = 0; n < CASCADES; n ++ ) {

					const probe = this.findProbe( n, lod, ivec3( floor( position.div( this.getSpacing( n, lod ) ) ) ) ).toConst();

					If( probe.greaterThanEqual( 0 ), () => {

						atomicAdd( this._getMeta( n, probe, 3 ), uint( 1 ) );
						atomicStore( this._getMeta( n, probe, 2 ), this.frame.shiftLeft( uint( 4 ) ).bitOr( uint( lod ).shiftLeft( uint( 1 ) ) ).bitOr( uint( 1 ) ) );

					} );

				}

			} );

		} )().compute( this.pointCount ).setName( `${ this.name } / Count` );

	}

	// Lists the probes, and gives the rays of a probe a contiguous part of the sequence inside of the part of its parent.

	_createOrder( n ) {

		const args = storage( this._indirect[ n ], 'uint' ).toAtomic();
		const workgroups = this._getWorkgroups( n );

		return Fn( () => {

			const state = atomicLoad( this._getMeta( n, instanceIndex, 2 ) ).toConst();

			If( state.notEqual( uint( 0 ) ), () => {

				const slot = atomicAdd( args.element( uint( 0 ) ), uint( workgroups ) ).div( uint( workgroups ) );
				atomicStore( this.state.element( slot.add( uint( this._active[ n ] ) ) ), instanceIndex );

				const count = atomicLoad( this._getMeta( n, instanceIndex, 3 ) ).toConst();

				If( count.greaterThan( uint( 0 ) ), () => {

					const cursor = uint( 0 ).toVar();
					const reserve = () => {

						cursor.assign( atomicAdd( this.state.element( uint( 0 ) ), count ) );

					};

					if ( n < CASCADES - 1 ) {

						const lod = this._getLOD( state ).toConst();
						const { coords } = this._getCoords( n, instanceIndex, lod );
						const parent = this.findProbe( n + 1, lod, coords.shiftRight( uvec3( 1 ) ) ).toConst();

						If( parent.greaterThanEqual( 0 ), () => {

							cursor.assign( atomicAdd( this._getMeta( n + 1, parent, 4 ), count ) );

						} ).Else( reserve ); // a full parent cascade leaves this probe at the root of its own subtree

					} else {

						reserve();

					}

					atomicStore( this._getMeta( n, instanceIndex, 4 ), cursor );

				} );

			} );

		} )().compute( this.capacities[ n ] ).setName( `${ this.name } / Order ${ n }` );

	}

	_getWorkgroups( n ) {

		return n === 0 ? 1 : DIRECTIONS[ n ] / 4 / WORKGROUP;

	}

	// Traces one ray from each point and adds it to the nearest probe of every cascade up to its hit.

	createTrace( shade, bounce, clearPoints = false ) {

		return Fn( () => {

			const { position, normal, lod } = this.readPoint( instanceIndex );

			If( lod.greaterThanEqual( 0 ), () => {

				const probes = [ 0, 1, 2, 3 ].map( n => this.findProbe( n, lod, ivec3( floor( position.div( this.getSpacing( n, lod ) ) ) ) ).toConst() );

				If( probes[ 0 ].greaterThanEqual( 0 ), () => {

					// R2 sequence in fixed point

					const i = atomicAdd( this._getMeta( 0, probes[ 0 ], 4 ), uint( 1 ) ).toConst();
					const uv = vec2( float( i.mul( uint( 3242174889 ) ) ), float( i.mul( uint( 2447445414 ) ) ) ).div( 2 ** 32 ).toVar();
					const direction = getDirection( uv ).toVar();

					If( dot( direction, normal ).lessThan( 0 ), () => {

						direction.assign( direction.negate() );
						uv.assign( vec2( uv.x.add( 0.5 ).fract(), uv.y.oneMinus() ) );

					} );

					const { radiance, distance } = shade( position, normal, direction, bounce );

					const base = this.getSpacing( 0, lod ).mul( RAY_LENGTH ).toConst();
					const color = uvec4( vec4( min( radiance, vec3( MAX_RADIANCE ) ).mul( RADIANCE ).add( 0.5 ), 0 ) ).toConst();

					for ( let n = 0; n < CASCADES; n ++ ) {

						const isReached = n === 0 ? probes[ n ].greaterThanEqual( 0 ) : probes[ n ].greaterThanEqual( 0 ).and( distance.greaterThan( base.mul( 4 ** ( n - 1 ) ) ) );

						If( isReached, () => {

							const texel = min( uvec2( uv.mul( vec2( 2 * THETA[ n ], THETA[ n ] ) ) ), uvec2( 2 * THETA[ n ] - 1, THETA[ n ] - 1 ) );
							const index = this._getDeposit( n, uint( probes[ n ] ), texel.x.add( texel.y.mul( uint( 2 * THETA[ n ] ) ) ) ).toConst();
							const add = ( i, value ) => atomicAdd( this.deposits.element( index.add( uint( i ) ) ), value );

							add( 4, uint( RAY ) );

							const hit = () => {

								add( 0, color.x );
								add( 1, color.y );
								add( 2, color.z );
								add( 3, uint( RAY ) );

							};

							if ( n === CASCADES - 1 ) hit();
							else If( distance.lessThanEqual( base.mul( 4 ** n ) ), hit );

						} );

					}

				} );

			} );

			// The primary trace only writes the slots for valid hits in the next frame.

			if ( clearPoints ) this.points.element( instanceIndex ).assign( uvec4( 0 ) );

		} )().compute( this.pointCount ).setName( `${ this.name } / Trace` );

	}

	_getDeposit( n, probe, direction ) {

		return probe.mul( uint( DIRECTIONS[ n ] ) ).add( direction ).mul( uint( DEPOSIT ) ).add( uint( this._deposits[ n ] ) );

	}

	// Appends the light of the next cascade to the rays of a cascade, and averages the four directions that share one in the previous cascade.

	_createMerge( n ) {

		const merged = storage( this._mergedAttribute, 'uvec2' );
		const workgroups = this._getWorkgroups( n );
		const isLast = n === CASCADES - 1;

		const parents = workgroupArray( 'int', 8 );
		const cone = workgroupArray( 'vec4', WORKGROUP );

		return Fn( () => {

			const probe = atomicLoad( this.state.element( workgroupId.x.div( uint( workgroups ) ).add( uint( this._active[ n ] ) ) ) ).toConst();
			const group = workgroupId.x.mod( uint( workgroups ) ).mul( uint( WORKGROUP ) ).add( uint( invocationLocalIndex ) ).toConst();

			const lod = this._getLOD( atomicLoad( this._getMeta( n, probe, 2 ) ) ).toConst();
			const { coords } = this._getCoords( n, probe, lod );

			// a probe lies a quarter from the center of its nearest parent

			const isOdd = ivec3( coords.bitAnd( ivec3( 1 ) ) ).toConst();
			const base = ivec3( coords.sub( ivec3( 1 ) ) ).shiftRight( uvec3( 1 ) ).toConst();
			const fraction = select( isOdd.equal( ivec3( 1 ) ), vec3( 0.25 ), vec3( 0.75 ) ).toConst();

			if ( ! isLast ) {

				If( invocationLocalIndex.lessThan( uint( 8 ) ), () => {

					parents.element( invocationLocalIndex ).assign( this.findProbe( n + 1, lod, base.add( getCorner( int( invocationLocalIndex ) ) ) ) );

				} );

				workgroupBarrier();

			}

			const getCone = direction => {

				const index = this._getDeposit( n, probe, direction ).toConst();
				const load = i => atomicLoad( this.deposits.element( index.add( uint( i ) ) ) );
				const rays = float( load( 4 ) ).toConst();
				const result = vec4( 0 ).toVar();

				If( rays.greaterThan( 0 ), () => {

					const sum = vec4( float( load( 0 ) ), float( load( 1 ) ), float( load( 2 ) ), float( load( 3 ) ) ).toConst();
					const opacity = sum.w.div( rays ).toConst();

					result.assign( vec4( sum.xyz.mul( RAY / RADIANCE ).div( rays ), opacity ) );

					if ( ! isLast ) {

						If( opacity.lessThan( 1 ), () => {

							const far = vec4( 0 ).toVar();

							Loop( { start: int( 0 ), end: int( 8 ), type: 'int', name: 'corner' }, ( { corner } ) => {

								const parent = parents.element( corner ).toConst();

								If( parent.greaterThanEqual( 0 ), () => {

									const light = merged.element( uint( parent ).mul( uint( DIRECTIONS[ n ] ) ).add( direction ).add( uint( this._merged[ n + 1 ] ) ) ).toConst();

									far.addAssign( vec4( unpackHalf2x16( light.x ), unpackHalf2x16( light.y ) ).mul( getWeight( fraction, getCorner( corner ) ) ) );

								} );

							} );

							If( far.a.greaterThan( 1e-3 ), () => {

								result.addAssign( vec4( far.rgb.div( far.a ), 1 ).mul( opacity.oneMinus() ) );

							} );

						} );

					}

					// old rays fade out as new ones arrive

					const limit = this.history.mul( RAY ).toConst();

					If( rays.greaterThan( limit ), () => {

						const kept = rays.mul( this.history.reciprocal().oneMinus() ).clamp( limit, MAX_RAYS * RAY );
						const fade = kept.div( rays ).toConst();
						const store = ( i, value ) => atomicStore( this.deposits.element( index.add( uint( i ) ) ), uint( value.mul( fade ).add( 0.5 ) ) );

						store( 0, sum.x );
						store( 1, sum.y );
						store( 2, sum.z );
						store( 3, sum.w );
						store( 4, rays );

					} );

				} );

				return result;

			};

			if ( n > 0 ) {

				const width = uint( 2 * THETA[ n - 1 ] );
				const texel = uvec2( group.mod( width ), group.div( width ) ).mul( uvec2( 2 ) ).toConst();
				const sum = vec4( 0 ).toVar();

				Loop( { start: uint( 0 ), end: uint( 4 ), type: 'uint', name: 'child' }, ( { child } ) => {

					const x = texel.x.add( child.bitAnd( uint( 1 ) ) ), y = texel.y.add( child.shiftRight( uint( 1 ) ) );

					sum.addAssign( getCone( x.add( y.mul( uint( 2 * THETA[ n ] ) ) ).toConst() ).mul( 0.25 ) );

				} );

				merged.element( probe.mul( uint( DIRECTIONS[ n - 1 ] ) ).add( group ).add( uint( this._merged[ n ] ) ) ).assign( uvec2( packHalf2x16( sum.xy ), packHalf2x16( sum.zw ) ) );

			} else {

				cone.element( group ).assign( getCone( group ) );

				workgroupBarrier();

				Loop( { start: uint( 0 ), end: uint( TILE * TILE / WORKGROUP ), type: 'uint', name: 'part' }, ( { part } ) => {

					const i = int( part.mul( uint( WORKGROUP ) ).add( group ) ).toConst();
					const texel = ivec2( i.mod( TILE ), i.div( TILE ) ).toConst();
					const light = vec4( 0 ).toVar();

					Loop( { start: uint( 0 ), end: uint( WORKGROUP ), type: 'uint', name: 'direction' }, ( { direction } ) => {

						const weight = this.weights.element( direction.mul( uint( TILE * TILE ) ).add( uint( i ) ) );
						light.addAssign( cone.element( direction ).mul( weight ) );

					} );

					const tile = ivec2( int( probe ).mod( TILES ), int( probe ).div( TILES ) ).mul( TILE );

					textureStore( this.irradiance, tile.add( texel ), light );

				} );

			}

		} )().compute( this._indirect[ n ], [ WORKGROUP ] ).setName( `${ this.name } / Merge ${ n }` );

	}

}

/**
 * Diffuse global illumination with split radiance cascades: Four cascades of world space probes,
 * which only exist near visible surfaces.
 *
 * One ray is traced from each point of a low resolution view of the scene. It is split into intervals
 * and each interval is added to the nearest probe of a cascade. Higher cascades hold longer intervals
 * in more directions, with fewer probes. The cascades are then merged from far to near. The hits of the
 * rays are lit by a second, coarser set of cascades, which gives infinite bounces over time.
 *
 * The rays march through the clipmap of a {@link VXGIVolume}. The probe spacing doubles with the distance
 * to the camera, so the number of probes does not depend on the size of the scene.
 *
 * Note: This class can only be used with `WebGPURenderer` and a WebGPU backend.
 *
 * References:
 * - {@link https://arxiv.org/abs/2607.20384}: Freeman et al., Split Radiance Cascades: Real-Time Global
 *   Illumination via Sparse Radiance Probes, 2026.
 *
 * @three_import import { SplitRadianceCascades } from 'three/addons/lighting/SplitRadianceCascades.js';
 */
class SplitRadianceCascades {

	/**
	 * Constructs new split radiance cascades.
	 *
	 * @param {Object} [options={}] - The options.
	 * @param {number} [options.resolutionScale=0.25] - The resolution of the ray origins relative to the drawing buffer.
	 * @param {number} [options.spacing=0.125] - The probe spacing next to the camera in world units.
	 */
	constructor( { resolutionScale = 0.25, spacing = 0.125 } = {} ) {

		/**
		 * The voxel volume the rays march through. Only layers enabled on both the camera and the volume supply ray origins.
		 *
		 * @type {VXGIVolume}
		 */
		this.volume = new VXGIVolume( 64 );
		this.volume.voxelSize = 0.125;
		this.volume.levelCount = 6;
		this.volume.bounces = 0;

		/**
		 * The cube texture that lights the scene from outside.
		 *
		 * @type {?CubeTexture}
		 */
		this.environment = null;

		/**
		 * The resolution of the ray origins relative to the drawing buffer. One ray is traced per pixel.
		 *
		 * @type {number}
		 */
		this.resolutionScale = resolutionScale;

		/**
		 * Whether to add one bounce per update. Otherwise every update traces and merges the
		 * bounce probes three times, so indirect light follows a change sooner. Both modes
		 * accumulate rays over time.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.progressive = true;

		/**
		 * The number of frames of history that remain when the light changes, from 0 to 64. Low values
		 * follow the light faster but flicker while it moves, 64 keeps the whole history.
		 *
		 * @type {number}
		 * @default 8
		 */
		this.lightChangeHistory = 8;

		this._material = new MeshBasicNodeMaterial( { side: DoubleSide, blending: NoBlending } );
		this._material.outputNode = vec4( positionWorld, float( packSnorm4x8( vec4( normalWorld, 0 ) ).bitAnd( uint( 0xffffff ) ) ).add( 1 ) );

		this._target = new RenderTarget( 1, 1, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter } );
		this._weights = new StorageBufferAttribute( TILE * TILE * DIRECTIONS[ 0 ], 1 );
		this._initWeights = createWeights( this._weights );
		const weights = storage( this._weights, 'float' ).toReadOnly();

		this._primary = new ProbeCascades( spacing, [ 8192, 2048, 1024, 256 ], 'Split RC', weights );
		this._secondary = new ProbeCascades( spacing * 8, [ 8192, 2048, 512, 128 ], 'Split RC Bounce', weights );
		this._nodes = null;
		this._progressiveNodes = null;
		this._directTexture = null;
		this._frame = 0;
		this._reprojectHits = uniform( false, 'bool' );
		this._history = MAX_HISTORY;

	}

	/**
	 * Updates the voxels and probes. Call before rendering the scene.
	 *
	 * @param {Renderer} renderer - The renderer.
	 * @param {Scene} scene - The scene.
	 * @param {Camera} camera - The camera.
	 */
	update( renderer, scene, camera ) {

		const lightKey = this.volume._lightKey;
		const isRelit = this.volume.lightingNeedsUpdate;

		this.volume.update( renderer, scene, camera );

		// the shadow maps follow a moved light when the scene is rendered, so its voxels are lit again in the next frame

		if ( lightKey !== this.volume._lightKey ) this.volume.lightingNeedsUpdate = true;

		// the probes forget most of the previous light

		this._history = isRelit || this.volume.lightingNeedsUpdate ? Math.max( Math.min( this._history, this.lightChangeHistory ), 1 ) : Math.min( this._history + 0.25, MAX_HISTORY );

		renderer.getDrawingBufferSize( _size ).multiplyScalar( this.resolutionScale ).ceil();

		if ( _size.x !== this._target.width || _size.y !== this._target.height || this._directTexture !== this.volume._directTexture || this._nodes === null ) {

			this._target.setSize( _size.x, _size.y );
			this._directTexture = this.volume._directTexture;
			this._createNodes();

		}

		if ( this._frame === 0 ) renderer.compute( this._initWeights );

		this._renderPoints( renderer, scene, camera );

		this._frame ++;

		_center.setFromMatrixPosition( camera.matrixWorld );
		const distanceSq = _center.distanceToSquared( this._primary.center.value );
		this._reprojectHits.value = distanceSq > this._secondary.spacing.value ** 2;

		for ( const probes of [ this._primary, this._secondary ] ) {

			// After a large camera cut the ten-bit coordinates can alias a nearby probe.

			probes.reset.value = distanceSq >= ( 512 * probes.spacing.value ) ** 2;
			probes.center.value.copy( _center );
			probes.frame.value = this._frame;
			probes.history.value = this._history;

		}

		renderer.compute( this.progressive ? this._progressiveNodes : this._nodes );

	}

	/**
	 * Returns the irradiance at a visible surface point.
	 *
	 * @param {Node<vec3>} position - The surface position in world space.
	 * @param {Node<vec3>} normal - The surface normal in world space.
	 * @return {Node<vec4>} The irradiance in rgb, and one in alpha where probes can exist.
	 */
	getIrradiance( position, normal ) {

		const probes = this._primary;
		const state = storage( probes._stateAttribute, 'uint' ).toReadOnly();

		return Fn( () => {

			const light = probes.sampleIrradiance( position, normal, index => state.element( index ) ).toConst();

			return vec4( light.rgb.div( light.a.max( 1e-4 ) ).mul( Math.PI ), select( probes.getLOD( position ).inside, 1, 0 ) );

		} )();

	}

	/**
	 * Returns a color for the probe that holds the light at a visible surface point, or black if there is none.
	 * For debugging.
	 *
	 * @param {Node<vec3>} position - The surface position in world space.
	 * @param {number} [cascade=0] - The cascade, from 0 to 3.
	 * @return {Node<vec3>} The color.
	 */
	getProbeColor( position, cascade = 0 ) {

		const probes = this._primary;
		const state = storage( probes._stateAttribute, 'uint' ).toReadOnly();

		return Fn( () => {

			const { lod, inside } = probes.getLOD( position );
			const coords = ivec3( floor( position.div( probes.getSpacing( cascade, lod ) ) ) );
			const probe = probes.findProbe( cascade, lod, coords, index => state.element( index ) ).toConst();
			const color = vec3( hash( probe.mul( 3 ) ), hash( probe.mul( 3 ).add( 1 ) ), hash( probe.mul( 3 ).add( 2 ) ) ).mul( 0.8 ).add( 0.2 );

			return select( inside.and( probe.greaterThanEqual( 0 ) ), color, vec3( 0 ) );

		} )();

	}

	/**
	 * Frees the GPU resources.
	 */
	dispose() {

		this._disposeNodes();
		this._initWeights.dispose();
		this._weights.dispose();
		this._primary.dispose();
		this._secondary.dispose();
		this._target.dispose();
		this._material.dispose();
		this.volume.dispose();

	}

	_disposeNodes() {

		if ( this._nodes === null ) return;

		new Set( [ ...this._nodes, ...this._progressiveNodes ] ).forEach( node => node.dispose() );

		this._nodes = null;
		this._progressiveNodes = null;

	}

	// renders the position and normal of the surfaces at a low resolution

	_renderPoints( renderer, scene, camera ) {

		const { width, height } = this._target;
		const { view } = camera;
		const { mask } = camera.layers;
		const jitter = this._frame % 1024;

		// Offset the current view by a fraction of a gather pixel, including tiled views.

		if ( view !== null && view.enabled ) {

			Object.assign( _view, view );

		} else {

			_view.fullWidth = _view.width = width;
			_view.fullHeight = _view.height = height;
			_view.offsetX = _view.offsetY = 0;

		}

		_view.offsetX += ( ( jitter * 0.7548776662 ) % 1 - 0.5 ) * _view.width / width;
		_view.offsetY += ( ( jitter * 0.5698402909 ) % 1 - 0.5 ) * _view.height / height;

		_rendererState = RendererUtils.resetRendererAndSceneState( renderer, scene, _rendererState );

		try {

			camera.view = _view;
			camera.updateProjectionMatrix();
			camera.layers.mask &= this.volume.layers.mask;
			scene.overrideMaterial = this._material;
			renderer.setClearColor( 0x000000, 0 );
			renderer.setRenderTarget( this._target );
			renderer.render( scene, camera );

		} finally {

			RendererUtils.restoreRendererAndSceneState( renderer, scene, _rendererState );
			camera.layers.mask = mask;
			camera.view = view;
			camera.updateProjectionMatrix();

		}

	}

	_createNodes() {

		this._disposeNodes();

		const { width, height } = this._target;
		const count = width * height;

		const primary = this._primary, secondary = this._secondary;

		primary.setPointCount( count );
		secondary.setPointCount( Math.ceil( count / 4 ) );

		const surface = texture( this._target.texture );

		const gather = Fn( () => {

			const i = int( instanceIndex );
			const texel = surface.load( ivec2( i.mod( width ), i.div( width ) ) ).toConst();
			const point = uvec4( 0 ).toVar();

			If( texel.w.greaterThan( 0 ), () => {

				const normal = normalize( unpackSnorm4x8( uint( texel.w.sub( 1 ) ) ).xyz );

				point.assign( primary.packPoint( texel.xyz, normal, instanceIndex.add( primary.frame.mul( uint( count ) ) ) ) );

			} );

			primary.points.element( instanceIndex ).assign( point );

			// Previous hits can leave their LOD grid when the camera moves more than one cell.

			If( this._reprojectHits.and( instanceIndex.lessThan( uint( secondary.pointCount ) ) ), () => {

				const hit = secondary.readPoint( instanceIndex );

				If( hit.lod.greaterThanEqual( 0 ), () => {

					secondary.points.element( instanceIndex ).assign( secondary.packPoint( hit.position, hit.normal, instanceIndex.add( primary.frame.mul( uint( count ) ) ) ) );

				} );

			} );

		} )().compute( count ).setName( 'Split RC / Gather' );

		const readState = storage( secondary._stateAttribute, 'uint' ).toReadOnly();

		const shade = this._createShade();

		// every fourth hit is a point of the second cascades in the next frame

		const record = ( hit ) => {

			If( instanceIndex.mod( uint( 4 ) ).equal( primary.frame.mod( uint( 4 ) ) ), () => {

				secondary.points.element( instanceIndex.div( uint( 4 ) ) ).assign( secondary.packPoint( hit.position, hit.normal, instanceIndex.add( primary.frame.mul( uint( count ) ) ) ) );

			} );

		};

		const createBounce = clearPoints => [
			...secondary.prepareNodes,
			secondary.createTrace( shade, { record: () => {}, load: secondary._load }, clearPoints ),
			...secondary.mergeNodes
		];

		const lastBounce = [
			...createBounce( true ),
			...primary.prepareNodes,
			primary.createTrace( shade, { record, load: index => readState.element( index ) } ),
			...primary.mergeNodes
		];

		// the last bounce clears the points, the others trace from the same ones

		const bounce = createBounce( false );

		this._progressiveNodes = [ gather, ...lastBounce ];
		this._nodes = [ gather ];

		for ( let i = 1; i < BOUNCES; i ++ ) this._nodes.push( ...bounce );

		this._nodes.push( ...lastBounce );

	}

	// Marches a ray through the clipmap. Empty voxels are skipped at the coarsest level that is empty.

	_createShade() {

		const { volume, _secondary: secondary } = this;

		const triangleIds = storage( volume._triangleIdAttribute, 'uint' ).toReadOnly();
		const direct = texture3D( volume._directTexture );

		return ( position, normal, direction, bounce ) => {

			const lastLevel = volume.levelCountNode.sub( 1 ).toConst();
			const start = clipmapLevel( volume, position ).level.min( lastLevel ).toConst();
			const origin = position.add( normal.mul( volume.voxelSizeNode ).mul( exp2( start ) ) ).toConst();

			const inverse = direction.sign().div( direction.abs().max( 1e-6 ) ).toConst();
			const weights = direction.mul( direction ).toConst();
			const random = hash( instanceIndex.add( secondary.frame.mul( uint( 7919 ) ) ) ).toConst();

			const t = float( 0 ).toVar();
			const level = start.toVar();
			const transmittance = float( 1 ).toVar();
			const distance = float( 1e10 ).toVar();
			const radiance = vec3( 0 ).toVar();

			Loop( { start: int( 0 ), end: int( 128 ), type: 'int', name: 'marchStep' }, () => {

				const point = origin.add( direction.mul( t ) ).toConst();
				const { level: finest, exponent } = clipmapLevel( volume, point );

				If( exponent.greaterThan( lastLevel ), () => {

					Break();

				} );

				level.assign( max( level, finest ).min( lastLevel ) );

				const size = volume.voxelSizeNode.mul( exp2( level ) ).toConst();
				const voxel = floor( point.div( size ) ).toConst();
				const { coords, index } = volume._address( ivec3( voxel ), int( level ) );
				const opacity = volume.opacityNode.load( coords ).level( 0 ).toConst();

				If( opacity.w.greaterThan( 0 ).and( level.greaterThan( finest ) ), () => {

					level.subAssign( 1 );

				} ).Else( () => {

					If( opacity.w.greaterThan( 0 ), () => {

						transmittance.mulAssign( dot( opacity.xyz, weights ).oneMinus() );

						// a partly covered voxel stops a part of the rays

						If( transmittance.lessThanEqual( random ), () => {

							distance.assign( t.add( size.mul( 0.5 ) ) );

							const id = volume._merge( triangleIds, index, max ).toConst();

							If( id.notEqual( uint( 0 ) ), () => {

								const { normal: face, albedo, side } = volume._surface( id );
								const isFront = dot( face, direction ).lessThan( 0 ).toConst();
								const hitNormal = select( isFront, face, face.negate() ).toConst();
								const hitPosition = voxel.add( 0.5 ).mul( size ).toConst();

								const lit = direct.load( coords ).level( 0 ).toConst();
								const indirect = secondary.sampleIrradiance( hitPosition, hitNormal, bounce.load ).toConst();

								radiance.assign( albedo.mul( indirect.rgb ).div( indirect.a.max( 1e-4 ) ) );

								If( isFront.or( side.equal( 2 ) ), () => {

									radiance.addAssign( lit.rgb.div( lit.a.max( 1e-4 ) ) );

								} );

								bounce.record( { position: hitPosition, normal: hitNormal } );

							} );

							Break();

						} );

					} );

					// to the border of the voxel

					const distances = voxel.add( step( 0, direction ) ).mul( size ).sub( point ).mul( inverse );
					const exit = select( direction.equal( vec3( 0 ) ), vec3( 1e10 ), distances ).toConst();

					t.addAssign( min( exit.x, exit.y, exit.z ).max( 0 ).add( size.mul( 1e-3 ) ) );
					level.assign( min( level.add( 1 ), lastLevel ) );

				} );

			} );

			If( distance.greaterThan( 1e9 ), () => {

				if ( this.environment !== null ) radiance.assign( cubeTexture( this.environment, direction ).level( 0 ).rgb.mul( volume.environmentIntensity ) );

			} );

			return { radiance, distance };

		};

	}

}

function getCorner( corner ) {

	return ivec3( corner.bitAnd( 1 ), corner.shiftRight( 1 ).bitAnd( 1 ), corner.shiftRight( 2 ) );

}

function getWeight( fraction, offset ) {

	const weights = select( offset.equal( ivec3( 1 ) ), fraction, fraction.oneMinus() ).toConst();

	return weights.x.mul( weights.y ).mul( weights.z );

}

// Equal-area mapping of the unit square to the sphere.

function getDirection( uv ) {

	const phi = uv.x.mul( 2 * Math.PI ).toConst();
	const z = uv.y.mul( 2 ).sub( 1 ).toConst();
	const r = sqrt( z.mul( z ).oneMinus().max( 0 ) ).toConst();

	return vec3( cos( phi ).mul( r ), sin( phi ).mul( r ), z );

}

// Both sets of probes use the same normalized cosine weights. Store adjacent texels together.

function createWeights( attribute ) {

	const weights = storage( attribute, 'float' );

	return Fn( () => {

		const i = int( instanceIndex );
		const normal = getTexelNormal( ivec2( i.mod( TILE ), i.div( TILE ) ) ).toConst();
		const total = float( 0 ).toVar();
		const index = direction => direction.mul( uint( TILE * TILE ) ).add( instanceIndex );

		Loop( { start: uint( 0 ), end: uint( DIRECTIONS[ 0 ] ), type: 'uint', name: 'direction' }, ( { direction } ) => {

			const uv = vec2( float( direction.mod( uint( 2 * THETA[ 0 ] ) ) ), float( direction.div( uint( 2 * THETA[ 0 ] ) ) ) ).add( 0.5 ).div( vec2( 2 * THETA[ 0 ], THETA[ 0 ] ) );
			const weight = max( dot( getDirection( uv ), normal ), 0 ).toConst();

			weights.element( index( direction ) ).assign( weight );
			total.addAssign( weight );

		} );

		Loop( { start: uint( 0 ), end: uint( DIRECTIONS[ 0 ] ), type: 'uint', name: 'direction' }, ( { direction } ) => {

			weights.element( index( direction ) ).divAssign( total );

		} );

	} )().compute( TILE * TILE ).setName( 'Split RC / Weights' );

}

// The normal of a texel of an octahedral tile. The border repeats the texels on the other side of the edge.

function getTexelNormal( texel ) {

	const p = vec2( texel ).sub( 0.5 ).div( TILE - 2 ).mul( 2 ).sub( 1 ).toConst();

	// outside of the square the map is mirrored around the center of the edge

	const inX = p.x.abs().lessThanEqual( 1 ).toConst(), inY = p.y.abs().lessThanEqual( 1 ).toConst();
	const q = vec2( select( inX, p.x, p.x.sign().mul( 2 ).sub( p.x ) ), select( inY, p.y, p.y.sign().mul( 2 ).sub( p.y ) ) ).toConst();
	const e = vec2( select( inY, q.x, q.x.negate() ), select( inX, q.y, q.y.negate() ) ).toConst();

	const z = e.x.abs().add( e.y.abs() ).oneMinus().toConst();
	const fold = max( z.negate(), 0 ).toConst();

	return normalize( vec3( e.x.sub( e.x.sign().mul( fold ) ), e.y.sub( e.y.sign().mul( fold ) ), z ) );

}

export { SplitRadianceCascades };
