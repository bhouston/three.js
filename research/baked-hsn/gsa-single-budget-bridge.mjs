/* global window */
import fs from 'node:fs';
import { Buffer } from 'node:buffer';
import { performance } from 'node:perf_hooks';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import process from 'node:process';
import console from 'node:console';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const EXECUTION_ENABLED = false; // Protocol and hardware validation must precede changing this.
const PINNED = { 'generator.ts': '575773261d1634f8dd61eac3b7bacb5d6d121fd7d54f3243aaf21e41584e5e27', 'index.ts': '689f56ca187c8c4bb9595fa81bc3c6385a1b25867feea3cfcef74e911af46256', 'kernel.ts': 'dc5507c58a93640b49578e1a2db6139011b3769b644cd988d1434a08e2897f8c', 'shader.ts': 'c5084aabf231c77e854294a5e61568f0aec5a3b5ddfd7492c5a5bc4564ff5078' };
const sha = bytes => crypto.createHash( 'sha256' ).update( bytes ).digest( 'hex' );
export function verifyBundle( dir ) {
 const manifestPath = path.join( dir, 'transpile-manifest.json' ), raw = fs.readFileSync( manifestPath );
 const manifest = JSON.parse( raw.toString( 'utf8' ) );
 if ( manifest.originalCommit !== '37cfff66b5ed62111ee1518ca8871534a5fa696b' || Object.entries( PINNED ).some( ( [ name, hash ] ) => manifest.sourceNormalizedSha256?.[ name ] !== hash ) ) throw new Error( 'Unpinned GSA source manifest.' );
 const names = [ 'generator.js', 'index.js', 'kernel.js', 'shader.js' ];
 for ( const name of names ) if ( sha( fs.readFileSync( path.join( dir, name ) ) ) !== manifest.outputSha256?.[ name ] ) throw new Error( `GSA output hash mismatch: ${name}` );
 return { manifestSha256: sha( raw ), files: Object.fromEntries( names.map( name => [ name, sha( fs.readFileSync( path.join( dir, name ) ) ) ] ) ), compilerVersion: manifest.compilerVersion, compilerSha256: manifest.compilerSha256 };
}
export function checkArguments( budget, seed ) {
 if ( ! [ 10, 30, 100, 1000 ].includes( budget ) || ! [ 1, 2, 3, 4 ].includes( seed ) ) throw new RangeError( 'Unsupported development budget or seed.' );
}
export function verifyTransport( data, expectedBudget ) {
 if ( ! [ 10, 30, 100, 1000 ].includes( expectedBudget ) || data?.budgetMs !== expectedBudget || data.thresholdMs !== expectedBudget * 0.8 || data.encoding !== 'float32-le' || typeof data.late !== 'boolean' || ! Number.isFinite( data.acceptedMs ) || data.acceptedMs < 0 || data.late !== ( data.acceptedMs > expectedBudget ) ) throw new Error( 'Invalid budget acceptance metadata.' );
 if ( data.adapter?.isFallbackAdapter !== false || ! /nvidia|amd|intel|apple/i.test( data.adapter?.vendor || '' ) || /swiftshader|llvmpipe|lavapipe/i.test( JSON.stringify( data.adapter ) ) ) throw new Error( 'Invalid physical adapter metadata.' );
 if ( ! Array.isArray( data.checkpoints ) || ! data.checkpoints.length ) throw new Error( 'Missing checkpoints.' );
 for ( let i = 0; i < data.checkpoints.length; i ++ ) {
  const row = data.checkpoints[ i ], previous = data.checkpoints[ i - 1 ];
  if ( row.step !== i || ! Number.isFinite( row.completedMs ) || row.completedMs < 0 || ( previous && ( row.completedMs < previous.completedMs || previous.completedMs >= data.thresholdMs ) ) ) throw new Error( 'Invalid checkpoint sequence.' );
 }
 const last = data.checkpoints[ data.checkpoints.length - 1 ];
 if ( last.completedMs < data.thresholdMs || data.acceptedMs < last.completedMs ) throw new Error( 'Invalid checkpoint timing.' );
 if ( data.late ) { if ( data.result !== null ) throw new Error( 'Late result must be null.' ); return { bytes: null, result: data }; }
 const candidate = data.result;
 if ( ! candidate || candidate.step !== last.step || candidate.completedMs !== last.completedMs || typeof candidate.float32BytesBase64 !== 'string' ) throw new Error( 'Invalid accepted result metadata.' );
 const raw = candidate.float32BytesBase64;
 if ( ! /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test( raw ) ) throw new Error( 'Noncanonical base64.' );
 const bytes = Buffer.from( raw, 'base64' );
 if ( bytes.length !== 128 * 128 * 32 * 4 || bytes.toString( 'base64' ) !== raw ) throw new Error( 'Invalid volume encoding or length.' );
 for ( let offset = 0; offset < bytes.length; offset += 4 ) { const value = bytes.readFloatLE( offset ); if ( ! Number.isFinite( value ) || value < 0 || value >= 1 ) throw new Error( 'Invalid transported float32 value.' ); }
 const result = { ...data, result: { ...candidate, sha256: sha( bytes ) } }; delete result.result.float32BytesBase64;
 return { bytes, result };
}
export async function runBridge( { generated, chrome, output, budget, seed } ) {
 if ( ! EXECUTION_ENABLED ) throw new Error( 'GSA budget execution is disabled pending protocol review and hardware validation.' );
 checkArguments( budget, seed );
 const bundle = verifyBundle( generated );
 if ( fs.existsSync( output ) ) throw new Error( 'Output already exists.' );
 const staticFiles = [ 'gsa-single-budget-bridge.html', 'single-budget-control.mjs', 'gsa-single-budget-open.mjs', 'gsa-checkpoint-adapter.mjs' ];
 const files = new Map( [ ...staticFiles.map( n => [ `/${n}`, path.join( HERE, n ) ] ), ...Object.keys( bundle.files ).map( n => [ `/generated/${n}`, path.join( generated, n ) ] ) ] );
 const hashes = () => Object.fromEntries( [ ...files ].map( ( [ route, file ] ) => [ route, sha( fs.readFileSync( file ) ) ] ) );
 const before = hashes(), started = performance.now();
 const server = http.createServer( ( req, res ) => { const file = files.get( new URL( req.url, 'http://localhost' ).pathname ); if ( ! file ) { res.writeHead( 404 ).end(); return; } res.setHeader( 'Content-Type', file.endsWith( '.html' ) ? 'text/html' : 'text/javascript' ); fs.createReadStream( file ).on( 'error', () => res.destroy() ).pipe( res ); } );
 server.listen( 0, '127.0.0.1' ); await new Promise( resolve => server.once( 'listening', resolve ) );
 let browser;
 try {
  const { default: puppeteer } = await import( 'puppeteer' );
  browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 0, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
  const page = await browser.newPage(), errors = [];
  page.on( 'pageerror', error => errors.push( error.message ) );
  await page.goto( `http://127.0.0.1:${server.address().port}/gsa-single-budget-bridge.html` ); await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
  const result = await page.evaluate( ( b, s ) => window.runGsaSingleBudget( b, s ), budget, seed );
  if ( errors.length ) throw new Error( `Page errors: ${errors.join( '; ' )}` );
  if ( JSON.stringify( hashes() ) !== JSON.stringify( before ) || JSON.stringify( verifyBundle( generated ) ) !== JSON.stringify( bundle ) ) throw new Error( 'GSA inputs changed during run.' );
  const verified = verifyTransport( result, budget );
  const browserVersion = await browser.version();
  await browser.close(); browser = null;
  await new Promise( ( resolve, reject ) => server.close( error => error ? reject( error ) : resolve() ) );
  const report = { scope: 'Prepared GSA single-budget bridge; no Phase 2 parity claim.', seed, budget, bundle, sourceSha256: before, chromeSha256: sha( fs.readFileSync( chrome ) ), browserVersion, wallMsBeforePersistence: performance.now() - started, result: verified.result, valuesBase64: verified.bytes?.toString( 'base64' ) ?? null };
  fs.writeFileSync( output, JSON.stringify( report ) + '\n', { flag: 'wx' } );
  return { status: verified.result.late ? 'late' : 'accepted', output };
 } finally { try { if ( browser ) await browser.close(); } finally { if ( server.listening ) await new Promise( ( resolve, reject ) => server.close( error => error ? reject( error ) : resolve() ) ); } }
}
if ( process.argv[ 1 ] && import.meta.url === pathToFileURL( path.resolve( process.argv[ 1 ] ) ).href ) {
 if ( process.argv.length !== 7 ) throw new Error( 'Usage: node gsa-single-budget-bridge.mjs GENERATED CHROME NEW_OUTPUT BUDGET_MS SEED' );
 try { console.log( JSON.stringify( await runBridge( { generated: process.argv[ 2 ], chrome: process.argv[ 3 ], output: process.argv[ 4 ], budget: Number( process.argv[ 5 ] ), seed: Number( process.argv[ 6 ] ) } ) ) ); }
 catch ( error ) { console.error( JSON.stringify( { status: 'failed', message: String( error?.message || error ) } ) ); process.exitCode = 1; }
}
