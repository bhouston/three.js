/* global window */
// Capture the development SSR jobs using a prepared, pinned HSN head tree.
// node research/baked-hsn/run_ssr.mjs TREE OUTPUT CHROME_EXECUTABLE
import http from 'node:http';
import process from 'node:process';
import console from 'node:console';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';
import { verifySsrProvenance } from './ssr-provenance.mjs';
import { candidateJob } from './ssr-candidate-jobs.mjs';
import { instrumentSsrScene, instrumentNoise4kScene, trackRendererDevices } from './ssr-device-binding.mjs';

const [ treeArg, outputArg, chrome, mode ] = process.argv.slice( 2 );
if ( ! treeArg || ! outputArg || ! chrome ) throw new Error( 'Expected TREE OUTPUT CHROME_EXECUTABLE' );
const root = path.resolve( treeArg );
const output = path.resolve( outputArg );
const provenance = verifySsrProvenance( root );
const verifyRendererDevice = mode === '--candidate-hsn' || mode === '--candidate-fast' || mode === '--noise4k' || mode === '--noise4k-smoke';
fs.mkdirSync( output, { recursive: true } );
const mime = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.png': 'image/png' };
const server = http.createServer( ( req, res ) => {

	const relative = decodeURIComponent( new URL( req.url, 'http://localhost' ).pathname );
	const file = path.resolve( root, `.${ relative }` );
	if ( ! file.startsWith( root + path.sep ) ) { res.writeHead( 403 ).end(); return; }
	fs.readFile( file, ( error, data ) => {

		if ( error ) { res.writeHead( 404 ).end(); return; }
		res.setHeader( 'Content-Type', mime[ path.extname( file ) ] || 'application/octet-stream' );
		if ( verifyRendererDevice && ( relative === '/examples/measure_ssr.html' || relative === '/examples/measure_noise_4k.html' ) ) {

			try { res.end( ( relative === '/examples/measure_ssr.html' ? instrumentSsrScene : instrumentNoise4kScene )( data.toString( 'utf8' ) ) ); }
			catch ( error ) { res.writeHead( 500 ).end( error.message ); }

		} else res.end( data );

	} );

} );
server.listen( 0, '127.0.0.1' );
await new Promise( resolve => server.once( 'listening', resolve ) );
let browser;
try {

	browser = await puppeteer.launch( {
		executablePath: chrome, headless: true, protocolTimeout: 0,
		args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1100,900' ]
	} );
	const jobs = [
		... [ 1, 2, 3, 4 ].map( seed => ( { name: `white_head_s${ seed }`, query: `noise=white&seed=${ seed }`, warmup: 128, frames: 1024 } ) ),
		... [ 128, 171, 233 ].map( ( warmup, i ) => ( { name: `hsn_r${ i }`, query: 'noise=default', warmup, frames: 256 } ) ),
		... [ 128, 171, 233 ].map( ( warmup, i ) => ( { name: `h_r${ i }`, query: 'noise=h', warmup, frames: 256 } ) )
	];
	const throughputJobs = [ [ 'default', 'h' ], [ 'h', 'default' ], [ 'default', 'h' ] ].flatMap( ( pair, round ) => pair.map( noise => ( { name: `throughput_${ noise }_${ round }`, query: `noise=${ noise }&w=1920&h=1080`, seconds: 5 } ) ) );
	const noise4kJobs = [ [ 'baseline', 'hsn1', 'fast1', 'hsn4', 'fast4' ], [ 'fast4', 'hsn4', 'fast1', 'hsn1', 'baseline' ], [ 'baseline', 'fast1', 'hsn1', 'fast4', 'hsn4' ] ].flatMap( ( variants, round ) => variants.map( variant => ( { name: `noise4k_${ variant }_${ round }`, query: `variant=${ variant }`, seconds: 5, page: 'measure_noise_4k.html' } ) ) );
	const referenceJobs = [ 1, 2, 3, 4 ].map( seed => ( { name: `white_4096_s${ seed }`, query: `noise=white&seed=${ seed }`, warmup: 128, frames: 4096 } ) );
	const selected = mode === '--candidate-hsn' ? [ candidateJob( 'hsn' ) ] : mode === '--candidate-fast' ? [ candidateJob( 'fast' ) ] : mode === '--reference-4096' ? referenceJobs : mode === '--smoke' ? [ { name: 'smoke', query: 'noise=default', warmup: 2, frames: 2 } ] : mode === '--throughput' ? throughputJobs : mode === '--noise4k' ? noise4kJobs : mode === '--noise4k-smoke' ? [ noise4kJobs[ 0 ] ] : jobs;
	for ( const job of selected ) {

		const page = await browser.newPage();
		if ( verifyRendererDevice ) await page.evaluateOnNewDocument( trackRendererDevices );
		const pageErrors = [];
		page.on( 'pageerror', error => { pageErrors.push( error.message ); console.error( error.message ); } );
		await page.exposeFunction( '__save', ( name, b64 ) => {

			if ( path.basename( name ) !== name ) throw new Error( 'Invalid output filename' );
			fs.writeFileSync( path.join( output, name ), Buffer.from( b64, 'base64' ) );

		} );
		await page.goto( `http://127.0.0.1:${ server.address().port }/examples/${ job.page || 'measure_ssr.html' }?${ job.query }` );
		await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
		const adapter = await page.evaluate( verifyRendererDevice ? 'window.__rendererAdapter' : 'window.__adapter' );
		if ( verifyRendererDevice && adapter?.binding !== 'renderer-device-requested-from-adapter-v1' ) throw new Error( 'Renderer device adapter binding missing' );
		if ( adapter.isFallbackAdapter !== false || ! /nvidia|amd|intel|apple/i.test( adapter.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( JSON.stringify( adapter ) ) ) throw new Error( `Hardware adapter required: ${ JSON.stringify( adapter ) }` );
		const result = job.seconds ? await page.evaluate( seconds => window.__throughput( seconds ), job.seconds ) : await page.evaluate( options => window.__capture( options ), job );
		if ( pageErrors.length ) throw new Error( `Browser errors: ${ pageErrors.join( '; ' ) }` );
		if ( result.frameClock !== 'manual-v1' || result.frameIndexAdvance !== ( job.seconds ? result.frames : job.frames ) || ( job.seconds ? result.seconds < job.seconds : result.nonFinite !== 0 ) ) throw new Error( `Invalid capture: ${ job.name }` );
		if ( job.page ) {

			const shaders = await page.evaluate( () => window.__shaders );
			fs.writeFileSync( path.join( output, `${ job.name }.wgsl` ), shaders.join( '\n// module\n' ) );

		}
		fs.writeFileSync( path.join( output, `${ job.name }.json` ), JSON.stringify( { job, adapter, provenance, chrome: await browser.version(), result }, null, 2 ) );
		console.log( job.name, result.frameClock, result.frameIndexAdvance );
		await page.close();

	}

} finally {

	if ( browser ) await browser.close();
	server.close();

}
