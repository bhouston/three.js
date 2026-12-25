// Runs the SSR denoiser research program on examples/webgpu_postprocessing_ssr_denoisers.html and writes its results:
// node test/ssr-denoisers/run.js [--group <name>]... [--force] [--list] [--capture]
import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from '../../utils/server.js';
import { jobs, captures } from './program.js';

const directory = path.dirname( fileURLToPath( import.meta.url ) );
const resultsPath = path.join( directory, 'results', 'results.json' );
const args = process.argv.slice( 2 );
const groups = args.flatMap( ( arg, i ) => arg === '--group' ? [ args[ i + 1 ] ] : [] );
const force = args.includes( '--force' );
const selected = jobs.filter( ( job ) => groups.length === 0 || groups.includes( job.group ) );

if ( args.includes( '--list' ) ) {

	for ( const job of selected ) console.log( job.id, `(${ job.candidates.length } candidates)` );

	process.exit( 0 );

}

fs.mkdirSync( path.dirname( resultsPath ), { recursive: true } );

const results = fs.existsSync( resultsPath ) ? JSON.parse( fs.readFileSync( resultsPath ) ) : { adapter: null, jobs: {} };
const server = createServer();

server.listen( 0, async () => {

	const url = `http://localhost:${ server.address().port }/examples/webgpu_postprocessing_ssr_denoisers.html`;

	// a real GPU is required, the results of a software rasterizer mean nothing

	const browser = await puppeteer.launch( {
		executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
		headless: 'new',
		protocolTimeout: 0,
		args: [ '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--hide-scrollbars', ...( { darwin: [ '--use-angle=metal' ], linux: [ '--enable-features=Vulkan' ] }[ process.platform ] ?? [] ) ]
	} );

	const fail = async ( message ) => {

		console.error( message );
		await browser.close();
		server.close();
		process.exit( 1 );

	};

	const page = await browser.newPage();
	page.on( 'pageerror', ( error ) => fail( `[page] ${ error.message }` ) );

	let size = null;

	for ( const job of selected ) {

		// a job runs again when its list of candidates changed

		const stored = results.jobs[ job.id ];

		if ( stored !== undefined && force === false && stored.candidates.map( ( candidate ) => candidate.name ).join() === job.candidates.map( ( candidate ) => candidate.name ).join() ) continue;

		// a size of its own needs a fresh page, the reference of the previous size does not fit

		const jobSize = job.size ?? [ 960, 540 ];

		if ( size === null || size[ 0 ] !== jobSize[ 0 ] || size[ 1 ] !== jobSize[ 1 ] ) {

			size = jobSize;

			await page.setViewport( { width: size[ 0 ], height: size[ 1 ], deviceScaleFactor: 1 } );
			await page.goto( url, { waitUntil: 'load' } );
			await page.waitForFunction( 'window.lab !== undefined', { timeout: 120000 } );
			await page.evaluate( 'window.lab.ready' );

			const adapter = await page.evaluate( async () => {

				const { vendor, architecture, device, description } = ( await navigator.gpu.requestAdapter() ).info;

				return { vendor, architecture, device, description };

			} );

			if ( /swiftshader|llvmpipe|lavapipe|software/i.test( JSON.stringify( adapter ) ) ) await fail( `Software adapter: ${ JSON.stringify( adapter ) }` );

			results.adapter = adapter;

		}

		const start = Date.now();
		const result = await page.evaluate( ( job ) => window.lab.measure( job ), job );

		results.jobs[ job.id ] = { ...result, group: job.group, seconds: ( Date.now() - start ) / 1000 };
		fs.writeFileSync( resultsPath, JSON.stringify( results ) );

		console.log( `${ job.id } ${ results.jobs[ job.id ].seconds.toFixed( 1 ) }s` );

	}

	// images of the reflection buffer for the report, as results/captures/<scene>/<frame> <candidate>.png

	if ( args.includes( '--capture' ) ) {

		await page.setViewport( { width: 960, height: 540, deviceScaleFactor: 1 } );
		await page.goto( url, { waitUntil: 'load' } );
		await page.waitForFunction( 'window.lab !== undefined', { timeout: 120000 } );
		await page.evaluate( 'window.lab.ready' );

		for ( const job of captures ) {

			const result = await page.evaluate( ( job ) => window.lab.measure( job ), job );
			const folder = path.join( directory, 'results', 'captures', job.folder ?? job.scene );

			fs.mkdirSync( folder, { recursive: true } );

			for ( const [ name, frames ] of Object.entries( result.captures ) ) {

				for ( const [ frame, image ] of Object.entries( frames ) ) fs.writeFileSync( path.join( folder, `${ frame } ${ name }.png` ), Buffer.from( image.split( ',' )[ 1 ], 'base64' ) );

			}

			console.log( `captures ${ job.folder ?? job.scene }` );

		}

	}

	await browser.close();
	server.close();

} );
