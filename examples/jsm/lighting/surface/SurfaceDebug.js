import { Color, DoubleSide, Mesh, MeshBasicNodeMaterial, PlaneGeometry, StorageBufferAttribute, Vector3 } from 'three/webgpu';
import { Fn, If, cameraPosition, cos, cross, float, hash, instanceIndex, mix, positionLocal, screenUV, select, sin, storage, toneMappingExposure, uint, uniform, unpackRGBToNormal, uv, vec3, vec4 } from 'three/tsl';
import { tangentOf } from '../surfels/SurfelMath.js';
import { LIGHT } from '../surfels/SurfelCache.js';
import { normalBin } from './SurfaceCache.js';

const RAYS = 32, REACH = 40;

const linear = ( hex ) => vec3( ...new Color( hex ).toArray() );
const BOUNCE = linear( 0x5ad1e6 ), SUN = linear( 0xffb84d );
const PALETTE = [ 0xffb84d, 0x5ad1e6, 0xb48cff, 0x7bd88f, 0xff8f6b, 0x4f8fe8, 0xe8d36b, 0xd977b5 ].map( linear );

const pickColor = ( index ) => PALETTE.reduce( ( other, color, i ) => select( index.equal( uint( i ) ), color, other ), PALETTE[ 0 ] );

// The views of the explainer video: the value of each is what `apply()` takes
export const surfaceDebugViews = {
	'cells': { view: 'Cells' },
	'bins': { view: 'Bins' },
	'levels': { view: 'Levels' },
	'raw': { view: 'Raw' },
	'samples': { view: 'Samples' },
	'one-bounce': { view: 'Beauty', multiBounce: 0 },
	'irradiance-flat': { view: 'Irradiance', directional: false },
	'patches-rank': { view: 'Patches', rank: true },
	'rays': { view: 'Beauty', rays: true },
	'cells-slow': { view: 'Allocated', slow: 2, spawnChance: 0.006 },
	'final-slow': { view: 'Beauty', slow: 4 }
};

/**
 * The full-screen debug views of the surface cache explainer video, by name.
 *
 * @param {Object} context - The nodes of the example.
 * @return {Object<string,Node>} The output of each view.
 */
export function createSurfaceDebugOutputs( { coordinates, prePassDepth, prePassNormal, worldPosition, rawTexture, gatherSamples } ) {

	const { levelOf, widthAt, cellOf, inGrid } = coordinates;

	const view = ( color, flat = 0 ) => Fn( () => {

		const depth = prePassDepth.sample( screenUV ).r;
		const position = worldPosition( screenUV, depth ).toVar();
		const normal = unpackRGBToNormal( prePassNormal.sample( screenUV ).rgb ).normalize().toVar();
		const level = levelOf( position ).toVar(), bin = normalBin( normal ).toVar();
		const result = vec3( 0.004, 0.005, 0.006 ).toVar();

		If( depth.lessThan( 1 ).and( inGrid( cellOf( position, level ) ) ), () => {

			// cells of the world, not of the camera, so a patch keeps its color while the camera moves
			const cell = position.div( widthAt( level ) ).floor().add( 512 ).toVar();
			const id = uint( cell.x ).add( uint( cell.y ).mul( 1024 ) ).add( uint( cell.z ).mul( 1048576 ) ).bitXor( bin.mul( 0x9E3779B1 ) ).bitXor( level.mul( 0x85EBCA6B ) ).toVar();
			const shade = normal.dot( vec3( 0.35, 0.8, 0.5 ) ).mul( 0.25 ).add( 0.7 ).max( flat );

			result.assign( color( { level, bin, random: hash( id ), id, position, normal } ).mul( shade ) );

		} );

		return vec4( result, 1 );

	} )();

	const cells = ( { id, random } ) => pickColor( uint( hash( id.add( 77 ) ).mul( 8 ) ) ).mul( random.mul( 0.6 ).add( 0.3 ) );
	const raw = rawTexture.sample( screenUV );

	return {
		Cells: view( cells ),
		Bins: view( ( { bin } ) => pickColor( bin.mul( 5 ).add( bin.shiftRight( 2 ) ).mod( 8 ) ).mul( hash( bin ).mul( 0.5 ).add( 0.4 ) ) ),
		Levels: view( ( { level, random } ) => pickColor( level ).mul( random.mul( 0.55 ).add( 0.25 ) ) ),
		Allocated: view( ( info ) => mix( vec3( 0.012 ), cells( info ), raw.a.greaterThan( 0.5 ).select( 1, 0 ) ) ),
		Raw: vec4( raw.rgb.div( Math.PI ), 1 ),
		Samples: view( ( { position, normal } ) => gatherSamples( position, normal ).rgb.div( Math.PI ), 1 )
	};

}

/**
 * The patch colors and the rays of the surface cache explainer video.
 *
 * @param {Object} context - The nodes and objects of the example.
 * @return {{apply: Function, update: Function, origin: Vector3, normal: Vector3}} The controls of the views.
 */
export function createSurfaceDebug( { renderer, scene, patchMesh, lightRead, frame, traceDepth } ) {

	const material = patchMesh.material, irradianceColor = material.colorNode;
	const rank = lightRead.element( instanceIndex.mul( LIGHT ).add( 4 ) ).y;
	const rankColor = select( rank.equal( 0 ), SUN, BOUNCE ).mul( hash( instanceIndex ).mul( 0.5 ).add( 0.5 ) ).div( toneMappingExposure ).toVarying();

	const origin = uniform( new Vector3( - 4, 0.02, 0 ) ), normal = uniform( new Vector3( 0, 1, 0 ) );
	const attribute = new StorageBufferAttribute( new Float32Array( RAYS * 8 ), 4 );
	const rays = storage( attribute, 'vec4' ), raysRead = storage( attribute, 'vec4' ).toReadOnly();

	// a ray holds for some frames, and they change one after the other

	const trace = Fn( () => {

		const seed = instanceIndex.add( uint( frame ).add( instanceIndex.mul( 3 ) ).div( 45 ).mul( 0x9E3779B1 ) ).toVar();
		const tangent = tangentOf( normal ).toVar(), height = hash( seed ).toVar(), angle = hash( seed.bitXor( uint( 0xA511E9B3 ) ) ).mul( 2 * Math.PI ).toVar();
		const radius = float( 1 ).sub( height.mul( height ) ).sqrt();
		const direction = tangent.mul( cos( angle ) ).add( cross( normal, tangent ).mul( sin( angle ) ) ).mul( radius ).add( normal.mul( height ) ).normalize().toVar();
		const distance = traceDepth( origin, direction, float( REACH ) ).toVar();

		rays.element( instanceIndex.mul( 2 ) ).assign( vec4( origin, distance.greaterThan( REACH - 0.1 ).select( 1, 0 ) ) );
		rays.element( instanceIndex.mul( 2 ).add( 1 ) ).assign( vec4( origin.add( direction.mul( distance ) ), 0 ) );

	} )().compute( RAYS ).setName( 'Surface Debug Rays' );

	const rayMaterial = new MeshBasicNodeMaterial( { side: DoubleSide, transparent: true, depthWrite: false } );
	const start = raysRead.element( instanceIndex.mul( 2 ) ), end = raysRead.element( instanceIndex.mul( 2 ).add( 1 ) );

	rayMaterial.positionNode = Fn( () => {

		const point = mix( start.xyz, end.xyz, positionLocal.y.add( 0.5 ) ).toVar();
		return point.add( cross( end.xyz.sub( start.xyz ), cameraPosition.sub( point ) ).normalize().mul( positionLocal.x, point.distance( cameraPosition ), 0.005 ) );

	} )();

	// amber rays hit a surface, cyan rays reach the sky

	rayMaterial.colorNode = mix( SUN, BOUNCE, start.w ).div( toneMappingExposure ).toVarying();
	rayMaterial.opacityNode = uv().y.mul( 0.6 ).oneMinus();

	const rayMesh = new Mesh( new PlaneGeometry( 1, 1 ), rayMaterial );
	rayMesh.count = RAYS;
	rayMesh.frustumCulled = false;
	rayMesh.visible = false;
	rayMesh.layers.set( 2 );
	scene.add( rayMesh );

	return {

		origin: origin.value,
		normal: normal.value,

		apply( options ) {

			const color = options.rank === true ? rankColor : irradianceColor;

			if ( material.colorNode !== color ) {

				material.colorNode = color;
				material.needsUpdate = true;

			}

			rayMesh.visible = options.rays === true;

		},

		update() {

			if ( rayMesh.visible ) renderer.compute( trace );

		}

	};

}
