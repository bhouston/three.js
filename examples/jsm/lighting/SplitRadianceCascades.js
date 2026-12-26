import { FloatType, HalfFloatType, IndirectStorageBufferAttribute, LinearFilter, MathUtils, NearestFilter, NoBlending, NodeMaterial, QuadMesh, RendererUtils, RenderTarget, StorageBufferAttribute, StorageTexture, Vector2, Vector3 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, atomicAdd, atomicLoad, atomicOr, atomicStore, atomicSub, cos, cubeTexture, dot, exp2, float, floatBitsToUint, floor, getViewPosition, hash, instanceIndex, int, invocationLocalIndex, ivec2, ivec3, log2, max, min, normalize, packHalf2x16, packSnorm4x8, projectionDepth, reference, select, sin, sqrt, storage, texture, textureStore, uint, uintBitsToFloat, uniform, unpackHalf2x16, unpackSnorm4x8, uv, uvec2, uvec3, uvec4, vec2, vec3, vec4, workgroupArray, workgroupBarrier, workgroupId } from 'three/tsl';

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

// The number of frames a probe lives without a point.
const LIFETIME = 60;

// A probe keeps the lower ten bits of each of its coordinates.
const COORDS = 1024;

// Keeps the fixed point sums of a direction below 32 bits.
const MAX_RAYS = 16384;

// The number of bounces per update unless `progressive` is set.
const BOUNCES = 3;

const _center = /*@__PURE__*/ new Vector3();
const _normal = /*@__PURE__*/ new Vector3();
const _size = /*@__PURE__*/ new Vector2();
const _quadMesh = /*@__PURE__*/ new QuadMesh();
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
		this.pointCount = uniform( 0, 'uint' );

		this.spacing = uniform( spacing );
		this.center = uniform( new Vector3() );
		this.reset = uniform( false, 'bool' );
		this.frame = uniform( 0, 'uint' );
		this.history = uniform( MAX_HISTORY );

		// one buffer holds the grids of probe indices, the free and active probes and their metadata

		let size = 1 + CASCADES;
		const allocate = count => ( size += count ) - count;

		this._cells = GRID.map( axis => allocate( LODS * axis ** 3 ) );
		this._free = capacities.map( allocate );
		this._active = capacities.map( allocate ); // contiguous, Insert lists the new probes of all cascades from the first one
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
		this._load = index => atomicLoad( this.state.element( index ) );
		this.points = null;
		this.prepareNodes = [];
		this.mergeNodes = [];
		this._pointNodes = [];

		const irradiance = new StorageTexture( TILES * TILE, Math.ceil( capacities[ 0 ] / TILES ) * TILE );
		irradiance.name = name + '.Irradiance';
		irradiance.type = HalfFloatType;
		irradiance.minFilter = irradiance.magFilter = LinearFilter;
		irradiance.generateMipmaps = false;
		this.irradiance = irradiance;

	}

	update( center, frame, history ) {

		// After a large camera cut the ten-bit coordinates can alias a nearby probe.

		this.reset.value = center.distanceToSquared( this.center.value ) >= ( COORDS / 2 * this.spacing.value ) ** 2;
		this.center.value.copy( center );
		this.frame.value = frame;
		this.history.value = history;

	}

	// The points that create the probes and trace the rays.

	allocatePoints( capacity ) {

		this._disposePoints();

		this._pointAttribute = new StorageBufferAttribute( capacity, 4, Uint32Array );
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

	setPointCount( count ) {

		this.pointCount.value = count;

		for ( const node of this._pointNodes ) node.count = count;

	}

	// A kernel that runs once per point.

	_computePoints( fn, name ) {

		const node = fn().compute( 1 ).setName( `${ this.name } / ${ name }` );

		this._pointNodes.push( node );

		return node;

	}

	dispose() {

		this._disposePoints();

		for ( const attribute of [ this._stateAttribute, this._depositAttribute, this._mergedAttribute, this._clearIndirect, ...this._indirect ] ) attribute.dispose();

		this.irradiance.dispose();

	}

	_disposePoints() {

		if ( this._pointAttribute !== null ) this._pointAttribute.dispose();

		for ( const node of this.prepareNodes ) node.dispose();
		for ( const node of this.mergeNodes ) node.dispose();

		this._pointNodes.length = 0;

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

	_getMeta( n, probe, field ) {

		return this.state.element( uint( probe ).mul( META ).add( this._meta[ n ] + field ) );

	}

	// The world coordinates of a probe in its cascade, restored from their lower ten bits.

	_getCoords( n, probe, lod ) {

		const packed = atomicLoad( this._getMeta( n, probe, 1 ) ).toConst();
		const wrapped = ivec3( int( packed.bitAnd( uint( 1023 ) ) ), int( packed.shiftRight( uint( 10 ) ).bitAnd( uint( 1023 ) ) ), int( packed.shiftRight( uint( 20 ) ) ) );
		const center = ivec3( floor( this.center.div( this.getSpacing( n, lod ) ) ) ).toConst();
		const offset = ( a ) => wrapped[ a ].sub( center[ a ] ).add( COORDS / 2 ).bitAnd( COORDS - 1 ).sub( COORDS / 2 );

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

				If( this.reset.or( isOutside ).or( this.frame.sub( state.shiftRight( uint( 4 ) ) ).greaterThan( uint( LIFETIME ) ) ), () => {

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

		return this._computePoints( Fn( () => {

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

		} ), 'Insert' );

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

			// Bounce rays sample irradiance before the merge overwrites a recycled cascade-zero tile.
			If( entry.bitAnd( uint( 3 ) ).equal( uint( 0 ) ).and( invocationLocalIndex.lessThan( uint( TILE * TILE ) ) ), () => {

				const probe = int( start.div( uint( DIRECTIONS[ 0 ] * DEPOSIT ) ) ).toConst();
				const tile = ivec2( probe.mod( TILES ), probe.div( TILES ) ).mul( TILE );
				const i = int( invocationLocalIndex );
				textureStore( this.irradiance, tile.add( ivec2( i.mod( TILE ), i.div( TILE ) ) ), vec4( 0 ) );

			} );

		} )().compute( this._clearIndirect, [ threads ] ).setName( `${ this.name } / Clear` );

	}

	_createCount() {

		return this._computePoints( Fn( () => {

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

		} ), 'Count' );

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
	// The caller sets the count of the kernel and disposes it.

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

		} )().compute( 1 ).setName( `${ this.name } / Trace` );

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
		const irradiance = workgroupArray( 'vec4', ( TILE - 2 ) ** 2 );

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

				// Compute the interior once; the octahedral border repeats its edge texels.

				Loop( { start: uint( 0 ), end: uint( 2 ), type: 'uint', name: 'part' }, ( { part } ) => {

					const i = part.mul( uint( WORKGROUP ) ).add( group ).toConst();

					If( i.lessThan( uint( ( TILE - 2 ) ** 2 ) ), () => {

						const texel = i.mod( uint( TILE - 2 ) ).add( uint( 1 ) ).add( i.div( uint( TILE - 2 ) ).add( uint( 1 ) ).mul( uint( TILE ) ) ).toConst();
						const light = vec4( 0 ).toVar();

						Loop( { start: uint( 0 ), end: uint( WORKGROUP ), type: 'uint', name: 'direction' }, ( { direction } ) => {

							const weight = this.weights.element( direction.mul( uint( TILE * TILE ) ).add( texel ) );
							light.addAssign( cone.element( direction ).mul( weight ) );

						} );

						irradiance.element( i ).assign( light );

					} );

				} );

				workgroupBarrier();

				Loop( { start: uint( 0 ), end: uint( TILE * TILE / WORKGROUP ), type: 'uint', name: 'part' }, ( { part } ) => {

					const i = part.mul( uint( WORKGROUP ) ).add( group ).toConst();
					const x = i.mod( uint( TILE ) ).toConst(), y = i.div( uint( TILE ) ).toConst();
					const edgeX = x.equal( uint( 0 ) ).or( x.equal( uint( TILE - 1 ) ) );
					const edgeY = y.equal( uint( 0 ) ).or( y.equal( uint( TILE - 1 ) ) );
					const innerX = x.clamp( uint( 1 ), uint( TILE - 2 ) ).toConst();
					const innerY = y.clamp( uint( 1 ), uint( TILE - 2 ) ).toConst();
					const sourceX = select( edgeY, uint( TILE - 1 ).sub( innerX ), innerX );
					const sourceY = select( edgeX, uint( TILE - 1 ).sub( innerY ), innerY );
					const source = sourceX.sub( uint( 1 ) ).add( sourceY.sub( uint( 1 ) ).mul( uint( TILE - 2 ) ) );
					const tile = ivec2( int( probe ).mod( TILES ), int( probe ).div( TILES ) ).mul( TILE );

					textureStore( this.irradiance, tile.add( ivec2( int( x ), int( y ) ) ), irradiance.element( source ) );

				} );

			}

		} )().compute( this._indirect[ n ], [ WORKGROUP ] ).setName( `${ this.name } / Merge ${ n }` );

	}

}

/**
 * Diffuse global illumination with split radiance cascades: Four cascades of world space probes,
 * which only exist near visible surfaces.
 *
 * One ray is traced from each pixel of a low resolution view of the depth and normals of a pre-pass. It is split into intervals
 * and each interval is added to the nearest probe of a cascade. Higher cascades hold longer intervals
 * in more directions, with fewer probes. The cascades are then merged from far to near. The hits of the
 * rays are lit by a second, coarser set of cascades, which gives infinite bounces over time.
 *
 * The rays march through a {@link VoxelClipmap}. The probe spacing doubles with the distance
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
	 * @param {VoxelClipmap} clipmap - The voxels the rays march through. Update it before the cascades.
	 * @param {TextureNode} depthNode - A texture node that represents the scene's depth.
	 * @param {TextureNode} normalNode - A texture node that represents the scene's view space normals.
	 * @param {Camera} camera - The camera the scene is rendered with.
	 * @param {Object} [options={}] - The options.
	 * @param {number} [options.resolutionScale=0.25] - The resolution of the ray origins relative to the drawing buffer.
	 * @param {number} [options.spacing=0.125] - The probe spacing next to the camera in world units.
	 */
	constructor( clipmap, depthNode, normalNode, camera, { resolutionScale = 0.25, spacing = 0.125 } = {} ) {

		/**
		 * The voxels the rays march through.
		 *
		 * @type {VoxelClipmap}
		 */
		this.clipmap = clipmap;

		/**
		 * A texture node that represents the scene's depth.
		 *
		 * @type {TextureNode}
		 */
		this.depthNode = depthNode;

		/**
		 * A texture node that represents the scene's view space normals.
		 *
		 * @type {TextureNode}
		 */
		this.normalNode = normalNode;

		/**
		 * The camera the scene is rendered with.
		 *
		 * @type {Camera}
		 */
		this.camera = camera;

		/**
		 * The cube texture that lights the scene from outside.
		 *
		 * @type {?CubeTexture}
		 */
		this.environment = null;

		/**
		 * The intensity of the environment.
		 *
		 * @type {UniformNode<float>}
		 * @default 1
		 */
		this.environmentIntensity = uniform( 1 );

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
		 * The number of frames of history that remain when the light changes, from 1 to 64. Low values
		 * follow the light faster but flicker while it moves, 64 keeps the whole history.
		 *
		 * @type {number}
		 * @default 8
		 */
		this.lightChangeHistory = 8;

		this._jitter = uniform( new Vector2() );

		this._material = new NodeMaterial();
		this._material.name = 'Split RC / Surface';
		this._material.blending = NoBlending;
		this._material.fragmentNode = this._createSurface();

		this._target = new RenderTarget( 1, 1, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false } );
		this._weights = new StorageBufferAttribute( createWeights(), 1 );
		const weights = storage( this._weights, 'float' ).toReadOnly();

		this._primary = new ProbeCascades( spacing, [ 8192, 2048, 1024, 256 ], 'Split RC', weights );
		this._secondary = new ProbeCascades( spacing * 8, [ 8192, 2048, 512, 128 ], 'Split RC Bounce', weights );
		this._gatherNode = null;
		this._traceNodes = null;
		this._nodes = null;
		this._progressiveNodes = null;
		this._version = 0;
		this._capacity = 0;
		this._width = uniform( 1, 'int' );
		this._environment = null;
		this._lightVersion = 0;
		this._frame = 0;
		this._reprojectHits = uniform( false, 'bool' );
		this._history = MAX_HISTORY;

	}

	/**
	 * Updates the probes. Call after updating the clipmap and before rendering the scene.
	 *
	 * @param {Renderer} renderer - The renderer.
	 */
	update( renderer ) {

		const isRelit = this._lightVersion !== this.clipmap.lightVersion;

		this._lightVersion = this.clipmap.lightVersion;

		// the probes forget most of the previous light

		this._history = isRelit ? Math.min( this._history, this.lightChangeHistory ) : Math.min( this._history + 0.25, MAX_HISTORY );

		renderer.getDrawingBufferSize( _size ).multiplyScalar( this.resolutionScale ).ceil();

		const count = _size.x * _size.y;

		// the points are only allocated again when their number exceeds the capacity

		if ( count > this._capacity ) {

			this._capacity = MathUtils.ceilPowerOfTwo( count );
			this._allocatePoints();

		}

		// the rays read the triangles of the clipmap and the environment

		if ( this._traceNodes === null || this._version !== this.clipmap.version || this._environment !== this.environment ) {

			this._version = this.clipmap.version;
			this._environment = this.environment;
			this._createTraceNodes();

		}

		const [ bounceTrace, lastBounceTrace, trace ] = this._traceNodes;

		this._target.setSize( _size.x, _size.y );
		this._width.value = _size.x;
		this._gatherNode.count = trace.count = count;
		this._primary.setPointCount( count );
		this._secondary.setPointCount( bounceTrace.count = lastBounceTrace.count = Math.ceil( count / 4 ) );

		this._renderPoints( renderer );

		this._frame ++;

		_center.setFromMatrixPosition( this.camera.matrixWorld );
		const distanceSq = _center.distanceToSquared( this._primary.center.value );
		this._reprojectHits.value = distanceSq > this._secondary.spacing.value ** 2;

		this._primary.update( _center, this._frame, this._history );
		this._secondary.update( _center, this._frame, this._history );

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
	 * Returns the radiance of the voxel at a position, for the `Radiance` mode of {@link VoxelClipmapHelper}.
	 *
	 * @param {Node<vec3>} position - The position in world space.
	 * @param {Node<float>} level - The level.
	 * @return {Node<vec3>} The radiance.
	 */
	getRadiance( position, level ) {

		const { clipmap } = this;
		const size = clipmap.getVoxelSize( level ).toConst();
		const { getSurface, getDirect } = clipmap.getVoxel( ivec3( floor( position.div( size ) ) ), int( level ) );
		const { normal, albedo } = getSurface();

		// the center of a voxel can lie behind its surface, where no probe lights it

		const irradiance = this.getIrradiance( position.add( normal.mul( size.mul( 0.5 ) ) ), normal );

		return getDirect().add( albedo.mul( irradiance.rgb ).div( Math.PI ) );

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
	 * Frees the GPU resources. The clipmap is not disposed.
	 */
	dispose() {

		this._disposeTraceNodes();

		if ( this._gatherNode !== null ) this._gatherNode.dispose();

		this._weights.dispose();
		this._primary.dispose();
		this._secondary.dispose();
		this._target.dispose();
		this._material.dispose();

	}

	_disposeTraceNodes() {

		if ( this._traceNodes === null ) return;

		for ( const node of this._traceNodes ) node.dispose();

		this._traceNodes = null;

	}

	// The position and normal of the surface at a pixel of the pre-pass, with zero in alpha for the background.

	_createSurface() {

		const { camera } = this;

		const projectionMatrixInverse = uniform( camera.projectionMatrixInverse );
		const worldMatrix = uniform( camera.matrixWorld );

		return Fn( () => {

			const uvNode = uv().add( this._jitter ).toConst();
			const depth = projectionDepth( this.depthNode.sample( uvNode ).r, reference( 'near', 'float', camera ), reference( 'far', 'float', camera ) ).toConst();

			const position = worldMatrix.mul( vec4( getViewPosition( uvNode, depth, projectionMatrixInverse ), 1 ) ).xyz;
			const normal = normalize( worldMatrix.mul( vec4( this.normalNode.sample( uvNode ).rgb, 0 ) ).xyz );

			return vec4( position, select( depth.greaterThanEqual( 1 ), 0, float( packSnorm4x8( vec4( normal, 0 ) ).bitAnd( uint( 0xffffff ) ) ).add( 1 ) ) );

		} )();

	}

	// Renders the surfaces at a low resolution. Every frame reads other pixels of the pre-pass.

	_renderPoints( renderer ) {

		const { width, height } = this._target;
		const jitter = this._frame % 1024;

		this._jitter.value.set( ( ( jitter * 0.7548776662 ) % 1 - 0.5 ) / width, ( ( jitter * 0.5698402909 ) % 1 - 0.5 ) / height );

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		_quadMesh.material = this._material;
		_quadMesh.name = 'Split RC / Surface';

		renderer.setRenderTarget( this._target );
		_quadMesh.render( renderer );

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	// Allocates the points of both cascades and the kernel that fills them.

	_allocatePoints() {

		const primary = this._primary, secondary = this._secondary;
		const width = this._width;

		this._disposeTraceNodes();

		if ( this._gatherNode !== null ) this._gatherNode.dispose();

		primary.allocatePoints( this._capacity );
		secondary.allocatePoints( Math.ceil( this._capacity / 4 ) );

		const surface = texture( this._target.texture );

		this._gatherNode = Fn( () => {

			const i = int( instanceIndex );
			const texel = surface.load( ivec2( i.mod( width ), i.div( width ) ) ).toConst();
			const point = uvec4( 0 ).toVar();

			If( texel.w.greaterThan( 0 ), () => {

				const normal = normalize( unpackSnorm4x8( uint( texel.w.sub( 1 ) ) ).xyz );

				point.assign( primary.packPoint( texel.xyz, normal, instanceIndex.add( primary.frame.mul( primary.pointCount ) ) ) );

			} );

			primary.points.element( instanceIndex ).assign( point );

			// Previous hits can leave their LOD grid when the camera moves more than one cell.

			If( this._reprojectHits.and( instanceIndex.lessThan( secondary.pointCount ) ), () => {

				const hit = secondary.readPoint( instanceIndex );

				If( hit.lod.greaterThanEqual( 0 ), () => {

					secondary.points.element( instanceIndex ).assign( secondary.packPoint( hit.position, hit.normal, instanceIndex.add( primary.frame.mul( primary.pointCount ) ) ) );

				} );

			} );

		} )().compute( 1 ).setName( 'Split RC / Gather' );

	}

	// Creates the kernels that trace the rays, and lists the kernels of a frame.

	_createTraceNodes() {

		this._disposeTraceNodes();

		const primary = this._primary, secondary = this._secondary;
		const gather = this._gatherNode;
		const readState = storage( secondary._stateAttribute, 'uint' ).toReadOnly();

		const shade = this._createShade();

		// every fourth hit is a point of the second cascades in the next frame

		const record = ( hit ) => {

			If( instanceIndex.mod( uint( 4 ) ).equal( primary.frame.mod( uint( 4 ) ) ), () => {

				secondary.points.element( instanceIndex.div( uint( 4 ) ) ).assign( secondary.packPoint( hit.position, hit.normal, instanceIndex.add( primary.frame.mul( primary.pointCount ) ) ) );

			} );

		};

		// the last bounce clears the points, the others trace from the same ones

		const bounceTrace = secondary.createTrace( shade, { record: () => {}, load: secondary._load }, false );
		const lastBounceTrace = secondary.createTrace( shade, { record: () => {}, load: secondary._load }, true );
		const trace = primary.createTrace( shade, { record, load: index => readState.element( index ) } );

		this._traceNodes = [ bounceTrace, lastBounceTrace, trace ];

		const bounce = [ ...secondary.prepareNodes, bounceTrace, ...secondary.mergeNodes ];
		const lastBounce = [ ...secondary.prepareNodes, lastBounceTrace, ...secondary.mergeNodes, ...primary.prepareNodes, trace, ...primary.mergeNodes ];

		this._progressiveNodes = [ gather, ...lastBounce ];
		this._nodes = [ gather ];

		for ( let i = 1; i < BOUNCES; i ++ ) this._nodes.push( ...bounce );

		this._nodes.push( ...lastBounce );

	}

	// Marches a ray through the clipmap. Empty voxels are skipped at the coarsest level that is empty.

	_createShade() {

		const { clipmap, _secondary: secondary } = this;

		return ( position, normal, direction, bounce ) => {

			const start = clipmap.getLevel( position ).min( clipmap.levelCount - 1 );
			const origin = position.add( normal.mul( clipmap.getVoxelSize( start ) ) ).toConst();
			const random = hash( instanceIndex.add( secondary.frame.mul( uint( 7919 ) ) ) ).toConst();

			const transmittance = float( 1 ).toVar();
			const distance = float( 1e10 ).toVar();
			const radiance = vec3( 0 ).toVar();

			clipmap.march( origin, direction, ( { voxel, size, distance: entry, opacity, getSurface, getDirect } ) => {

				transmittance.mulAssign( opacity.oneMinus() );

				// a partly covered voxel stops a part of the rays

				If( transmittance.lessThanEqual( random ), () => {

					distance.assign( entry.add( size.mul( 0.5 ) ) );

					const { normal: face, albedo, side } = getSurface();
					const isFront = dot( face, direction ).lessThan( 0 ).toConst();
					const hitNormal = select( isFront, face, face.negate() ).toConst();
					const hitPosition = voxel.add( 0.5 ).mul( size ).toConst();
					const indirect = secondary.sampleIrradiance( hitPosition, hitNormal, bounce.load ).toConst();

					radiance.assign( albedo.mul( indirect.rgb ).div( indirect.a.max( 1e-4 ) ) );

					If( isFront.or( side.equal( 2 ) ), () => {

						radiance.addAssign( getDirect() );

					} );

					bounce.record( { position: hitPosition, normal: hitNormal } );

					Break();

				} );

			} );

			If( distance.greaterThan( 1e9 ), () => {

				if ( this.environment !== null ) radiance.assign( cubeTexture( this.environment, direction ).level( 0 ).rgb.mul( this.environmentIntensity ) );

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

// Both sets of probes use the same normalized cosine weights. Adjacent texels are stored together.

function createWeights() {

	const weights = new Float32Array( TILE * TILE * DIRECTIONS[ 0 ] );

	for ( let i = 0; i < TILE * TILE; i ++ ) {

		// The normal of a texel of an octahedral tile. The border repeats the texels on the other side of the edge.

		const px = ( i % TILE - 0.5 ) / ( TILE - 2 ) * 2 - 1, py = ( Math.floor( i / TILE ) - 0.5 ) / ( TILE - 2 ) * 2 - 1;
		const inX = Math.abs( px ) <= 1, inY = Math.abs( py ) <= 1;

		// outside of the square the map is mirrored around the center of the edge

		const qx = inX ? px : Math.sign( px ) * 2 - px, qy = inY ? py : Math.sign( py ) * 2 - py;
		const ex = inY ? qx : - qx, ey = inX ? qy : - qy;

		const z = 1 - Math.abs( ex ) - Math.abs( ey );
		const fold = Math.max( - z, 0 );

		_normal.set( ex - Math.sign( ex ) * fold, ey - Math.sign( ey ) * fold, z ).normalize();

		let total = 0;

		for ( let direction = 0; direction < DIRECTIONS[ 0 ]; direction ++ ) {

			const phi = ( direction % ( 2 * THETA[ 0 ] ) + 0.5 ) / THETA[ 0 ] * Math.PI;
			const dz = ( Math.floor( direction / ( 2 * THETA[ 0 ] ) ) + 0.5 ) / THETA[ 0 ] * 2 - 1;
			const r = Math.sqrt( 1 - dz * dz );
			const weight = Math.max( Math.cos( phi ) * r * _normal.x + Math.sin( phi ) * r * _normal.y + dz * _normal.z, 0 );

			weights[ direction * TILE * TILE + i ] = weight;
			total += weight;

		}

		for ( let direction = 0; direction < DIRECTIONS[ 0 ]; direction ++ ) weights[ direction * TILE * TILE + i ] /= total;

	}

	return weights;

}

export { SplitRadianceCascades };
