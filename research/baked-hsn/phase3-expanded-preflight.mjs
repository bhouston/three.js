/* global window */
import process from 'node:process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { caseForPasses, validateFullPreflight } from './phase3-expanded-preflight-checks.mjs';
import { SOURCE_PINS } from './phase3-full-preflight-pins.mjs';

const [ chrome, puppeteerPath, passesArg, reportPath, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! reportPath || ! [ '0', '4' ].includes( passesArg ) || extra.length ) throw new Error( 'Usage: node phase3-expanded-preflight.mjs CHROME PUPPETEER 0|4 NEW_REPORT.json' );
const CASE = caseForPasses( Number( passesArg ) );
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
 const html = '<!doctype html><meta charset="utf-8"><script type="module">import { runFullSchedulePreflight } from "./phase3-full-preflight-browser.mjs"; window.runCase=runFullSchedulePreflight; window.__ready=true;</script>';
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
 const data = await page.evaluate( args => window.runCase( args ), CASE );
 if ( errors.length ) throw new Error( `Browser errors: ${ errors.join( '; ' ) }` );
 const a = data.adapter;
 if ( data.requestCount !== 1 || data.destroyCount !== 1 || ! a || a.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( a.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ a.vendor, a.architecture, a.device, a.description ].join( ' ' ) ) ) throw new Error( 'Invalid physical adapter or lifecycle.' );
 const checks = validateFullPreflight( data, CASE.passes );
 result = { config: data.config, adapter: a, limits: data.limits, checks, trace: data.trace, finalPhases: data.finalPhases, traceSha256: sha( JSON.stringify( data.trace ) ), phaseSha256: sha( JSON.stringify( data.finalPhases ) ), sourcePins: SOURCE_PINS, checkerSha256: sha( await readFile( resolve( HERE, 'phase3-expanded-preflight-checks.mjs' ) ) ), pageSha256: sha( html ), runnerSha256: sha( await readFile( fileURLToPath( import.meta.url ) ) ), pinManifestSha256: sha( await readFile( resolve( HERE, 'phase3-full-preflight-pins.mjs' ) ) ), browser: await browser.version() };
} catch ( error ) { failure = String( error.stack || error ); }
finally {
 if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } );
 if ( server?.listening ) await new Promise( done => server.close( done ) );
}
try { await report.writeFile( JSON.stringify( { status: failure ? 'failed' : 'complete', scope: 'Expanded full-schedule HSN GPU correctness preflight; no timing or quality assessment', result, failure }, null, 2 ) + '\n' ); } finally { await report.close(); }
if ( failure ) throw new Error( failure );
