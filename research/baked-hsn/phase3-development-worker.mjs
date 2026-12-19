/* global window */
import process from 'node:process';
import { performance } from 'node:perf_hooks';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { STUDY_ENABLED, FROZEN_MANIFEST_SHA256, checkManifest, verifyControlSources, checkIdentity, hash } from './phase3-development-contract.mjs';
import { validateDevelopmentResult } from './phase3-development-validation.mjs';
import { planBuffers } from './phase3-full-schedule-contract.mjs';

const [ chrome, puppeteerPath, manifestPath, sizeText, seedText, passesText, repetitionText, output, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! manifestPath || ! /^(64|128)$/.test( sizeText || '' ) || ! /^[1-4]$/.test( seedText || '' ) || ! /^(0|1|4|16)$/.test( passesText || '' ) || ! /^[1-3]$/.test( repetitionText || '' ) || ! output || extra.length ) throw new Error( 'Usage: node phase3-development-worker.mjs CHROME PUPPETEER FROZEN_MANIFEST SIZE SEED PASSES REPETITION NEW_OUTPUT.json' );
const identity = checkIdentity( Number( sizeText ), Number( seedText ), Number( passesText ), Number( repetitionText ) );
if ( ! STUDY_ENABLED ) throw new Error( 'Phase 3 study is not frozen; worker disabled.' );
const started = performance.now(), HERE = dirname( fileURLToPath( import.meta.url ) );
const out = await open( output, 'wx' );
let server, browser, failure, raw, validation, details;
try {
 const manifestBytes = await readFile( manifestPath ), manifest = checkManifest( manifestBytes, FROZEN_MANIFEST_SHA256 );
 await verifyControlSources( manifest, HERE );
 const files = new Map();
 for ( const [ name, expected ] of Object.entries( manifest.sources ) ) {
  const text = ( await readFile( resolve( HERE, name ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  if ( hash( text ) !== expected ) throw new Error( `Unreviewed source ${ name }` );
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
 browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: manifest.design.timeoutMs, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
 const page = await browser.newPage(), errors = [];
 page.on( 'pageerror', error => errors.push( error.message ) ); page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
 await page.goto( `http://127.0.0.1:${ server.address().port }/` ); await page.waitForFunction( 'window.__ready === true', { timeout: 30000 } );
 raw = await page.evaluate( args => window.runCase( args ), identity );
 if ( errors.length ) throw new Error( `Browser errors: ${ errors.join( '; ' ) }` );
 const a = raw.adapter;
 if ( raw.requestCount !== 1 || raw.destroyCount !== 1 || ! a || a.isFallbackAdapter !== false || a.vendor !== manifest.design.adapterVendor || a.architecture !== manifest.design.adapterArchitecture || /swiftshader|llvmpipe|lavapipe/i.test( [ a.vendor, a.architecture, a.device, a.description ].join( ' ' ) ) ) throw new Error( 'Invalid physical adapter or lifecycle.' );
 planBuffers( raw.config, raw.limits );
 validation = validateDevelopmentResult( raw, identity );
 details = { adapter: a, limits: raw.limits, manifestSha256: hash( manifestBytes ), sourcePins: manifest.sources, pageSha256: hash( html ), runnerSha256: hash( await readFile( fileURLToPath( import.meta.url ) ) ), browser: await browser.version() };
} catch ( error ) { failure = String( error.stack || error ); }
finally {
 if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } );
 if ( server?.listening ) await new Promise( done => server.close( done ) );
}
try { await out.writeFile( JSON.stringify( { status: failure ? 'failed' : 'complete', scope: 'Phase 3 development artifact; CPU replay and invariants, not FAST parity or production bake timing', identity, details, raw, validation, failure, workerWallMsBeforeReport: performance.now() - started }, null, 2 ) + '\n' ); } finally { await out.close(); }
if ( failure ) throw new Error( failure );
