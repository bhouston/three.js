import { HalfFloatType } from 'three/webgpu';
import { Fn, If, Loop, cubeTexture, dot, float, instanceIndex, instancedArray, int, invocationLocalIndex, ivec3, max, mix, normalize, packHalf2x16, packSnorm4x8, select, storage, storageBarrier, texture3D, uint, uniformArray, unpackHalf2x16, unpackSnorm4x8, uvec2, uvec3, uvec4, vec2, vec3, vec4, workgroupBarrier, workgroupId, bitOr } from 'three/tsl';

import { VXGIVolume } from './vxgi/VXGIVolume.js';
import { clipmapLevel, clipmapUVW } from './vxgi/VXGIConeTracer.js';

const AXES = [ 'x', 'y', 'z' ];

const DIRECTIONS = 24;
const MAX_INVOCATIONS = 256;

// Slope of the two transverse axes. Four quadrants per cube face give 24 directions.
const SLOPE = 0.40232116;

// Normalizes the cosine weighted sum of the 12 directions that reach a face.
const COSINE_WEIGHT = 1 / ( 4 + 8 * SLOPE );

// The sky is averaged over SKY_SAMPLES² points per direction.
const SKY_SAMPLES = 8;

// The number of sweeps per update unless `progressive` is set. Each one adds a bounce.
const SWEEPS = 3;

/**
 * Diffuse global illumination computed by sweeping radiance through the clipmap of a {@link VXGIVolume}.
 *
 * Each direction is swept slice by slice, from the coarsest level to the finest. The sky enters the
 * coarsest level, every other level takes the light that enters it from the next coarser one. Memory and
 * cost depend on the number of levels only, and each level doubles the covered distance.
 *
 * By default the light of the previous update is reflected again, so every update adds a bounce. The result has no noise.
 *
 * Note: This class can only be used with `WebGPURenderer` and a WebGPU backend.
 *
 * References:
 * - {@link https://jason.today/src-explainer}: McGhee, Radiance Sweeping.
 * - {@link https://arxiv.org/abs/2607.20384}: Freeman et al., Split Radiance Cascades, 2026. Levels of detail
 *   that double with the distance to the camera and blend where they overlap.
 *
 * @three_import import { RadianceSweepClipmap } from 'three/addons/lighting/RadianceSweepClipmap.js';
 */
class RadianceSweepClipmap {

	/**
	 * Constructs a new radiance sweep clipmap.
	 *
	 * @param {number} [resolution=32] - The number of voxels along each axis of a level. Must be a multiple of 16. Five levels of 48³ voxels take 106 MB, the default storage buffer limit is 128 MB.
	 */
	constructor( resolution = 32 ) {

		/**
		 * The voxel volume. Use it to configure the voxel size, levels and dynamic objects.
		 *
		 * @type {VXGIVolume}
		 */
		this.volume = new VXGIVolume( resolution );
		this.volume.levelCount = 5;
		this.volume.bounces = 0;

		/**
		 * The cube texture that lights the scene from outside the clipmap.
		 *
		 * @type {?CubeTexture}
		 */
		this.environment = null;

		/**
		 * Whether to sweep once per update and carry the bounces over from the previous update.
		 * Otherwise every update sweeps three times and depends on the current frame only.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.progressive = true;

		this._irradianceNode = texture3D( this.volume.opacityTexture );
		this._opacityTexture = null;
		this._buffers = [];
		this._computeNodes = null;
		this._progressiveNodes = null;

	}

	/**
	 * Updates the voxels and sweeps the light.
	 *
	 * @param {Renderer} renderer - The renderer.
	 * @param {Scene} scene - The scene.
	 * @param {Camera} camera - The camera the clipmap follows.
	 */
	update( renderer, scene, camera ) {

		const lightKey = this.volume._lightKey;

		this.volume.update( renderer, scene, camera );

		// the shadow maps follow a moved light when the scene is rendered, so its voxels are lit again in the next frame

		if ( lightKey !== this.volume._lightKey ) this.volume.lightingNeedsUpdate = true;

		// the volume replaces its textures when its layout changes

		if ( this._opacityTexture !== this.volume.opacityTexture ) {

			this._disposeResources();
			this._opacityTexture = this.volume.opacityTexture;
			this._createComputeNodes();

		}

		renderer.compute( this.progressive ? this._progressiveNodes : this._computeNodes );

	}

	/**
	 * Returns the irradiance at a surface point.
	 *
	 * @param {Node<vec3>} position - The surface position in world space.
	 * @param {Node<vec3>} normal - The surface normal in world space.
	 * @return {Node<vec4>} The irradiance in rgb, scaled by the coverage of the clipmap in alpha.
	 */
	getIrradiance( position, normal ) {

		const { volume } = this;

		return Fn( () => {

			const { lod } = clipmapLevel( volume, position );
			const last = volume.levelCountNode.sub( 1 ).toConst();
			const fine = lod.floor().min( last ).toConst();
			const coarse = fine.add( 1 ).min( last ).toConst();
			const weights = normal.mul( normal ).toConst();

			// the alpha holds how much of the light is known, voxels inside of walls know none

			const sampleLevel = level => {

				const offset = normal.mul( volume.voxelSizeNode ).mul( level.exp2() ).mul( 0.5 );
				const uvw = clipmapUVW( volume, position.add( offset ), level ).toConst();

				let sum = vec4( 0 );

				for ( let axis = 0; axis < 3; axis ++ ) {

					const lobe = select( normal[ AXES[ axis ] ].greaterThan( 0 ), axis * 2 + 1, axis * 2 );
					const tap = this._irradianceNode.sample( vec3( uvw.xy, uvw.z.add( lobe ).div( 6 ) ) ).level( 0 );

					sum = sum.add( tap.mul( weights[ AXES[ axis ] ] ) );

				}

				return sum;

			};

			const light = mix( sampleLevel( fine ), sampleLevel( coarse ), lod.fract() ).toConst();
			const coverage = volume.levelCountNode.sub( lod ).saturate();

			return vec4( light.rgb.div( light.a.max( 1e-4 ) ).mul( Math.PI ), 1 ).mul( coverage );

		} )();

	}

	/**
	 * Frees the GPU resources.
	 */
	dispose() {

		this._disposeResources();
		this.volume.dispose();

	}

	_disposeResources() {

		for ( const buffer of this._buffers ) buffer.dispose();

		if ( this._computeNodes !== null ) {

			new Set( [ ...this._computeNodes, ...this._progressiveNodes ] ).forEach( node => node.dispose() );

			this._irradianceNode.value.dispose();
			this._computeNodes = null;
			this._progressiveNodes = null;

		}

	}

	_createComputeNodes() {

		const { volume } = this;
		const { resolution, levelCount } = volume;

		const voxelCount = levelCount * resolution ** 3;

		const irradiance = volume._createTexture( 'RadianceSweep.Irradiance', HalfFloatType, resolution, 6 * levelCount * ( resolution + 2 ) );
		this._irradianceNode.value = irradiance;

		// surfaces: radiosity of the front and the back, normal and opacity

		const surfaces = instancedArray( voxelCount, 'uvec4' ).setName( 'SweepSurfaces' );
		const radiance = instancedArray( voxelCount * DIRECTIONS, 'uvec2' ).setName( 'SweepRadiance' );
		const sky = instancedArray( DIRECTIONS, 'vec4' ).setName( 'SweepSky' );

		this._buffers = [ surfaces, radiance, sky ];

		const skyNode = this._createSky( sky );
		const bounce = [
			this._createSurfaces( surfaces, voxelCount ),
			...[ 0, 1, 2 ].map( axis => this._createSweep( axis, surfaces, radiance, sky, voxelCount ) ),
			this._createGather( radiance, irradiance, voxelCount )
		];

		this._progressiveNodes = [ skyNode, ...bounce ];

		// the first sweep ignores the light of the previous update

		this._computeNodes = [ skyNode, this._createSurfaces( surfaces, voxelCount, false ), ...bounce.slice( 1 ) ];

		for ( let i = 1; i < SWEEPS; i ++ ) this._computeNodes.push( ...bounce );

	}

	// averages the sky each direction comes from

	_createSky( sky ) {

		return Fn( () => {

			const color = vec4( 0 ).toVar();

			if ( this.environment !== null ) {

				const { signs, major } = getDirection( int( instanceIndex ) );

				Loop( SKY_SAMPLES * SKY_SAMPLES, ( { i } ) => {

					const u = float( i.mod( SKY_SAMPLES ) ).add( 0.5 ).div( SKY_SAMPLES );
					const v = float( i.div( SKY_SAMPLES ) ).add( 0.5 ).div( SKY_SAMPLES );
					const slopes = select( major.equal( 0 ), vec3( 1, u, v ), select( major.equal( 1 ), vec3( v, 1, u ), vec3( u, v, 1 ) ) ).toConst();
					const weight = dot( slopes, slopes ).pow( - 1.5 );

					color.addAssign( vec4( cubeTexture( this.environment, normalize( slopes.mul( signs ).negate() ) ).level( 0 ).rgb, 1 ).mul( weight ) );

				} );

			}

			sky.element( instanceIndex ).assign( vec4( color.rgb.div( color.a.max( 1e-4 ) ).mul( this.volume.environmentIntensity ), 1 ) );

		} )().compute( DIRECTIONS, [ DIRECTIONS ] ).setName( 'Radiance Sweep / Sky' );

	}

	// lights the voxels with the direct light and the irradiance of the previous sweep

	_createSurfaces( surfaces, voxelCount, reflectIndirect = true ) {

		const { volume } = this;

		const occupancy = storage( volume._occupancyAttribute, 'uint' ).toReadOnly();
		const triangleIds = storage( volume._triangleIdAttribute, 'uint' ).toReadOnly();
		const direct = texture3D( volume._directTexture );

		return Fn( () => {

			const { texel, level, coords, index } = this._getVoxel();
			const bits = volume._merge( occupancy, index, bitOr );
			const result = uvec4( 0 ).toVar();

			If( bits.notEqual( uint( 0 ) ), () => {

				const { normal, albedo, side } = volume._surface( volume._merge( triangleIds, index, max ) );
				const opacity = volume.opacityNode.load( coords ).level( 0 );
				const incoming = direct.load( coords ).level( 0 ).toConst();
				// the voxel of a surface is partly in the dark, its front reflects the light one voxel ahead

				const step = ivec3( normal.div( max( normal.x.abs(), normal.y.abs(), normal.z.abs() ) ).round() );
				const ahead = volume._address( texel.add( step ), level ).coords;

				// a voxel can hold both faces of a thin wall

				const front = vec4( 0 ).toVar();
				const back = vec4( 0 ).toVar();

				// a voxel that just entered reflects the light of the one it replaced for one update, clear the slabs if it shows

				for ( let axis = 0; axis < ( reflectIndirect ? 3 : 0 ); axis ++ ) {

					const n = normal[ AXES[ axis ] ];
					const side = select( n.greaterThan( 0 ), int( 1 ), int( 0 ) ).toConst();
					const load = ( coords, side ) => this._irradianceNode.load( this._getLobe( coords, side.add( axis * 2 ) ) ).level( 0 ).mul( n.mul( n ) );

					front.addAssign( load( ahead, side ) );
					back.addAssign( load( coords, side.oneMinus() ) );

				}

				const emitted = incoming.rgb.div( incoming.a.max( 1e-4 ) ).toConst();
				const reflect = light => albedo.mul( light.rgb.div( light.a.max( 1e-4 ) ) );

				const frontLight = emitted.add( reflect( front ) ).toConst();
				const backLight = reflect( back ).add( select( side.equal( 2 ), emitted, vec3( 0 ) ) ).toConst();

				result.assign( uvec4(
					packHalf2x16( frontLight.xy ),
					packHalf2x16( vec2( frontLight.z, backLight.x ) ),
					packHalf2x16( backLight.yz ),
					packSnorm4x8( vec4( normal, max( opacity.x, opacity.y, opacity.z ) ) )
				) );

			} );

			surfaces.element( index ).assign( result );

		} )().compute( voxelCount ).setName( `Radiance Sweep / Surfaces${ reflectIndirect ? '' : ' Direct' }` );

	}

	// one workgroup per direction, which sweeps the levels from coarse to fine

	_createSweep( axis, surfaces, radiance, sky, voxelCount ) {

		const { volume } = this;
		const { resolution, levelCount } = volume;

		const n = AXES[ axis ], u = AXES[ ( axis + 1 ) % 3 ], v = AXES[ ( axis + 2 ) % 3 ];

		const lanes = resolution * resolution;
		const invocations = Math.min( lanes, MAX_INVOCATIONS );

		const origins = uniformArray( volume._origins, 'vec3' );

		return Fn( () => {

			const direction = int( workgroupId.x ).add( axis * 8 ).toConst();
			const { signs } = getDirection( direction );

			const travel = ivec3( signs ).toConst();
			const slopes = vec3( signs ).mul( vec3( ...AXES.map( a => a === n ? 1 : SLOPE ) ) ).toConst();
			const radianceOffset = direction.mul( voxelCount ).toConst();

			// Emits the light that leaves a voxel. The back of a surface does not shade the lit voxels next to it. The alpha weights out unknown light, which would absorb energy otherwise.

			const leave = ( index, isLit ) => {

				const surface = surfaces.element( index ).toConst();
				const incoming = unpackLight( radiance.element( radianceOffset.add( int( index ) ) ) );
				const middle = unpackHalf2x16( surface.y ).toConst();
				const normal = unpackSnorm4x8( surface.w ).toConst();
				const alpha = normal.w;

				const isFront = dot( normal.xyz, slopes ).greaterThan( 0 ).toConst();
				const light = select( isFront, vec3( unpackHalf2x16( surface.x ), middle.x ), vec3( middle.y, unpackHalf2x16( surface.z ) ) );
				const emitted = vec4( light, 1 ).mul( select( isFront.or( isLit.not() ), alpha, 0 ) );

				return incoming.mul( alpha.oneMinus() ).add( emitted );

			};

			Loop( { start: int( levelCount - 1 ), end: int( 0 ), type: 'int', condition: '>=', name: 'level' }, ( { level } ) => {

				const origin = ivec3( origins.element( level ) ).toConst();

				Loop( { start: int( 0 ), end: int( resolution ), type: 'int', name: 'layer' }, ( { layer } ) => {

					Loop( { start: int( 0 ), end: int( lanes / invocations ), type: 'int', name: 'part' }, ( { part } ) => {

						const lane = part.mul( invocations ).add( int( invocationLocalIndex ) ).toConst();

						const coord = {
							[ n ]: select( travel[ n ].greaterThan( 0 ), layer, int( resolution - 1 ).sub( layer ) ),
							[ u ]: lane.mod( resolution ),
							[ v ]: lane.div( resolution )
						};

						const local = ivec3( coord.x, coord.y, coord.z ).toConst();
						const { index } = volume._address( origin.add( local ), level );
						const isLit = dot( unpackSnorm4x8( surfaces.element( index ).w ).xyz, slopes ).lessThan( 0 ).toConst();
						const light = vec4( 0 ).toVar();

						for ( let i = 0; i < 4; i ++ ) {

							const du = i & 1, dv = i >> 1;
							const weight = ( du ? SLOPE : 1 - SLOPE ) * ( dv ? SLOPE : 1 - SLOPE );

							const upwind = local.sub( travel.mul( ivec3( ...AXES.map( a => a === n ? 1 : ( a === u ? du : dv ) ) ) ) ).toConst();
							const isInside = upwind.greaterThanEqual( ivec3( 0 ) ).all().and( upwind.lessThan( ivec3( resolution ) ).all() );

							If( isInside.not().and( level.equal( levelCount - 1 ) ), () => {

								light.addAssign( sky.element( direction ).mul( weight ) );

							} ).Else( () => {

								const world = origin.add( upwind ).toConst();
								const source = volume._address( select( isInside, world, world.shiftRight( uvec3( 1 ) ) ), select( isInside, level, level.add( 1 ) ) );

								light.addAssign( leave( source.index, isLit ).mul( weight ) );

							} );

						}

						light.assign( select( light.a.greaterThan( 1e-3 ), light.div( light.a.max( 1e-3 ) ), vec4( 0 ) ) );

						radiance.element( radianceOffset.add( int( index ) ) ).assign( packLight( light ) );

					} );

					storageBarrier();
					workgroupBarrier();

				} );

			} );

		} )().compute( [ 8, 1, 1 ], [ invocations ] ).setName( `Radiance Sweep / ${ n.toUpperCase() }` );

	}

	// sums the directions that reach each side of a voxel

	_createGather( radiance, irradiance, voxelCount ) {

		return Fn( () => {

			const { texel, coords, index } = this._getVoxel();
			const lobes = Array.from( { length: 6 }, () => vec4( 0 ).toVar() );

			Loop( DIRECTIONS, ( { i: direction } ) => {

				const { signs, major } = getDirection( direction );
				const light = unpackLight( radiance.element( direction.mul( voxelCount ).add( int( index ) ) ) ).toConst();

				for ( let axis = 0; axis < 3; axis ++ ) {

					const weighted = light.mul( select( major.equal( axis ), COSINE_WEIGHT, SLOPE * COSINE_WEIGHT ) ).toConst();

					If( signs[ AXES[ axis ] ].lessThan( 0 ), () => {

						lobes[ axis * 2 + 1 ].addAssign( weighted );

					} ).Else( () => {

						lobes[ axis * 2 ].addAssign( weighted );

					} );

				}

			} );

			for ( let i = 0; i < 6; i ++ ) this.volume._store( irradiance, texel, this._getLobe( coords, i ), lobes[ i ] );

		} )().compute( voxelCount ).setName( 'Radiance Sweep / Gather' );

	}

	_getVoxel() {

		const { resolution } = this.volume;

		const i = int( instanceIndex ).toConst();
		const texel = ivec3( i.mod( resolution ), i.div( resolution ).mod( resolution ), i.div( resolution ** 2 ).mod( resolution ) ).toConst();

		const level = i.div( resolution ** 3 ).toConst();

		return { level, ...this.volume._address( texel, level ) };

	}

	// the six sides are stacked along z

	_getLobe( coords, lobe ) {

		const { resolution, levelCount } = this.volume;

		return coords.add( ivec3( 0, 0, int( lobe ).mul( levelCount * ( resolution + 2 ) ) ) );

	}

}

// The signs along the axes and the major axis of a direction.

function getDirection( direction ) {

	const major = direction.div( 8 ).toConst();
	const bit = i => float( direction.shiftRight( i ).bitAnd( 1 ).mul( 2 ).sub( 1 ) );

	const u = bit( 0 ), v = bit( 1 ), n = bit( 2 );
	const signs = select( major.equal( 0 ), vec3( n, u, v ), select( major.equal( 1 ), vec3( v, n, u ), vec3( u, v, n ) ) ).toConst();

	return { signs, major };

}

function packLight( light ) {

	const value = vec4( light ).toConst();

	return uvec2( packHalf2x16( value.xy ), packHalf2x16( value.zw ) );

}

function unpackLight( data ) {

	const value = uvec2( data ).toConst();

	return vec4( unpackHalf2x16( value.x ), unpackHalf2x16( value.y ) );

}

export { RadianceSweepClipmap };
