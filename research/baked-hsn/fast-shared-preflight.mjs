/* global window */
import process from 'node:process';
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { PINNED_SOURCES, checkSource, hash } from './fast-single-budget-transport.mjs';
import { makeSharedFastFactorySource } from './fast-shared-factory-source.mjs';
import { validateOptimizerState } from './fast-preflight-comparison.mjs';
import { reviewedReference } from './fast-shared-reviewed-references.mjs';
import { verifySharedSource } from './fast-shared-preflight-pins.mjs';
const [ chrome, puppeteerPath, initializer, rootText, stepsText, referencePath, reportPath, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! [ 'stratified', 'white', 'hsn' ].includes( initializer ) || ! /^[1-4]$/.test( rootText || '' ) || ! [ '0', '2', '100' ].includes( stepsText ) || ! referencePath || ! reportPath || extra.length ) throw new Error( 'Usage: node fast-shared-preflight.mjs CHROME PUPPETEER INITIALIZER ROOT 0|2|100 ORIGINAL_REPORT NEW_REPORT' );
if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian host required.' );
const root = Number( rootText ), steps = Number( stepsText ), here = dirname( fileURLToPath( import.meta.url ) ), report = await open( reportPath, 'wx' );
let server, browser, result, failure;
try {
 const referenceBytes = await readFile( referencePath ), reviewed = reviewedReference( referenceBytes.toString( 'utf8' ) ), reference = reviewed.reference;
 if ( reference.initializer !== initializer || reference.seed !== root || ( steps && reference.steps !== steps ) ) throw new Error( 'Original reference case mismatch.' );
 for ( const name of [ 'fast-checkpoint-adapter.html', 'fast-batch-schedule.mjs', 'volume-initializers.js', 'hsn.js', 'steps.js', 'fast-optimizer-seeds.mjs' ] ) if ( reference.sourceHashes?.[ name ] !== PINNED_SOURCES[ name ] ) throw new Error( `Original source mismatch: ${ name }` );
 const expected = reference.outputs?.find( row => row.mode === ( steps ? 'direct' : 'initial' ) );
 if ( ! expected || ! /^[0-9a-f]{64}$/.test( expected.sha256 ) ) throw new Error( 'Invalid reference output.' );
 const files = new Map(), sourceHashes = {};
 for ( const name of [ 'fast-shared-preflight.mjs', 'fast-shared-reviewed-references.mjs', 'fast-preflight-comparison.mjs' ] ) verifySharedSource( name, await readFile( resolve( here, name ), 'utf8' ) );
 for ( const name of Object.keys( PINNED_SOURCES ) ) { const text = checkSource( name, await readFile( resolve( here, name ), 'utf8' ) ); files.set( name, text ); sourceHashes[ name ] = hash( text ); }
 for ( const name of [ 'fast-shared-adapter.mjs', 'fast-shared-preflight-browser.mjs', 'fast-shared-factory-source.mjs' ] ) { const text = verifySharedSource( name, await readFile( resolve( here, name ), 'utf8' ) ); files.set( name, text ); sourceHashes[ name ] = hash( text ); }
 const generated = makeSharedFastFactorySource( files.get( 'fast-checkpoint-adapter.html' ) ); files.set( 'fast-shared-generated.mjs', generated ); sourceHashes[ 'fast-shared-generated.mjs' ] = hash( generated );
 const html = '<!doctype html><pre id="log"></pre><script type="module">import { runSharedFixedWork } from "./fast-shared-preflight-browser.mjs"; window.runCase = runSharedFixedWork; window.__ready = true;</script>'; files.set( 'index.html', html );
 server = createServer( ( req, res ) => { const name = new URL( req.url, 'http://localhost' ).pathname.slice( 1 ); if ( name === 'favicon.ico' ) { res.writeHead( 204 ).end(); return; } if ( ! files.has( name ) || name === 'fast-single-budget-instrument.mjs' ) { res.writeHead( 404 ).end(); return; } res.setHeader( 'Content-Type', name.endsWith( '.html' ) ? 'text/html' : 'text/javascript' ); res.end( files.get( name ) ); } );
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) ); browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 480000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
 const page = await browser.newPage(), errors = []; page.on( 'pageerror', error => errors.push( error.message ) ); page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
 await page.goto( `http://127.0.0.1:${ server.address().port }/index.html` ); await page.waitForFunction( 'window.__ready === true', { timeout: 30000 } );
 const data = await page.evaluate( args => window.runCase( ...args ), [ initializer, root, steps ] );
 if ( errors.length || ! data || data.outputs?.length !== 2 ) throw new Error( `Invalid browser result: ${ errors.join( '; ' ) }` );
 if ( data.adapter.vendor !== expected.adapter.vendor || data.adapter.architecture !== expected.adapter.architecture || data.adapter.isFallbackAdapter !== false ) throw new Error( 'Adapter metadata mismatch.' );
 const outputs = data.outputs.map( state => {
  const bytes = Buffer.from( state.base64, 'base64' );
  if ( bytes.length !== 128 * 128 * 32 * 4 || bytes.toString( 'base64' ) !== state.base64 || state.initializer !== initializer || state.rootSeed !== root || state.size !== 128 || state.depth !== 32 ) throw new Error( 'Invalid snapshot.' );
  for ( let i = 0; i < bytes.length; i += 4 ) { const v = bytes.readFloatLE( i ); if ( ! Number.isFinite( v ) || v < 0 || v >= 1 ) throw new Error( 'Invalid snapshot value.' ); }
  const sha256 = hash( bytes ), optimizerState = validateOptimizerState( state, steps );
  if ( sha256 !== expected.sha256 || JSON.stringify( optimizerState ) !== JSON.stringify( expected.optimizerState ) ) throw new Error( 'Original/shared fixed-work mismatch.' );
  return { sha256, optimizerState };
 } );
 result = { initializer, root, steps, adapter: data.adapter, outputs, referenceSha256: reviewed.digest, referenceName: reviewed.name, sourceHashes, pageSha256: hash( html ), runnerSha256: hash( await readFile( fileURLToPath( import.meta.url ) ) ), browser: await browser.version() };
} catch ( error ) { failure = String( error.stack || error ); }
finally { if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } ); if ( server?.listening ) await new Promise( done => server.close( done ) ); }
try { await report.writeFile( JSON.stringify( { status: failure ? 'failed' : 'complete', scope: 'Shared-device FAST fixed-work correctness only; no timing or quality', result, failure }, null, 2 ) + '\n' ); } finally { await report.close(); }
if ( failure ) throw new Error( failure );
