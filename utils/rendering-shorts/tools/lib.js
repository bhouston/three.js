import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

// The sources are here, in utils/rendering-shorts. Everything a tool writes goes below the output root.
export const root = path.dirname( path.dirname( fileURLToPath( import.meta.url ) ) );
export const out = process.env.RENDERING_SHORTS_OUT ?? path.join( os.homedir(), 'Coding/OpenSource/three.js-explainers/shorts' );

// A short is 9:16. A draft is half of the resolution and half of the frames.
export const modes = {
	draft: { width: 540, height: 960, fps: 15, quality: 'draft' },
	final: { width: 1080, height: 1920, fps: 30, quality: 'high' },
};

// Characters of narration per second, used for a short that has no voiceover yet.
const SCRATCH_RATE = 20;

export function parseArgs( argv = process.argv.slice( 2 ) ) {

	const flags = {}, args = [];

	for ( let i = 0; i < argv.length; i ++ ) {

		if ( ! argv[ i ].startsWith( '--' ) ) args.push( argv[ i ] );
		else if ( i + 1 < argv.length && ! argv[ i + 1 ].startsWith( '--' ) ) flags[ argv[ i ].slice( 2 ) ] = argv[ ++ i ];
		else flags[ argv[ i ].slice( 2 ) ] = true;

	}

	return { flags, args };

}

// script.json: the voice, and one segment per short.
export function loadScript() {

	return JSON.parse( fs.readFileSync( path.join( root, 'script.json' ), 'utf8' ) );

}

// The index of the first character of each word of a text.
export function wordStarts( text ) {

	return [ ...text.matchAll( /\S+/g ) ].map( ( match ) => match.index );

}

/**
 * The timing of a short: the length of its voiceover and when each word of its text starts.
 * Measured from the voiceover when there is one, and estimated from the length of the text otherwise.
 *
 * @param {Object} segment - A short of the script.
 * @return {{spoken: number, words: Array<Array<number>>, measured: boolean}}
 */
export function timing( segment ) {

	const text = segment.text, file = path.join( out, 'audio', segment.id + '.words.json' );

	if ( fs.existsSync( file ) ) {

		const data = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		if ( data.text === text ) return { spoken: data.duration, words: data.words, measured: true };

	}

	return { spoken: text.length / SCRATCH_RATE, words: wordStarts( text ).map( ( index ) => [ index, index / SCRATCH_RATE ] ), measured: false };

}

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.mtlx': 'text/xml' };

// The three.js checkout this folder is in: the capture page renders with its src/.
const three = path.resolve( root, '../..' );

/**
 * Opens page/scene.html in the system Chrome, and refuses a software adapter.
 *
 * @param {number} width - The width of the canvas.
 * @param {number} height - The height of the canvas.
 * @param {Object} query - The query of the page.
 * @return {Promise<{page: Object, close: Function, adapter: string}>}
 */
export async function openPage( width, height, query ) {

	const { default: http } = await import( 'http' );
	const { default: puppeteer } = await import( 'puppeteer-core' );

	const server = http.createServer( ( request, response ) => {

		const file = path.join( three, decodeURIComponent( new URL( request.url, 'http://localhost' ).pathname ) );

		if ( ! file.startsWith( three + path.sep ) || ! fs.existsSync( file ) || fs.statSync( file ).isDirectory() ) {

			response.statusCode = 404;
			return response.end();

		}

		response.setHeader( 'Content-Type', MIME[ path.extname( file ) ] ?? 'application/octet-stream' );
		fs.createReadStream( file ).pipe( response );

	} );

	await new Promise( ( resolve ) => server.listen( 0, '127.0.0.1', resolve ) );

	const browser = await puppeteer.launch( {
		executablePath: CHROME,
		headless: true,
		defaultViewport: { width, height, deviceScaleFactor: 1 },
		args: [ '--enable-unsafe-webgpu', '--hide-scrollbars' ]
	} );

	const close = async () => {

		await browser.close();
		server.close();

	};

	try {

		const page = await browser.newPage();

		page.on( 'pageerror', ( error ) => console.error( 'Page error:', error.message ) );
		page.on( 'console', ( message ) => {

			if ( message.type() === 'error' ) console.error( 'Page:', message.text() );

		} );

		const url = new URL( `http://127.0.0.1:${ server.address().port }/utils/rendering-shorts/page/scene.html` );
		url.search = new URLSearchParams( query );

		await page.goto( url.href, { waitUntil: 'load', timeout: 120000 } );

		const adapter = await page.evaluate( async () => {

			const adapter = await navigator.gpu?.requestAdapter();
			if ( ! adapter ) return null;

			const { vendor, architecture, device, description } = adapter.info;
			return { label: `${ vendor } ${ architecture } ${ device } ${ description }`.replace( /\s+/g, ' ' ).trim(), fallback: adapter.info.isFallbackAdapter === true };

		} );

		if ( adapter === null || adapter.fallback || /swiftshader|llvmpipe|lavapipe|software|basic render/i.test( adapter.label ) ) throw new Error( `The WebGPU adapter is not a real GPU (${ adapter?.label ?? 'none' }).` );

		await page.waitForFunction( () => window.__explainer !== undefined, { timeout: 120000, polling: 250 } );

		return { page, close, adapter: adapter.label };

	} catch ( error ) {

		await close();
		throw error;

	}

}
