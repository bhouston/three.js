/* global window */
import process from 'node:process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { parsePreflightCase, checkOptimizerResult } from './phase3-optimizer-preflight-checks.mjs';
import { SOURCE_PINS } from './phase3-optimizer-preflight-pins.mjs';

const [ chrome, puppeteerPath, sizeText, seedText, movesText, reportPath, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! reportPath || extra.length ) throw new Error( 'Usage: node phase3-optimizer-preflight.mjs CHROME PUPPETEER 64|128 SEED 1|4 NEW_REPORT.json' );
const config = parsePreflightCase( sizeText, seedText, movesText );
const HERE = dirname( fileURLToPath( import.meta.url ) ), sha = input => createHash( 'sha256' ).update( input ).digest( 'hex' );
const report = await open( reportPath, 'wx' );
let server, browser, failure, result;
try {
 const files = new Map();
 for ( const [ name, expected ] of Object.entries( SOURCE_PINS ) ) {
  const text = ( await readFile( resolve( HERE, name ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  if ( sha( text ) !== expected ) throw new Error( `Unreviewed source ${ name }` );
  files.set( `/${ name }`, text );
 }
 const html = '<!doctype html><meta charset="utf-8"><script type="module">import { runPhaseOptimizerPreflight } from "./phase3-optimizer-preflight-browser.mjs"; window.runCase=runPhaseOptimizerPreflight; window.__ready=true;</script>';
 files.set( '/', html );
 server = createServer( ( req, res ) => {
  const path = new URL( req.url, 'http://localhost' ).pathname;
  if ( path === '/favicon.ico' ) { res.writeHead( 204 ).end(); return; }
  if ( ! files.has( path ) ) { res.writeHead( 404 ).end(); return; }
  res.setHeader( 'Content-Type', path === '/' ? 'text/html' : 'text/javascript' ); res.end( files.get( path ) );
 } );
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 480000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
 const page = await browser.newPage(), errors = [];
 page.on( 'pageerror', error => errors.push( error.message ) );
 page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
 await page.goto( `http://127.0.0.1:${ server.address().port }/` ); await page.waitForFunction( 'window.__ready === true', { timeout: 30000 } );
 const data = await page.evaluate( args => window.runCase( args ), config );
 if ( errors.length ) throw new Error( `Browser errors: ${ errors.join( '; ' ) }` );
 const adapter = data.adapter;
 if ( data.requestCount !== 1 || data.destroyCount !== 1 || ! adapter || adapter.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( adapter.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ adapter.vendor, adapter.architecture, adapter.device, adapter.description ].join( ' ' ) ) ) throw new Error( 'Invalid physical adapter or lifecycle.' );
 const checks = checkOptimizerResult( data, config );
 result = { config, adapter, checks, traceSha256: sha( JSON.stringify( data.trace ) ), phaseSha256: sha( JSON.stringify( data.finalPhases ) ), sourcePins: SOURCE_PINS, pageSha256: sha( html ), runnerSha256: sha( await readFile( fileURLToPath( import.meta.url ) ) ), pinManifestSha256: sha( await readFile( resolve( HERE, 'phase3-optimizer-preflight-pins.mjs' ) ) ), browser: await browser.version() };
} catch ( error ) { failure = String( error.stack || error ); }
finally {
 if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } );
 if ( server?.listening ) await new Promise( done => server.close( done ) );
}
try { await report.writeFile( JSON.stringify( { status: failure ? 'failed' : 'complete', scope: 'Fixed-prefix HSN GPU optimizer correctness only; no timing or quality assessment', result, failure }, null, 2 ) + '\n' ); } finally { await report.close(); }
if ( failure ) throw new Error( failure );
