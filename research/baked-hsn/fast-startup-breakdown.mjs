/* global window */
import process from 'node:process';
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { PINNED_SOURCES, checkSource, hash } from './fast-single-budget-transport.mjs';
import { makeStartupPage, validateMarks } from './fast-startup-breakdown-page.mjs';

const [ chrome, puppeteerPath, reportPath, conditions, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! reportPath || ! conditions?.trim() || extra.length ) throw new Error( 'Usage: node fast-startup-breakdown.mjs CHROME PUPPETEER NEW_REPORT CONDITIONS' );
const here = dirname( fileURLToPath( import.meta.url ) ), report = await open( reportPath, 'wx' ), records = [];
let server, failure, pageHash, supportHashes, version;
try {
 const files = new Map();
 for ( const name of Object.keys( PINNED_SOURCES ) ) files.set( name, checkSource( name, await readFile( resolve( here, name ), 'utf8' ) ) );
 supportHashes = {};
 for ( const name of [ 'fast-startup-breakdown.mjs', 'fast-startup-breakdown-page.mjs', 'fast-single-budget-preflight-page.mjs', 'fast-preflight-clock.mjs', 'fast-single-budget-transport.mjs' ] ) supportHashes[ name ] = hash( await readFile( resolve( here, name ) ) );
 const source = makeStartupPage( files.get( 'fast-checkpoint-adapter.html' ) ); pageHash = hash( source ); files.set( 'fast-checkpoint-adapter.html', source );
 server = createServer( ( req, res ) => {
  const name = new URL( req.url, 'http://localhost' ).pathname.slice( 1 );
  if ( name === 'favicon.ico' ) { res.writeHead( 204 ).end(); return; }
  if ( ! files.has( name ) || name === 'fast-single-budget-instrument.mjs' ) { res.writeHead( 404 ).end(); return; }
  res.setHeader( 'Content-Type', name.endsWith( '.html' ) ? 'text/html' : 'text/javascript' ); res.end( files.get( name ) );
 } );
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 for ( let repeat = 0; repeat < 3; repeat ++ ) {
  let browser, error, data;
  try {
   browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 480000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
   const v = await browser.version(); if ( version && v !== version ) throw new Error( 'Browser version changed.' ); version = v;
   const page = await browser.newPage(), errors = [];
   page.on( 'pageerror', e => errors.push( e.message ) ); page.on( 'console', m => { if ( m.type() === 'error' ) errors.push( m.text() ); } );
   await page.goto( `http://127.0.0.1:${ server.address().port }/fast-checkpoint-adapter.html?size=128&depth=32&batch=1&initializer=stratified&seed=1` );
   await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
   data = await page.evaluate( async () => {
    const d = await window.runStartup(), state = d.result.output;
    const bytes = new Uint8Array( state.values.buffer, state.values.byteOffset, state.values.byteLength ); let base64 = '';
    for ( let i = 0; i < bytes.length; i += 24576 ) base64 += window.btoa( String.fromCharCode( ...bytes.subarray( i, i + 24576 ) ) );
    delete state.values; state.base64 = base64; return d;
   } );
   if ( errors.length ) throw new Error( errors.join( '; ' ) );
   const r = data.result, a = r.adapter, s = r.output, bytes = Buffer.from( s.base64, 'base64' );
   if ( ! r.closed || r.adapterCalls !== 1 || r.deviceCalls !== 1 || ! a || a.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( a.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ a.vendor, a.architecture, a.device, a.description ].join( ' ' ) ) || s.step !== 0 || s.initializer !== 'stratified' || s.rootSeed !== 1 || s.size !== 128 || s.depth !== 32 || bytes.length !== 128 * 128 * 32 * 4 || bytes.toString( 'base64' ) !== s.base64 ) throw new Error( 'Invalid lifecycle, adapter or initial volume.' );
   for ( let i = 0; i < bytes.length; i += 4 ) { const v = bytes.readFloatLE( i ); if ( ! Number.isFinite( v ) || v < 0 || v >= 1 ) throw new Error( 'Invalid initial value.' ); }
   records.push( { repeat, adapter: a, marks: data.marks, intervalsMs: validateMarks( data.marks ), volumeSha256: hash( bytes ) } );
  } catch ( e ) { error = String( e.stack || e ); }
  finally { if ( browser ) await browser.close().catch( e => { error ||= String( e ); } ); }
  if ( error ) { records.push( { repeat, failure: error } ); throw new Error( error ); }
 }
 if ( records.some( r => r.volumeSha256 !== records[ 0 ].volumeSha256 ) ) throw new Error( 'Initial volumes differ across repetitions.' );
} catch ( e ) { failure = String( e.stack || e ); }
finally { if ( server?.listening ) await new Promise( done => server.close( done ) ); }
try { await report.writeFile( JSON.stringify( { status: failure ? 'failed' : 'complete', scope: 'FAST startup instrumentation only; no quality study', conditions, version, sourceHashes: PINNED_SOURCES, supportHashes, pageHash, records, failure }, null, 2 ) + '\n' ); } finally { await report.close(); }
if ( failure ) throw new Error( failure );
