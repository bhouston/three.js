/* global URL, console, window, Buffer, process */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { out as outputRoot } from '../tools/lib.js';
import { join, resolve, extname } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import puppeteer from 'puppeteer';
import { measure } from './benchmark.js';
import { helperViews } from './helper.js';

if ( ! process.env.VSM_EXAMPLE_ROOT ) throw new Error( 'Set VSM_EXAMPLE_ROOT to the three.js street example checkout. See README.md.' );
const root = resolve( process.env.VSM_EXAMPLE_ROOT );
const out = join( outputRoot, 'city' );
await mkdir( out, { recursive: true } );

const travel = process.argv.includes( '--travel' );
const outro = process.argv.includes( '--outro' );
const benchmark = process.argv.includes( '--benchmark' );
const basic = benchmark || process.argv.includes( '--timing' );
const scenePath = '/examples/webgpu_shadowmap_virtual.html';
let html = ( await readFile( join( root, scenePath ), 'utf8' ) )
	.replaceAll( '../build/three.webgpu.js', '../src/Three.WebGPU.js' )
	.replaceAll( '../build/three.tsl.js', '../src/Three.TSL.js' )
	.replace( 'THREE.BasicShadowMap', basic ? 'THREE.BasicShadowMap' : 'THREE.PCFShadowMap' )
	.replace( 'new VirtualShadowPool( prePass )', 'new VirtualShadowPool( prePass, { pagesPerAxis: 32 } )' )
	.replace( 'capacity: 4096', 'capacity: 1024' )
	.replace( '256, 4096, 128', '256, 1024, 128' )
	.replace( 'resolutionScale: 0.75', 'resolutionScale: 1' )
	.replace( 'controls.autoRotate = true', 'controls.autoRotate = false' )
	.replace( 'renderer.setAnimationLoop( animate );', `
		drone.position.set( 2.5, 3.4, 4 );
		const info = renderer.backend.device.adapterInfo;
		window.snapshot = { scene, renderer, csm, camera, pool, animate, params };
		window.hardware = [ info.vendor, info.architecture, info.description, info.isFallbackAdapter ];
		window.capture = async ( { eye, target, method, frames, overlay = 'none', showPool = false, time, hour = 17 } ) => {
			if ( time !== undefined ) drone.position.set( 0.3 + 2 * Math.sin( time ), 3.4 + 0.5 * Math.sin( time * 2 ), 4 - time * 2.5 );
			params.timeOfDay = hour;
			updateSun();
			params.method = method;
			params.overlay = overlay;
			params.showPool = showPool;
			updateLights();
			updateDebug();
			camera.position.fromArray( eye );
			controls.target.fromArray( target );
			for ( let i = 0; i < frames; i ++ ) {
				animate();
				if ( i + 1 < frames ) await new Promise( requestAnimationFrame );
			}
			return [ renderer.domElement.toDataURL( 'image/jpeg', 0.98 ).split( ',' )[ 1 ], pool.stats ];
		};
	` );

if ( benchmark ) {

	// The inspector binds the virtual atlas even in cascaded mode.
	html = html.replace( 'overlay.getNode( taauNode, scenePassDepth )', 'taauNode' )
		.replace( "method: 'Virtual'", "method: location.hash.slice( 1 )" );

}

const server = createServer( async ( req, res ) => {

	try {

		const path = new URL( req.url, 'http://localhost' ).pathname;
		const file = resolve( root, '.' + path );
		if ( ! file.startsWith( root + '/' ) ) throw new Error();
		const body = path === scenePath ? html : await readFile( file );
		res.setHeader( 'Content-Type', { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css' }[ extname( file ) ] || 'application/octet-stream' );
		res.end( body );

	} catch {

		res.writeHead( 404 ).end();

	}

} );
server.listen( 0, '127.0.0.1' );
await once( server, 'listening' );
const args = [ '--enable-gpu', '--disable-software-rasterizer' ];
if ( benchmark ) args.push( '--disable-gpu-vsync', '--disable-frame-rate-limit' );
const browser = await puppeteer.launch( { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args } );
try {

	const page = await browser.newPage();
	page.on( 'pageerror', console.error );
	page.on( 'console', msg => {

		if ( [ 'error', 'warn' ].includes( msg.type() ) ) console.log( msg.text().slice( 0, 400 ) );

	} );
	await page.setViewport( { width: 1920, height: 1080 } );
	const url = 'http://127.0.0.1:' + server.address().port + scenePath;
	await page.goto( url + ( benchmark ? '#Cascaded' : '' ) );
	await page.waitForFunction( () => window.hardware );
	const hardware = await page.evaluate( () => window.hardware );
	console.log( hardware );
	if ( ! /apple/i.test( hardware[ 0 ] ) || hardware[ 3 ] ) throw new Error( 'Expected Apple GPU' );

	const state = process.argv.includes( '--state' );
	const wide = t => ( { eye: [ - 3.8 + t * 0.7, 4.5 - t * 1.2, 12 - 7 * t ], target: [ 1.2, 3.3 - t, - 4 - 7 * t ] } );
	const close = { eye: [ - 6.25, 1, - 11.5 ], target: [ - 6.85, 0.22, - 13 ] };
	async function shot( name, view, options = {} ) {

		const [ data, stats ] = await page.evaluate( args => window.capture( args ), { method: 'Virtual', frames: 30, ...view, ...options } );
		const bytes = Buffer.from( data, 'base64' );
		if ( name ) {

			console.log( name, stats );
			await writeFile( join( out, name + '.jpg' ), bytes );

		}

		return bytes;

	}

	if ( benchmark ) {

		const results = [];
		for ( const method of [ 'Cascaded', 'Virtual', 'Virtual', 'Cascaded', 'Cascaded', 'Virtual' ] ) {

			if ( results.length ) {

				await page.goto( 'about:blank' );
				await page.goto( url + '#' + method );
				await page.waitForFunction( () => window.hardware );

			}

			const result = await page.evaluate( measure );
			if ( result.method !== method ) throw new Error( 'Incorrect light rig' );
			console.log( JSON.stringify( result ) );
			results.push( result );

		}

		await writeFile( join( outputRoot, 'benchmark.json' ), JSON.stringify( { hardware, results }, null, 2 ) );

	} else if ( process.argv.includes( '--timing' ) ) {

		await shot( 'timing', { eye: [ - 5, 5, 10 ], target: [ 0, 4, 4 ] }, { frames: 60 } );

	} else if ( process.argv.includes( '--roof' ) ) {

		const roof = t => ( { eye: [ 18.2 - 0.35 * t, 21.8 - 2.8 * t, 5.2 + 2.55 * t ], target: [ 14.8 + 1.85 * t, 17.3 - 0.5 * t, 9.4 - 0.5 * t ] } );
		const hour = 16.6;
		const frames = join( outputRoot, 'frames' );
		await mkdir( frames, { recursive: true } );

		// End the descent at the exact viewpoint used by both halves of the wipe.
		for ( let i = 0; i < 72; i ++ ) {

			const u = Math.max( 0, ( i - 12 ) / 59 );
			const frame = await shot( null, roof( u * u * ( 3 - 2 * u ) ), { method: 'Cascaded', hour, frames: i === 0 ? 30 : 3 } );
			await writeFile( join( frames, 'spire' + i + '.jpg' ), frame );

		}

		for ( const method of [ 'Cascaded', 'Virtual' ] ) await shot( 'tip' + method, roof( 1 ), { method, hour } );

	} else if ( process.argv.includes( '--helper' ) ) {

		await shot( null, { eye: [ 0, 3, 111 ], target: [ 0, 3, 100 ] }, { method: 'Cascaded' } );
		const helper = await page.evaluate( helperViews );
		await writeFile( join( out, 'helper.png' ), Buffer.from( helper, 'base64' ) );

	} else if ( travel || outro ) {

		const frames = join( outputRoot, 'frames' );
		await mkdir( frames, { recursive: true } );
		const name = travel ? 'travel' : 'end';
		const { duration } = JSON.parse( await readFile( join( outputRoot, 'audio', name + '.words.json' ), 'utf8' ) );
		const count = Math.ceil( ( duration + ( travel ? 0.55 : 1.82 ) ) * 30 );
		for ( let i = 0; i < count; i ++ ) {

			const t = i / ( count - 1 );
			const z = travel ? 53 - 3.1 * i / 30 : 16 - 42 * t;
			const h = travel ? 2.8 : 4 + 15 * t * t;
			const view = { eye: [ - 2, h, z ], target: [ 0, h - ( travel ? 3.6 : 1.5 + 8 * t * t ), z - 15 ] };
			const frame = await shot( null, view, { overlay: travel ? 'updates' : 'none', frames: i === 0 ? 40 : 1 } );
			await writeFile( join( frames, name + i + '.jpg' ), frame );

		}

	} else if ( ! state ) {

		for ( const method of [ 'Single', 'Cascaded', 'Virtual' ] ) await shot( method.toLowerCase(), close, { method } );
		await shot( 'wide', wide( 0 ) );
		await shot( 'pages', wide( 0 ), { overlay: 'borders' } );
		await shot( 'pool', wide( 0 ), { showPool: true } );
		await shot( 'level', wide( 0 ), { overlay: 'level' } );

	}

	if ( state || process.argv.includes( '--movie' ) ) {

		const encoder = spawn( 'ffmpeg', [ '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '30', '-vcodec', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', join( out, state ? 'state.mp4' : 'move.mp4' ) ], { stdio: [ 'pipe', 'inherit', 'inherit' ] } );
		const done = once( encoder, 'exit' );
		for ( let i = 0; i < ( state ? 270 : 210 ); i ++ ) {

			const time = Math.max( 0, ( i - 65 ) / 30 );
			const frame = state ? await shot( null, wide( 0 ), { frames: i === 0 ? 36 : 1, overlay: 'state', time } ) : await shot( null, wide( i / 209 ), { frames: i === 0 ? 24 : 3 } );
			if ( ! encoder.stdin.write( frame ) ) await once( encoder.stdin, 'drain' );

		}

		encoder.stdin.end();
		if ( ( await done )[ 0 ] !== 0 ) throw new Error( 'Encoding failed' );

	}

} finally {

	await browser.close();
	server.close();

}
