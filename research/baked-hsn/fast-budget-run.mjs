/** Prepared Phase 2 runner. Disabled until a reviewed protocol freeze. */
/* global window */
import process from 'node:process';
import { performance } from 'node:perf_hooks';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL, URLSearchParams } from 'node:url';
import { createHash } from 'node:crypto';
import { BUDGETS, SOURCE_FILES, PHASE2_APPROVED, validateRun, validateCheckpoints } from './fast-budget-run-contract.mjs';

const [ chromePath, puppeteerPath, initializer, seedText, outputPath, ...extra ] = process.argv.slice( 2 );
if ( ! chromePath || ! puppeteerPath || ! outputPath || extra.length || ! /^[1-4]$/.test( seedText || '' ) ) throw new Error( 'Usage: node fast-budget-run.mjs CHROME PUPPETEER INITIALIZER SEED OUTPUT_DIRECTORY' );
const { seed } = validateRun( initializer, Number( seedText ) );
if ( ! PHASE2_APPROVED ) throw new Error( 'Phase 2 protocol is not frozen; runner intentionally disabled.' );
const started = performance.now();
const directory = dirname( fileURLToPath( import.meta.url ) );
const files = new Map();
const hashes = {};
for ( const name of SOURCE_FILES ) {
 const bytes = await readFile( resolve( directory, name ) );
 files.set( `/${ name }`, bytes );
 hashes[ name ] = createHash( 'sha256' ).update( bytes ).digest( 'hex' );
}
const server = createServer( ( req, res ) => {
 const pathname = new URL( req.url, 'http://localhost' ).pathname;
 if ( pathname === '/favicon.ico' ) { res.writeHead( 204 ).end(); return; }
 if ( ! files.has( pathname ) ) { res.writeHead( 404 ).end(); return; }
 res.setHeader( 'Content-Type', pathname.endsWith( '.html' ) ? 'text/html' : 'text/javascript' );
 res.end( files.get( pathname ) );
} );
await mkdir( outputPath ); // Never overwrite an existing run, including a failed one.
let browser;
let result;
let failure;
try {
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 browser = await puppeteer.launch( { executablePath: chromePath, headless: true, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
 const page = await browser.newPage();
 const errors = [];
 page.on( 'pageerror', error => errors.push( error.message ) );
 page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
 const params = new URLSearchParams( { size: '128', depth: '32', initializer, seed: String( seed ), batch: '1' } );
 await page.goto( `http://127.0.0.1:${ server.address().port }/fast-checkpoint-adapter.html?${ params }` );
 await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
 const invocation = performance.now();
 const data = await page.evaluate( async budgets => {
  const output = await window.runFASTCheckpoints( budgets );
  for ( const checkpoint of output.checkpoints ) if ( checkpoint.result ) {
   const state = checkpoint.result.state;
   const bytes = new Uint8Array( state.values.buffer, state.values.byteOffset, state.values.byteLength );
   let base64 = '';
   for ( let i = 0; i < bytes.length; i += 24576 ) base64 += window.btoa( String.fromCharCode( ...bytes.subarray( i, i + 24576 ) ) );
   delete state.values;
   state.base64 = base64;
  }
  return output;
 }, BUDGETS );
 const returned = performance.now();
 if ( errors.length ) throw new Error( `Browser errors: ${ errors.join( '; ' ) }` );
 if ( data.adapter.isFallbackAdapter !== false || ! /nvidia|amd|intel|apple/i.test( data.adapter.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( `${ data.adapter.vendor } ${ data.adapter.architecture }` ) ) throw new Error( 'Physical adapter required.' );
 const checkpoints = validateCheckpoints( data.checkpoints, initializer, seed );
 for ( const item of checkpoints ) if ( item.bytes ) await writeFile( resolve( outputPath, `budget-${ item.budgetMs }.f32le` ), item.bytes, { flag: 'wx' } );
 result = { initializer, seed, browser: await browser.version(), adapter: data.adapter, sourceHashes: hashes, checkpointMs: checkpoints.map( item => { const metadata = { ...item }; delete metadata.bytes; return metadata; } ), externallyObservedInvocationMs: returned - invocation };
} catch ( error ) { failure = String( error.stack || error ); }
finally {
 if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } );
 if ( server.listening ) await new Promise( done => server.close( done ) );
}
const record = { scope: 'Experimental fixed-budget capture; not a quality or parity result', result, failure, externallyObservedTotalBeforeRecordMs: performance.now() - started };
await writeFile( resolve( outputPath, 'record.json' ), JSON.stringify( record, null, 2 ), { flag: 'wx' } );
if ( failure ) throw new Error( failure );
