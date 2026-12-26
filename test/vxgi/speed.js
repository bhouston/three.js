// Speed of VXGI on dev, on the clipmap and with continuous bounces: the frames the GPU completes, see BENCHMARK.md.
// node test/vxgi/speed.js [--seconds 5] [--rounds 3] [--size 1920x1080]

import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import puppeteer from 'puppeteer';
import { execFile } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../..' );
const directory = path.join( root, 'test/vxgi/results' );
const args = process.argv.slice( 2 );
const option = ( name, value ) => args.includes( name ) ? args[ args.indexOf( name ) + 1 ] : value;
const seconds = Number( option( '--seconds', 5 ) );
const rounds = Number( option( '--rounds', 3 ) );
const size = option( '--size', '1920x1080' ).split( 'x' ).map( Number );

// the commits that are compared, HEAD is the checked out branch

const candidates = [
	{ name: 'dev', ref: '0fe7e6bb9102', setup: '' },
	{ name: 'Clipmap (#420)', ref: 'fa27d7df9bd6', setup: '' },
	{ name: 'Fixed bounces (#421)', ref: 'HEAD', setup: 'giPass.continuous = false; giPass.volume.environment = null;' },
	{ name: 'Continuous bounces (#421)', ref: 'HEAD', setup: 'giPass.volume.environment = null;' },
	{ name: 'Continuous bounces and sky (#421)', ref: 'HEAD', setup: '', example: 'webgpu_vxgi_sponza' }
];

// what changes in every frame, as code that runs inside the example with the frame index i

const examples = {
	webgpu_vxgi: {
		'Still': '',
		'Moving light': 'pointLight.position.x = Math.sin( i * 0.016 ) * 6;'
	},
	webgpu_vxgi_sponza: {
		'Still': '',
		'Moving light': 'params.lightElevation = 42.5 + Math.sin( i * 0.008 ) * 42.5; updateLightPosition();',
		'Moving camera': 'camera.position.x = window.cameraX + Math.sin( i * 0.01 ) * 4;'
	}
};

const chrome = process.env.CHROME_PATH ?? {
	darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
	linux: '/usr/bin/google-chrome'
}[ process.platform ];

const types = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css' };
const mean = ( values ) => values.reduce( ( sum, value ) => sum + value, 0 ) / values.length;

// serves /<commit>/<path> from git, so every candidate runs the files of its commit and nothing has to be checked out

const server = http.createServer( ( request, response ) => {

	const [ , ref, ...rest ] = decodeURIComponent( request.url.split( '?' )[ 0 ] ).split( '/' );
	const file = rest.join( '/' );

	execFile( 'git', [ 'show', `${ ref }:${ file }` ], { cwd: root, encoding: 'buffer', maxBuffer: 2 ** 30 }, ( error, body ) => {

		if ( error ) return response.writeHead( 404 ).end();

		// the example hands out access to its scope and leaves the frames to the suite

		if ( file.endsWith( '.html' ) ) body = body.toString().replace( 'renderer.setAnimationLoop( animate );', 'window.example = ( code ) => eval( code );' );

		response.writeHead( 200, { 'Content-Type': types[ path.extname( file ) ] ?? 'application/octet-stream' } ).end( body );

	} );

} );

// runs in the page: renders without waiting for the display and counts the frames the GPU has finished

async function time( { change, seconds } ) {

	const renderer = window.example( 'renderer' );
	const step = window.example( `( i ) => { renderer._nodes.nodeFrame.update(); ${ change } animate( i * 16 ); }` );
	const queue = renderer.backend.device.queue;

	let frame = 0;

	for ( ; frame < 32; frame ++ ) step( frame );

	await queue.onSubmittedWorkDone();

	const start = performance.now();

	let frames = 0;

	while ( performance.now() - start < seconds * 1000 ) {

		for ( let i = 0; i < 4; i ++ ) step( frame ++ );

		await queue.onSubmittedWorkDone();

		frames += 4;

	}

	return { frames, seconds: ( performance.now() - start ) / 1000 };

}

// the tables of a result, one per example and scenario

function format( result ) {

	let output = `# Speed of VXGI\n\n${ result.date }. GPU: ${ Object.values( result.adapter ).filter( ( value ) => value !== '' ).join( ', ' ) }. ${ result.chrome } on ${ result.platform }, ${ result.cpu }.\n\n`;

	output += `Frames of the whole example that the GPU completed at ${ result.size.join( ' x ' ) }: ${ result.rounds } rounds of ${ result.seconds } s per candidate, one candidate after the other, without vsync. Spread is the largest difference between the rounds of a candidate. Written by \`speed.js\`.\n\n`;

	for ( const [ title, runs ] of Object.entries( result.tables ) ) {

		const times = ( name ) => runs.filter( ( run ) => run.name === name ).map( ( run ) => run.seconds / run.frames * 1000 );
		const header = [ 'Candidate', 'Frames per second', 'ms per frame', 'Δ to dev (ms)', 'Spread' ];
		const lines = [ ...new Set( runs.map( ( run ) => run.name ) ) ].map( ( name ) => {

			const values = times( name );
			const delta = mean( values ) - mean( times( 'dev' ) );

			return [ name, ( 1000 / mean( values ) ).toFixed( 0 ), mean( values ).toFixed( 2 ), name === 'dev' ? '' : ( delta > 0 ? '+' : '' ) + delta.toFixed( 2 ), ( ( Math.max( ...values ) - Math.min( ...values ) ) / mean( values ) * 100 ).toFixed( 1 ) + '%' ];

		} );

		const drift = times( 'dev' );

		output += `## ${ title }\n\n` + [ header, header.map( () => '---' ), ...lines ].map( ( cells ) => `| ${ cells.join( ' | ' ) } |` ).join( '\n' ) + '\n\n';
		output += `Drift: dev took ${ drift[ 0 ].toFixed( 2 ) } ms in the first round and ${ drift[ drift.length - 1 ].toFixed( 2 ) } ms in the last.\n\n`;

	}

	return output;

}

server.listen( 0, async () => {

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

	const result = { date: new Date().toISOString().slice( 0, 10 ), platform: `${ os.platform() } ${ os.release() }`, cpu: os.cpus()[ 0 ].model, chrome: await browser.version(), adapter: null, size, seconds, rounds, tables: {} };

	// rounds of short runs, so that a machine that warms up slows every candidate alike

	for ( let round = 0; round < rounds; round ++ ) {

		for ( const [ example, scenarios ] of Object.entries( examples ) ) {

			for ( const candidate of candidates ) {

				if ( candidate.example !== undefined && candidate.example !== example ) continue;

				// a new page per candidate, which frees the GPU memory of the previous one

				const page = await browser.newPage();
				page.on( 'pageerror', ( error ) => fail( `[page] ${ candidate.name }: ${ error.message }` ) );

				await page.setViewport( { width: size[ 0 ], height: size[ 1 ], deviceScaleFactor: 1 } );
				await page.goto( `http://localhost:${ server.address().port }/${ candidate.ref }/examples/${ example }.html`, { waitUntil: 'load' } );

				// the example is ready when the last variable of its setup exists

				await page.waitForFunction( () => {

					try {

						return window.example( 'params' ) !== undefined;

					} catch {

						return false;

					}

				}, { timeout: 300000 } );

				result.adapter = await page.evaluate( async ( setup ) => {

					const renderer = window.example( 'renderer' );

					await renderer.init();

					// only the suite advances the frames

					renderer._animation.stop();
					renderer._animation.start = () => {};

					window.cameraX = window.example( 'camera' ).position.x;
					window.example( `params.animate = false; ${ setup }` );

					const { vendor, architecture, device, description } = renderer.backend.device.adapterInfo ?? ( await navigator.gpu.requestAdapter() ).info;

					return { vendor, architecture, device, description };

				}, candidate.setup );

				// a real GPU is required, the speed of a software rasterizer means nothing

				if ( /swiftshader|llvmpipe|lavapipe|software|basic render/i.test( JSON.stringify( result.adapter ) ) ) await fail( `Software adapter: ${ JSON.stringify( result.adapter ) }` );

				for ( const [ scenario, change ] of Object.entries( scenarios ) ) {

					const title = `${ example }: ${ scenario }`;
					const run = await page.evaluate( time, { change, seconds } );

					( result.tables[ title ] ??= [] ).push( { round, name: candidate.name, ...run } );

					console.log( `round ${ round + 1 } ${ title } ${ candidate.name } ${ ( run.seconds / run.frames * 1000 ).toFixed( 2 ) } ms` );

				}

				await page.close();

			}

		}

	}

	fs.mkdirSync( directory, { recursive: true } );
	fs.writeFileSync( path.join( directory, 'speed.json' ), JSON.stringify( result, null, '\t' ) );
	fs.writeFileSync( path.join( directory, 'speed.md' ), format( result ) );

	console.log( `Adapter: ${ JSON.stringify( result.adapter ) }\nWrote test/vxgi/results/speed.json and test/vxgi/results/speed.md` );

	await browser.close();
	server.close();

} );
