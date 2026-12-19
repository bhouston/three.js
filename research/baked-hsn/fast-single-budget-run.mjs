/** Guarded single-run driver: no GPU access before protocol review and preflight. */
import process from 'node:process';
import { performance } from 'node:perf_hooks';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL, URLSearchParams } from 'node:url';
import { instrumentFastSingleBudget } from './fast-single-budget-instrument.mjs';
import { captureFastSingleBudgetTransport } from './fast-single-budget-browser.mjs';
import { SINGLE_BUDGET_APPROVED, PINNED_SOURCES, checkRequest, checkSource, checkResult, hash } from './fast-single-budget-transport.mjs';

const [ chrome, puppeteerPath, initializer, seedText, budgetText, out, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! out || extra.length || ! /^[1-4]$/.test( seedText || '' ) || ! /^(10|30|100|1000)$/.test( budgetText || '' ) ) throw new Error( 'Usage: node fast-single-budget-run.mjs CHROME PUPPETEER INITIALIZER SEED BUDGET OUTPUT_DIRECTORY' );
const seed = Number( seedText ), budget = Number( budgetText );
checkRequest( initializer, seed, budget );
if ( ! SINGLE_BUDGET_APPROVED ) throw new Error( 'Phase 2 protocol is not frozen; driver disabled.' );
const started = performance.now();
const directory = dirname( fileURLToPath( import.meta.url ) );
await mkdir( out );
let server, browser, failure, record;
try {
 const runnerHashes = {};
 for ( const name of [ 'fast-single-budget-run.mjs', 'fast-single-budget-transport.mjs', 'fast-single-budget-browser.mjs' ] ) runnerHashes[ name ] = hash( await readFile( resolve( directory, name ) ) );
 const files = new Map();
 for ( const name of Object.keys( PINNED_SOURCES ) ) files.set( name, checkSource( name, await readFile( resolve( directory, name ), 'utf8' ) ) );
 const pageSource = instrumentFastSingleBudget( files.get( 'fast-checkpoint-adapter.html' ) );
 files.set( 'fast-checkpoint-adapter.html', pageSource );
 server = createServer( ( req, res ) => {
  const path = new URL( req.url, 'http://localhost' ).pathname;
  if ( path === '/favicon.ico' ) { res.writeHead( 204 ).end(); return; }
  const name = path.slice( 1 );
  if ( ! files.has( name ) || name === 'fast-single-budget-instrument.mjs' ) { res.writeHead( 404 ).end(); return; }
  res.setHeader( 'Content-Type', name.endsWith( '.html' ) ? 'text/html' : 'text/javascript' ); res.end( files.get( name ) );
 } );
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 browser = await puppeteer.launch( { executablePath: chrome, headless: true, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
 const page = await browser.newPage(); const errors = [];
 page.on( 'pageerror', error => errors.push( error.message ) );
 page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
 const params = new URLSearchParams( { size: '128', depth: '32', batch: '1', seed: String( seed ), initializer } );
 await page.goto( `http://127.0.0.1:${ server.address().port }/fast-checkpoint-adapter.html?${ params }` );
 await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
 const invoked = performance.now();
 const data = await page.evaluate( captureFastSingleBudgetTransport, budget );
 const transferred = performance.now();
 if ( errors.length ) throw new Error( `Browser errors: ${ errors.join( '; ' ) }` );
 const checked = checkResult( data, budget, seed );
 if ( checked.bytes ) await writeFile( resolve( out, 'volume.f32le' ), checked.bytes, { flag: 'wx' } );
 record = { initializer, seed, budget, browser: await browser.version(), adapter: data.adapter, sources: PINNED_SOURCES, runnerHashes, instrumentedPageSha256: hash( pageSource ), acceptance: checked.metadata, volumeSha256: checked.sha256 ?? null, externalInvocationThroughTransferMs: transferred - invoked };
} catch ( error ) { failure = String( error.stack || error ); }
finally {
 if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } );
 if ( server?.listening ) await new Promise( done => server.close( done ) );
}
await writeFile( resolve( out, 'record.json' ), JSON.stringify( { status: failure ? 'failed' : 'complete', failure, record, externalMsBeforeReport: performance.now() - started }, null, 2 ) + '\n', { flag: 'wx' } );
if ( failure ) throw new Error( failure );
