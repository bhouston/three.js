/** Fixed-work correctness and checkpoint-cost study; not a rendering-throughput benchmark. */
/* global window */
import process from 'node:process';
import { performance } from 'node:perf_hooks';
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL, URLSearchParams } from 'node:url';
import { PINNED_SOURCES, checkSource, checkRequest, checkResult, hash } from './fast-single-budget-transport.mjs';
import { optimizerSeedForRoot } from './fast-optimizer-seeds.mjs';
import { validateOptimizerState } from './fast-preflight-comparison.mjs';
import { makeFastOverheadPage } from './fast-checkpoint-overhead-page.mjs';
import { fixedWorkOrder, validateOverheadPair } from './fast-checkpoint-overhead-contract.mjs';

const [ chrome, puppeteerPath, initializer, seedText, repeatsText, reportPath, conditions, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! /^[1-4]$/.test( seedText || '' ) || ! /^(?:[3-9]|1[0-6])$/.test( repeatsText || '' ) || ! reportPath || ! conditions?.trim() || extra.length ) throw new Error( 'Usage: node fast-checkpoint-overhead.mjs CHROME PUPPETEER INITIALIZER SEED REPEATS REPORT.json CONDITIONS' );
const seed = Number( seedText ), order = fixedWorkOrder( Number( repeatsText ) ); checkRequest( initializer, seed, 10 );
if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian CPU required.' );
const reportFile = await open( reportPath, 'wx' );
const directory = dirname( fileURLToPath( import.meta.url ) ), records = [], pairs = [];
let server, failure, pageHash, supportHashes, browserVersion, referenceRecord;
try {
 const files = new Map();
 for ( const name of Object.keys( PINNED_SOURCES ) ) files.set( name, checkSource( name, await readFile( resolve( directory, name ), 'utf8' ) ) );
 supportHashes = {};
 for ( const name of [ 'fast-checkpoint-overhead.mjs', 'fast-checkpoint-overhead-page.mjs', 'fast-checkpoint-overhead-contract.mjs', 'fast-single-budget-preflight-page.mjs', 'fast-preflight-clock.mjs', 'fast-preflight-comparison.mjs', 'fast-single-budget-transport.mjs' ] ) supportHashes[ name ] = hash( await readFile( resolve( directory, name ) ) );
 const pageSource = makeFastOverheadPage( files.get( 'fast-checkpoint-adapter.html' ) ); pageHash = hash( pageSource ); files.set( 'fast-checkpoint-adapter.html', pageSource );
 server = createServer( ( req, res ) => {
  const path = new URL( req.url, 'http://localhost' ).pathname;
  if ( path === '/favicon.ico' ) { res.writeHead( 204 ).end(); return; }
  const name = path.slice( 1 );
  if ( ! files.has( name ) || name === 'fast-single-budget-instrument.mjs' ) { res.writeHead( 404 ).end(); return; }
  res.setHeader( 'Content-Type', name.endsWith( '.html' ) ? 'text/html' : 'text/javascript' ); res.end( files.get( name ) );
 } );
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 for ( let repeat = 0; repeat < order.length; repeat ++ ) {
  const byArm = {};
  for ( const arm of order[ repeat ] ) {
   const started = performance.now(); let browser, record, currentError;
   try {
    browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 480000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
    const version = await browser.version(); if ( browserVersion && browserVersion !== version ) throw new Error( 'Browser version changed.' ); browserVersion = version;
    const page = await browser.newPage(), errors = [];
    page.on( 'pageerror', error => errors.push( error.message ) );
    page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
    const params = new URLSearchParams( { size: '128', depth: '32', batch: '1', initializer, seed: String( seed ) } );
    await page.goto( `http://127.0.0.1:${ server.address().port }/fast-checkpoint-adapter.html?${ params }` );
    await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
    const data = await page.evaluate( async mode => {
     if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian browser required.' );
     const measurement = await window.runFASTOverhead( mode ), result = measurement.result;
     const state = mode === 'controller' ? result.output.result : result.output;
     const bytes = new Uint8Array( state.values.buffer, state.values.byteOffset, state.values.byteLength ); let encoded = '';
     for ( let i = 0; i < bytes.length; i += 24576 ) encoded += window.btoa( String.fromCharCode( ...bytes.subarray( i, i + 24576 ) ) );
     delete state.values; state.base64 = encoded;
     return measurement;
    }, arm );
    if ( errors.length ) throw new Error( errors.join( '; ' ) );
    const result = data.result;
    if ( ! result.closed || result.adapterCalls !== 1 || result.deviceCalls !== 1 || result.optimizerSeed !== optimizerSeedForRoot( seed ) ) throw new Error( 'Invalid device lifecycle.' );
    const state = arm === 'controller' ? result.controllerState : result.output;
    const optimizerState = validateOptimizerState( state, 100 );
    let bytes;
    if ( arm === 'controller' ) {
     const accepted = checkResult( { ...result.output, adapter: result.adapter, optimizerSeed: result.optimizerSeed }, 10, seed );
     if ( ! accepted.bytes || accepted.metadata.result.step !== 100 ) throw new Error( 'Invalid controller snapshot.' );
     bytes = accepted.bytes;
    } else {
     if ( result.output.initializer !== initializer || result.output.rootSeed !== seed || result.output.size !== 128 || result.output.depth !== 32 ) throw new Error( 'Invalid direct snapshot.' );
     bytes = Buffer.from( result.output.base64, 'base64' );
     if ( bytes.length !== 128 * 128 * 32 * 4 || bytes.toString( 'base64' ) !== result.output.base64 ) throw new Error( 'Invalid direct transport.' );
     for ( let i = 0; i < bytes.length; i += 4 ) { const v = bytes.readFloatLE( i ); if ( ! Number.isFinite( v ) || v < 0 || v >= 1 ) throw new Error( 'Invalid direct volume.' ); }
    }
    record = { repeat, arm, elapsedMs: data.elapsedMs, adapter: result.adapter, optimizerState, sha256: hash( bytes ) };
   } catch ( error ) { currentError = String( error.stack || error ); }
   finally { if ( browser ) await browser.close().catch( error => { currentError ||= String( error ); } ); }
   const externalMs = performance.now() - started;
   if ( currentError ) { records.push( { repeat, arm, failure: currentError, externalMs } ); throw new Error( `Fixed-work run failed: ${ currentError }` ); }
   record.externalMs = externalMs; records.push( record ); byArm[ arm ] = record;
  }
  pairs.push( validateOverheadPair( byArm.direct, byArm.controller ) );
  if ( referenceRecord ) validateOverheadPair( referenceRecord, byArm.direct ); else referenceRecord = byArm.direct;
 }
} catch ( error ) { failure = String( error.stack || error ); }
finally { if ( server?.listening ) await new Promise( done => server.close( done ) ); }
try {
 await reportFile.writeFile( JSON.stringify( { status: failure ? 'failed' : 'complete', scope: 'Fixed 100-step device lifecycle wall time; correctness and checkpoint overhead only, not rendering throughput or quality', initializer, seed, conditions, browserVersion, sourceHashes: PINNED_SOURCES, supportHashes, pageHash, records, pairs, failure }, null, 2 ) + '\n' );
} finally { await reportFile.close(); }
if ( failure ) throw new Error( failure );
