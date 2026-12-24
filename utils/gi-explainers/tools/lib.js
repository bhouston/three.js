import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync, spawn } from 'child_process';
import { fileURLToPath } from 'url';
import puppeteer from 'puppeteer';

// The sources are here, in utils/gi-explainers. Everything a tool writes goes below the output root.
export const root = path.dirname( path.dirname( fileURLToPath( import.meta.url ) ) );
export const repo = path.resolve( root, '../..' );
export const out = process.env.GI_EXPLAINERS_OUT ?? path.join( os.homedir(), 'Coding/OpenSource/three.js-explainers' );

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export const sizes = { draft: [ 960, 540 ], final: [ 1920, 1080 ] };

export function parseArgs( argv = process.argv.slice( 2 ) ) {

	const flags = {}, args = [];

	for ( let i = 0; i < argv.length; i ++ ) {

		if ( ! argv[ i ].startsWith( '--' ) ) args.push( argv[ i ] );
		else if ( i + 1 < argv.length && ! argv[ i + 1 ].startsWith( '--' ) ) flags[ argv[ i ].slice( 2 ) ] = argv[ ++ i ];
		else flags[ argv[ i ].slice( 2 ) ] = true;

	}

	return { flags, args };

}

export function git( ...args ) {

	return execFileSync( 'git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 28 } );

}

export function devUrl() {

	return ( process.env.GI_EXPLAINERS_URL ?? fs.readFileSync( path.join( out, '.dev-url' ), 'utf8' ) ).trim();

}

// One GPU capture at a time on this machine: the lock is a directory, which mkdir creates atomically.
export async function withGPULock( run ) {

	const lock = path.join( out, '.gpu-lock' ), owner = path.join( lock, 'pid' );

	fs.mkdirSync( out, { recursive: true } );

	for ( let waited = false; ; ) {

		try {

			fs.mkdirSync( lock );
			break;

		} catch ( error ) {

			if ( error.code !== 'EEXIST' ) throw error;

		}

		// a lock whose owner is gone is stale. An owner that has not written its pid yet gets a moment to

		let alive = true;

		try {

			process.kill( Number( fs.readFileSync( owner, 'utf8' ) ), 0 );

		} catch ( error ) {

			alive = error.code === 'EPERM' || ( error.code === 'ENOENT' && Date.now() - fs.statSync( lock ).mtimeMs < 5000 );

		}

		if ( ! alive ) {

			fs.rmSync( lock, { recursive: true, force: true } );
			continue;

		}

		if ( ! waited ) console.log( 'Waiting for the GPU lock…' );
		waited = true;

		await new Promise( ( resolve ) => setTimeout( resolve, 1000 ) );

	}

	fs.writeFileSync( owner, String( process.pid ) );

	const release = () => fs.rmSync( lock, { recursive: true, force: true } );
	const interrupt = () => process.exit( 130 );

	process.on( 'exit', release );
	process.on( 'SIGINT', interrupt );
	process.on( 'SIGTERM', interrupt );

	try {

		return await run();

	} finally {

		release();
		process.off( 'exit', release );
		process.off( 'SIGINT', interrupt );
		process.off( 'SIGTERM', interrupt );

	}

}

// Opens an example in capture mode in the system Chrome, and refuses a software adapter.
export async function openPage( name, width, height, query = {} ) {

	const browser = await puppeteer.launch( {
		executablePath: CHROME,
		headless: true,
		userDataDir: path.join( out, '.chrome-profile' ),
		defaultViewport: { width, height, deviceScaleFactor: 1 },
		args: [ '--enable-unsafe-webgpu', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required' ]
	} );

	try {

		const page = await browser.newPage();

		page.on( 'pageerror', ( error ) => console.error( 'Page error:', error.message ) );
		page.on( 'console', ( message ) => {

			if ( message.type() === 'error' ) console.error( 'Page:', message.text() );

		} );

		const url = new URL( `examples/${ name }.html`, devUrl() );
		url.search = new URLSearchParams( { capture: 1, ...query } );

		await page.goto( url.href, { waitUntil: 'load', timeout: 120000 } );

		const adapter = await page.evaluate( async () => {

			const adapter = await navigator.gpu?.requestAdapter();
			if ( ! adapter ) return null;

			const { vendor, architecture, device, description } = adapter.info;
			return { vendor, architecture, device, description, fallback: adapter.info.isFallbackAdapter === true || adapter.isFallbackAdapter === true };

		} );

		const label = adapter === null ? 'none' : `${ adapter.vendor } ${ adapter.architecture } ${ adapter.device } ${ adapter.description }`.replace( /\s+/g, ' ' ).trim();

		if ( adapter === null || adapter.fallback || /swiftshader|llvmpipe|lavapipe|software|basic render/i.test( label ) ) {

			throw new Error( `The WebGPU adapter is not a real GPU (${ label }).` );

		}

		await page.waitForFunction( () => window.__explainer !== undefined, { timeout: 300000, polling: 250 } );
		await page.evaluate( () => window.__explainer.ready );

		return { browser, page, adapter: label };

	} catch ( error ) {

		await browser.close();
		throw error;

	}

}

// Pipes raw RGBA frames into ffmpeg. `write()` resolves when ffmpeg has taken the frame.
export function encoder( args ) {

	const ffmpeg = spawn( 'ffmpeg', [ '-hide_banner', '-loglevel', 'error', '-y', ...args ], { stdio: [ 'pipe', 'inherit', 'inherit' ] } );
	const done = new Promise( ( resolve, reject ) => ffmpeg.on( 'close', ( code ) => code === 0 ? resolve() : reject( new Error( `ffmpeg exited with ${ code }.` ) ) ) );

	return {
		write: ( buffer ) => new Promise( ( resolve ) => ffmpeg.stdin.write( buffer, resolve ) ),
		end: () => {

			ffmpeg.stdin.end();
			return done;

		}
	};

}

// Reads the last frame of step() out of the page as raw RGBA.
// Base64 through the DevTools protocol caps 1080p at about 7 frames per second. Posting the frames to a local server was slower.
export async function readPixels( page ) {

	const base64 = await page.evaluate( async () => {

		const blob = new Blob( [ window.__explainer.pixels() ] );
		const data = await new Promise( ( resolve ) => {

			const reader = new FileReader();
			reader.onload = () => resolve( reader.result );
			reader.readAsDataURL( blob );

		} );

		return data.slice( data.indexOf( ',' ) + 1 );

	} );

	return Buffer.from( base64, 'base64' );

}
