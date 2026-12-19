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
import { execFileSync } from 'node:child_process';
import { parseEquivalenceCase } from './fast-equivalence-case.mjs';

const [ chromePath, puppeteerPath, ...caseArgs ] = process.argv.slice( 2 );
if ( ! chromePath || ! puppeteerPath ) throw new Error( 'Usage: node fast-original-equivalence.mjs CHROME_PATH PUPPETEER_MODULE_PATH [SIZE DEPTH [SEED ITERATIONS]]' );
const { size, depth, seeds, iterations: endpoints } = parseEquivalenceCase( caseArgs );
const require = createRequire( import.meta.url );
const puppeteer = require( resolve( puppeteerPath ) );
const source = execFileSync( 'cmd.exe', [ '/d', '/s', '/c', 'git-dedup.cmd show bf8053703d208df3354256733d63c0506ef71c0f:utils/fastnoise/generator.html' ], { encoding: 'utf8' } );
const replaceOnce = ( input, before, after ) => { if ( input.split( before ).length !== 2 ) throw new Error( 'Pinned source instrumentation point changed' ); return input.replace( before, after ); };
let original = replaceOnce( source, 'const device = await adapter.requestDevice();', `if ( ! adapter?.info || adapter.info.isFallbackAdapter !== false || adapter.info.vendor !== 'nvidia' ) throw new Error( 'NVIDIA hardware required' );
window.adapterInfo = { vendor: adapter.info.vendor, architecture: adapter.info.architecture, isFallbackAdapter: adapter.info.isFallbackAdapter };
const device = await adapter.requestDevice();
window.originalTrace = [];` );
original = replaceOnce( original, 'if ( suppression > 1 && 8 * swaps * suppression < N ) suppression /= 2;', `if ( suppression > 1 && 8 * swaps * suppression < N ) suppression /= 2;
window.originalTrace.push( { step: step + n, suppression, swaps, seed } );` );
const root = resolve( dirname( fileURLToPath( import.meta.url ) ), '../..' );
const server = createServer( async ( req, res ) => {
 try {
  const pathname = decodeURIComponent( new URL( req.url, 'http://localhost' ).pathname );
  if ( pathname === '/original-fast-generator.html' ) { res.setHeader( 'Content-Type', 'text/html' ); res.end( original ); return; }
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
 for ( const seed of seeds ) {
  for ( const iterations of endpoints ) {
   for ( const version of [ 'original', 'adapter' ] ) {
    const page = await browser.newPage();
    const errors = []; page.on( 'pageerror', e => errors.push( e.message ) ); page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
    try {
     const url = version === 'original' ? `/original-fast-generator.html?size=${ size }&depth=${ depth }&seed=${ seed }&steps=${ iterations }` : `/research/baked-hsn/fast-checkpoint-adapter.html?size=${ size }&depth=${ depth }&seed=${ seed }&batch=100`;
     await page.goto( `http://127.0.0.1:${ server.address().port }${ url }` );
     if ( version === 'original' ) await page.waitForFunction( 'window.result !== undefined', { timeout: 480000 } );
     else await page.waitForFunction( 'window.__ready === true', { timeout: 480000 } );
     const data = await page.evaluate( async ( kind, steps ) => {
      if ( kind === 'original' ) {
       return { adapter: window.adapterInfo, base64: window.result, suppression: window.originalTrace.at( - 1 ).suppression, trace: window.originalTrace };
      }
      const output = await window.runFASTCheckpoints( [ 1000000 ], steps / 100 );
      const state = output.checkpoints[ 0 ].result.state;
      const bytes = new Uint8Array( state.values.buffer );
      let base64 = '';
      for ( let i = 0; i < bytes.length; i += 24576 ) base64 += window.btoa( String.fromCharCode( ...bytes.subarray( i, i + 24576 ) ) );
      return { adapter: output.adapter, base64, suppression: state.suppression, step: state.step, intervalSwaps: state.intervalSwaps };
     }, version, iterations );
     if ( errors.length ) throw new Error( errors.join( '; ' ) );
     if ( data.adapter.isFallbackAdapter !== false || data.adapter.vendor !== 'nvidia' ) throw new Error( 'Expected NVIDIA hardware: ' + JSON.stringify( data.adapter ) );
     if ( version === 'adapter' && ( data.step !== iterations || data.intervalSwaps !== 0 ) ) throw new Error( 'Unexpected completion' );
     const bytes = Buffer.from( data.base64, 'base64' );
     if ( bytes.length !== size * size * depth * 4 ) throw new Error( 'Invalid volume byte count' );
     results.push( { seed, iterations, version, adapter: data.adapter, suppression: data.suppression, trace: data.trace, valuesHash: createHash( 'sha256' ).update( bytes ).digest( 'hex' ) } );
    } finally { await page.close(); }
   }
   const [ a, b ] = results.slice( - 2 );
   if ( a.suppression !== b.suppression || a.valuesHash !== b.valuesHash ) throw new Error( 'Original mismatch: ' + JSON.stringify( [ a, b ] ) );
  }
 }

 console.log( JSON.stringify( { type: 'original-generator-correctness-only', sourceCommit: 'bf8053703d208df3354256733d63c0506ef71c0f', size, depth, chrome: await browser.version(), results: results.map( result => { const copy = { ...result }; delete copy.values; return copy; } ) }, null, 2 ) );
} finally {
 if ( browser ) await browser.close();
 await new Promise( done => server.close( done ) );
}
