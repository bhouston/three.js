/** Physical GPU correctness-only preflight; never measures a real time budget or quality. */
/* global window */
import process from 'node:process';
import console from 'node:console';
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL, URLSearchParams } from 'node:url';
import { makeFastCorrectnessPage } from './fast-single-budget-preflight-page.mjs';
import { referenceFastInitialVolume } from './fast-preflight-reference.mjs';
import { validateOptimizerState, compareFixedWork } from './fast-preflight-comparison.mjs';
import { PINNED_SOURCES, checkSource, checkRequest, checkResult, hash } from './fast-single-budget-transport.mjs';
import { optimizerSeedForRoot } from './fast-optimizer-seeds.mjs';

const [ chrome, puppeteerPath, initializer, seedText, stepsText = '2', ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! /^[1-4]$/.test( seedText || '' ) || ! [ '2', '100', '107' ].includes( stepsText ) || extra.length ) throw new Error( 'Usage: node fast-single-budget-preflight.mjs CHROME PUPPETEER INITIALIZER SEED [2|100|107]' );
const steps = Number( stepsText ), seed = Number( seedText ); checkRequest( initializer, seed, 10 );
if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian CPU platform required.' );
const directory = dirname( fileURLToPath( import.meta.url ) ), files = new Map(), supportHashes = {};
for ( const name of Object.keys( PINNED_SOURCES ) ) files.set( name, checkSource( name, await readFile( resolve( directory, name ), 'utf8' ) ) );
for ( const name of [ 'fast-single-budget-preflight.mjs', 'fast-single-budget-preflight-page.mjs', 'fast-preflight-reference.mjs', 'fast-preflight-clock.mjs', 'fast-preflight-comparison.mjs', 'fast-single-budget-transport.mjs' ] ) supportHashes[ name ] = hash( await readFile( resolve( directory, name ) ) );
const pageSource = makeFastCorrectnessPage( files.get( 'fast-checkpoint-adapter.html' ) );
files.set( 'fast-checkpoint-adapter.html', pageSource );
const server = createServer( ( req, res ) => {
 const path = new URL( req.url, 'http://localhost' ).pathname;
 if ( path === '/favicon.ico' ) { res.writeHead( 204 ).end(); return; }
 const name = path.slice( 1 );
 if ( ! files.has( name ) || name === 'fast-single-budget-instrument.mjs' ) { res.writeHead( 404 ).end(); return; }
 res.setHeader( 'Content-Type', name.endsWith( '.html' ) ? 'text/html' : 'text/javascript' ); res.end( files.get( name ) );
} );
await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
let browser;
try {
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 480000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
 const outputs = [];
 for ( const mode of [ 'initial', 'direct', 'controller' ] ) {
  const page = await browser.newPage(); const errors = [];
  page.on( 'pageerror', error => errors.push( error.message ) );
  page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
  try {
   const params = new URLSearchParams( { size: '128', depth: '32', batch: '1', initializer, seed: String( seed ) } );
   await page.goto( `http://127.0.0.1:${ server.address().port }/fast-checkpoint-adapter.html?${ params }` );
   await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
   const data = await page.evaluate( async ( kind, count ) => {
    if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian platform required.' );
    const result = await window.runFASTCorrectness( kind, count );
    const state = kind === 'controller' ? result.output.result : result.output;
    const bytes = new Uint8Array( state.values.buffer, state.values.byteOffset, state.values.byteLength ); let encoded = '';
    for ( let i = 0; i < bytes.length; i += 24576 ) encoded += window.btoa( String.fromCharCode( ...bytes.subarray( i, i + 24576 ) ) );
    delete state.values; state.base64 = encoded;
    return result;
   }, mode, steps );
   if ( errors.length ) throw new Error( errors.join( '; ' ) );
   if ( data.optimizerSeed !== optimizerSeedForRoot( seed ) || ! data.closed || data.adapterCalls !== 1 || data.deviceCalls !== 1 ) throw new Error( 'Invalid preflight lifecycle.' );
   let bytes;
   if ( mode === 'controller' ) {
    const accepted = checkResult( { ...data.output, adapter: data.adapter, optimizerSeed: data.optimizerSeed }, 10, seed );
    if ( ! accepted.bytes || accepted.metadata.result.step !== steps ) throw new Error( 'Invalid fixed-step controller output.' );
    bytes = accepted.bytes;
   } else {
    if ( data.output.step !== ( mode === 'initial' ? 0 : steps ) || data.output.initializer !== initializer || data.output.rootSeed !== seed || data.output.size !== 128 || data.output.depth !== 32 ) throw new Error( 'Invalid direct output.' );
    bytes = Buffer.from( data.output.base64, 'base64' );
    if ( bytes.length !== 128 * 128 * 32 * 4 || bytes.toString( 'base64' ) !== data.output.base64 ) throw new Error( 'Invalid direct transport.' );
    for ( let i = 0; i < bytes.length; i += 4 ) { const n = bytes.readFloatLE( i ); if ( ! Number.isFinite( n ) || n < 0 || n >= 1 ) throw new Error( 'Invalid output value.' ); }
   }
   const state = mode === 'controller' ? data.controllerState : data.output;
   const expectedStep = mode === 'initial' ? 0 : steps;
   const optimizerState = validateOptimizerState( state, expectedStep );
   outputs.push( { mode, bytes, sha256: hash( bytes ), adapter: data.adapter, optimizerState } );
  } finally { await page.close(); }
 }
 const reference = referenceFastInitialVolume( initializer, seed );
 if ( hash( Buffer.from( reference.buffer, reference.byteOffset, reference.byteLength ) ) !== outputs[ 0 ].sha256 ) throw new Error( 'CPU/GPU initial volume mismatch.' );
 compareFixedWork( outputs[ 1 ], outputs[ 2 ] );
 const adapter0 = outputs[ 0 ].adapter;
 for ( const output of outputs ) if ( output.adapter.vendor !== adapter0.vendor || output.adapter.architecture !== adapter0.architecture || ( output.adapter.device && adapter0.device && output.adapter.device !== adapter0.device ) ) throw new Error( 'Adapter metadata differs across cases.' );
 console.log( JSON.stringify( { scope: 'Fixed-work correctness only; synthetic clock, not timing or quality', initializer, seed, steps, optimizerSeed: optimizerSeedForRoot( seed ), browser: await browser.version(), sourceHashes: PINNED_SOURCES, supportHashes, pageHash: hash( pageSource ), outputs: outputs.map( ( { mode, sha256, adapter, optimizerState } ) => ( { mode, sha256, adapter, optimizerState } ) ) }, null, 2 ) );
} finally { if ( browser ) await browser.close(); await new Promise( done => server.close( done ) ); }
