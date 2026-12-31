import { Fn, If, Loop, array, float, fract, instancedArray, int, invocationLocalIndex, ivec2, mix, select, uniformArray, vec2, vec3, vec4, workgroupArray, workgroupBarrier, workgroupId } from 'three/tsl';

// Texels per cell along each axis.
const SUBDIVISIONS = 4;
const TEXELS = SUBDIVISIONS * SUBDIVISIONS;

// Two Gauss nodes in each half of a panel axis give equal weights.
const NODES = [ - 0.788675135, - 0.211324865, 0.211324865, 0.788675135 ];

/**
 * Soft shadows of rectangular ceiling lights, computed by sweeping their coverage down
 * through a {@link RadianceSweepVolume}.
 *
 * The lights lie in the bottom plane of the topmost layer of cells and point down. A layer
 * must not have more than 256 cells.
 *
 * @three_import import { PanelLightSweep } from 'three/addons/lighting/PanelLightSweep.js';
 */
class PanelLightSweep {

	/**
	 * Constructs a new panel light sweep.
	 *
	 * @param {RadianceSweepVolume} volume - The volume to sweep.
	 * @param {Array<Vector4>} panels - The center (xy) and half size (zw) of each light in the xz-plane.
	 */
	constructor( volume, panels ) {

		/**
		 * The volume to sweep.
		 *
		 * @type {RadianceSweepVolume}
		 */
		this.volume = volume;

		/**
		 * The number of lights.
		 *
		 * @type {number}
		 */
		this.count = panels.length;

		/**
		 * The center (xy) and half size (zw) of each light in the xz-plane.
		 *
		 * @type {UniformArrayNode}
		 */
		this.panels = uniformArray( panels, 'vec4' );

		/**
		 * Returns how open a partial cell is at the given position.
		 *
		 * @type {function(Node<vec3>): Node<float>}
		 */
		this.coverageNode = () => float( 1 );

		/**
		 * Set to `true` when the lights or the volume have changed.
		 *
		 * @type {boolean}
		 */
		this.needsUpdate = true;

		const [ width, , depth ] = volume.size;

		this._mapWidth = width * SUBDIVISIONS;
		this._mapHeight = depth * SUBDIVISIONS;
		this._mapSize = this._mapWidth * this._mapHeight;

		// received and unoccluded irradiance

		this._faces = instancedArray( volume.faceCount * this.count, 'vec2' ).setName( 'PanelFaces' );
		this._floor = instancedArray( this._mapSize * this.count, 'float' ).setName( 'PanelFloor' );

		this._computeNode = null;

	}

	/**
	 * Sweeps the lights if they have changed.
	 *
	 * @param {Renderer} renderer - The renderer.
	 */
	update( renderer ) {

		if ( this.needsUpdate === false ) return;

		if ( this._computeNode === null ) this._computeNode = this._createCompute();

		renderer.compute( this._computeNode );

		this.needsUpdate = false;

	}

	/**
	 * Returns the irradiance a face receives from a light of unit radiance, divided by π.
	 *
	 * @param {Node<int>} face - The face index.
	 * @param {number} panel - The light index.
	 * @return {Node<float>} The irradiance divided by π.
	 */
	getFaceIrradiance( face, panel ) {

		return this._faces.element( face.add( panel * this.volume.faceCount ) ).x;

	}

	/**
	 * Returns the visibility of up to four lights at a surface point.
	 *
	 * @param {Node<vec3>} position - The surface position in world space.
	 * @param {Node<vec3>} normal - The surface normal in world space.
	 * @return {Node<vec4>} The visibility of each light.
	 */
	getVisibility( position, normal ) {

		return this.volume.sampleFaces( position, normal, face => {

			const visibility = [ 0, 1, 2, 3 ].map( panel => {

				if ( panel >= this.count ) return float( 0 );

				const light = this._faces.element( face.add( panel * this.volume.faceCount ) );
				return light.x.div( light.y.max( 1e-8 ) );

			} );

			return vec4( ...visibility );

		} );

	}

	/**
	 * Returns the irradiance the floor receives from a light of unit radiance, divided by π.
	 *
	 * @param {Node<vec2>} position - The position in the xz-plane.
	 * @param {number} panel - The light index.
	 * @return {Node<float>} The irradiance divided by π.
	 */
	getFloorIrradiance( position, panel ) {

		// stay inside the walls, which occupy the outermost cells

		const max = vec2( this._mapWidth, this._mapHeight ).sub( SUBDIVISIONS + 1 );
		const texel = position.mul( SUBDIVISIONS ).sub( 0.5 ).clamp( vec2( SUBDIVISIONS ), max ).toConst();
		const base = ivec2( texel ).toConst();
		const f = fract( texel ).toConst();

		const load = ( x, y ) => {

			const p = base.add( ivec2( x, y ) ).min( ivec2( max ) );
			return this._floor.element( p.y.mul( this._mapWidth ).add( p.x ).add( panel * this._mapSize ) );

		};

		return mix( mix( load( 0, 0 ), load( 1, 0 ), f.x ), mix( load( 0, 1 ), load( 1, 1 ), f.x ), f.y );

	}

	/**
	 * Frees the GPU resources.
	 */
	dispose() {

		this._faces.dispose();
		this._floor.dispose();

		if ( this._computeNode !== null ) this._computeNode.dispose();

	}

	// one workgroup per light, one invocation per column of cells

	_createCompute() {

		const { volume, _mapWidth: mapWidth, _mapHeight: mapHeight } = this;
		const [ width, height, depth ] = volume.size;

		const roof = height - 1;

		// the last layer is swept in smaller steps to sharpen contact shadows on the floor

		const coarseSteps = roof - 2;
		const steps = coarseSteps + SUBDIVISIONS;

		const front = workgroupArray( 'float', this._mapSize );

		// interpolates along covered intervals to keep shadow edges sharp

		const remap = ( a, b, t ) => a.add( b ).sub( select( a.greaterThan( b ), t, t.oneMinus() ) ).clamp( a.min( b ), a.max( b ) );

		const sampleFront = position => {

			const texel = position.mul( SUBDIVISIONS ).sub( 0.5 ).clamp( vec2( 0 ), vec2( mapWidth - 1, mapHeight - 1 ) ).toConst();
			const base = ivec2( texel ).min( ivec2( mapWidth - 2, mapHeight - 2 ) ).toConst();
			const t = texel.sub( vec2( base ) ).toConst();
			const index = base.y.mul( mapWidth ).add( base.x ).toConst();

			const a = front.element( index ).toConst();
			const b = front.element( index.add( 1 ) ).toConst();
			const c = front.element( index.add( mapWidth ) ).toConst();
			const d = front.element( index.add( mapWidth + 1 ) ).toConst();

			const alongX = mix( remap( a, b, t.x ), remap( c, d, t.x ), t.y );
			const alongZ = mix( remap( a, c, t.y ), remap( b, d, t.y ), t.x );

			return alongX.add( alongZ ).mul( 0.5 );

		};

		return Fn( () => {

			const lane = int( invocationLocalIndex ).toConst();
			const panel = int( workgroupId.x ).toConst();
			const column = ivec2( lane.mod( width ), lane.div( width ) ).toConst();

			const rect = this.panels.element( panel ).toConst();
			const area = rect.z.mul( rect.w ).mul( 4 / ( Math.PI * NODES.length * NODES.length ) ).toConst();
			const nodes = array( NODES.map( node => float( node ) ) ).toConst();

			const faceOffset = panel.mul( volume.faceCount ).toConst();
			const floorSum = array( 'float', TEXELS ).toVar();
			const nextFront = array( 'float', TEXELS ).toVar();

			const receive = ( cell, face, light ) => {

				this._faces.element( faceOffset.add( cell.mul( 6 ) ).add( face ) ).addAssign( light );

			};

			const getTexel = i => ivec2( i.mod( SUBDIVISIONS ), i.div( SUBDIVISIONS ) );

			Loop( height * 6, ( { i } ) => {

				const cell = volume.getCell( column.x, i.div( 6 ), column.y );
				this._faces.element( faceOffset.add( cell.mul( 6 ) ).add( i.mod( 6 ) ) ).assign( vec2( 0 ) );

			} );

			Loop( TEXELS, ( { i } ) => {

				floorSum.element( i ).assign( 0 );

			} );

			Loop( { start: int( 0 ), end: int( NODES.length * NODES.length ), type: 'int', name: 'node' }, ( { node } ) => {

				const offset = vec2( nodes.element( node.mod( NODES.length ) ), nodes.element( node.div( NODES.length ) ) );
				const light = rect.xy.add( offset.mul( rect.zw ) ).toConst();

				Loop( { start: int( 1 ), end: int( steps ), type: 'int', condition: '<=', name: 'step' }, ( { step } ) => {

					const layer = step.min( roof - 1 ).toConst();
					const cell = volume.getCell( column.x, int( roof ).sub( layer ), column.y ).toConst();
					const below = volume.getCell( column.x, int( roof - 1 ).sub( layer ), column.y ).toConst();
					const solid = volume.isSolid( cell ).toConst();
					const partial = volume.isPartial( cell ).toConst();

					const isFine = step.greaterThan( coarseSteps ).toConst();
					const rise = select( isFine, 1 / SUBDIVISIONS, 1 ).toConst();
					const fall = float( step.min( coarseSteps ) ).add( float( step.sub( coarseSteps ).max( 0 ) ).mul( rise ) ).toConst();

					// vertical faces

					If( step.lessThan( roof ), () => {

						const h = float( layer ).sub( 0.5 ).toConst();

						for ( const axis of [ 0, 2 ] ) {

							const c = axis === 0 ? 'x' : 'y';
							const cellCenter = vec2( column ).add( 0.5 ).toConst();
							const positive = light[ c ].greaterThan( cellCenter[ c ] ).toConst();
							const sign = select( positive, 1, - 1 );
							const normal = ( axis === 0 ? vec2( sign, 0 ) : vec2( 0, sign ) ).toConst();
							const center = cellCenter.add( normal.mul( 0.5 ) ).toConst();
							const delta = light.sub( center ).toConst();
							const cosine = delta.dot( normal ).toConst();

							If( cosine.greaterThan( 0 ), () => {

								const coverage = float( 1 ).toVar();

								If( layer.greaterThan( 1 ), () => {

									const upwind = delta.mul( float( 0.5 ).div( h ) ).toConst();
									const gap = float( 0.5 / SUBDIVISIONS ).sub( normal.dot( upwind ) ).max( 0 );
									coverage.assign( sampleFront( center.add( upwind ).add( normal.mul( gap ) ) ) );

								} );

								const distance2 = delta.dot( delta ).add( h.mul( h ) ).toConst();
								const power = area.mul( h, cosine ).div( distance2.mul( distance2 ) ).toConst();

								receive( cell, select( positive, int( axis * 2 + 1 ), int( axis * 2 ) ), vec2( power.mul( coverage ), power ) );

							} );

						}

					} );

					// coverage of the plane below the cell

					const sum = vec2( 0 ).toVar();

					Loop( TEXELS, ( { i } ) => {

						const position = vec2( column ).add( vec2( getTexel( i ) ).add( 0.5 ).div( SUBDIVISIONS ) ).toConst();
						const delta = light.sub( position ).toConst();
						const visible = select( solid.and( partial.not() ), float( 0 ), float( 1 ) ).toVar();

						If( layer.greaterThan( 1 ).and( visible.greaterThan( 0 ) ), () => {

							visible.assign( sampleFront( position.add( delta.mul( rise.div( fall ) ) ) ) );

						} );

						If( partial, () => {

							const y = float( roof ).sub( fall ).toConst();
							const middle = position.add( delta.mul( rise.mul( 0.5 ).div( fall ) ) ).toConst();

							visible.mulAssign( this.coverageNode( vec3( middle.x, y.add( rise.mul( 0.5 ) ), middle.y ) ) );
							visible.mulAssign( this.coverageNode( vec3( position.x, y, position.y ) ) );

						} );

						const distance2 = delta.dot( delta ).add( fall.mul( fall ) ).toConst();
						const power = area.mul( fall, fall ).div( distance2.mul( distance2 ) ).toConst();

						nextFront.element( i ).assign( visible );
						sum.addAssign( vec2( visible.mul( power ), power ) );

						If( step.equal( steps ), () => {

							floorSum.element( i ).addAssign( visible.mul( power ) );

						} );

					} );

					If( isFine.not().or( step.equal( steps ) ), () => {

						receive( below, int( 3 ), sum.div( TEXELS ) );

					} );

					workgroupBarrier();

					Loop( TEXELS, ( { i } ) => {

						const texel = column.mul( SUBDIVISIONS ).add( getTexel( i ) );
						front.element( texel.y.mul( mapWidth ).add( texel.x ) ).assign( nextFront.element( i ) );

					} );

					workgroupBarrier();

				} );

			} );

			Loop( TEXELS, ( { i } ) => {

				const texel = column.mul( SUBDIVISIONS ).add( getTexel( i ) );
				this._floor.element( panel.mul( this._mapSize ).add( texel.y.mul( mapWidth ) ).add( texel.x ) ).assign( floorSum.element( i ) );

			} );

		} )().compute( [ this.count, 1, 1 ], [ width * depth ] ).setName( 'Panel Light Sweep' );

	}

}

export { PanelLightSweep };
