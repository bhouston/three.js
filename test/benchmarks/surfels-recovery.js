// PUPPETEER_EXECUTABLE_PATH=/path/to/Chrome node test/benchmarks/surfels-recovery.js
// Optional --trials=3 --width=1280 --height=720 --seconds=8 --target=15
//          --output=/tmp/surfels-recovery.json
// Timed windows include the full render loop and queue drain. Readback happens between windows.
import puppeteer from 'puppeteer';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from '../../utils/server.js';

const option = ( key, fallback ) => Number( process.argv.find( arg => arg.startsWith( `--${ key }=` ) )?.split( '=' )[ 1 ] ?? fallback );
const width = option( 'width', 1280 ), height = option( 'height', 720 );
const trials = option( 'trials', 3 ), seconds = option( 'seconds', 8 );
const warmFrames = option( 'warm-frames', 600 ), referenceFrames = option( 'reference-frames', 960 );
const target = option( 'target', 15 );
const output = process.argv.find( arg => arg.startsWith( '--output=' ) )?.slice( 9 );
const root = fileURLToPath( new URL( '../../', import.meta.url ) );
const example = '/examples/webgpu_surfels_dynamic.html';
const cases = [ 'Sun step', 'Camera reveal' ];
const modes = [ 'Guided', 'Guided + Sharing' ];

function installBenchmark( renderer, params, controls, camera, animate, readTargets, THREE ) {

	const device = renderer.backend.device;
	const { vendor, architecture, device: model, description, isFallbackAdapter } = device?.adapterInfo ?? {};
	const adapter = { vendor, architecture, model, description };
	if ( ! vendor || isFallbackAdapter || /swiftshader|llvmpipe|lavapipe|software/i.test( JSON.stringify( adapter ) ) ) {

		throw new Error( 'A hardware WebGPU adapter is required.' );

	}

	const queue = device.queue;
	let active;
	renderer.setAnimationLoop( timestamp => {

		if ( ! active ) return;
		const batch = active;
		if ( batch.frames >= batch.limit || performance.now() >= batch.deadline ) {

			active = null;
			queue.onSubmittedWorkDone().then( () => batch.finish( { seconds: ( performance.now() - batch.start ) / 1000, frames: batch.frames } ), batch.reject );
			return;

		}

		if ( batch.pending >= 2 ) return;
		animate( timestamp );
		batch.frames ++;
		if ( batch.frames % 4 === 0 ) {

			batch.pending ++;
			queue.onSubmittedWorkDone().then( () => batch.pending --, batch.reject );

		}

	} );

	const run = ( { seconds = Infinity, frames = Infinity } ) => new Promise( ( finish, reject ) => {

		const start = performance.now();
		active = { deadline: start + seconds * 1000, limit: frames, start, finish, reject, pending: 0, frames: 0 };

	} );

	let oldView;
	const readDepth = target => renderer.readRenderTargetPixelsAsync( target, 0, 0, target.width, target.height );
	const snapshot = async () => ( {
		depth: await readDepth( readTargets().depth ),
		inverseProjection: camera.projectionMatrixInverse.clone(),
		world: camera.matrixWorld.clone(),
		view: camera.matrixWorldInverse.clone(),
		projection: camera.projectionMatrix.clone()
	} );
	const position = new THREE.Vector3(), oldDepth = new THREE.Vector3();
	function visibleBefore( x, y, depth, w, h, current ) {

		position.set( 2 * ( x + 0.5 ) / w - 1, 1 - 2 * ( y + 0.5 ) / h, depth )
			.applyMatrix4( current.inverseProjection ).applyMatrix4( current.world ).applyMatrix4( oldView.view );

		if ( position.z >= 0 ) return false;
		const distance = - position.z;
		position.applyMatrix4( oldView.projection );

		const u = Math.floor( ( position.x + 1 ) * w / 2 ), v = Math.floor( ( 1 - position.y ) * h / 2 );
		if ( u < 0 || u >= w || v < 0 || v >= h ) return false;
		const previousDistance = - oldDepth.set( position.x, position.y, oldView.depth[ v * w + u ] ).applyMatrix4( oldView.inverseProjection ).z;
		return Math.abs( distance - previousDistance ) < Math.max( 0.12, distance * 0.015 );

	}

	async function sample( revealOnly = false ) {

		const { irradiance } = readTargets();
		const { width: w, height: h } = irradiance;
		const current = await snapshot();
		const pixels = await renderer.readRenderTargetPixelsAsync( irradiance, 0, 0, w, h );
		const luma = [];
		for ( let y = 2; y < h; y += 4 ) {

			for ( let x = 2; x < w; x += 4 ) {

				const i = y * w + x;
				if ( current.depth[ i ] >= 1 || ( revealOnly && visibleBefore( x, y, current.depth[ i ], w, h, current ) ) ) {

					luma.push( null );
					continue;

				}

				const offset = i * 4;
				const fromHalf = THREE.DataUtils.fromHalfFloat;
				luma.push( 0.2126 * fromHalf( pixels[ offset ] ) + 0.7152 * fromHalf( pixels[ offset + 1 ] ) + 0.0722 * fromHalf( pixels[ offset + 2 ] ) );

			}

		}

		return luma;

	}

	async function apply( scenario ) {

		if ( scenario === 'Sun step' ) {

			params.azimuth = 46;
			params.altitude = 37;

		} else {

			oldView = await snapshot();
			camera.position.set( 8, 5, 0.4 );
			controls.lookAt( 0, 4, 0 );

		}

	}

	window.surfelBenchmark = { adapter, params, run, apply, sample };

}

function error( image, reference ) {

	let deviation = 0, energy = 0, count = 0;
	for ( let i = 0; i < image.length; i ++ ) {

		if ( image[ i ] === null || reference[ i ] === null ) continue;
		deviation += Math.abs( image[ i ] - reference[ i ] );
		energy += reference[ i ];
		count ++;

	}

	if ( count === 0 || energy === 0 || ! Number.isFinite( deviation ) ) throw new Error( 'Invalid irradiance readback.' );
	return { error: 100 * deviation / energy, samples: count };

}

const source = await readFile( root + example, 'utf8' );
const loop = 'renderer.setAnimationLoop( animate );';
const outputNode = 'renderPipeline = new THREE.RenderPipeline( renderer );';
if ( ! source.includes( loop ) || ! source.includes( outputNode ) ) throw new Error( 'Missing surfel benchmark hooks.' );
const html = source
	.replaceAll( '../build/three.webgpu.js', '../src/Three.WebGPU.js' )
	.replaceAll( '../build/three.tsl.js', '../src/Three.TSL.js' )
	.replace( outputNode, 'window.surfelTargets = () => ( { irradiance: gatherTexture.renderTarget, depth: downsample._renderTarget } );\n' + outputNode )
	.replace( loop, `(${ installBenchmark })( renderer, params, controls, camera, animate, window.surfelTargets, THREE );` );

const server = createServer( { root } );
await new Promise( resolve => server.listen( 0, '127.0.0.1', resolve ) );
const origin = `http://127.0.0.1:${ server.address().port }`;
const results = { width, height, trials, seconds, warmFrames, referenceFrames, target, referenceChecks: [], recovery: [], throughput: [] };
let browser;
try {

	browser = await puppeteer.launch( { headless: false, args: [ '--disable-software-rasterizer', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--disable-background-timer-throttling', '--disable-renderer-backgrounding' ] } );
	const page = await browser.newPage();
	let failures = [];
	page.on( 'pageerror', err => failures.push( err.message ) );
	page.on( 'console', message => {

		if ( /GPUValidationError|GPUInternalError|device lost/i.test( message.text() ) ) failures.push( message.text() );

	} );
	await page.setViewport( { width, height, deviceScaleFactor: 1 } );
	await page.setRequestInterception( true );
	page.on( 'request', request => {

		if ( request.url() === origin + example ) return request.respond( { contentType: 'text/html', body: html } );
		return request.continue();

	} );

	async function load() {

		await page.goto( 'about:blank' );
		failures = [];
		await page.goto( origin + example, { waitUntil: 'domcontentloaded' } );
		await page.waitForFunction( () => window.surfelBenchmark !== undefined, { timeout: 120000 } );

	}

	function checkErrors() {

		if ( failures.length > 0 ) throw new Error( failures.join( '\n' ) );

	}

	for ( const scenario of cases ) {

		console.log( 'Reference', scenario );
		await load();
		const { adapter, reference, comparison } = await page.evaluate( async ( scenario, referenceFrames ) => {

			const { adapter, params, run, apply, sample } = window.surfelBenchmark;
			params.rays = 262144;
			params.sampling = 'Cosine';
			await run( { frames: 16 } );
			await apply( scenario );
			await run( { frames: referenceFrames } );
			const reveal = scenario === 'Camera reveal';
			const comparison = await sample( reveal );
			await run( { frames: 240 } );
			return { adapter, reference: await sample( reveal ), comparison };

		}, scenario, referenceFrames );
		results.adapter = adapter;
		results.referenceChecks.push( { scenario, ...error( comparison, reference ) } );
		console.log( 'Reference drift', results.referenceChecks.at( - 1 ) );
		checkErrors();

		for ( let n = 0; n < trials; n ++ ) {

			for ( const mode of n % 2 === 0 ? modes : [ ...modes ].reverse() ) {

				console.log( 'Trial', scenario, mode, n + 1 );
				await load();
				const raw = await page.evaluate( async ( { mode, scenario, seconds, warmFrames } ) => {

					const { params, run, apply, sample } = window.surfelBenchmark;
					params.sampling = mode;
					await run( { frames: warmFrames } );
					await apply( scenario );
					const samples = [];
					let elapsed = 0;
					while ( elapsed < seconds ) {

						const window = await run( { seconds: 0.5 } );
						elapsed += window.seconds;
						samples.push( { elapsed, frames: window.frames, image: await sample( scenario === 'Camera reveal' ) } );

					}

					return samples;

				}, { mode, scenario, seconds, warmFrames } );
				const samples = raw.map( ( { elapsed, frames, image } ) => ( { elapsed, frames, ...error( image, reference ) } ) );
				const crossing = samples.find( ( sample, i ) => sample.error <= target && samples[ i + 1 ]?.error <= target );
				const trial = { scenario, mode, trial: n + 1, recoveredAt: crossing?.elapsed ?? null, samples };
				results.recovery.push( trial );
				console.log( JSON.stringify( trial ) );
				checkErrors();

			}

		}

	}

	for ( const mode of process.argv.includes( '--skip-throughput' ) ? [] : modes ) {

		await load();
		const windows = await page.evaluate( async mode => {

			const { params, run } = window.surfelBenchmark;
			params.sampling = mode;
			await run( { frames: 480 } );
			const windows = [];
			for ( let i = 0; i < 3; i ++ ) windows.push( await run( { seconds: 5 } ) );
			return windows;

		}, mode );
		results.throughput.push( { mode, windows } );
		console.log( 'Throughput', mode, windows );
		checkErrors();

	}

} finally {

	if ( output ) await writeFile( output, JSON.stringify( results, null, 2 ) + '\n' );
	await browser?.close();
	server.close();

}
