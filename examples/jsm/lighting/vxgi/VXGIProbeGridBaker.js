import { Box3, HalfFloatType, Storage3DTexture, StorageBufferAttribute, Vector3 } from 'three/webgpu';
import { Fn, If, Loop, PI, cos, float, int, instanceIndex, ivec3, sin, storage, textureStore, uniform, vec3, vec4 } from 'three/tsl';

import { ATLAS_PADDING } from '../../tsl/lighting/LightProbeGridNode.js';
import { createConeTracer } from './VXGIConeTracer.js';

const SH_SLOTS = 7;
const GOLDEN_ANGLE = Math.PI * ( 3 - Math.sqrt( 5 ) );

/**
 * Bakes diffuse lighting from a lit VXGI volume into a standard L2 SH light probe grid.
 * The bake runs entirely on the GPU and leaves the volume available for live cone tracing.
 *
 * @three_import import { VXGIProbeGridBaker } from 'three/addons/lighting/vxgi/VXGIProbeGridBaker.js';
 */
class VXGIProbeGridBaker {

	/**
	 * Constructs a baker for the given volume and probe grid.
	 *
	 * @param {VXGIVolume} volume - The voxel volume to trace.
	 * @param {LightProbeGrid} grid - The destination probe grid, with a fixed resolution.
	 */
	constructor( volume, grid ) {

		this.grid = grid;
		this._volume = volume;

		/**
		 * Aperture of the projection cones, in degrees.
		 *
		 * @type {UniformNode<float>}
		 */
		this.coneAngle = uniform( 12 );

		const { x: nx, y: ny, z: nz } = grid.resolution;
		const depth = SH_SLOTS * ( nz + 2 * ATLAS_PADDING );
		this._min = uniform( new Vector3() );
		this._size = uniform( new Vector3() );
		this._coefficients = new StorageBufferAttribute( nx * ny * nz * SH_SLOTS, 4 );
		this._atlas = new Storage3DTexture( nx, ny, depth );
		this._atlas.name = 'VXGI.ProbeAtlas';
		this._atlas.type = HalfFloatType;
		this._region = new Box3( new Vector3(), new Vector3( nx, ny, depth ) );
		this._project = null;
		this._directional = null;
		this._environment = null;
		this._pack = this._createPackKernel();

	}

	/**
	 * Projects the current voxel radiance into the probe grid. Inject direct light and
	 * compute any desired indirect bounces before calling this method.
	 *
	 * @param {WebGPURenderer} renderer - The initialized WebGPU renderer.
	 */
	bake( renderer ) {

		const grid = this.grid;
		grid.updateBoundingBox();
		grid._ensureTextures();
		this._min.value.copy( grid.boundingBox.min );
		grid.boundingBox.getSize( this._size.value );

		const directional = this._volume.directionalRadiance;

		if ( this._directional !== directional || this._environment !== this._volume.environment ) {

			this._project?.dispose();
			this._project = this._createProjectKernel();
			this._directional = directional;
			this._environment = this._volume.environment;

		}

		renderer.compute( this._project );
		renderer.compute( this._pack );
		renderer.initRenderTarget( grid._renderTarget );
		renderer.copyTextureToTexture( this._atlas, grid.texture, this._region );

	}

	/**
	 * Frees the bake resources. The volume and the populated grid can still be used.
	 */
	dispose() {

		this._project?.dispose();
		this._pack.dispose();
		this._coefficients.dispose();
		this._atlas.dispose();

	}

	_createProjectKernel() {

		const { x: nx, y: ny, z: nz } = this.grid.resolution;
		const count = nx * ny * nz;
		const volume = this._volume;
		const coefficients = storage( this._coefficients, 'vec4' );
		const tanHalfAngle = this.coneAngle.mul( 0.5 ).radians().tan();
		const samples = 96;

		// Create the tracer at shader build time so changing the volume's mip layout
		// can rebuild the projection kernel with the matching radiance bindings.
		return Fn( () => {

			const trace = createConeTracer( volume, {
				radianceNode: volume.radianceNode,
				directionalNode: volume.directionalRadiance ? volume.directionalNode : null
			} );

			If( instanceIndex.lessThan( count ), () => {

				const index = instanceIndex;
				const cell = vec3( index.mod( nx ), index.div( nx ).mod( ny ), index.div( nx * ny ) );
				const origin = this._min.add( cell.add( 0.5 ).div( vec3( nx, ny, nz ) ).mul( this._size ) ).toConst();
				const uvw = origin.sub( volume.boundsMinNode ).div( volume.volumeSizeNode ).toConst();
				const inside = uvw.greaterThanEqual( 0 ).all().and( uvw.lessThan( 1 ).all() );
				const valid = float( 1 ).toVar();

				If( inside, () => {

					const voxel = ivec3( origin.sub( volume.boundsMinNode ).div( volume.voxelSizeNode ) );
					valid.assign( volume.opacityNode.load( voxel ).level( 0 ).w.lessThan( 0.5 ).select( 1, 0 ) );

				} );

				const sh = Array.from( { length: 9 }, () => vec3( 0 ).toVar() );

				If( valid.greaterThan( 0 ), () => {

					Loop( samples, ( { i } ) => {

						const dy = float( i ).add( 0.5 ).mul( 2 / samples ).oneMinus().toConst();
						const radius = dy.mul( dy ).oneMinus().sqrt().toConst();
						const phi = float( i ).mul( GOLDEN_ANGLE ).toConst();
						const dx = radius.mul( cos( phi ) ).toConst();
						const dz = radius.mul( sin( phi ) ).toConst();
						const direction = vec3( dx, dy, dz ).toConst();
						const { color } = trace( origin, direction, tanHalfAngle, volume.traceDistanceNode );
						const weighted = color.mul( PI.mul( 4 / samples ) ).toConst();
						const basis = [
							0.282095,
							dy.mul( 0.488603 ),
							dz.mul( 0.488603 ),
							dx.mul( 0.488603 ),
							dx.mul( dy ).mul( 1.092548 ),
							dy.mul( dz ).mul( 1.092548 ),
							dz.mul( dz ).mul( 3 ).sub( 1 ).mul( 0.315392 ),
							dx.mul( dz ).mul( 1.092548 ),
							dx.mul( dx ).sub( dy.mul( dy ) ).mul( 0.546274 )
						];

						for ( let j = 0; j < 9; j ++ ) sh[ j ].addAssign( weighted.mul( basis[ j ] ) );

					} );

				} );

				const packed = [
					vec4( sh[ 0 ], sh[ 1 ].x ),
					vec4( sh[ 1 ].yz, sh[ 2 ].xy ),
					vec4( sh[ 2 ].z, sh[ 3 ] ),
					vec4( sh[ 4 ], sh[ 5 ].x ),
					vec4( sh[ 5 ].yz, sh[ 6 ].xy ),
					vec4( sh[ 6 ].z, sh[ 7 ] ),
					vec4( sh[ 8 ], valid )
				];

				for ( let slot = 0; slot < SH_SLOTS; slot ++ ) {

					coefficients.element( index.mul( SH_SLOTS ).add( slot ) ).assign( packed[ slot ] );

				}

			} );

		} )().compute( count ).setName( 'VXGI / Project Probe SH' );

	}

	_createPackKernel() {

		const { x: nx, y: ny, z: nz } = this.grid.resolution;
		const padded = nz + 2 * ATLAS_PADDING;
		const count = nx * ny * padded * SH_SLOTS;
		const coefficients = storage( this._coefficients, 'vec4' ).toReadOnly();

		return Fn( () => {

			If( instanceIndex.lessThan( count ), () => {

				const x = int( instanceIndex.mod( nx ) ).toConst();
				const y = int( instanceIndex.div( nx ).mod( ny ) ).toConst();
				const z = int( instanceIndex.div( nx * ny ) ).toConst();
				const slot = z.div( padded ).toConst();
				const coords = ivec3( x, y, z.mod( padded ).sub( ATLAS_PADDING ).clamp( 0, nz - 1 ) ).toConst();
				const probeOffset = ( p ) => p.x.add( p.y.mul( nx ) ).add( p.z.mul( nx * ny ) ).mul( SH_SLOTS );
				const offset = probeOffset( coords ).toConst();
				const packed = coefficients.element( offset.add( slot ) ).toVar();

				// Replace probes inside geometry with nearby valid samples before interpolation.
				If( coefficients.element( offset.add( SH_SLOTS - 1 ) ).w.lessThan( 0.5 ), () => {

					const total = float( 0 ).toVar();

					Loop( 3, 3, 3, ( { i, j, k } ) => {

						const neighbor = coords.add( ivec3( i, j, k ).sub( 1 ) ).toConst();

						If( neighbor.greaterThanEqual( 0 ).all().and( neighbor.lessThan( ivec3( nx, ny, nz ) ).all() ), () => {

							const adjacent = probeOffset( neighbor ).toConst();
							const valid = coefficients.element( adjacent.add( SH_SLOTS - 1 ) ).w.toConst();
							packed.addAssign( coefficients.element( adjacent.add( slot ) ).mul( valid ) );
							total.addAssign( valid );

						} );

					} );

					packed.divAssign( total.max( 1 ) );

				} );

				textureStore( this._atlas, ivec3( x, y, z ), packed );

			} );

		} )().compute( count ).setName( 'VXGI / Pack Probe Atlas' );

	}

}

export { VXGIProbeGridBaker };
