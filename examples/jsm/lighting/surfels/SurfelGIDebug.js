import { Color, DoubleSide, Matrix4, Mesh, MeshBasicNodeMaterial, NeutralToneMapping, PlaneGeometry, SRGBColorSpace, SphereGeometry, StorageBufferAttribute, Vector3 } from 'three/webgpu';
import { Fn, If, Loop, array, atan, bool, cameraPosition, cos, cross, dot, float, fwidth, hash, instanceIndex, int, ivec2, max, min, mix, positionLocal, renderOutput, sRGBTransferOETF, screenCoordinate, screenSize, screenUV, select, sin, storage, textureLoad, toneMappingExposure, uint, uniform, unpackRGBToNormal, uv, vec2, vec3, vec4 } from 'three/tsl';
import { guideSample, luminance, tangentOf, unpackGuide } from './SurfelGIMath.js';
import { LIGHT, RAY_BIAS } from './SurfelGICache.js';
import { GUIDE, GUIDE_FRAMES, GUIDE_UNIFORM } from './SurfelGITrace.js';

// The rays drawn for the picked surfel, how far they reach, the frames the plot holds and the magnification of the gather
const RAYS = 48, REACH = 40, PLOT = 256, ZOOM = 4;

const linear = ( hex ) => vec3( ...new Color( hex ).toArray() );
const NAVY = linear( 0x10203f ), BOUNCE = linear( 0x5ad1e6 ), SUN = linear( 0xffb84d ), WARN = linear( 0xff6b5e ), WHITE = vec3( 1 ), GROUND = linear( 0x0d0f12 );
const LEVELS = [ SUN, BOUNCE, linear( 0xb48cff ), linear( 0x7d8aa0 ) ];

// From navy over cyan and amber to white
const ramp = ( t ) => {

	const x = t.saturate().mul( 3 );
	return mix( mix( NAVY, BOUNCE, x.saturate() ), mix( SUN, WHITE, x.sub( 2 ).saturate() ), x.sub( 1 ).saturate() );

};

// The views of the explainer videos: the value of each is what `apply()` takes
export const surfelDebugViews = {
	'discs': { view: 'Surfels', disc: 0 },
	'surfels-age': { view: 'Surfels', disc: 1 },
	'surfels-seen': { view: 'Surfels', disc: 2 },
	'surfels-rays': { view: 'Surfels', disc: 3 },
	'surfels-level': { view: 'Surfels', disc: 4 },
	'surfels-cosine': { view: 'Surfels', sampling: 'Cosine' },
	'tiles': { view: 'Beauty', screen: 'tiles', slow: 18 },
	'cascades': { view: 'Beauty', screen: 'cascades' },
	'gather': { view: 'Irradiance', screen: 'gather' },
	'upsampled': { view: 'Irradiance', screen: 'upsampled' },
	'guide': { view: 'Beauty', rays: true, dome: true, inset: 'guide' },
	'guide-shared': { view: 'Beauty', rays: true, dome: true, inset: 'guide', sampling: 'Guided + Sharing' },
	'rays': { view: 'Beauty', rays: true },
	'rays-cosine': { view: 'Beauty', rays: true, sampling: 'Cosine' },
	'estimator': { view: 'Irradiance', inset: 'plot' },
	'estimator-final': { view: 'Beauty', inset: 'plot' },
	'irradiance-cosine': { view: 'Irradiance', sampling: 'Cosine' },
	'irradiance-visibility': { view: 'Irradiance', visibility: true },
	'final-visibility': { view: 'Beauty', visibility: true }
};

/**
 * The debug views of the surfel explainer video. Nothing is built until a view asks for it.
 *
 * @param {Object} context - The nodes, uniforms and objects of the example.
 * @return {{apply: Function, update: Function, pending: Function}} The controls of the views.
 */
export function createSurfelDebug( { renderer, renderPipeline, scene, camera, surfelMesh, capacity, geometryAttribute, geometryRead, lightRead, gridRead, coordinates,
	frame, boostFrames, boostRays, guideTarget, gridCenter, tileSize, lowSize, spawnCoverage,
	beauty, gatherTexture, upsampleTexture, lowDepthTexture, coverageTexture, prePassDepth, prePassNormal, worldPosition, traceDepth } ) {

	const baseOutput = renderPipeline.outputNode;
	const { widthAt, levelOf, cellOf, inGrid, cellIndex } = coordinates;

	const discMode = uniform( 0, 'int' ), picked = uniform( - 1, 'int' ), guided = uniform( 1 );
	const outputs = new Map();

	const lastPick = new Vector3( - 1, - 1, 0 );

	let state = {}, pick = null, rayPass = null, plotPass = null, rayMesh = null, dome = null, discs = false;

	// Each vec4 of a guide holds four consecutive sectors

	const readGuide = ( offset ) => {

		const rows = array( 'vec4', 16 ).toVar();

		for ( let i = 0; i < GUIDE; i ++ ) {

			const packed = lightRead.element( offset.add( i ) ).toVar();
			rows.element( uint( i * 2 ) ).assign( unpackGuide( packed, bool( false ) ) );
			rows.element( uint( i * 2 + 1 ) ).assign( unpackGuide( packed, bool( true ) ) );

		}

		return rows;

	};

	// How far a place is from the border of its cell, in cells
	const inside = ( place ) => place.fract().sub( 0.5 ).abs().oneMinus().sub( 0.5 );

	const column = ( bin ) => vec4( 0, 1, 2, 3 ).sub( float( bin.bitAnd( 3 ) ) ).abs().oneMinus().max( 0 );
	const largest = ( rows ) => {

		const result = float( 1e-6 ).toVar();

		for ( let i = 0; i < 16; i ++ ) {

			const row = rows.element( uint( i ) );
			result.assign( max( result, max( max( row.x, row.y ), max( row.z, row.w ) ) ) );

		}

		return result;

	};

	// The value of the guide of the picked surfel, in 0..1, at a place on its hemisphere.
	// `u` is the squared sine of the angle to the normal and `turn` the azimuth in 0..1

	const mapValue = ( u, turn ) => {

		const index = uint( picked );

		const rows = readGuide( index.mul( GUIDE ).add( guideTarget ) );
		const bin = uint( u.mul( 8 ).min( 7 ) ).mul( 8 ).add( uint( turn.mul( 8 ).min( 7 ) ) ).toVar();

		return dot( rows.element( bin.shiftRight( 2 ) ), column( bin ) ).div( largest( rows ) );

	};

	// The discs take a color for what the view shows

	function colorDiscs() {

		if ( discs ) return;
		discs = true;

		const id = instanceIndex.mul( 2 ), light = instanceIndex.mul( LIGHT );
		const mean = lightRead.element( light ), short = lightRead.element( light.add( 1 ) ), spread = lightRead.element( light.add( 2 ) );
		const normal = geometryRead.element( id.add( 1 ) ).xyz;
		const count = mean.w, flat = ( color ) => color.mul( normal.dot( vec3( 0.35, 0.8, 0.5 ) ).mul( 0.35 ).add( 0.6 ) ).div( toneMappingExposure );
		const onScreen = frame.sub( geometryRead.element( id.add( 1 ) ).w ).lessThanEqual( 2 );
		const irradiance = mean.rgb.div( Math.PI );

		// new, averaging, and on the estimator of the mean

		const age = select( count.lessThan( 32 ), mix( WHITE, SUN, count.div( 32 ) ), select( count.lessThan( 256 ), SUN, BOUNCE.mul( 0.7 ) ) );

		// the rays a surfel asks for, as the trace does

		const noise = luminance( spread.rgb.max( 1e-5 ).sqrt() ).div( luminance( short.rgb ).add( 0.01 ) );
		const request = select( count.lessThan( boostFrames ), boostRays, noise.mul( 2 ).clamp( 0.25, 4 ) ).mul( select( onScreen, 1, 1 / 8 ) );

		const level = levelOf( geometryRead.element( id ).xyz );
		const tint = LEVELS.reduce( ( other, color, i ) => select( level.equal( uint( i ) ), color, other ), WHITE );

		const modes = [ irradiance, flat( age ), flat( select( onScreen, SUN, BOUNCE ) ), flat( ramp( request.mul( 8 ).log2().div( 5 ) ) ), flat( tint ) ];
		const color = modes.reduce( ( other, mode, i ) => select( discMode.equal( int( i ) ), mode, other ) );

		// the rim of a disc is darker, so that one disc can be told from the next

		surfelMesh.material.colorNode = select( int( instanceIndex ).equal( picked ), WHITE.div( toneMappingExposure ), color ).toVarying().mul( uv().sub( 0.5 ).length().smoothstep( 0.3, 0.5 ).mul( 0.6 ).oneMinus() );
		surfelMesh.material.needsUpdate = true;

	}

	// Rays of the picked surfel, drawn from its guide as the trace draws them, a few new ones at a time

	function createRays() {

		const attribute = new StorageBufferAttribute( new Float32Array( RAYS * 8 ), 4 );
		const rays = storage( attribute, 'vec4' ), raysRead = storage( attribute, 'vec4' ).toReadOnly();

		rayPass = Fn( () => {

			const index = uint( picked );
			const surfel = geometryRead.element( index.mul( 2 ) ).toVar();
			const normal = geometryRead.element( index.mul( 2 ).add( 1 ) ).xyz.toVar();
			const tangent = tangentOf( normal ).toVar(), bitangent = cross( normal, tangent ).toVar();
			const origin = surfel.xyz.add( normal.mul( RAY_BIAS ) ).toVar();
			const guide = readGuide( index.mul( GUIDE ).add( guideTarget ) );
			const amount = guided.mul( lightRead.element( index.mul( LIGHT ) ).w.div( GUIDE_FRAMES ).min( 1 ).mul( 1 - GUIDE_UNIFORM ) );
			const seed = instanceIndex.add( uint( frame ).div( 3 ).add( instanceIndex.mod( 3 ) ).mul( 0x9E3779B1 ) ).toVar();
			const sample = guideSample( guide, uint( 8 ), amount, hash( seed ) ).toVar();
			const bin = uint( sample.x ).toVar();
			const u = float( bin.div( 8 ) ).add( sample.z ).div( 8 ).toVar();
			const angle = float( bin.mod( 8 ) ).add( hash( seed.bitXor( uint( 0xA511E9B3 ) ) ) ).mul( Math.PI / 4 );
			const direction = tangent.mul( cos( angle ) ).add( bitangent.mul( sin( angle ) ) ).mul( u.sqrt() ).add( normal.mul( u.oneMinus().sqrt() ) ).normalize().toVar();
			const distance = traceDepth( origin, direction, float( REACH ) ).toVar();
			const value = select( guided.greaterThan( 0 ), dot( guide.element( bin.shiftRight( 2 ) ), column( bin ) ).div( largest( guide ) ), 0.11 );

			rays.element( instanceIndex.mul( 2 ) ).assign( vec4( origin, value ) );
			rays.element( instanceIndex.mul( 2 ).add( 1 ) ).assign( vec4( origin.add( direction.mul( distance ) ), distance.div( REACH ) ) );

		} )().compute( RAYS ).setName( 'Surfel Debug Rays' );

		// a ribbon per ray that faces the camera and keeps its width on the screen

		const material = new MeshBasicNodeMaterial( { side: DoubleSide, transparent: true, depthWrite: false } );
		const start = raysRead.element( instanceIndex.mul( 2 ) ), end = raysRead.element( instanceIndex.mul( 2 ).add( 1 ) );

		material.positionNode = Fn( () => {

			const point = mix( start.xyz, end.xyz, positionLocal.y.add( 0.5 ) ).toVar();
			const side = cross( end.xyz.sub( start.xyz ), cameraPosition.sub( point ) ).normalize();

			return point.add( side.mul( positionLocal.x, point.distance( cameraPosition ), 0.006 ) );

		} )();

		material.colorNode = ramp( start.w.sqrt() ).div( toneMappingExposure ).toVarying();
		material.opacityNode = uv().y.mul( 0.8 ).oneMinus();

		rayMesh = new Mesh( new PlaneGeometry( 1, 1 ), material );
		rayMesh.count = RAYS;
		rayMesh.frustumCulled = false;
		rayMesh.layers.set( 2 );
		scene.add( rayMesh );

	}

	// The guide of the picked surfel on a dome above it

	function createDome() {

		const material = new MeshBasicNodeMaterial( { side: DoubleSide, transparent: true, depthWrite: false } );
		const index = uint( picked );
		const surfel = geometryRead.element( index.mul( 2 ) ), normal = geometryRead.element( index.mul( 2 ).add( 1 ) ).xyz;

		material.positionNode = Fn( () => {

			const tangent = tangentOf( normal ).toVar();

			return surfel.xyz.add( normal.mul( RAY_BIAS ) ).add( tangent.mul( positionLocal.x ).add( cross( normal, tangent ).mul( positionLocal.z ), normal.mul( positionLocal.y ) ).mul( 0.45 ) );

		} )();

		const direction = positionLocal.normalize();
		const u = direction.y.mul( direction.y ).oneMinus(), turn = atan( direction.z, direction.x ).div( 2 * Math.PI ).add( 1 ).fract();
		const edge = min( inside( u.mul( 8 ) ), inside( turn.mul( 8 ) ) ).smoothstep( 0, 0.06 );

		material.colorNode = Fn( () => ramp( mapValue( u, turn ).sqrt() ).mul( edge.mul( 0.6 ).add( 0.4 ) ).div( toneMappingExposure ) )();
		material.opacityNode = float( 0.8 );

		dome = new Mesh( new SphereGeometry( 1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2 ), material );
		dome.frustumCulled = false;
		dome.layers.set( 2 );
		scene.add( dome );

	}

	// The long mean, the short mean and the samples of the picked surfel, a row per frame

	const plotAttribute = new StorageBufferAttribute( new Float32Array( ( PLOT + 1 ) * 4 ), 4 );

	function createPlot() {

		const plot = storage( plotAttribute, 'vec4' );

		plotPass = Fn( () => {

			const light = uint( picked ).mul( LIGHT );
			const long = luminance( lightRead.element( light ).rgb ).toVar(), short = luminance( lightRead.element( light.add( 1 ) ).rgb ).toVar();
			const own = lightRead.element( light.add( 3 ) ).toVar();
			const slot = uint( frame ).mod( PLOT ).toVar();
			const top = plot.element( PLOT ).x.mul( 0.998 );

			plot.element( slot ).assign( vec4( long, short, luminance( own.rgb ), select( own.w.greaterThan( 0 ), 2, 1 ) ) );
			plot.element( PLOT ).assign( vec4( max( top, max( long, short ) ), float( slot ), 0, 0 ) );

		} )().compute( 1 ).setName( 'Surfel Debug Plot' );

	}

	// Insets are drawn over the finished picture, in display colors

	const display = ( color ) => sRGBTransferOETF( color );

	const insets = {

		plot: ( base ) => Fn( () => {

			const result = base.toVar();
			const plot = storage( plotAttribute, 'vec4' ).toReadOnly();
			const height = screenSize.y, size = vec2( height.mul( 0.62 ), height.mul( 0.3 ) );
			const point = screenCoordinate.sub( vec2( screenSize.x.sub( height.mul( 0.7 ) ), height.mul( 0.1 ) ) ).div( size ).toVar();

			If( point.sub( 0.5 ).abs().x.lessThan( 0.53 ).and( point.sub( 0.5 ).abs().y.lessThan( 0.58 ) ), () => {

				result.assign( vec4( mix( result.rgb, display( GROUND ), 0.86 ), 1 ) );

			} );

			If( point.x.greaterThan( 0 ).and( point.x.lessThan( 1 ) ).and( point.y.greaterThan( 0 ) ).and( point.y.lessThan( 1 ) ), () => {

				const head = plot.element( PLOT ).toVar();
				const place = point.x.mul( PLOT - 2 ).toVar();
				const first = uint( head.y ).add( 1 ).add( uint( place ) ).toVar();
				const a = plot.element( first.mod( PLOT ) ).toVar(), b = plot.element( first.add( 1 ).mod( PLOT ) ).toVar();
				const scale = size.y.div( head.x.mul( 1.25 ).max( 1e-5 ) ), step = size.x.div( PLOT - 2 );
				const pixel = vec2( place.fract().mul( step ), point.y.oneMinus().mul( size.y ) ).toVar();

				// the distance in pixels to the piece of a line between two frames

				const line = ( from, to ) => {

					const span = vec2( step, to.sub( from ).mul( scale ) ), offset = pixel.sub( vec2( 0, from.mul( scale ) ) );
					return offset.sub( span.mul( dot( offset, span ).div( dot( span, span ) ).saturate() ) ).length();

				};

				If( a.w.greaterThan( 0.5 ).and( b.w.greaterThan( 0.5 ) ), () => {

					const spot = pixel.sub( vec2( 0, a.z.mul( scale ).min( size.y ) ) ).length();

					If( a.w.greaterThan( 1.5 ), () => result.assign( mix( result, vec4( display( vec3( 0.32 ) ), 1 ), spot.smoothstep( height.mul( 0.003 ), height.mul( 0.0045 ) ).oneMinus() ) ) );
					result.assign( mix( result, vec4( display( BOUNCE ), 1 ), line( a.y, b.y ).smoothstep( height.mul( 0.003 ), height.mul( 0.0045 ) ).oneMinus() ) );
					result.assign( mix( result, vec4( display( SUN ), 1 ), line( a.x, b.x ).smoothstep( height.mul( 0.005 ), height.mul( 0.0065 ) ).oneMinus() ) );

				} );

			} );

			return result;

		} )(),

		// the map of the hemisphere of the picked surfel, seen along its normal

		guide: ( base ) => Fn( () => {

			const result = base.toVar();
			const height = screenSize.y;
			const point = screenCoordinate.sub( vec2( screenSize.x.sub( height.mul( 0.25 ) ), height.mul( 0.27 ) ) ).div( height.mul( 0.17 ) ).toVar();
			const radius = point.length().toVar();

			If( radius.lessThan( 1.1 ), () => {

				result.assign( vec4( display( GROUND ), 1 ) );

				If( radius.lessThan( 1 ).and( picked.greaterThanEqual( 0 ) ), () => {

					const u = radius.mul( radius ).toVar(), turn = atan( point.y, point.x ).div( 2 * Math.PI ).add( 1 ).fract().toVar();
					const edge = min( inside( u.mul( 8 ) ), inside( turn.mul( 8 ) ) ).smoothstep( 0, 0.05 );

					result.assign( vec4( display( ramp( mapValue( u, turn ).sqrt() ).mul( edge.mul( 0.7 ).add( 0.3 ) ) ), 1 ) );

				} );

			} );

			return result;

		} )()

	};

	// Views that replace the picture

	const grey = ( color ) => vec3( luminance( color.rgb ) );
	const zoomed = screenUV.sub( 0.5 ).div( ZOOM ).add( 0.5 );

	// The shape of the scene alone, for a view that has to read before there is light
	const clay = () => unpackRGBToNormal( prePassNormal.sample( screenUV ).rgb ).dot( vec3( 0.35, 0.8, 0.5 ) ).mul( 0.3 ).add( 0.45 );

	const screens = {

		// the tiles of the spawn, the coverage that is short of the threshold and the pixel each tile would spawn at

		tiles: () => Fn( () => {

			const texel = ivec2( screenUV.mul( lowSize ) ).toVar();
			const first = texel.div( tileSize ).mul( tileSize ).toVar();
			const best = ivec2( - 100 ).toVar(), least = float( spawnCoverage ).toVar();

			Loop( { start: int( 0 ), end: tileSize.mul( tileSize ), type: 'int', condition: '<' }, ( { i } ) => {

				const other = first.add( ivec2( i.mod( tileSize ), i.div( tileSize ) ) ).toVar();

				If( other.x.lessThan( int( lowSize.x ) ).and( other.y.lessThan( int( lowSize.y ) ) ), () => {

					const coverage = textureLoad( coverageTexture, other ).a.toVar();

					If( textureLoad( lowDepthTexture, other ).r.lessThan( 1 ).and( coverage.lessThan( least ) ), () => {

						best.assign( other );
						least.assign( coverage );

					} );

				} );

			} );

			const coverage = textureLoad( coverageTexture, texel ).a;
			const sky = textureLoad( lowDepthTexture, texel ).r.greaterThanEqual( 1 );
			const short = select( sky, 0, coverage.div( spawnCoverage ).oneMinus().saturate() );
			const inTile = screenUV.mul( lowSize ).div( float( tileSize ) ).fract().mul( float( tileSize ) );
			const border = min( inTile.x, inTile.y ).lessThan( 0.5 );
			const scene = select( sky, vec3( 0.03 ), grey( renderOutput( beauty, NeutralToneMapping, SRGBColorSpace ) ).mul( 0.35 ).add( clay().mul( 0.75 ) ) );
			const color = mix( scene, display( WARN ).mul( scene.add( 0.35 ) ), short.mul( 0.8 ) ).add( select( border, 0.06, 0 ) ).toVar();
			const mark = vec2( texel.sub( best ) ).length().smoothstep( 1.6, 2.6 ).oneMinus();

			return vec4( mix( color, display( SUN ), mark ), 1 );

		} )(),

		// the cascades of the grid as tints, with the cells drawn on the surfaces and brighter where they hold more surfels

		cascades: () => Fn( () => {

			const depth = prePassDepth.sample( screenUV ).r;
			const position = worldPosition( screenUV, depth ).toVar();
			const level = levelOf( position ).toVar(), cell = cellOf( position, level ).toVar();
			const scene = grey( renderOutput( beauty, NeutralToneMapping, SRGBColorSpace ) ).toVar();
			const result = vec4( scene.mul( 0.5 ), 1 ).toVar();

			If( depth.lessThan( 1 ).and( inGrid( cell ) ), () => {

				const count = float( gridRead.element( cellIndex( cell, level ).add( 1 ) ) );
				const inCell = position.sub( gridCenter ).div( widthAt( level ) ).toVar();
				const width = fwidth( inCell ).max( 1e-4 ).toVar();
				const facing = unpackRGBToNormal( prePassNormal.sample( screenUV ).rgb ).abs().greaterThan( 0.8 );
				const distance = select( facing, vec3( 1e3 ), inside( inCell ).div( width ) );
				const line = min( distance.x, min( distance.y, distance.z ) ).smoothstep( 0.4, 1.4 ).oneMinus().mul( max( width.x, max( width.y, width.z ) ).smoothstep( 0.15, 0.35 ).oneMinus() );
				const tint = LEVELS.reduce( ( other, color, i ) => select( level.equal( uint( i ) ), color, other ), WHITE );

				result.assign( vec4( display( tint ).mul( scene.mul( 0.7 ).add( 0.25 ) ).mul( count.div( 24 ).min( 1 ).mul( 0.35 ).add( 0.65 ) ).mul( line.mul( 0.55 ).oneMinus() ), 1 ) );

			} );

			return result;

		} )(),

		// the gather as it is traced, before the upsample, magnified so that its pixels show

		gather: () => renderOutput( vec4( gatherTexture.sample( zoomed.mul( lowSize ).floor().add( 0.5 ).div( lowSize ) ).rgb.div( Math.PI ), 1 ), NeutralToneMapping, SRGBColorSpace ),

		// and after the upsample, magnified the same

		upsampled: () => renderOutput( vec4( upsampleTexture.sample( zoomed ).rgb.div( Math.PI ), 1 ), NeutralToneMapping, SRGBColorSpace )

	};

	function output( screen, inset ) {

		const key = `${ screen }/${ inset }`;

		if ( ! outputs.has( key ) ) {

			const base = screen === undefined ? renderOutput( baseOutput ) : screens[ screen ]();
			outputs.set( key, inset === undefined ? base : insets[ inset ]( base ) );

		}

		return outputs.get( key );

	}

	const viewProjection = new Matrix4(), point = new Vector3();

	// The surfel on screen that is nearest to a pixel, past the age at which a surfel is recycled easily

	async function pickSurfel( x, y ) {

		const data = new Float32Array( await renderer.getArrayBufferAsync( geometryAttribute ) );
		const light = new Float32Array( await renderer.getArrayBufferAsync( lightRead.value, null, 0, capacity * LIGHT * 16 ) );
		const { width, height } = renderer.domElement;

		camera.updateMatrixWorld();
		viewProjection.multiplyMatrices( camera.projectionMatrix, viewProjection.copy( camera.matrixWorld ).invert() );

		let best = - 1, nearest = ( height / 16 ) ** 2;

		for ( let i = 0; i < capacity; i ++ ) {

			if ( data[ i * 8 + 3 ] <= 0 || frame.value - data[ i * 8 + 7 ] > 2 || light[ i * LIGHT * 4 + 3 ] < 64 ) continue;

			point.fromArray( data, i * 8 ).applyMatrix4( viewProjection );

			const distance = ( ( point.x * 0.5 + 0.5 ) * width - x ) ** 2 + ( ( 0.5 - point.y * 0.5 ) * height - y ) ** 2;

			if ( Math.abs( point.z ) <= 1 && distance < nearest ) {

				best = i;
				nearest = distance;

			}

		}

		picked.value = best;
		plotAttribute.array.fill( 0 );
		plotAttribute.needsUpdate = true;

	}

	return {

		// The uniform of the picked pixel, of the explainer
		set pick( value ) {

			pick = value;

		},

		// Shows a view: { disc, screen, inset, rays, dome }
		apply( value ) {

			state = value;

			discMode.value = state.disc ?? 0;
			guided.value = state.sampling === 'Cosine' ? 0 : 1;

			if ( state.disc !== undefined || state.rays || state.inset ) colorDiscs();
			if ( state.rays && rayMesh === null ) createRays();
			if ( state.dome && dome === null ) createDome();
			if ( state.inset === 'plot' && plotPass === null ) createPlot();

			if ( rayMesh !== null ) rayMesh.visible = state.rays === true;
			if ( dome !== null ) dome.visible = state.dome === true;

			const custom = state.screen !== undefined || state.inset !== undefined;

			renderPipeline.outputNode = custom ? output( state.screen, state.inset ) : baseOutput;
			renderPipeline.outputColorTransform = ! custom;
			renderPipeline.needsUpdate = true;

		},

		// Runs the passes of the view, before the frame is rendered
		update( simulated ) {

			const valid = picked.value >= 0;

			if ( rayMesh !== null ) rayMesh.visible = state.rays === true && valid;
			if ( dome !== null ) dome.visible = state.dome === true && valid;

			if ( state.rays && valid ) renderer.compute( rayPass );
			if ( state.inset === 'plot' && valid && simulated ) renderer.compute( plotPass );

		},

		// Resolves when a newly picked pixel has its surfel
		pending() {

			// a pick that found no surfel is tried again in the next frame

			if ( pick === null || pick.value.x < 0 ) return undefined;
			if ( pick.value.x === lastPick.x && pick.value.y === lastPick.y && picked.value >= 0 ) return undefined;

			lastPick.set( pick.value.x, pick.value.y, 0 );

			return pickSurfel( pick.value.x, pick.value.y );

		}

	};

}
