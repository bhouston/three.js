/* global window */
import process from 'node:process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { checkCompactFour } from './phase3-compact-four-checks.mjs';
import { SOURCE_PINS } from './phase3-full-preflight-pins.mjs';
import { EXTRA_PINS } from './phase3-color-preflight-pins.mjs';
import { COMPACT_PINS } from './phase3-compact-preflight-pins.mjs';
import { FOUR_PINS } from './phase3-compact-four-pins.mjs';
const [ chrome, puppeteerPath, reportPath, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! reportPath || extra.length ) throw new Error( 'Expected CHROME PUPPETEER NEW_REPORT.' );
const size = 128, seed = 2, HERE = dirname( fileURLToPath( import.meta.url ) ), sha = input => createHash( 'sha256' ).update( input ).digest( 'hex' );
const report = await open( reportPath, 'wx' ); let server, browser, failure, result, data;
try {
 const files = new Map(), pins = { ...SOURCE_PINS, ...EXTRA_PINS, ...COMPACT_PINS, ...FOUR_PINS };
 for ( const [ name, expected ] of Object.entries( pins ) ) {
  const text = ( await readFile( resolve( HERE, name ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  if ( sha( text ) !== expected ) throw new Error( `Unreviewed source ${name}.` ); files.set( `/${name}`, text );
 }
 const html = '<!doctype html><meta charset="utf-8"><script type="module">import { runCompactFourComparisonSafe } from "./phase3-compact-four-browser.mjs"; window.runCase=runCompactFourComparisonSafe; window.__ready=true;</script>';
 files.set( '/', html );
 server = createServer( ( req, res ) => { const route = new URL( req.url, 'http://localhost' ).pathname; if ( route === '/favicon.ico' ) { res.writeHead( 204 ).end(); return; } if ( ! files.has( route ) ) { res.writeHead( 404 ).end(); return; } res.setHeader( 'Content-Type', route === '/' ? 'text/html' : 'text/javascript' ); res.end( files.get( route ) ); } );
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 480000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist' ] } );
 const page = await browser.newPage(), errors = []; page.on( 'pageerror', error => errors.push( error.message ) ); page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
 await page.goto( `http://127.0.0.1:${server.address().port}/` ); await page.waitForFunction( 'window.__ready === true', { timeout: 30000 } );
 const response = await page.evaluate( () => window.runCase() );
 if ( ! response?.ok ) throw new Error( `Browser GPU failure: ${JSON.stringify( response?.error ?? response )}` );
 data = response.value;
 if ( errors.length || data.requests !== 2 || data.destroys !== 2 ) throw new Error( `Browser/device lifecycle error: ${errors.join( '; ' )}` );
 const checks = checkCompactFour( data );
 result = { size, seed, adapter: data.adapter, checks, color: data.color, compact: data.compact, sourcePins: pins, pageSha256: sha( html ), chromeSha256: sha( await readFile( chrome ) ), workerSha256: sha( await readFile( fileURLToPath( import.meta.url ) ) ), pinManifestSha256: sha( await readFile( resolve( HERE, 'phase3-compact-four-pins.mjs' ) ) ), basePinManifestSha256: sha( await readFile( resolve( HERE, 'phase3-full-preflight-pins.mjs' ) ) ), browser: await browser.version() };
} catch ( error ) { failure = String( error.stack || error ); }
finally { if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } ); if ( server?.listening ) await new Promise( done => server.close( done ) ); }
try { await report.writeFile( JSON.stringify( { status: failure ? 'failed' : 'complete', scope: 'Physical GPU four-pass color/compact correctness, no quality or timing', result, rawOnFailure: failure ? data : undefined, failure }, null, 2 ) + '\n' ); } finally { await report.close(); }
if ( failure ) throw new Error( failure );
