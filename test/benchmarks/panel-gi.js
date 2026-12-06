// Run with PUPPETEER_EXECUTABLE_PATH=/path/to/Chrome node test/benchmarks/panel-gi.js
// --stage=reference|quality|timing|all --output=/tmp/panel-gi-study
// Run separately on an idle hardware GPU. The CPU reference can be cached between runs.
import puppeteer from 'puppeteer';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../../utils/server.js';
import { traceReference } from './panel-gi/reference.js';

const option = ( name, fallback ) => process.argv.find( value => value.startsWith( `--${ name }=` ) )?.slice( name.length + 3 ) ?? fallback;
const stage = option( 'stage', 'all' );
const output = resolve( option( 'output', '/tmp/panel-gi-study' ) );
const frames = Number( option( 'frames', 850 ) );
const seconds = Number( option( 'seconds', 5 ) );
const rounds = Number( option( 'rounds', 2 ) );
const filter = option( 'cases', '' ).split( ',' ).filter( Boolean );
const room = JSON.parse( await readFile( new URL( './panel-gi/room.json', import.meta.url ), 'utf8' ) );
const referenceFile = resolve( output, 'reference.json' );
const demo = '/examples/webgpu_panels_dynamic.html';

if ( ! [ 'reference', 'quality', 'timing', 'all' ].includes( stage ) ) throw new Error( 'Unknown benchmark stage.' );
if ( ! ( Number.isInteger( frames ) && frames > 0 && seconds > 0 && Number.isInteger( rounds ) && rounds > 0 ) ) throw new Error( 'Frame count, duration and round count must be positive.' );

const atlas = { label: 'atlas', params: { finalGather: false } };
const uniform = budget => ( { label: `uniform-${ budget / 1024 }k`, params: { adaptiveProbes: false, probeRayBudget: budget, screenTraces: false } } );
const adaptive = ( budget, screen = false ) => ( { label: `${ screen ? 'screen' : 'adaptive' }-${ budget / 1024 }k`, params: { adaptiveProbes: true, probeRayBudget: budget, screenTraces: screen } } );
const noHistory = [ 'accumulated.maxFrames.value = gatherChanged ? 1 : reset.value ? CHANGE_HISTORY : HISTORY;', 'accumulated.maxFrames.value = 1;' ];
const qualityCases = [
	atlas,
	{ ...atlas, label: 'atlas-no-sharing', edits: [[ 'const SHARE = 0.75;', 'const SHARE = 0;' ]] },
	{ ...atlas, label: 'atlas-fine', edits: [[ 'TEXEL = 0.2', 'TEXEL = 0.1' ]] },
	uniform( 16384 ),
	adaptive( 16384 ),
	adaptive( 16384, true ),
	{ ...uniform( 65536 ), edits: [[ 'const PROBE_TILE = 16', 'const PROBE_TILE = 8' ]] },
	{ ...uniform( 16384 ), label: 'uniform-native-16k', params: { ...uniform( 16384 ).params, downsample: 0 } },
	{ ...uniform( 16384 ), label: 'uniform-no-history-16k', edits: [ noHistory ] },
	{ ...atlas, label: 'atlas-no-history', edits: [ noHistory ] },
];
const timingCases = [ atlas, ...[ 65536, 262144 ].flatMap( budget => [ uniform( budget ), adaptive( budget ), adaptive( budget, true ) ] ) ];

await mkdir( output, { recursive: true } );
let reference;
if ( stage === 'reference' || stage === 'all' || stage === 'quality' ) {

	try {

		reference = JSON.parse( await readFile( referenceFile, 'utf8' ) );

	} catch ( error ) {

		if ( error.code !== 'ENOENT' ) throw error;
		reference = traceReference( room, 320, 180, 256 );
		await writeFile( referenceFile, JSON.stringify( reference ) );

	}

}

if ( stage !== 'reference' ) await run();

async function run() {

	const root = fileURLToPath( new URL( '../../', import.meta.url ) );
	const server = createServer( { root } );
	const source = await readFile( resolve( root, 'examples/webgpu_panels_dynamic.html' ), 'utf8' );
	await new Promise( resolve => server.listen( 0, '127.0.0.1', resolve ) );
	const origin = `http://127.0.0.1:${ server.address().port }`;
	let browser;

	try {

		browser = await puppeteer.launch( { headless: false, args: [ '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-software-rasterizer', '--disable-background-timer-throttling', '--disable-renderer-backgrounding' ] } );

		if ( stage === 'quality' || stage === 'all' ) await runCases( true, qualityCases, 320, 180 );
		if ( stage === 'timing' || stage === 'all' ) await runCases( false, timingCases, 1280, 720 );

	} finally {

		await browser?.close();
		server.close();

	}

	async function runCases( quality, cases, width, height ) {

		const results = {};
		for ( const settings of cases ) {

			if ( filter.length && ! filter.includes( settings.label ) ) continue;
			console.log( 'Running', settings.label );
			const page = await browser.newPage();
			try {

				const errors = [];
				page.on( 'pageerror', error => errors.push( error.message ) );
				page.on( 'console', message => {

					if ( /GPUValidationError|GPUInternalError|THREE\.TSL:.*Error/i.test( message.text() ) ) errors.push( message.text() );

				} );
				await page.setViewport( { width, height, deviceScaleFactor: 1 } );
				await page.setRequestInterception( true );
				const html = patch( source, quality, settings );
				page.on( 'request', request => {

					if ( request.url() === origin + demo ) request.respond( { contentType: 'text/html', body: html } );
					else request.continue();

				} );
				await page.goto( origin + demo, { waitUntil: 'domcontentloaded' } );
				await page.waitForFunction( 'window.panelStudy !== undefined', { timeout: 60000 } );
				const result = await page.evaluate( measure, { quality, frames, seconds, rounds, width, height } );
				if ( errors.length > 0 ) throw new Error( errors.join( '\n' ) );

				if ( quality ) {

					result.error = score( result.rgb, reference );
					await writeFile( resolve( output, `${ settings.label }-linear.json` ), JSON.stringify( { width, height, rgb: result.rgb } ) );
					delete result.rgb;

				} else {

					await page.addStyleTag( { content: 'body > :not(canvas) { visibility: hidden !important; }' } );
					await page.screenshot( { path: resolve( output, `${ settings.label }-sponza.png` ) } );

				}

				results[ settings.label ] = result;
				await writeFile( resolve( output, quality ? 'quality.json' : 'timing.json' ), JSON.stringify( results, null, 2 ) + '\n' );
				console.log( JSON.stringify( { label: settings.label, ...result } ) );

			} finally {

				await page.close();

			}

		}

	}

}

function patch( source, quality, { params, edits = [] } ) {

	const load = 'const gltf = await new GLTFLoader().loadAsync( SPONZA_URL );';
	const replacements = [
		[ 'renderer.setAnimationLoop( animate );', 'window.panelStudy = { renderer, animate, THREE };' ],
		[ 'const detailCounter = new THREE.StorageBufferAttribute', `window.readStudyProbes = async () => {
			if ( ! finalGather.value ) return { primary: 0, detail: 0, rays: 0 };
			const tile = probeTile.value;
			const count = Math.ceil( screenSize.value.x / tile ) * Math.ceil( screenSize.value.y / tile );
			const data = new Float32Array( await renderer.getArrayBufferAsync( probeAttribute, null, 0, ( adaptive.value ? 2 : 1 ) * count * 80 ) );
			let primary = 0, detail = 0;
			for ( let i = 0; i < data.length; i += 20 ) {
				if ( data[ i + 3 ] <= 0 ) continue;
				if ( i / 20 < count ) primary++; else detail++;
			}
			return { primary, detail, tile, rays: ( primary + detail ) * RAYS_PER_PROBE };
		};
		const detailCounter = new THREE.StorageBufferAttribute` ],
		...edits,
	];

	if ( quality ) {

		replacements.push(
			[ 'camera.position.set( - 10.25, 5, 0.4 );', `camera.position.set( ${ room.camera.eye.join( ',' ) } );` ],
			[ 'controls.lookAt( 0, 4, 0 );', `controls.lookAt( ${ room.camera.target.join( ',' ) } );` ],
			[ 'new THREE.PerspectiveCamera( 50,', `new THREE.PerspectiveCamera( ${ room.camera.fov },` ],
			[ load, `
				const gltf = { scene: new THREE.Group() };
				for ( const box of ${ JSON.stringify( room.boxes ) } ) {
					const size = box.max.map( ( value, i ) => value - box.min[ i ] );
					const material = new THREE.MeshStandardMaterial( {
						color: new THREE.Color().setRGB( ...box.albedo ),
						emissive: new THREE.Color().setRGB( ... ( box.emission ?? [ 0, 0, 0 ] ) ),
						roughness: 1
					} );
					const mesh = new THREE.Mesh( new THREE.BoxGeometry( ...size ), material );
					mesh.position.set( ...box.max.map( ( value, i ) => ( value + box.min[ i ] ) / 2 ) );
					gltf.scene.add( mesh );
				}
				sky.visible = false;
				Object.assign( params, ${ JSON.stringify( { ...params, view: 'Irradiance' } ) } );
			` ],
			[ 'sunIrradiance.value.copy( sun.color ).multiplyScalar( sun.intensity );', 'sun.intensity = 0; sunIrradiance.value.setRGB( 0, 0, 0 );' ],
			[ 'pipeline = renderPipeline = new THREE.RenderPipeline( renderer );', 'pipeline = renderPipeline = new THREE.RenderPipeline( renderer ); pipeline.outputColorTransform = false;' ],
		);

	} else {

		replacements.push( [ load, `Object.assign( params, ${ JSON.stringify( params ) } ); ${ load }` ] );

	}

	let html = source.replaceAll( '../build/three.webgpu.js', '../src/Three.WebGPU.js' ).replaceAll( '../build/three.tsl.js', '../src/Three.TSL.js' );
	for ( const [ marker, replacement ] of replacements ) {

		if ( ! html.includes( marker ) ) throw new Error( 'Panel example entry point changed: ' + marker );
		html = html.replace( marker, replacement );

	}

	return html;

}

async function measure( { quality, frames, seconds, rounds, width, height } ) {

	const { renderer, animate, THREE } = window.panelStudy;
	const device = renderer.backend.device;
	const { vendor, architecture, description, isFallbackAdapter } = device?.adapterInfo ?? {};
	if ( ! vendor || isFallbackAdapter || /swiftshader|llvmpipe|lavapipe|software/i.test( `${ vendor } ${ architecture } ${ description }` ) ) throw new Error( 'Hardware WebGPU is required.' );
	const errors = [];
	device.addEventListener( 'uncapturederror', event => errors.push( event.error.message ) );
	device.pushErrorScope( 'validation' );

	let frame = 0;
	const batchSize = 4;
	const batch = async () => {

		for ( let i = 0; i < batchSize; i ++ ) render();
		await device.queue.onSubmittedWorkDone();

	};

	function render() {

		renderer.info.reset();
		renderer._nodes.nodeFrame.update();
		renderer.info.frame = renderer._nodes.nodeFrame.frameId;
		animate( frame ++ * ( 1000 / 60 ) );

	}

	const result = { adapter: { vendor, architecture, description }, width, height };
	if ( quality ) {

		while ( frame + batchSize < frames ) await batch();
		while ( frame < frames - 1 ) render();
		const target = new THREE.RenderTarget( width, height, { type: THREE.HalfFloatType, depthBuffer: false } );
		renderer.setRenderTarget( target );
		render();
		renderer.setRenderTarget( null );
		await device.queue.onSubmittedWorkDone();

		const pixels = await renderer.readRenderTargetPixelsAsync( target, 0, 0, width, height );
		result.frames = frame;
		result.rgb = [];
		for ( let i = 0; i < pixels.length; i += 4 ) {

			for ( let c = 0; c < 3; c ++ ) result.rgb.push( THREE.DataUtils.fromHalfFloat( pixels[ i + c ] ) );

		}

		target.dispose();

	} else {

		const warmupEnd = performance.now() + 4000;
		do {

			await batch();

		} while ( performance.now() < warmupEnd );

		result.timings = [];
		for ( let round = 0; round < rounds; round ++ ) {

			const start = performance.now();
			let completed = 0;
			do {

				await batch();
				completed += batchSize;

			} while ( performance.now() - start < seconds * 1000 );

			const elapsed = performance.now() - start;
			result.timings.push( { completed, seconds: elapsed / 1000, fps: 1000 * completed / elapsed, impliedMs: elapsed / completed } );

		}

	}

	result.probes = await window.readStudyProbes();
	const error = await device.popErrorScope();
	if ( error ) errors.push( error.message );
	if ( errors.length ) throw new Error( errors.join( '\n' ) );
	return result;

}

function score( pixels, { width, height, rgb, surfaces } ) {

	if ( pixels.length !== rgb.length || pixels.some( value => ! Number.isFinite( value ) ) ) throw new Error( 'Invalid linear readback.' );
	const results = {};
	for ( const region of [ 'Interior', 'Edges', ...room.boxes.map( box => box.name ) ] ) {

		let error = 0, signal = 0, count = 0;
		for ( let i = width; i < width * ( height - 1 ); i ++ ) {

			if ( i % width === 0 || i % width === width - 1 ) continue;
			const surface = surfaces[ i ];
			if ( surface < 0 || room.boxes[ surface ].emission ) continue;
			const edge = [ i - 1, i + 1, i - width, i + width ].some( j => surfaces[ j ] !== surface );
			if ( region === 'Edges' ? ! edge : edge || ( region !== 'Interior' && room.boxes[ surface ].name !== region ) ) continue;
			for ( let c = 0; c < 3; c ++ ) {

				error += Math.abs( pixels[ i * 3 + c ] - rgb[ i * 3 + c ] );
				signal += rgb[ i * 3 + c ];

			}

			count ++;

		}

		if ( count > 0 && signal > 0 ) results[ region ] = { pixels: count, normalizedMAE: error / signal };

	}

	return results;

}
