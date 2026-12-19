/* global window */
import process from 'node:process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { verifyPilotEvidence, validatePilotSamples } from './phase3-workgroup-timing-contract.mjs';
import { WORKGROUP_TIMING_PINS } from './phase3-workgroup-timing-pins.mjs';
import { SOURCE_PINS } from './phase3-full-preflight-pins.mjs';
import { EXTRA_PINS } from './phase3-color-preflight-pins.mjs';
import { COMPACT_PINS } from './phase3-compact-preflight-pins.mjs';
import { WORKGROUP_PINS } from './phase3-workgroup-preflight-pins.mjs';
import { checkWorkgroupComparison } from './phase3-workgroup-preflight-checks.mjs';
const [ chrome, puppeteerPath, sizeText, seedText, evidencePath, reportPath, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! /^(64|128)$/.test( sizeText || '' ) || ! /^[1-4]$/.test( seedText || '' ) || ! evidencePath || ! reportPath || extra.length ) throw new Error( 'Expected CHROME PUPPETEER SIZE SEED CORRECTNESS_REPORT NEW_REPORT.' );
const size = Number( sizeText ), seed = Number( seedText ), HERE = dirname( fileURLToPath( import.meta.url ) ), sha = input => createHash( 'sha256' ).update( input ).digest( 'hex' );
const report = await open( reportPath, 'wx' ); let server, browser, failure, result;
try {
 const evidenceBytes = await readFile( evidencePath ), chromeSha256 = sha( await readFile( chrome ) );
 const evidence = JSON.parse( evidenceBytes );
 const expectedAdapter = verifyPilotEvidence( evidence, size, seed, { ...SOURCE_PINS, ...EXTRA_PINS, ...COMPACT_PINS, ...WORKGROUP_PINS }, chromeSha256 );
 checkWorkgroupComparison( size, seed, evidence.result );
 const files = new Map(), pins = { ...SOURCE_PINS, ...EXTRA_PINS, ...COMPACT_PINS, ...WORKGROUP_PINS, ...WORKGROUP_TIMING_PINS };
 for ( const [ name, expected ] of Object.entries( pins ) ) {
  const text = ( await readFile( resolve( HERE, name ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  if ( sha( text ) !== expected ) throw new Error( `Unreviewed source ${name}.` ); files.set( `/${name}`, text );
 }
 const html = '<!doctype html><meta charset="utf-8"><script type="module">import { runTimingPilotSafe } from "./phase3-workgroup-timing-browser.mjs"; window.runCase=runTimingPilotSafe; window.__ready=true;</script>';
 files.set( '/', html );
 server = createServer( ( req, res ) => { const route = new URL( req.url, 'http://localhost' ).pathname; if ( route === '/favicon.ico' ) { res.writeHead( 204 ).end(); return; } if ( ! files.has( route ) ) { res.writeHead( 404 ).end(); return; } res.setHeader( 'Content-Type', route === '/' ? 'text/html' : 'text/javascript' ); res.end( files.get( route ) ); } );
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 480000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist' ] } );
 const page = await browser.newPage(), errors = []; page.on( 'pageerror', error => errors.push( error.message ) ); page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
 await page.goto( `http://127.0.0.1:${server.address().port}/` ); await page.waitForFunction( 'window.__ready === true', { timeout: 30000 } );
 const response = await page.evaluate( ( s, r, a, e ) => window.runCase( s, r, a, e ), size, seed, expectedAdapter, { compact: evidence.result.compact, workgroup: evidence.result.workgroup } );
 if ( ! response?.ok ) throw new Error( `Browser GPU failure: ${JSON.stringify( response?.error ?? response )}` );
 const data = response.value;
 if ( errors.length || data.requests !== 6 || data.destroys !== 6 ) throw new Error( `Browser/device lifecycle error: ${errors.join( '; ' )}` );
 const samples = validatePilotSamples( data.samples );
 result = { size, seed, adapter: data.adapter, samples, evidenceSha256: sha( evidenceBytes ), sourcePins: pins, pageSha256: sha( html ), chromeSha256, workerSha256: sha( await readFile( fileURLToPath( import.meta.url ) ) ), timingPinManifestSha256: sha( await readFile( resolve( HERE, 'phase3-workgroup-timing-pins.mjs' ) ) ), browser: await browser.version() };
} catch ( error ) { failure = String( error.stack || error ); }
finally { if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } ); if ( server?.listening ) await new Promise( done => server.close( done ) ); }
try { await report.writeFile( JSON.stringify( { status: failure ? 'failed' : 'complete', scope: 'Preregistered warm compact versus workgroup fixed-work wall timing pilot; no quality evaluation', result, failure }, null, 2 ) + '\n' ); } finally { await report.close(); }
if ( failure ) throw new Error( failure );
