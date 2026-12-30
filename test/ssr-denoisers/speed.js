// Speed of the SSR denoisers: the frames of the whole pipeline that the GPU completes with each candidate, see BENCHMARK.md.
// node test/ssr-denoisers/speed.js [--seconds 5] [--rounds 3] [--size 1920x1080]... [--scene Floor]

import fs from 'fs';
import os from 'os';
import path from 'path';
import puppeteer from 'puppeteer';
import { fileURLToPath } from 'url';
import { createServer } from '../../utils/server.js';
import { timing } from './program.js';

const directory = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'results' );
const args = process.argv.slice( 2 );
const option = ( name ) => args.flatMap( ( arg, i ) => arg === name ? [ args[ i + 1 ] ] : [] );
const seconds = Number( option( '--seconds' )[ 0 ] ?? timing.seconds );
const rounds = Number( option( '--rounds' )[ 0 ] ?? timing.rounds );
const scene = option( '--scene' )[ 0 ] ?? timing.scene;
const sizes = option( '--size' ).length > 0 ? option( '--size' ).map( ( size ) => size.split( 'x' ).map( Number ) ) : timing.sizes;

const chrome = process.env.CHROME_PATH ?? {
	darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
	linux: '/usr/bin/google-chrome'
}[ process.platform ];

const mean = ( values ) => values.reduce( ( sum, value ) => sum + value, 0 ) / values.length;

// the tables of a result, one per size

function format( result ) {

	let output = `# Speed of the SSR denoisers\n\n${ result.date }. GPU: ${ Object.values( result.adapter ).filter( ( value ) => value !== '' ).join( ', ' ) }. ${ result.chrome } on ${ result.platform }, ${ result.cpu }.\n\n`;

	output += `Frames of the whole pipeline (scene, tracer, denoiser) that the GPU completed on ${ result.scene }: ${ result.rounds } rounds of ${ result.seconds } s per candidate, one candidate after the other, without vsync. Spread is the largest difference between the rounds of a candidate. Written by \`speed.js\`.\n\n`;

	for ( const [ size, runs ] of Object.entries( result.sizes ) ) {

		const times = ( name ) => runs.filter( ( run ) => run.name === name ).map( ( run ) => run.seconds / run.frames * 1000 );
		const delta = ( name, baseline ) => name === baseline || times( baseline ).length === 0 ? '' : ( ( mean( times( name ) ) - mean( times( baseline ) ) > 0 ? '+' : '' ) + ( mean( times( name ) ) - mean( times( baseline ) ) ).toFixed( 2 ) );
		const header = [ 'Candidate', 'Frames per second', 'ms per frame', 'Δ to no denoiser (ms)', 'Δ to three.js (ms)', 'Spread', 'Passes', 'Bytes per pixel' ];
		const lines = [ ...new Set( runs.map( ( run ) => run.name ) ) ].map( ( name ) => {

			const run = runs.find( ( run ) => run.name === name );
			const values = times( name );

			return [ name === 'Input' ? 'No denoiser' : name, ( 1000 / mean( values ) ).toFixed( 0 ), mean( values ).toFixed( 2 ), delta( name, 'Input' ), delta( name, 'three.js' ), ( ( Math.max( ...values ) - Math.min( ...values ) ) / mean( values ) * 100 ).toFixed( 1 ) + '%', run.passes ?? '', run.memory ?? '' ];

		} );

		const drift = times( 'Input' );

		output += `## ${ size.replace( 'x', ' x ' ) }\n\n` + [ header, header.map( () => '---' ), ...lines ].map( ( cells ) => `| ${ cells.join( ' | ' ) } |` ).join( '\n' ) + '\n\n';

		if ( drift.length > 1 ) output += `Drift: the pipeline without a denoiser took ${ drift[ 0 ].toFixed( 2 ) } ms in the first round and ${ drift[ drift.length - 1 ].toFixed( 2 ) } ms in the last.\n\n`;

	}

	return output;

}

// node test/ssr-denoisers/speed.js --format writes the tables of an existing speed.json again

if ( args.includes( '--format' ) ) {

	fs.writeFileSync( path.join( directory, 'speed.md' ), format( JSON.parse( fs.readFileSync( path.join( directory, 'speed.json' ) ) ) ) );
	process.exit( 0 );

}

const server = createServer();

server.listen( 0, async () => {

	const url = `http://localhost:${ server.address().port }/examples/webgpu_postprocessing_ssr_denoisers.html`;

	const browser = await puppeteer.launch( {
		executablePath: chrome,
		headless: process.env.HEADFUL ? false : 'new',
		protocolTimeout: 0,
		args: [ '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-webgpu-developer-features', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--hide-scrollbars', ...( { darwin: [ '--use-angle=metal' ], linux: [ '--enable-features=Vulkan' ] }[ process.platform ] ?? [] ) ]
	} );

	const fail = async ( message ) => {

		console.error( message );
		await browser.close();
		server.close();
		process.exit( 1 );

	};

	const page = await browser.newPage();
	page.on( 'pageerror', ( error ) => fail( `[page] ${ error.message }` ) );

	const result = { date: new Date().toISOString().slice( 0, 10 ), platform: `${ os.platform() } ${ os.release() }`, cpu: os.cpus()[ 0 ].model, chrome: await browser.version(), adapter: null, scene, seconds, rounds, sizes: {} };

	for ( const size of sizes ) {

		await page.setViewport( { width: size[ 0 ], height: size[ 1 ], deviceScaleFactor: 1 } );
		await page.goto( url, { waitUntil: 'load' } );
		await page.waitForFunction( 'window.lab !== undefined', { timeout: 120000 } );
		await page.evaluate( 'window.lab.ready' );

		result.adapter = await page.evaluate( async () => {

			const { vendor, architecture, device, description } = ( await navigator.gpu.requestAdapter() ).info;

			return { vendor, architecture, device, description };

		} );

		// a real GPU is required, the speed of a software rasterizer means nothing

		if ( /swiftshader|llvmpipe|lavapipe|software|basic render/i.test( JSON.stringify( result.adapter ) ) ) await fail( `Software adapter: ${ JSON.stringify( result.adapter ) }` );

		const runs = result.sizes[ size.join( 'x' ) ] = [];

		// rounds of short runs, so that a machine that warms up slows every candidate alike

		for ( let round = 0; round < rounds; round ++ ) {

			for ( const candidate of timing.candidates ) {

				const run = await page.evaluate( ( job ) => window.lab.time( job ), { scene, input: timing.input, seconds, candidate } );

				runs.push( { round, ...run } );

				console.log( `${ size.join( 'x' ) } round ${ round + 1 } ${ run.name } ${ ( run.seconds / run.frames * 1000 ).toFixed( 2 ) } ms` );

			}

		}

	}

	fs.mkdirSync( directory, { recursive: true } );
	fs.writeFileSync( path.join( directory, 'speed.json' ), JSON.stringify( result, null, '\t' ) );
	fs.writeFileSync( path.join( directory, 'speed.md' ), format( result ) );

	console.log( `Adapter: ${ JSON.stringify( result.adapter ) }\nWrote results/speed.json and results/speed.md` );

	await browser.close();
	server.close();

} );
