/* global window */
// node research/baked-hsn/run_bake_timer_probe.mjs OUTPUT CHROME_EXECUTABLE
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import console from 'node:console';
import { fileURLToPath, URL } from 'node:url';
import puppeteer from 'puppeteer';

const [ outputArg, chrome ] = process.argv.slice( 2 );
if ( ! outputArg || ! chrome ) throw new Error( 'Expected OUTPUT CHROME_EXECUTABLE' );
const output = path.resolve( outputArg );
const pagePath = fileURLToPath( new URL( './probe_bake_timer.html', import.meta.url ) );
fs.mkdirSync( output, { recursive: true } );
const server = http.createServer( ( req, res ) => {

	fs.readFile( pagePath, ( error, data ) => {

		if ( error ) { res.writeHead( 500 ).end(); return; }
		res.setHeader( 'Content-Type', 'text/html' );
		res.end( data );

	} );

} );
server.listen( 0, '127.0.0.1' );
await new Promise( resolve => server.once( 'listening', resolve ) );
try {

	for ( let i = 0; i < 3; i ++ ) {

		let browser;
		try {

			browser = await puppeteer.launch( { executablePath: chrome, headless: true, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
			const page = await browser.newPage();
			await page.goto( `http://127.0.0.1:${ server.address().port }/` );
			await page.waitForFunction( 'window.__ready === true' );
			const result = await page.evaluate( () => window.__run() );
			if ( ! result.timestampQuery || result.validatedValues !== 65536 ) throw new Error( 'Invalid timing probe' );
			fs.writeFileSync( path.join( output, `run${ i }.json` ), JSON.stringify( { result, chrome: await browser.version(), run: i }, null, 2 ) );
			console.log( i, result.wallMs, result.gpuMs );

		} finally {

			if ( browser ) await browser.close();

		}

	}

} finally {

	server.close();

}
