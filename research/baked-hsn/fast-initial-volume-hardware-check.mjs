/** Verify initial volumes survive GPU buffer upload/readback, without optimizer work. */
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
import { makeInitialVolumeU32, volumeToFloat24 } from './volume-initializers.js';

const [ chromePath, puppeteerPath ] = process.argv.slice( 2 );
if ( ! chromePath || ! puppeteerPath ) throw new Error( 'Usage: node fast-initial-volume-hardware-check.mjs CHROME_PATH PUPPETEER_MODULE_PATH' );
const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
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
await new Promise( done => server.listen( 0, '127.0.0.1', done ) );
let browser;
try {
 browser = await puppeteer.launch( { executablePath: chromePath, headless: true, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist' ] } );
 const results = [];
 for ( const initializer of [ 'hsn', 'white' ] ) for ( const seed of [ 1, 2 ] ) {
  const page = await browser.newPage();
  const errors = [];
  page.on( 'pageerror', e => errors.push( e.message ) );
  page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
  try {
   await page.goto( `http://127.0.0.1:${ server.address().port }/research/baked-hsn/fast-checkpoint-adapter.html?initializer=${ initializer }&seed=${ seed }` );
   await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
   const data = await page.evaluate( async () => {
    const output = await window.readFASTInitialVolume();
    return { adapter: output.adapter, state: { ...output.state, values: Array.from( new Uint32Array( output.state.values.buffer ) ) } };
   } );
   if ( errors.length ) throw new Error( errors.join( '; ' ) );
   if ( data.adapter.isFallbackAdapter !== false || ! /nvidia|amd|intel|apple/i.test( data.adapter.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( JSON.stringify( data.adapter ) ) ) throw new Error( 'A physical GPU is required: ' + JSON.stringify( data.adapter ) );
   const state = data.state;
   if ( state.initializer !== initializer || state.rootSeed !== seed || state.size !== 128 || state.depth !== 32 || state.step !== 0 ) throw new Error( 'Unexpected initial-state metadata.' );
   const expected = volumeToFloat24( makeInitialVolumeU32( initializer, seed ) );
   const expectedBits = new Uint32Array( expected.buffer );
   if ( state.values.length !== expectedBits.length ) throw new Error( 'Unexpected initial-state length.' );
   const bytes = Buffer.alloc( state.values.length * 4 );
   for ( let i = 0; i < state.values.length; i ++ ) {
    if ( state.values[ i ] !== expectedBits[ i ] ) throw new Error( `Initial value mismatch at ${ i }` );
    bytes.writeUInt32LE( state.values[ i ], i * 4 );
   }
   results.push( { initializer, seed, step: state.step, values: state.values.length, adapter: data.adapter, sha256Float32LE: createHash( 'sha256' ).update( bytes ).digest( 'hex' ) } );
  } finally { await page.close(); }
 }
 console.log( JSON.stringify( { type: 'initial-upload-readback-correctness-only', size: 128, depth: 32, chrome: await browser.version(), results }, null, 2 ) );
} finally {
 if ( browser ) await browser.close();
 await new Promise( done => server.close( done ) );
}
