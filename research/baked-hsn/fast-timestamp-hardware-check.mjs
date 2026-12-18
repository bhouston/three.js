/** Hardware correctness check only; no quality or performance comparison. */
/* global window */
import process from 'node:process';
import console from 'node:console';
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { createHash } from 'node:crypto';

const [ chromePath, puppeteerPath ] = process.argv.slice( 2 );
if ( ! chromePath || ! puppeteerPath ) throw new Error( 'Usage: node fast-timestamp-hardware-check.mjs CHROME_PATH PUPPETEER_MODULE_PATH' );
const require = createRequire( import.meta.url );
const puppeteer = require( resolve( puppeteerPath ) );
const root = resolve( dirname( fileURLToPath( import.meta.url ) ), '../..' );
const server = createServer( async ( req, res ) => {
 try {
  const pathname = decodeURIComponent( new URL( req.url, 'http://localhost' ).pathname );
  if ( pathname === '/favicon.ico' ) { res.writeHead( 204 ).end(); return; }
  const file = resolve( root, `.${ pathname }` );
  if ( ! file.startsWith( root + sep ) ) { res.writeHead( 403 ).end(); return; }
  const data = await readFile( file );
  res.setHeader( 'Content-Type', [ '.js', '.mjs' ].includes( extname( file ) ) ? 'text/javascript' : 'text/html' ); res.end( data );
 } catch { res.writeHead( 404 ).end(); }
} );
await new Promise( resolveListen => server.listen( 0, '127.0.0.1', resolveListen ) );
let browser;
try {
 browser = await puppeteer.launch( { executablePath: chromePath, headless: true, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
 const results = [];
 for ( const seed of [ 1, 2 ] ) {
  for ( const timing of [ 0, 1 ] ) {
   const page = await browser.newPage();
   const errors = []; page.on( 'pageerror', e => errors.push( e.message ) ); page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
   try {
    await page.goto( `http://127.0.0.1:${ server.address().port }/research/baked-hsn/fast-checkpoint-adapter.html?size=8&depth=2&seed=${ seed }&batch=5&timestamps=${ timing }` );
    await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
    const data = await page.evaluate( async () => {
     const output = await window.runFASTCheckpoints( [ 1000000 ], 2 );
     const result = output.checkpoints[ 0 ].result;
     const state = result.state;
     return { adapter: output.adapter, state: { ...state, values: Array.from( new Uint32Array( state.values.buffer ) ) }, gpuMs: result.gpuMs, elapsedMs: result.elapsedMs, batches: result.batches, stoppedEarly: output.checkpoints[ 0 ].stoppedEarly };
    } );
    if ( errors.length ) throw new Error( errors.join( '; ' ) );
    if ( data.adapter.isFallbackAdapter !== false || data.adapter.vendor !== 'nvidia' ) throw new Error( 'Expected NVIDIA hardware: ' + JSON.stringify( data.adapter ) );
    if ( data.state.step !== 10 || ! data.stoppedEarly ) throw new Error( 'Unexpected completion: ' + JSON.stringify( data ) );
    if ( timing && ( ! data.adapter.timestampSupported || ! Number.isFinite( data.gpuMs ) || data.gpuMs <= 0 || data.gpuMs > data.elapsedMs ) ) throw new Error( 'Invalid GPU timestamp result: ' + JSON.stringify( { adapter: data.adapter, gpuMs: data.gpuMs, elapsedMs: data.elapsedMs } ) );
    if ( ! timing && data.gpuMs !== null ) throw new Error( 'Untimed result must be null.' );
    const bytes = Buffer.alloc( data.state.values.length * 4 ); data.state.values.forEach( ( v, i ) => bytes.writeUInt32LE( v, i * 4 ) );
    results.push( { seed, timing: Boolean( timing ), gpuMs: data.gpuMs, elapsedMs: data.elapsedMs, adapter: data.adapter, batches: data.batches, step: data.state.step, suppression: data.state.suppression, intervalSwaps: data.state.intervalSwaps, valuesHash: createHash( 'sha256' ).update( bytes ).digest( 'hex' ), values: data.state.values } );
   } finally { await page.close(); }
  }
 }
 for ( let i = 0; i < results.length; i += 2 ) {
  const a = results[ i ], b = results[ i + 1 ];
  if ( a.suppression !== b.suppression || a.intervalSwaps !== b.intervalSwaps || a.valuesHash !== b.valuesHash ) throw new Error( 'Timed/untimed mismatch: ' + JSON.stringify( [ a, b ] ) );
 }
 console.log( JSON.stringify( { type: 'timestamp-correctness-only', size: 8, depth: 2, iterations: 10, chrome: await browser.version(), results: results.map( result => { const copy = { ...result }; delete copy.values; return copy; } ) }, null, 2 ) );
} finally {
 if ( browser ) await browser.close();
 await new Promise( done => server.close( done ) );
}
