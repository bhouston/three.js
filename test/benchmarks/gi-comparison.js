// See gi-comparison/README.md for hardware, reference, and recovery settings.
import puppeteer from 'puppeteer';
import { PNG } from 'pngjs';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createServer } from '../../utils/server.js';
import { traceReference } from './card-gi/reference.js';
import { replaceSource, sceneSelection, roomModule, scoreReference, revealMask } from './gi-comparison/fixture.js';

const { values: options } = parseArgs( { options: {
	stage: { type: 'string', default: 'all' },
	cases: { type: 'string', default: 'surfels,cards,vxgi,vxgi-directional' },
	scenarios: { type: 'string', default: 'reveal,light,move' },
	output: { type: 'string', default: '/tmp/three-gi-comparison' },
	width: { type: 'string', default: '320' },
	height: { type: 'string', default: '180' },
	frames: { type: 'string', default: '850' },
	'stability-frames': { type: 'string', default: '0' },
	samples: { type: 'string', default: '64' },
	'gi-checkpoints': { type: 'string', default: '64,256,1024,2048' },
	'pt-bounces': { type: 'string', default: '16' },
	'pt-checkpoints': { type: 'string', default: '16,64,256,1024,4096' },
	seconds: { type: 'string', default: '5' },
	rounds: { type: 'string', default: '2' },
	settings: { type: 'string' },
	room: { type: 'string' },
	scene: { type: 'string' },
	'max-ms': { type: 'string' }
} } );

const methods = {
	surfels: 'webgpu_surfels_dynamic.html',
	cards: 'webgpu_cards_dynamic.html',
	vxgi: 'webgpu_vxgi_dynamic.html',
	surface: 'webgpu_surface_cornell.html'
};
const variants = {
	surfels: { method: 'surfels', params: {} },
	surface: { method: 'surface', params: {} },
	'surfels-no-visibility': { method: 'surfels', params: { visibility: false } },
	'surfels-no-clamp': { method: 'surfels', params: { clampSamples: false } },
	'surfels-visibility': { method: 'surfels', params: { visibility: true } },
	'surfels-visibility-full-res': { method: 'surfels', params: { visibility: true, downsample: 0 } },
	'surfels-visibility-no-probes': { method: 'surfels', params: { visibility: true, depthProbes: false } },
	'surfels-visibility-point': { method: 'surfels', params: { visibility: true, filterDepth: false } },
	'surfels-visibility-four-moments': { method: 'surfels', params: { visibility: true, fourMoments: true } },
	'surfels-uniform-grid': { method: 'surfels', params: { cascades: false } },
	'surfels-box-overlap': { method: 'surfels', params: { tightGrid: false } },
	'surfels-fixed-dispatch': { method: 'surfels', params: { indirectDispatch: false } },
	'surfels-vertex-textures': { method: 'surfels', params: { hitTextures: false } },
	'surfels-coarse-guide': { method: 'surfels', params: { fineGuide: false } },
	'surfels-frame-history': { method: 'surfels', params: { rayWeightedHistory: false } },
	cards: { method: 'cards', params: { probeRayBudget: 16384 } },
	'cards-no-sharing': { method: 'cards', params: { atlasSampleSharing: 0 } },
	'cards-interleaved': { method: 'cards', params: { probeRayBudget: 16384, atlasUpdateBudget: 0 } },
	'cards-atlas': { method: 'cards', params: { finalGather: false } },
	vxgi: { method: 'vxgi', params: { directionalRadiance: false } },
	'vxgi-directional': { method: 'vxgi', params: { directionalRadiance: true } }
};
const cases = options.cases.split( ',' );
const scenarios = options.scenarios.split( ',' );
const stage = options.stage;
const scene = options.scene;
const convergence = stage === 'convergence';
const giCheckpoints = parseCheckpoints( options[ 'gi-checkpoints' ] );
const ptCheckpoints = parseCheckpoints( options[ 'pt-checkpoints' ] );
const ptBounces = Number( options[ 'pt-bounces' ] );
if ( scene !== undefined && ( stage !== 'timing' || options.room !== undefined ) ) {

	throw new Error( 'Use --scene with --stage=timing and without --room.' );

}

const output = resolve( options.output );
const width = Number( options.width ), height = Number( options.height );
const frames = Number( options.frames ), samples = Number( options.samples );
const stabilityFrames = Number( options[ 'stability-frames' ] );
const seconds = Number( options.seconds ), rounds = Number( options.rounds );
const maxMs = options[ 'max-ms' ] === undefined ? null : Number( options[ 'max-ms' ] );
if ( maxMs !== null && ( ! Number.isFinite( maxMs ) || maxMs <= 0 ) ) throw new Error( 'Use a positive frame budget.' );
const settings = options.settings ? JSON.parse( await readFile( options.settings, 'utf8' ) ) : {};
if ( ! [ 'reference', 'quality', 'timing', 'recovery', 'convergence', 'all' ].includes( stage ) ) throw new Error( 'Unknown stage: ' + stage );
if ( cases.includes( 'surface' ) && stage !== 'convergence' ) throw new Error( 'The surface case supports --stage=convergence only.' );
if ( cases.some( name => ! Object.hasOwn( variants, name ) ) || new Set( cases ).size !== cases.length ) throw new Error( 'Unknown or duplicate case.' );
if ( scenarios.some( name => ! [ 'reveal', 'light', 'move' ].includes( name ) ) || new Set( scenarios ).size !== scenarios.length ) throw new Error( 'Unknown or duplicate recovery scenario.' );
if ( [ width, height, frames, samples, rounds, ptBounces ].some( value => ! Number.isInteger( value ) || value < 1 ) || ! Number.isFinite( seconds ) || seconds < 5 ) {

	throw new Error( 'Use positive integer dimensions and counts, and allow at least five seconds per timing window.' );

}

if ( ! Number.isInteger( stabilityFrames ) || stabilityFrames < 0 || ( stabilityFrames > 0 && ! [ 'quality', 'recovery', 'all' ].includes( stage ) ) ) {

	throw new Error( 'Use a non-negative stability frame count with --stage=quality, recovery, or all.' );

}

const room = JSON.parse( await readFile( options.room ?? new URL( './card-gi/room.json', import.meta.url ), 'utf8' ) );
const referenceSource = await readFile( new URL( './card-gi/reference.js', import.meta.url ) );
const revealCamera = { ...room.camera, target: [ room.camera.target[ 0 ] - 3, room.camera.target[ 1 ], room.camera.target[ 2 ] ] };
const revealed = revealMask( room.camera, revealCamera, width, height );
const pointLight = { name: 'Step light', color: [ 1, 0.55, 0.22 ], position: [ - 2.75, 2.4, - 2.85 ], intensity: 12, cutoff: 8 };
const addedLight = { ...room, pointLights: [ pointLight ] };
const initialLight = { ...room, pointLights: [ { ...pointLight, intensity: 0 } ] };
const emitterName = 'Right emitter';
const emitterOffset = [ 0, 0, 3 ];
const movedRoom = { ...room, boxes: room.boxes.map( box => {

	if ( box.name !== emitterName ) return box;
	return { ...box, min: box.min.map( ( value, i ) => value + emitterOffset[ i ] ), max: box.max.map( ( value, i ) => value + emitterOffset[ i ] ) };

} ) };
const captureFrames = [ 1, 4, 16, 60, 120, 300 ];
const references = {};
let pathReference;
const checkpointParams = { giCheckpoints, ptCheckpoints, ptBounces };

await mkdir( output, { recursive: true } );

if ( stage !== 'timing' ) {

	// Only the primary-surface labels are needed in the GPU beauty comparison.
	references.static = await getReference( room, convergence ? 1 : samples );
	if ( ! convergence ) await saveImage( 'reference', references.static.rgb );

	const recovery = [ 'reference', 'recovery', 'all' ].includes( stage );
	if ( recovery && scenarios.includes( 'light' ) ) {

		references.light = await getReference( addedLight );
		await saveImage( 'reference-light', references.light.rgb );

	}

	if ( recovery && scenarios.includes( 'move' ) ) {

		if ( ! room.boxes.some( box => box.name === emitterName ) ) throw new Error( 'The move scenario requires a box named ' + emitterName );

		references.move = await getReference( movedRoom );
		await saveImage( 'reference-move', references.move.rgb );

	}

}

if ( stage !== 'reference' ) await run();

function parseCheckpoints( input ) {

	const values = input.split( ',' ).map( Number );
	if ( values.some( ( value, i ) => ! Number.isInteger( value ) || value < 1 || ( i > 0 && value <= values[ i - 1 ] ) ) ) {

		throw new Error( 'Checkpoints must be increasing positive integers.' );

	}

	return values;

}

async function getReference( fixture, sampleCount = samples ) {

	const hash = createHash( 'sha256' ).update( referenceSource ).update( JSON.stringify( { fixture, width, height, samples: sampleCount } ) ).digest( 'hex' );
	const file = resolve( output, `reference-${ hash.slice( 0, 16 ) }.json` );

	try {

		return JSON.parse( await readFile( file, 'utf8' ) );

	} catch ( error ) {

		if ( error.code !== 'ENOENT' ) throw error;

	}

	console.log( 'Tracing', file );
	const reference = traceReference( fixture, width, height, sampleCount );
	await writeFile( file, JSON.stringify( reference ) );
	return reference;

}

async function saveImage( name, rgb ) {

	// Same exposure and sRGB transfer for each reference and GPU capture.
	const exposure = 2;
	const png = new PNG( { width, height } );
	for ( let i = 0; i < width * height; i ++ ) {

		for ( let c = 0; c < 3; c ++ ) {

			const linear = Math.min( 1, Math.max( 0, rgb[ i * 3 + c ] * exposure ) );
			const srgb = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** ( 1 / 2.4 ) - 0.055;
			png.data[ i * 4 + c ] = Math.round( 255 * srgb );

		}

		png.data[ i * 4 + 3 ] = 255;

	}

	await writeFile( resolve( output, name + '.png' ), PNG.sync.write( png ) );

}

function scoreBeauty( rgb, reference ) {

	const regions = scoreReference( rgb, reference, room.boxes );
	return Object.fromEntries( Object.entries( regions ).map( ( [ name, region ] ) => {

		const { meanIrradiance, referenceMeanIrradiance, irradianceRatio, ...errors } = region;
		return [ name, { ...errors, meanRadiance: meanIrradiance, referenceMeanRadiance: referenceMeanIrradiance, radianceRatio: irradianceRatio } ];

	} ) );

}

function scoreStability( { delta, level }, reference, boxes ) {

	const variation = scoreReference( delta, { ...reference, rgb: new Array( delta.length ).fill( 0 ) }, boxes );
	const intensity = scoreReference( level, reference, boxes );
	return Object.fromEntries( Object.entries( variation ).map( ( [ region, { meanIrradiance: meanAbsoluteFrameDelta } ] ) => {

		const { meanIrradiance } = intensity[ region ];
		return [ region, { meanAbsoluteFrameDelta, relativeFrameDelta: meanIrradiance > 0 ? meanAbsoluteFrameDelta / meanIrradiance : null } ];

	} ) );

}

async function run() {

	const root = fileURLToPath( new URL( '../../', import.meta.url ) );
	const server = createServer( { root } );
	await new Promise( resolve => server.listen( 0, '127.0.0.1', resolve ) );
	const origin = `http://127.0.0.1:${ server.address().port }`;
	const report = convergence ?
		{ width, height, ...checkpointParams, results: {} } :
		{ width, height, frames, samples, stabilityFrames, seconds, rounds, maxMs, scene, results: {} };
	let browser;

	try {

		browser = await puppeteer.launch( {
			headless: false,
			args: [ '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-software-rasterizer', '--disable-background-timer-throttling', '--disable-renderer-backgrounding' ]
		} );

		for ( const name of cases ) {

			const { method, params } = variants[ name ];
			const defaults = ( scene !== undefined || convergence ) && name === 'cards' ? {} : params;
			const overrides = { ...defaults, ...settings[ name ] };
			validateBudget( method, overrides );
			const filename = methods[ method ];
			const source = await readFile( resolve( root, 'examples', filename ), 'utf8' );
			const html = patch( source, method, overrides, scene === undefined ? room : null );
			const url = `${ origin }/examples/${ filename }?scene=${ encodeURIComponent( scene ?? 'room' ) }`;
			const result = report.results[ name ] = { params: overrides };

			if ( stage !== 'recovery' ) {

				console.log( 'Running', name, stage );
				const measurement = await runPage( url, html, 'static' );
				const { rgb, giImages, ptImages, stability, ...metrics } = measurement;
				if ( ptImages ) {

					pathReference = { ...references.static, rgb: ptImages.at( - 1 ).rgb };
					report.reference = ptImages.map( ( { spp, rgb } ) => ( { spp, quality: scoreBeauty( rgb, pathReference ) } ) );
					await saveImage( 'path-reference', pathReference.rgb );
					await writeFile( resolve( output, 'path-reference-linear.json' ), JSON.stringify( { width, height, ptImages } ) );

				}

				if ( giImages ) {

					result.convergence = giImages.map( ( { frames, rgb } ) => ( { frames, quality: scoreBeauty( rgb, pathReference ) } ) );
					const interior = result.convergence.at( - 1 ).quality.Interior;
					if ( name === 'surface' && interior?.referenceMeanRadiance > 1e-4 && interior.meanRadiance === 0 ) {

						throw new Error( 'Surface capture is black despite a lit reference; check the benchmark lighting context and capture.' );

					}

					await saveImage( name, giImages.at( - 1 ).rgb );
					await writeFile( resolve( output, name + '-linear.json' ), JSON.stringify( { width, height, giImages } ) );

				}

				Object.assign( result, metrics );
				if ( result.windows ) {

					const values = result.windows.map( entry => entry.impliedMs ).sort( ( a, b ) => a - b );
					const upper = Math.floor( values.length / 2 );
					result.medianMs = ( values[ upper ] + values[ Math.floor( ( values.length - 1 ) / 2 ) ] ) / 2;
					if ( maxMs !== null ) result.meetsBudget = result.medianMs <= maxMs;

				}

				if ( rgb ) {

					if ( references.static ) result.quality = scoreReference( rgb, references.static, room.boxes );
					if ( stability ) result.stability = scoreStability( stability, references.static, room.boxes );
					await writeFile( resolve( output, name + '-linear.json' ), JSON.stringify( { width, height, rgb } ) );
					await saveImage( name, rgb );

				}

			}

			if ( stage === 'recovery' || stage === 'all' ) {

				result.recovery = {};
				for ( const scenario of scenarios ) {

					console.log( 'Running', name, scenario );
					const scenarioHTML = scenario === 'light' ? patch( source, method, overrides, initialLight ) : html;
					const { adapter, parameters, baseline, checkpoints, stability } = await runPage( url, scenarioHTML, scenario );
					const reference = references[ scenario ] ?? references.static;
					const boxes = scenario === 'move' ? movedRoom.boxes : room.boxes;
					result.adapter ??= adapter;
					result.parameters ??= parameters;
					result.recovery[ scenario ] = {
						geometry: scenario === 'move' && method === 'surfels' ? 'Rigid transform BVH refit' : undefined,
						before: baseline ? scoreReference( baseline, references.static, room.boxes ) : undefined,
						stability: stability ? scoreStability( stability, reference, boxes ) : undefined,
						checkpoints: checkpoints.map( ( { rgb, ...metrics } ) => ( {
							...metrics,
							quality: scoreReference( rgb, reference, boxes ),
							revealed: scenario === 'reveal' ? scoreReference( rgb, reference, boxes, revealed ) : undefined
						} ) )
					};

					const last = checkpoints.at( - 1 );
					await saveImage( name + '-' + scenario + '-first', checkpoints[ 0 ].rgb );
					await saveImage( name + '-' + scenario + '-last', last.rgb );
					await writeFile( resolve( output, name + '-' + scenario + '-linear.json' ), JSON.stringify( { width, height, checkpoints } ) );

				}

			}

			await writeFile( resolve( output, 'results.json' ), JSON.stringify( report, null, 2 ) + '\n' );
			console.log( JSON.stringify( { name, windows: result.windows, interior: result.quality?.Interior, edges: result.quality?.Edges } ) );

		}

	} finally {

		await browser?.close();
		server.close();

	}

	async function runPage( url, html, scenario ) {

		const page = await browser.newPage();
		const errors = [];

		try {

			page.on( 'pageerror', error => errors.push( error.message ) );
			page.on( 'console', message => {

				if ( /GPUValidationError|GPUInternalError|device.*lost|THREE\.TSL:.*Error/i.test( message.text() ) ) errors.push( message.text() );

			} );
			await page.setViewport( { width, height, deviceScaleFactor: 1 } );
			await page.setRequestInterception( true );
			page.on( 'request', request => request.url() === url ? request.respond( { contentType: 'text/html', body: html } ) : request.continue() );
			await page.goto( url, { waitUntil: 'domcontentloaded' } );
			await page.waitForFunction( 'window.giComparison !== undefined', { timeout: 30000 } );
			const result = await page.evaluate( measure, { width, height, stage, frames, stabilityFrames, seconds, rounds, scenario, captureFrames, revealCamera, emitterName, emitterOffset, pointLight, scene, ...checkpointParams, tracePath: convergence && pathReference === undefined } );
			if ( errors.length ) throw new Error( errors.join( '\n' ) );
			return result;

		} catch ( error ) {

			if ( errors.length ) throw new Error( errors.join( '\n' ), { cause: error } );
			throw error;

		} finally {

			await page.close();

		}

	}

}

function patch( source, method, settings, fixture ) {

	const replacements = fixture && method !== 'surface' ? [
		[ sceneSelection, sceneSelection + roomModule( fixture ) ],
		[ 'await loadGIScene( preset )', 'createLightingRoom()' ],
	] : [];
	let expose = method === 'surface' ? 'window.giComparison = { renderer, animate, THREE' : 'window.giComparison = { renderer, animate, THREE, preset: preset.id';
	if ( convergence ) {

		const model = { cards: 'cardRoot', surfels: 'root', vxgi: 'model', surface: 'root' }[ method ];
		expose += `, camera, model: ${ model }`;
		if ( method === 'surface' ) expose += ', preset: \'room\'';
		replacements.push( [ 'import * as THREE from \'three/webgpu\';', 'import * as THREE from \'three/webgpu\'; import { createGIPathTracer } from \'three/addons/lighting/GIReference.js\';' ] );
		expose += ', createGIPathTracer';

	}

	if ( fixture ) expose += ', setCamera: pose => frameLightingRoom( camera, controls, pose )';
	if ( method === 'surface' ) {

		replacements.push(
			[ 'const CAPACITY = 65536;', roomModule( fixture ) + '\nconst CAPACITY = 65536;' ],
			[ 'const root = createCornellBox();', 'const root = createLightingRoom();' ],
			[ 'frameGIScene( camera, controls, root.userData.camera );', 'frameLightingRoom( camera, controls );' ],
			[ 'sampleEnvironment: ( direction ) => cubeTexture( skyTexture, direction ).level( 0 ).rgb,', 'sampleEnvironment: () => vec3( 0 ),' ],
			[ 'const { north, declination } = root.userData.sun;', '' ],
			[ 'giSun = setupGISun( scene, renderer, root, north, declination );', 'giSun = { update() {} }; scene.add( new THREE.AmbientLight( 0xffffff, 0 ) );' ],
			[ 'renderPipeline = new THREE.RenderPipeline( renderer );', 'renderPipeline = new THREE.RenderPipeline( renderer ); renderPipeline.outputColorTransform = false;' ],
			[ 'renderer.setAnimationLoop( animate );', `
				for ( const [ key, value ] of Object.entries( ${ JSON.stringify( settings ) } ) ) {

					if ( ! ( key in params ) ) throw new Error( 'Unknown surface setting: ' + key );
					params[ key ] = value;

				}
				${ expose }, parameters: { ...params } };
			` ]
		);

	} else if ( method === 'vxgi' ) {

		replacements.push(
			[ 'renderer.setAnimationLoop( animate );', '' ],
			[ 'giPass.continuous = true;', `giPass.continuous = true;
				${ vxgiSettings( settings ) }` ],
			[ 'window.addEventListener( \'resize\', onWindowResize );', `params.animate = false;
				${ fixture ? `params.output = ${ convergence ? 0 : 2 }; updatePostprocessing(); renderPipeline.outputColorTransform = false;` : '' }
				${ expose }, object: name => model.getObjectByName( name ), lightChanged: () => invalidateDirectLight(), prepareMove: object => giPass.volume.setDynamic( object ), stats: () => giPass.volume.stats,
				parameters: { directionalRadiance: giPass.volume.directionalRadiance, resolution: giPass.volume.resolution, voxelSize: giPass.volume.voxelSize, levelCount: giPass.volume.levelCount, coneCount: giPass.coneCount.value, coneAngle: giPass.coneAngle.value } };` ]
		);

	} else {

		const exposesRoom = method === 'surfels' ? 'root' : 'cardRoot';
		expose += `, parameters: { ...params }, object: name => ${ exposesRoom }.getObjectByName( name )`;
		if ( method === 'cards' ) expose += ', lightChanged: () => lightRevision.value ++, stats: () => typeof atlasStats === "undefined" ? null : atlasStats';

		if ( fixture ) replacements.push(
			[ 'renderPipeline = new THREE.RenderPipeline( renderer );', 'renderPipeline = new THREE.RenderPipeline( renderer ); renderPipeline.outputColorTransform = false;' ]
		);
		replacements.push(
			[ 'renderer.setAnimationLoop( animate );', `
				for ( const [ key, value ] of Object.entries( ${ JSON.stringify( settings ) } ) ) {

					if ( ! ( key in params ) ) throw new Error( 'Unknown ${ method } setting: ' + key );
					params[ key ] = value;

				}
				${ fixture && ! convergence ? 'params.view = \'Irradiance\'; setView();' : '' }
				${ expose } };
			` ]
		);

	}

	const html = source.replaceAll( '../build/three.webgpu.js', '../src/Three.WebGPU.js' ).replaceAll( '../build/three.tsl.js', '../src/Three.TSL.js' );
	return replaceSource( html, replacements );

}

function validateBudget( method, settings ) {

	const positive = value => Number.isInteger( value ) && value > 0;
	if ( method === 'surfels' && settings.rays !== undefined && ! positive( settings.rays ) ) throw new Error( 'The surfel ray budget must be a positive integer.' );
	if ( method === 'cards' ) {

		const { atlasUpdateBudget, probeRayBudget } = settings;
		if ( atlasUpdateBudget !== undefined && atlasUpdateBudget !== 0 && ! positive( atlasUpdateBudget ) ) throw new Error( 'The atlas update budget must be a non-negative integer.' );
		if ( probeRayBudget !== undefined && ( ! Number.isInteger( probeRayBudget ) || probeRayBudget < 128 || probeRayBudget > ( 1 << 20 ) ) ) throw new Error( 'The card probe ray budget must be in [128, 1048576].' );

	}

}

function vxgiSettings( settings ) {

	const defaults = {
		directionalRadiance: value => typeof value === 'boolean',
		coneCount: value => Number.isInteger( value ) && value >= 1 && value <= 16,
		coneAngle: value => Number.isFinite( value ) && value > 0 && value < 180,
		resolution: value => Number.isInteger( value ) && value >= 16 && value <= 128 && value % 4 === 0,
		levelCount: value => Number.isInteger( value ) && value >= 1 && value <= 8,
		voxelSize: value => Number.isFinite( value ) && value > 0
	};

	return Object.entries( settings ).map( ( [ key, value ] ) => {

		if ( ! Object.hasOwn( defaults, key ) || ! defaults[ key ]( value ) ) throw new Error( 'Invalid VXGI setting: ' + key );
		const target = key === 'coneCount' || key === 'coneAngle' ? `giPass.${ key }.value` : `giPass.volume.${ key }`;
		return `${ target } = ${ JSON.stringify( value ) };`;

	} ).join( '\n' );

}

async function measure( { width, height, stage, frames, stabilityFrames, seconds, rounds, scenario, captureFrames, revealCamera, emitterName, emitterOffset, pointLight, scene, giCheckpoints, ptCheckpoints, ptBounces, tracePath } ) {

	const { renderer, animate, THREE, setCamera, object, prepareMove, lightChanged, stats, parameters, preset, camera, model, createGIPathTracer } = window.giComparison;
	if ( scene !== undefined && scene !== preset ) throw new Error( 'Unknown example scene: ' + scene );
	renderer.info.autoReset = false;
	const device = renderer.backend.device;
	const { vendor, architecture, description, isFallbackAdapter } = device?.adapterInfo ?? {};
	if ( ! vendor || isFallbackAdapter || /swiftshader|llvmpipe|lavapipe|software/i.test( `${ vendor } ${ architecture } ${ description }` ) ) throw new Error( 'Hardware WebGPU is required.' );
	device.pushErrorScope( 'validation' );
	const errors = [];
	device.addEventListener( 'uncapturederror', event => errors.push( event.error.message ) );

	const result = { adapter: { vendor, architecture, description }, parameters };
	const target = new THREE.RenderTarget( width, height, { type: THREE.HalfFloatType, depthBuffer: false } );
	let frame = 0;
	const batchSize = 4;

	function render() {

		renderer.info.reset();
		renderer._nodes.nodeFrame.update();
		renderer.info.frame = renderer._nodes.nodeFrame.frameId;
		animate( frame ++ * ( 1000 / 60 ) );

	}

	async function batch( count ) {

		for ( let i = 0; i < count; i ++ ) render();
		await device.queue.onSubmittedWorkDone();

	}

	async function advance( to ) {

		while ( frame < to ) await batch( Math.min( batchSize, to - frame ) );

	}

	async function read() {

		const pixels = await renderer.readRenderTargetPixelsAsync( target, 0, 0, width, height );
		const rgb = [];
		for ( let i = 0; i < pixels.length; i += 4 ) {

			for ( let c = 0; c < 3; c ++ ) rgb.push( THREE.DataUtils.fromHalfFloat( pixels[ i + c ] ) );

		}

		return rgb;

	}

	async function readStability( previous ) {

		const delta = new Array( previous.length ).fill( 0 );
		const level = new Array( previous.length ).fill( 0 );
		for ( let i = 0; i < stabilityFrames; i ++ ) {

			await batch( 1 );
			const next = await read();
			for ( let n = 0; n < previous.length; n ++ ) {

				delta[ n ] += Math.abs( next[ n ] - previous[ n ] ) / stabilityFrames;
				level[ n ] += ( next[ n ] + previous[ n ] ) / ( 2 * stabilityFrames );

			}

			previous = next;

		}

		return { delta, level };

	}

	try {

		renderer.setRenderTarget( target );
		await device.queue.onSubmittedWorkDone();
		if ( scenario === 'reveal' ) setCamera( revealCamera );
		const moved = scenario === 'move' ? object( emitterName ) : null;
		const point = scenario === 'light' ? object( pointLight.name ) : null;
		if ( moved ) prepareMove?.( moved );

		if ( scenario !== 'static' ) {

			await advance( frames );
			if ( moved || point ) result.baseline = await read();

			let elapsed = 0;
			const start = performance.now();
			if ( scenario === 'reveal' ) setCamera();
			if ( moved ) moved.position.add( new THREE.Vector3( ...emitterOffset ) );
			if ( point ) {

				point.intensity = pointLight.intensity;
				lightChanged?.();

			}

			elapsed += performance.now() - start;
			result.checkpoints = [];
			for ( const offset of captureFrames ) {

				const checkpoint = performance.now();
				await advance( frames + offset );
				elapsed += performance.now() - checkpoint;
				const rgb = await read();
				result.checkpoints.push( { frames: offset, elapsed, rgb } );

			}

			if ( stabilityFrames > 0 ) result.stability = await readStability( result.checkpoints.at( - 1 ).rgb );

		} else if ( stage === 'convergence' ) {

			result.giImages = [];
			for ( const frames of giCheckpoints ) {

				await advance( frames );
				result.giImages.push( { frames, rgb: await read() } );

			}

			if ( tracePath ) {

				renderer.setRenderTarget( null );
				const tracer = await createGIPathTracer( renderer, ptBounces );
				const scene = new THREE.Scene();
				scene.background = new THREE.Color( 0 );
				scene.add( model.clone() );
				tracer.adaptiveFrameBudget = false;
				tracer.synchronizeRenderSize = false;
				tracer.setSize( width, height );
				tracer.frameBudget = width * height * 16;
				camera.updateMatrixWorld();
				await tracer.setScene( scene, camera.clone() );

				try {

					result.ptImages = [];
					for ( const spp of ptCheckpoints ) {

						tracer.maxSamples = spp;
						let counts;
						const deadline = performance.now() + 240000;
						do {

							for ( let i = 0; i < batchSize; i ++ ) {

								renderer._nodes.nodeFrame.update();
								tracer.renderSample();

							}

							await device.queue.onSubmittedWorkDone();
							counts = await tracer.getSampleCountsAsync();
							if ( performance.now() > deadline ) throw new Error( 'Path tracing timed out at ' + JSON.stringify( counts ) );

						} while ( counts.min < spp );

						tracer.renderTo( target, { output: 'accumulated' } );
						result.ptImages.push( { spp, rgb: await read() } );

					}

				} finally {

					tracer.dispose();

				}

			}

		} else {

			if ( stage !== 'timing' ) {

				await advance( frames );
				result.rgb = await read();
				if ( stabilityFrames > 0 ) result.stability = await readStability( result.rgb );

			}

			if ( stage === 'timing' || stage === 'all' ) {

				await batch( batchSize );
				const warmupEnd = performance.now() + 4000;
				do {

					await batch( batchSize );

				} while ( performance.now() < warmupEnd );

				result.warmFrames = frame;
				result.windows = [];
				for ( let round = 0; round < rounds; round ++ ) {

					let completed = 0;
					const start = performance.now();
					do {

						await batch( batchSize );
						completed += batchSize;

					} while ( performance.now() - start < seconds * 1000 );

					const elapsed = performance.now() - start;
					result.windows.push( { completed, seconds: elapsed / 1000, fps: 1000 * completed / elapsed, impliedMs: elapsed / completed } );

				}

				if ( stage === 'timing' && scene === undefined ) result.rgb = await read();

			}

			result.stats = stats?.();
			result.drawCalls = renderer.info.render.drawCalls;
			result.triangles = renderer.info.render.triangles;

		}

	} finally {

		renderer.setRenderTarget( null );
		target.dispose();

	}

	const error = await device.popErrorScope();
	if ( error ) errors.push( error.message );
	if ( errors.length ) throw new Error( errors.join( '\n' ) );
	return result;

}
