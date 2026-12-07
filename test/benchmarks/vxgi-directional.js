// Run with PUPPETEER_EXECUTABLE_PATH=/path/to/Chrome node test/benchmarks/vxgi-directional.js
// Options: --cases=sponza-cached,sponza-continuous,sponza-moving-sun,room,courtyard
//          --seconds=5 --rounds=2 --width=1280 --height=720 --output=/tmp/vxgi-study
// Use an idle hardware GPU. Each timed window counts whole GPU-completed batches.
import puppeteer from 'puppeteer';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../../utils/server.js';

const option = ( name, fallback ) => process.argv.find( value => value.startsWith( `--${ name }=` ) )?.slice( name.length + 3 ) ?? fallback;
const defaults = 'sponza-cached,sponza-continuous,sponza-moving-sun,room,courtyard';
const cases = option( 'cases', defaults ).split( ',' ).filter( Boolean );
const output = resolve( option( 'output', '/tmp/vxgi-directional' ) );
const seconds = Number( option( 'seconds', 5 ) );
const rounds = Number( option( 'rounds', 2 ) );
const width = Number( option( 'width', 1280 ) );
const height = Number( option( 'height', 720 ) );

if ( cases.some( name => ! defaults.split( ',' ).includes( name ) ) ) throw new Error( 'Unknown VXGI test case.' );
if ( ! ( seconds > 0 && Number.isInteger( rounds ) && rounds > 0 ) ) throw new Error( 'The window duration and round count must be positive.' );

const root = fileURLToPath( new URL( '../../', import.meta.url ) );
const server = createServer( { root } );
await new Promise( resolve => server.listen( 0, '127.0.0.1', resolve ) );
const origin = `http://127.0.0.1:${ server.address().port }`;
await mkdir( output, { recursive: true } );

let browser;

try {

	browser = await puppeteer.launch( {
		headless: false,
		args: [ '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-software-rasterizer', '--disable-background-timer-throttling', '--disable-renderer-backgrounding' ]
	} );

	const qualityPage = await browser.newPage();
	await qualityPage.setViewport( { width: 900, height: 700 } );
	await qualityPage.goto( origin + '/test/benchmarks/vxgi-directional-reference.html' );
	await qualityPage.waitForFunction( 'window.vxgiReference !== undefined', { timeout: 60000 } );
	const reference = await qualityPage.evaluate( () => window.vxgiReference );
	if ( reference.error ) throw new Error( reference.error );
	await qualityPage.screenshot( { path: `${ output }/reference.png` } );
	await qualityPage.close();

	const report = { width, height, reference, timing: {} };
	await save();

	for ( const name of cases ) {

		report.timing[ name ] = {};

		for ( const directional of [ false, true ] ) {

			const mode = directional ? 'directional' : 'isotropic';
			console.log( 'Running', name, mode );
			const page = await browser.newPage();
			try {

				await page.setViewport( { width, height, deviceScaleFactor: 1 } );
				const errors = [];
				page.on( 'pageerror', error => errors.push( error.message ) );
				page.on( 'console', message => {

					if ( /GPUValidationError|GPUInternalError|THREE\.TSL:.*Error/i.test( message.text() ) ) errors.push( message.text() );

				} );
				const sponza = name.startsWith( 'sponza' );
				const filename = sponza ? 'webgpu_vxgi_dynamic.html' : 'webgpu_vxgi.html';
				let html = await readFile( `${ root }examples/${ filename }`, 'utf8' );
				html = html.replaceAll( '../build/three.webgpu.js', '../src/Three.WebGPU.js' ).replaceAll( '../build/three.tsl.js', '../src/Three.TSL.js' );
				html = replace( html, 'renderer.setAnimationLoop( animate );', '' );
				html = replace( html, 'animate: true', `animate: ${ ! sponza || name === 'sponza-moving-sun' }` );
				html = replace( html, 'giPass.continuous = true;', `giPass.continuous = ${ name !== 'sponza-cached' }; giPass.volume.directionalRadiance = ${ directional };` );
				html = replace( html, 'renderPipeline.outputNode = traaPass;', 'renderPipeline.outputNode = traaPass; window.vxgiBenchmark = { renderer, giPass, animate };' );

				if ( name === 'courtyard' ) {

					html = replace( html, 'scene.add( ceiling );', 'scene.remove( leftWall, rightWall, backWall );' );
					html = replace( html, '0xaaaaaa', '0x95b5e5' );

				}

				await page.setRequestInterception( true );
				page.on( 'request', request => {

					if ( request.url() === `${ origin }/examples/${ filename }` ) request.respond( { contentType: 'text/html', body: html } );
					else request.continue();

				} );
				await page.goto( `${ origin }/examples/${ filename }`, { waitUntil: 'domcontentloaded' } );
				await page.waitForFunction( 'window.vxgiBenchmark !== undefined', { timeout: 120000 } );
				const result = await page.evaluate( measure, { seconds, rounds } );
				if ( errors.length > 0 ) throw new Error( errors.join( '\n' ) );
				report.timing[ name ][ mode ] = result;
				await page.addStyleTag( { content: 'body > :not(canvas) { display: none !important; }' } );
				await page.screenshot( { path: `${ output }/${ name }-${ mode }.png` } );
				await save();

			} finally {

				await page.close();

			}

		}

	}

	async function save() {

		await writeFile( `${ output }/results.json`, JSON.stringify( report, null, 2 ) + '\n' );

	}

} finally {

	await browser?.close();
	server.close();

}

function replace( source, marker, replacement ) {

	if ( ! source.includes( marker ) ) throw new Error( 'Example entry point changed: ' + marker );
	return source.replace( marker, replacement );

}

async function measure( { seconds, rounds } ) {

	const { renderer, giPass, animate } = window.vxgiBenchmark;
	await renderer.init();
	if ( ! renderer.backend.isWebGPUBackend ) throw new Error( 'Hardware WebGPU is required.' );
	const device = renderer.backend.device;
	const { vendor, architecture, description, isFallbackAdapter } = device.adapterInfo;
	if ( ! vendor || isFallbackAdapter || /swiftshader|llvmpipe|lavapipe|software/i.test( `${ vendor } ${ architecture } ${ description }` ) ) throw new Error( 'Hardware WebGPU is required.' );

	device.pushErrorScope( 'validation' );
	const gpuErrors = [];
	device.addEventListener( 'uncapturederror', event => gpuErrors.push( event.error.message ) );
	const volume = giPass.volume;
	const filter = volume._filterRadiance.bind( volume );
	let filterDispatches = 0;
	volume._filterRadiance = renderer => {

		if ( volume.directionalRadiance ) filterDispatches += volume.levelCount - 1;
		filter( renderer );

	};

	let frame = 0;
	let injected = 0;
	let revoxelized = 0;
	const batchSize = 4;

	const batch = async () => {

		for ( let i = 0; i < batchSize; i ++ ) {

			renderer.info.reset();
			renderer._nodes.nodeFrame.update();
			renderer.info.frame = renderer._nodes.nodeFrame.frameId;
			animate( frame ++ * ( 1000 / 60 ) );
			injected += volume.stats.injectedVoxels > 0 ? 1 : 0;
			revoxelized += volume.stats.voxelizedVoxels > 0 ? 1 : 0;

		}

		await device.queue.onSubmittedWorkDone();

	};

	await batch();
	const warmup = performance.now() + 4000;

	do {

		await batch();

	} while ( performance.now() < warmup );

	const timings = [];
	for ( let i = 0; i < rounds; i ++ ) {

		filterDispatches = injected = revoxelized = 0;
		const start = performance.now();
		let completed = 0;

		do {

			await batch();
			completed += batchSize;

		} while ( performance.now() - start < seconds * 1000 );

		const elapsed = performance.now() - start;
		timings.push( { completed, seconds: elapsed / 1000, fps: 1000 * completed / elapsed, impliedMs: elapsed / completed, injected, revoxelized, filterDispatches } );

	}

	const error = await device.popErrorScope();
	if ( error ) gpuErrors.push( error.message );
	if ( gpuErrors.length > 0 ) throw new Error( gpuErrors.join( '\n' ) );
	return { adapter: { vendor, architecture, description }, timings };

}
