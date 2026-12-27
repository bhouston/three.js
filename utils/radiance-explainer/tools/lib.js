import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

// The sources are here, in utils/radiance-explainer. Everything a tool writes goes below the output root.
export const root = path.dirname( path.dirname( fileURLToPath( import.meta.url ) ) );
export const out = process.env.RADIANCE_EXPLAINER_OUT ?? path.join( os.homedir(), 'Coding/OpenSource/three.js-explainers/radiance' );

// The three.js checkouts the clips are captured from, one folder per build.
export const builds = process.env.RADIANCE_EXPLAINER_BUILDS ?? path.join( os.homedir(), 'Coding/.worktrees/radiance-explainer-builds' );

// A draft is half of the resolution and half of the frames. RADIANCE_EXPLAINER_DRAFT_FPS=30 keeps every frame, to judge flicker.
export const modes = {
	draft: { width: 960, height: 540, fps: Number( process.env.RADIANCE_EXPLAINER_DRAFT_FPS ?? 15 ), quality: 'draft' },
	final: { width: 1920, height: 1080, fps: 30, quality: 'high' },
};

// Characters of narration per second, used for a segment that has no voiceover yet.
const SCRATCH_RATE = 17;

export function parseArgs( argv = process.argv.slice( 2 ) ) {

	const flags = {}, args = [];

	for ( let i = 0; i < argv.length; i ++ ) {

		if ( ! argv[ i ].startsWith( '--' ) ) args.push( argv[ i ] );
		else if ( i + 1 < argv.length && ! argv[ i + 1 ].startsWith( '--' ) ) flags[ argv[ i ].slice( 2 ) ] = argv[ ++ i ];
		else flags[ argv[ i ].slice( 2 ) ] = true;

	}

	return { flags, args };

}

// A clip is captured at the size of the final video in both modes: the rays of the split cascades follow the resolution.
export const clip = { width: 1920, height: 1080 };

// --script <name> builds <name>.json in place of script.json, and its name comes before the names of what it writes.
export const scriptName = parseArgs().flags.script ?? 'script';
export const variant = scriptName === 'script' ? '' : scriptName + '-';

export function loadScript() {

	return JSON.parse( fs.readFileSync( path.join( root, scriptName + '.json' ), 'utf8' ) );

}

// The start of each word of a text as [ index of its first character, seconds ].
export function wordStarts( text ) {

	return [ ...text.matchAll( /\S+/g ) ].map( ( match ) => match.index );

}

/**
 * The timing of a segment: the length of its voiceover and when each word of its text starts.
 * Measured from the voiceover when there is one, and estimated from the length of the text otherwise.
 *
 * @param {Object} segment - A segment of the script.
 * @returns {{spoken: number, words: Array<Array<number>>, measured: boolean}}
 */
export function timing( segment ) {

	const text = segment.text ?? '';
	const file = path.join( out, 'audio', segment.id + '.words.json' );

	if ( text !== '' && fs.existsSync( file ) ) {

		const data = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		if ( data.text === text ) return { spoken: data.duration, words: data.words, measured: true };

	}

	return { spoken: text.length / SCRATCH_RATE, words: wordStarts( text ).map( ( index ) => [ index, index / SCRATCH_RATE ] ), measured: false };

}

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg' };

// Serves /page/ from page/ and /<build>/ from the three.js checkout of that build. Resolves to the server.
function serve() {

	const server = http.createServer( ( request, response ) => {

		const name = decodeURIComponent( new URL( request.url, 'http://localhost' ).pathname ).slice( 1 );
		const base = name.startsWith( 'page/' ) ? root : builds, file = path.join( base, name );

		if ( ! file.startsWith( base + path.sep ) || ! fs.existsSync( file ) || fs.statSync( file ).isDirectory() ) {

			response.statusCode = 404;
			return response.end();

		}

		response.setHeader( 'Content-Type', MIME[ path.extname( file ) ] ?? 'application/octet-stream' );
		fs.createReadStream( file ).pipe( response );

	} );

	return new Promise( ( resolve ) => server.listen( 0, '127.0.0.1', () => resolve( server ) ) );

}

// Opens the capture page in the system Chrome, and refuses a software adapter. `close()` ends the browser and the server.
export async function openPage( width, height, query = {} ) {

	const { default: puppeteer } = await import( 'puppeteer-core' );
	const server = await serve();

	const browser = await puppeteer.launch( {
		executablePath: CHROME,
		headless: true,
		userDataDir: path.join( out, '.chrome-profile-' + process.pid ), // its own, so that captures can run side by side
		defaultViewport: { width, height, deviceScaleFactor: 1 },
		args: [ '--enable-unsafe-webgpu', '--hide-scrollbars' ]
	} );

	const close = async () => {

		await browser.close();
		server.close();
		fs.rmSync( path.join( out, '.chrome-profile-' + process.pid ), { recursive: true, force: true } );

	};

	try {

		const page = await browser.newPage();

		page.on( 'pageerror', ( error ) => console.error( 'Page error:', error.message ) );
		page.on( 'console', ( message ) => {

			if ( message.type() === 'error' ) console.error( 'Page:', message.text() );

		} );

		const url = new URL( `http://127.0.0.1:${ server.address().port }/page/scene.html` );
		url.search = new URLSearchParams( query );

		await page.goto( url.href, { waitUntil: 'load', timeout: 120000 } );

		const adapter = await page.evaluate( async () => {

			const adapter = await navigator.gpu?.requestAdapter();
			if ( ! adapter ) return null;

			const { vendor, architecture, device, description } = adapter.info;
			return { label: `${ vendor } ${ architecture } ${ device } ${ description }`.replace( /\s+/g, ' ' ).trim(), fallback: adapter.info.isFallbackAdapter === true };

		} );

		if ( adapter === null || adapter.fallback || /swiftshader|llvmpipe|lavapipe|software|basic render/i.test( adapter.label ) ) {

			throw new Error( `The WebGPU adapter is not a real GPU (${ adapter?.label ?? 'none' }).` );

		}

		await page.waitForFunction( () => window.__explainer !== undefined, { timeout: 120000, polling: 250 } );
		await page.evaluate( () => window.__explainer.ready );

		return { page, close, adapter: adapter.label };

	} catch ( error ) {

		await close();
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
