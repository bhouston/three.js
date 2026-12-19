/* global window */
import process from 'node:process';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL, URLSearchParams } from 'node:url';
import { PINNED_SOURCES, checkSource, checkResult, hash } from './fast-single-budget-transport.mjs';
import { captureFastSingleBudgetTransport } from './fast-single-budget-browser.mjs';
import { verifyBundle, verifyTransport } from './gsa-single-budget-bridge.mjs';
import { makePilotPages, normalizedPinned, GSA_PINS, EXPECTED_FAST, EXPECTED_GSA } from './budget-transport-pilot-page.mjs';
import { installPilotWitness } from './budget-transport-pilot-witness.mjs';

const [ chrome, puppeteerPath, generated, output, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! generated || ! output || extra.length ) throw new Error( 'Usage: node budget-transport-pilot.mjs CHROME PUPPETEER GENERATED NEW_REPORT.json' );
const reportFile = await open( output, 'wx' );
const here = dirname( fileURLToPath( import.meta.url ) );
const results = []; let server, browser, failure, pageHashes, bundle, supportHashes, browserVersion;
try {
 const files = new Map(), fast = new Map(), gsa = new Map();
 for ( const name of Object.keys( PINNED_SOURCES ) ) fast.set( name, checkSource( name, await readFile( resolve( here, name ), 'utf8' ) ) );
 for ( const name of Object.keys( GSA_PINS ) ) gsa.set( name, normalizedPinned( name, await readFile( resolve( here, name ), 'utf8' ) ) );
 bundle = verifyBundle( generated );
 const expected = JSON.parse( await readFile( resolve( here, 'gsa-single-budget-preflight.json' ), 'utf8' ) );
 if ( bundle.manifestSha256 !== expected.bundle.manifestSha256 || JSON.stringify( bundle.files ) !== JSON.stringify( expected.bundle.files ) ) throw new Error( 'GSA bundle differs from recorded correctness preflight.' );
 const known = expected.results?.find( row => row.seed === 1 );
 if ( known?.candidateSha256 !== EXPECTED_GSA ) throw new Error( 'Unexpected GSA reference report.' );
 const fastKnown = JSON.parse( await readFile( resolve( here, 'fast-preflight-hsn-1.json' ), 'utf8' ) );
 if ( fastKnown.outputs?.find( row => row.mode === 'controller' )?.sha256 !== EXPECTED_FAST ) throw new Error( 'Unexpected FAST reference report.' );
 const pages = makePilotPages( fast.get( 'fast-checkpoint-adapter.html' ), gsa.get( 'gsa-single-budget-bridge.html' ) );
 pageHashes = { fast: hash( pages.fast ), gsa: hash( pages.gsa ) };
 for ( const [ name, source ] of fast ) files.set( `/fast/${ name }`, source );
 for ( const [ name, source ] of gsa ) files.set( `/${ name }`, source );
 files.set( '/fast/fast-checkpoint-adapter.html', pages.fast ); files.set( '/gsa-single-budget-bridge.html', pages.gsa );
 for ( const name of Object.keys( bundle.files ) ) { const bytes = await readFile( resolve( generated, name ) ); if ( hash( bytes ) !== bundle.files[ name ] ) throw new Error( 'GSA generated module changed.' ); files.set( `/generated/${ name }`, bytes ); }
 supportHashes = {};
 for ( const name of [ 'budget-transport-pilot.mjs', 'budget-transport-pilot-page.mjs', 'budget-transport-pilot-witness.mjs', 'fast-single-budget-browser.mjs', 'fast-single-budget-run.mjs', 'fast-single-budget-transport.mjs', 'gsa-single-budget-bridge.mjs', 'fast-preflight-hsn-1.json', 'gsa-single-budget-preflight.json' ] ) supportHashes[ name ] = hash( await readFile( resolve( here, name ) ) );
 server = createServer( ( req, res ) => {
  const path = new URL( req.url, 'http://localhost' ).pathname;
  if ( path === '/favicon.ico' ) { res.writeHead( 204 ).end(); return; }
  if ( ! files.has( path ) ) { res.writeHead( 404 ).end(); return; }
  res.setHeader( 'Content-Type', path.endsWith( '.html' ) ? 'text/html' : 'text/javascript' ); res.end( files.get( path ) );
 } );
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 480000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
 browserVersion = await browser.version();
 for ( const method of [ 'fast', 'gsa' ] ) for ( const inject of [ false, true ] ) {
  const page = await browser.newPage(), errors = [];
  page.on( 'pageerror', error => errors.push( error.message ) );
  page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
  try {
   const query = new URLSearchParams( { size: '128', depth: '32', batch: '1', initializer: 'hsn', seed: '1' } );
   const path = method === 'fast' ? `/fast/fast-checkpoint-adapter.html?${ query }` : '/gsa-single-budget-bridge.html';
   await page.goto( `http://127.0.0.1:${ server.address().port }${ path }` ); await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
   await page.evaluate( installPilotWitness, inject );
   let data, error;
   try { data = method === 'fast' ? await page.evaluate( captureFastSingleBudgetTransport, 10 ) : await page.evaluate( () => window.runGsaSingleBudget( 10, 1 ) ); }
   catch ( caught ) { error = String( caught.stack || caught ); }
   const witness = await page.evaluate( () => window.__pilotTrace );
   if ( errors.length || witness.adapters !== 1 || witness.devices !== 1 || witness.destroyed !== 1 || witness.injected !== inject ) throw new Error( `Invalid ${ method } witness: ${ JSON.stringify( { errors, witness } ) }` );
   if ( inject ) {
    if ( ! error || data ) throw new Error( `${ method } accepted an injected queue failure.` );
    results.push( { method, injectedFailureRejected: true, witness, error } ); continue;
   }
   if ( error ) throw new Error( error );
   const accepted = method === 'fast' ? checkResult( data, 10, 1 ) : verifyTransport( data, 10 );
   if ( ! accepted.bytes || hash( accepted.bytes ) !== ( method === 'fast' ? EXPECTED_FAST : EXPECTED_GSA ) ) throw new Error( `${ method } differs from recorded fixed-work output.` );
   const metadata = method === 'fast' ? accepted.metadata : accepted.result;
   if ( metadata.result.step !== 2 || data.adapter.vendor !== witness.info.vendor || data.adapter.architecture !== witness.info.architecture ) throw new Error( `${ method } adapter or fixed-work mismatch.` );
   results.push( { method, syntheticClock: true, step: 2, sha256: hash( accepted.bytes ), witness } );
  } finally { await page.close(); }
 }
} catch ( error ) { failure = String( error.stack || error ); }
finally {
 if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } );
 if ( server?.listening ) await new Promise( done => server.close( done ) );
}
try { await reportFile.writeFile( JSON.stringify( { status: failure ? 'failed' : 'complete', scope: 'Fixed two-step synthetic-clock correctness pilot; no elapsed time, quality or Phase 2 result', browserVersion, pageHashes, fastPins: PINNED_SOURCES, gsaPins: GSA_PINS, bundle, supportHashes, results, failure }, null, 2 ) + '\n' ); } finally { await reportFile.close(); }
if ( failure ) throw new Error( failure );
