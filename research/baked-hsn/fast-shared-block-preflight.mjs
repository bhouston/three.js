/* global window */
import process from 'node:process';
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { createHash } from 'node:crypto';
import { BUDGET_SOURCE_PINS, verifyBudgetSources } from './fast-shared-budget-pins.mjs';
import { reviewedReference } from './fast-shared-reviewed-references.mjs';
import { proposedSharedDeviceSchedule } from './fast-shared-device-proposal.mjs';
import { makeSharedFastFactorySource } from './fast-shared-factory-source.mjs';
import { createSharedReceiver } from './fast-shared-block-receiver.mjs';
import { createSharedBlockSink } from './fast-shared-budget-sink.mjs';
import { TRANSPORT_PINS, verifyTransportSources } from './fast-shared-block-pins.mjs';
const [ chrome, puppeteerPath, blockText, stepsText, output, conditions, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! /^(?:[0-9]|[1-3][0-9]|4[0-7])$/.test( blockText || '' ) || ! [ '0', '2', '100' ].includes( stepsText ) || ! output || ! conditions?.trim() || extra.length ) throw new Error( 'Usage: node fast-shared-block-preflight.mjs CHROME PUPPETEER BLOCK 0|2|100 NEW_DIRECTORY CONDITIONS' );
const block = proposedSharedDeviceSchedule()[ Number( blockText ) ], steps = Number( stepsText ), here = dirname( fileURLToPath( import.meta.url ) );
if ( ! [ 0, block.root < 3 ? 100 : 2 ].includes( steps ) ) throw new Error( 'Steps not supported by reviewed reference.' );
let server, browser, sink, failure, result; const sha = b => createHash( 'sha256' ).update( b ).digest( 'hex' );
try {
 await verifyBudgetSources( here ); await verifyTransportSources( here );
 const references = new Map();
 for ( const initializer of block.arms ) {
  const name = `fast-preflight-monitor-${ initializer }-${ block.root }-i${ block.root < 3 ? 100 : 2 }.json`, reviewed = reviewedReference( await readFile( join( here, name ), 'utf8' ) );
  if ( reviewed.name !== name || reviewed.reference.initializer !== initializer || reviewed.reference.seed !== block.root ) throw new Error( 'Reference identity mismatch.' );
  const expected = reviewed.reference.outputs.find( row => row.mode === ( steps ? 'direct' : 'initial' ) ); if ( ! expected ) throw new Error( 'Missing original reference.' );
  references.set( initializer, { expected, digest: reviewed.digest, name } );
 }
 sink = await createSharedBlockSink( { directory: output, sourceDirectory: here, recordType: 'fixed-work-synthetic-clock', conditions: `FIXED-WORK SYNTHETIC-CLOCK ONLY: ${ conditions }` } );
 const files = new Map();
 for ( const name of Object.keys( BUDGET_SOURCE_PINS ) ) files.set( name, ( await readFile( join( here, name ), 'utf8' ) ).replace( /\r\n/g, '\n' ) );
 for ( const name of [ 'fast-shared-block-wire.mjs', 'fast-shared-block-preflight-browser.mjs' ] ) files.set( name, ( await readFile( join( here, name ), 'utf8' ) ).replace( /\r\n/g, '\n' ) );
 const generated = makeSharedFastFactorySource( files.get( 'fast-checkpoint-adapter.html' ) ); files.set( 'fast-shared-generated.mjs', generated );
 const html = '<!doctype html><pre id="log"></pre><script type="module">import { runFixedBlockPreflight } from "./fast-shared-block-preflight-browser.mjs";window.runCase=runFixedBlockPreflight;window.__ready=true;</script>'; files.set( 'index.html', html );
 server = createServer( ( req, res ) => { const name = new URL( req.url, 'http://localhost' ).pathname.slice( 1 ); if ( name === 'favicon.ico' ) { res.writeHead( 204 ).end(); return; } if ( ! files.has( name ) || name === 'fast-single-budget-instrument.mjs' ) { res.writeHead( 404 ).end(); return; } res.setHeader( 'Content-Type', name.endsWith( '.html' ) ? 'text/html' : 'text/javascript' ); res.end( files.get( name ) ); } );
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) ); browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 480000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
 const page = await browser.newPage(), errors = []; let adapter, terminal;
 page.on( 'pageerror', error => errors.push( error.message ) ); page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
 const receiver = createSharedReceiver( { blockId: block.block, persist: async event => {
  if ( event.type === 'block-start' ) adapter = event.adapter;
  if ( event.type === 'arm-result' ) {
   const item = event.outcome, ref = references.get( item.initializer )?.expected, state = item.result.fixedWorkState, values = item.result.result?.values;
   if ( ! ref || ! values || ! adapter || adapter.vendor !== ref.adapter.vendor || adapter.architecture !== ref.adapter.architecture || sha( Buffer.from( values.buffer, values.byteOffset, values.byteLength ) ) !== ref.sha256 || JSON.stringify( state ) !== JSON.stringify( ref.optimizerState ) ) throw new Error( 'Fixed-work original comparison failed.' );
  }
  await sink( event ); if ( event.type === 'block-end' ) terminal = event.summary;
 } } );
 await page.exposeFunction( '__saveSharedEvent', receiver );
 await page.goto( `http://127.0.0.1:${ server.address().port }/index.html` ); await page.waitForFunction( 'window.__ready === true', { timeout: 30000 } );
 const status = await page.evaluate( async args => { const r = await window.runCase( args[ 0 ], args[ 1 ], event => window.__saveSharedEvent( event ) ); return { complete: r.complete, failure: r.failure }; }, [ block.block, steps ] );
 if ( errors.length || ! terminal || ! terminal.complete || ! status.complete ) throw new Error( `Fixed block failed: ${ status.failure || errors.join( '; ' ) || 'missing terminal event' }` );
 result = { block, steps, scope: 'fixed-work synthetic-clock correctness only; not budget or quality', adapter, referenceDigests: Object.fromEntries( [ ...references ].map( ( [ k, v ] ) => [ k, v.digest ] ) ), generatedSha256: sha( generated ), pageSha256: sha( html ), transportPins: TRANSPORT_PINS, browser: await browser.version() };
} catch ( error ) { failure = String( error.stack || error ); }
finally { if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } ); if ( server?.listening ) await new Promise( done => server.close( done ) ); }
if ( sink ) await writeFile( join( output, 'preflight-report.json' ), JSON.stringify( { status: failure ? 'failed' : 'complete', result, failure }, null, 2 ) + '\n', { flag: 'wx' } );
if ( failure ) throw new Error( failure );
