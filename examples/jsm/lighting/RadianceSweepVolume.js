import { Fn, If, Loop, float, fract, instanceIndex, instancedArray, int, invocationLocalIndex, ivec3, mix, select, vec3, vec4, workgroupArray, workgroupBarrier, workgroupId } from 'three/tsl';

const AXES = [ 'x', 'y', 'z' ];

const SOLID = 64;
const PARTIAL = 128;

// Slope of the two transverse axes. Four quadrants per cube face give 24 directions.
const SLOPE = 0.40232116;

// Normalizes the cosine weighted sum of the 12 directions that reach a face.
const COSINE_WEIGHT = 1 / ( 4 + 8 * SLOPE );

// Each face is sampled at SAMPLES² points when light is injected.
const SAMPLES = 4;

/**
 * Diffuse global illumination computed by sweeping radiance through a voxel grid.
 *
 * Every direction is swept slice by slice. A cell interpolates the radiance that left the
 * previous slice, solid cells absorb it and emit the light reflected by their own faces.
 * The result is noise-free and, unless `progressive` is set, depends on the current frame only.
 *
 * Surfaces should be axis-aligned and lie on cell boundaries. Cells are unit cubes, the grid starts at the world origin. A slice is swept by a single
 * workgroup so it must not have more than 256 cells. Irradiance is stored divided by π.
 *
 * Reference: {@link https://jason.today/src-explainer}.
 *
 * @three_import import { RadianceSweepVolume } from 'three/addons/lighting/RadianceSweepVolume.js';
 */
class RadianceSweepVolume {

	/**
	 * Constructs a new radiance sweep volume.
	 *
	 * @param {number} width - The number of cells along the x-axis.
	 * @param {number} height - The number of cells along the y-axis.
	 * @param {number} depth - The number of cells along the z-axis.
	 * @param {number} [bounces=2] - The number of diffuse bounces.
	 */
	constructor( width, height, depth, bounces = 2 ) {

		/**
		 * The grid size in cells.
		 *
		 * @type {Array<number>}
		 */
		this.size = [ width, height, depth ];

		/**
		 * The number of cells.
		 *
		 * @type {number}
		 */
		this.cellCount = width * height * depth;

		/**
		 * The number of cell faces.
		 *
		 * @type {number}
		 */
		this.faceCount = this.cellCount * 6;

		/**
		 * The number of diffuse bounces.
		 *
		 * @type {number}
		 */
		this.bounces = bounces;

		/**
		 * Whether to sweep once per update and carry the bounces over from the previous update.
		 * Light then keeps bouncing, each bounce after the first arrives one update later. The last
		 * sweep holds the sum of all bounces and the light of the emissive faces, the others are zero.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.progressive = false;

		/**
		 * The albedo (rgb) and flags (a) of each cell.
		 *
		 * @type {StorageBufferNode}
		 */
		this.cells = instancedArray( new Float32Array( this.cellCount * 4 ), 'vec4' ).setName( 'SweepCells' );

		/**
		 * Returns the direct irradiance, divided by π, at a surface point.
		 *
		 * @type {?function({position: Node<vec3>, normal: Node<vec3>, face: Node<int>}): Node<vec3>}
		 */
		this.directNode = null;

		/**
		 * Returns the emitted radiance at a surface point.
		 *
		 * @type {?function({position: Node<vec3>, normal: Node<vec3>, face: Node<int>}): Node<vec3>}
		 */
		this.emissiveNode = null;

		this._direct = instancedArray( this.faceCount, 'vec4' ).setName( 'SweepDirect' );
		this._radiosity = instancedArray( this.faceCount, 'vec4' ).setName( 'SweepRadiosity' );
		this._radiance = instancedArray( this.cellCount * 24, 'vec4' ).setName( 'SweepRadiance' );
		this._irradiance = instancedArray( this.faceCount * ( bounces + 1 ), 'vec4' ).setName( 'SweepIrradiance' );

		this._solid = new Uint8Array( this.cellCount );
		this._computeNodes = null;
		this._progressiveNodes = null;

	}

	/**
	 * Defines the content of a cell.
	 *
	 * @param {number} x - The x index.
	 * @param {number} y - The y index.
	 * @param {number} z - The z index.
	 * @param {?Color} color - The albedo in linear working color space. `null` makes the cell empty.
	 * @param {boolean} [partial=false] - Whether surfaces cut through the cell.
	 */
	setCell( x, y, z, color, partial = false ) {

		const cell = this._getIndex( x, y, z );
		const array = this.cells.value.array;

		this._solid[ cell ] = color !== null ? 1 : 0;

		if ( color !== null ) color.toArray( array, cell * 4 );

		array[ cell * 4 + 3 ] = ( color !== null ? SOLID : 0 ) + ( partial ? PARTIAL : 0 );

	}

	/**
	 * Uploads the cells. Must be called after cells have been defined.
	 */
	updateCells() {

		// the lower six bits flag the faces light can reach

		const { size, cells, _solid: solid } = this;
		const array = cells.value.array;

		for ( let z = 0; z < size[ 2 ]; z ++ ) {

			for ( let y = 0; y < size[ 1 ]; y ++ ) {

				for ( let x = 0; x < size[ 0 ]; x ++ ) {

					const cell = this._getIndex( x, y, z );
					let open = 0;

					for ( let face = 0; face < 6; face ++ ) {

						const p = [ x, y, z ];
						const axis = face >> 1;
						p[ axis ] += face & 1 ? 1 : - 1;

						const inside = p[ axis ] >= 0 && p[ axis ] < size[ axis ];

						if ( solid[ cell ] === 0 || ( inside && solid[ this._getIndex( ...p ) ] === 0 ) ) open |= 1 << face;

					}

					array[ cell * 4 + 3 ] = ( array[ cell * 4 + 3 ] & ( SOLID | PARTIAL ) ) | open;

				}

			}

		}

		cells.value.needsUpdate = true;

	}

	/**
	 * Injects the direct light and sweeps it through the grid.
	 *
	 * @param {Renderer} renderer - The renderer.
	 */
	update( renderer ) {

		if ( this._computeNodes === null ) this._createComputeNodes();

		renderer.compute( this.progressive ? this._progressiveNodes : this._computeNodes );

	}

	/**
	 * Returns the irradiance, divided by π, that arrived with the given sweep.
	 *
	 * @param {Node<vec3>} position - The surface position in world space.
	 * @param {Node<vec3>} normal - The surface normal in world space.
	 * @param {number} sweep - `0` is the light of the emissive faces, `n` is the n-th bounce.
	 * @return {Node<vec3>} The irradiance divided by π.
	 */
	getIrradiance( position, normal, sweep ) {

		return this.sampleFaces( position, normal, face => this._irradiance.element( face.add( sweep * this.faceCount ) ) ).rgb;

	}

	/**
	 * Filters per-face data at a surface point.
	 *
	 * @param {Node<vec3>} position - The surface position in world space.
	 * @param {Node<vec3>} normal - The surface normal in world space.
	 * @param {function(Node<int>): Node<vec4>} load - Returns the data of a face.
	 * @return {Node<vec4>} The filtered data.
	 */
	sampleFaces( position, normal, load ) {

		return Fn( () => {

			const sum = vec4( 0 ).toVar();
			const total = float( 0 ).toVar();

			for ( let axis = 0; axis < 3; axis ++ ) {

				const [ n, u, v ] = getAxes( axis );
				const weight = normal[ n ].mul( normal[ n ] ).toConst();

				If( weight.greaterThan( 1e-4 ), () => {

					const positive = normal[ n ].greaterThan( 0 ).toConst();
					const layer = int( position[ n ].sub( select( positive, 0.5, - 0.5 ) ) ).toConst();
					const face = select( positive, int( axis * 2 + 1 ), int( axis * 2 ) ).toConst();

					const uv = position[ u ].sub( 0.5 ).toConst();
					const vv = position[ v ].sub( 0.5 ).toConst();

					for ( let i = 0; i < 4; i ++ ) {

						const coord = { [ n ]: layer, [ u ]: int( uv.floor() ).add( i & 1 ), [ v ]: int( vv.floor() ).add( i >> 1 ) };
						const cell = this.getCell( coord.x, coord.y, coord.z ).toConst();

						const wu = i & 1 ? fract( uv ) : fract( uv ).oneMinus();
						const wv = i >> 1 ? fract( vv ) : fract( vv ).oneMinus();

						// covered faces receive no light and must not darken their neighbors

						const w = weight.mul( wu, wv, select( this.isFaceOpen( cell, face ), 1, 0 ) ).toConst();

						sum.addAssign( load( cell.mul( 6 ).add( face ) ).mul( w ) );
						total.addAssign( w );

					}

				} );

			}

			return sum.div( total.max( 1e-5 ) );

		} )();

	}

	/**
	 * Returns the index of a cell. Coordinates are clamped to the grid.
	 *
	 * @param {Node<int>} x - The x index.
	 * @param {Node<int>} y - The y index.
	 * @param {Node<int>} z - The z index.
	 * @return {Node<int>} The cell index.
	 */
	getCell( x, y, z ) {

		const [ width, height, depth ] = this.size;

		return x.clamp( 0, width - 1 ).add( y.clamp( 0, height - 1 ).mul( width ), z.clamp( 0, depth - 1 ).mul( width * height ) );

	}

	/**
	 * Whether light can reach a face.
	 *
	 * @param {Node<int>} cell - The cell index.
	 * @param {Node<int>} face - The face index, two times the axis plus one for the positive side.
	 * @return {Node<bool>} The result.
	 */
	isFaceOpen( cell, face ) {

		return this._getFlags( cell ).shiftRight( face ).bitAnd( 1 ).equal( 1 );

	}

	/**
	 * Whether a cell is solid.
	 *
	 * @param {Node<int>} cell - The cell index.
	 * @return {Node<bool>} The result.
	 */
	isSolid( cell ) {

		return this._getFlags( cell ).bitAnd( SOLID ).notEqual( 0 );

	}

	/**
	 * Whether surfaces cut through a cell.
	 *
	 * @param {Node<int>} cell - The cell index.
	 * @return {Node<bool>} The result.
	 */
	isPartial( cell ) {

		return this._getFlags( cell ).bitAnd( PARTIAL ).notEqual( 0 );

	}

	/**
	 * Frees the GPU resources.
	 */
	dispose() {

		for ( const buffer of [ this.cells, this._direct, this._radiosity, this._radiance, this._irradiance ] ) buffer.dispose();

		if ( this._computeNodes !== null ) new Set( [ ...this._computeNodes, ...this._progressiveNodes ] ).forEach( node => node.dispose() );

	}

	_getIndex( x, y, z ) {

		return x + this.size[ 0 ] * ( y + this.size[ 1 ] * z );

	}

	_getFlags( cell ) {

		return int( this.cells.element( cell ).w );

	}

	_createComputeNodes() {

		const sweeps = [ 0, 1, 2 ].map( axis => this._createSweep( axis ) );
		const nodes = [ this._createInject() ];

		for ( let i = 0; i <= this.bounces; i ++ ) nodes.push( ...sweeps, this._createGather( i ) );

		this._computeNodes = nodes;
		this._progressiveNodes = [ this._createInject( true ), ...sweeps, this._createGather( this.bounces, true ) ];

	}

	// averages direct and emitted light over each face

	_createInject( progressive = false ) {

		const [ width, height ] = this.size;

		return Fn( () => {

			const index = int( instanceIndex ).toConst();
			const cell = index.div( 6 ).toConst();
			const face = index.mod( 6 ).toConst();

			const direct = vec3( 0 ).toVar();
			const emissive = vec3( 0 ).toVar();

			If( this.isSolid( cell ).and( this.isFaceOpen( cell, face ) ), () => {

				const axis = face.div( 2 ).toConst();
				const n = vec3( axis.equal( 0 ), axis.equal( 1 ), axis.equal( 2 ) ).toConst();
				const normal = n.mul( float( face.mod( 2 ) ).mul( 2 ).sub( 1 ) ).toConst();
				const center = vec3( ivec3( cell.mod( width ), cell.div( width ).mod( height ), cell.div( width * height ) ) ).add( 0.5 ).add( normal.mul( 0.5 ) ).toConst();

				Loop( SAMPLES * SAMPLES, ( { i } ) => {

					const u = float( i.mod( SAMPLES ) ).add( 0.5 ).div( SAMPLES ).sub( 0.5 );
					const v = float( i.div( SAMPLES ) ).add( 0.5 ).div( SAMPLES ).sub( 0.5 );
					const position = center.add( n.yzx.mul( u ) ).add( n.zxy.mul( v ) ).toConst();

					if ( this.directNode !== null ) direct.addAssign( this.directNode( { position, normal, face: index } ) );
					if ( this.emissiveNode !== null ) emissive.addAssign( this.emissiveNode( { position, normal, face: index } ) );

				} );

			} );

			this._direct.element( index ).assign( vec4( direct.div( SAMPLES * SAMPLES ), 0 ) );

			const radiosity = emissive.div( SAMPLES * SAMPLES ).toVar();

			if ( progressive ) {

				// reflect the current direct light and what the previous update gathered

				const incoming = this._direct.element( index ).rgb.add( this._irradiance.element( index.add( this.bounces * this.faceCount ) ).rgb );
				radiosity.addAssign( incoming.mul( this.cells.element( cell ).rgb ) );

			}

			this._radiosity.element( index ).assign( vec4( radiosity, 0 ) );

		} )().compute( this.faceCount ).setName( `Radiance Sweep / Inject${ progressive ? ' Progressive' : '' }` );

	}

	// one workgroup per direction, one invocation per cell of a slice

	_createSweep( axis ) {

		const [ n, u, v ] = getAxes( axis );

		const sizeU = this.size[ ( axis + 1 ) % 3 ];
		const sizeV = this.size[ ( axis + 2 ) % 3 ];
		const layers = this.size[ axis ];
		const lanes = sizeU * sizeV;

		const front = workgroupArray( 'vec4', lanes * 2 );

		return Fn( () => {

			const lane = int( invocationLocalIndex ).toConst();
			const direction = int( workgroupId.x ).toConst();

			const signU = direction.bitAnd( 1 ).toConst();
			const signV = direction.shiftRight( 1 ).bitAnd( 1 ).toConst();
			const signN = direction.shiftRight( 2 ).toConst();

			const pu = lane.mod( sizeU ).toConst();
			const pv = lane.div( sizeU ).toConst();

			// upwind neighbors

			const nu = pu.sub( signU.mul( 2 ).sub( 1 ) ).toConst();
			const nv = pv.sub( signV.mul( 2 ).sub( 1 ) ).toConst();
			const insideU = nu.greaterThanEqual( 0 ).and( nu.lessThan( sizeU ) ).toConst();
			const insideV = nv.greaterThanEqual( 0 ).and( nv.lessThan( sizeV ) ).toConst();

			Loop( layers, ( { i: layer } ) => {

				const read = layer.mod( 2 ).mul( lanes ).toConst();
				const write = layer.add( 1 ).mod( 2 ).mul( lanes ).toConst();

				const fetch = ( x, y, inside ) => select( inside, front.element( read.add( select( inside, y.mul( sizeU ).add( x ), 0 ) ) ), vec4( 0 ) );

				// the alpha weights out cells that neither transmit nor emit light, otherwise walls absorb energy

				const light = vec4( 0 ).toVar();

				If( layer.greaterThan( 0 ), () => {

					const a = fetch( pu, pv, true );
					const b = fetch( nu, pv, insideU );
					const c = fetch( pu, nv, insideV );
					const d = fetch( nu, nv, insideU.and( insideV ) );

					light.assign( mix( mix( a, b, SLOPE ), mix( c, d, SLOPE ), SLOPE ) );
					light.assign( select( light.a.greaterThan( 1e-4 ), light.div( light.a.max( 1e-4 ) ), vec4( 0 ) ) );

				} );

				const coord = { [ n ]: select( signN.equal( 1 ), layer, int( layers - 1 ).sub( layer ) ), [ u ]: pu, [ v ]: pv };
				const cell = this.getCell( coord.x, coord.y, coord.z ).toConst();

				this._radiance.element( direction.add( axis * 8 ).mul( this.cellCount ).add( cell ) ).assign( light );

				If( this.isSolid( cell ), () => {

					// prefer the face across the sweep, cells without one emit from their sides

					const emit = ( a, sign ) => {

						const face = sign.add( a % 3 * 2 ).toConst();
						return vec4( this._radiosity.element( cell.mul( 6 ).add( face ) ).rgb, 1 ).mul( select( this.isFaceOpen( cell, face ), 1, 0 ) );

					};

					const main = emit( axis, signN ).toConst();
					const sides = emit( axis + 1, signU ).add( emit( axis + 2, signV ) ).toConst();

					light.assign( select( main.a.greaterThan( 0 ), main, sides.div( sides.a.max( 1 ) ) ) );

				} );

				front.element( write.add( lane ) ).assign( light );

				workgroupBarrier();

			} );

		} )().compute( [ 8, 1, 1 ], [ lanes ] ).setName( `Radiance Sweep / ${ n.toUpperCase() }` );

	}

	// sums the directions that reach each face and reflects the light

	_createGather( sweep, progressive = false ) {

		return Fn( () => {

			const index = int( instanceIndex ).toConst();
			const cell = index.div( 6 ).toConst();
			const axis = index.mod( 6 ).div( 2 ).toConst();
			const positive = index.mod( 2 ).toConst();

			const sum = vec3( 0 ).toVar();

			If( this.isFaceOpen( cell, index.mod( 6 ) ), () => {

				Loop( 24, ( { i: direction } ) => {

					const major = direction.div( 8 ).toConst();
					const isMajor = axis.equal( major ).toConst();
					const bit = select( isMajor, int( 2 ), select( axis.equal( major.add( 1 ).mod( 3 ) ), int( 0 ), int( 1 ) ) );
					const sign = direction.shiftRight( bit ).bitAnd( 1 );

					If( sign.notEqual( positive ), () => {

						const weight = select( isMajor, COSINE_WEIGHT, SLOPE * COSINE_WEIGHT );
						sum.addAssign( this._radiance.element( direction.mul( this.cellCount ).add( cell ) ).rgb.mul( weight ) );

					} );

				} );

			} );

			this._irradiance.element( index.add( sweep * this.faceCount ) ).assign( vec4( sum, 0 ) );

			if ( progressive ) {

				for ( let i = 0; i < sweep; i ++ ) this._irradiance.element( index.add( i * this.faceCount ) ).assign( vec4( 0 ) );

			}

			if ( sweep < this.bounces ) {

				const incoming = sweep === 0 ? sum.add( this._direct.element( index ).rgb ) : sum;
				this._radiosity.element( index ).assign( vec4( incoming.mul( this.cells.element( cell ).rgb ), 0 ) );

			}

		} )().compute( this.faceCount ).setName( `Radiance Sweep / Gather ${ progressive ? 'Progressive' : sweep }` );

	}

}

function getAxes( axis ) {

	return [ AXES[ axis ], AXES[ ( axis + 1 ) % 3 ], AXES[ ( axis + 2 ) % 3 ] ];

}

export { RadianceSweepVolume };
