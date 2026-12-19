/* global window */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';
import console from 'node:console';
import http from 'node:http';
import { createRequire } from 'node:module';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';
import { createPhaseMask } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';
import { PHASE_DELTA_WGSL } from './phase3-phase-delta-wgsl.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const sha = bytes => crypto.createHash( 'sha256' ).update( bytes ).digest( 'hex' );
const TOLERANCE = 2e-6;
export function verifyPhaseDeltaResults( output ) {
 const adapter = output?.adapter;
 if ( adapter?.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( adapter?.vendor || '' ) || /swiftshader|llvmpipe|lavapipe/i.test( JSON.stringify( adapter ) ) ) throw new Error( 'Physical adapter metadata required.' );
 if ( ! Array.isArray( output.rows ) || output.rows.length !== 16 || ! Array.isArray( output.invalid ) || output.invalid.length !== 3 ) throw new Error( 'Preflight case coverage differs.' );
 const seen = new Set(), verified = [];
 for ( const row of output.rows ) {
  if ( ! [ 64, 128 ].includes( row.size ) || ! [ 1, 2 ].includes( row.seed ) ) throw new Error( 'Invalid development case.' );
  const side = row.size / 8, expected = { disjoint: side / 2, adjacent: 1, 'wrap-edge': side - 1, 'wrap-corner': side * side - 1 };
  if ( ! Object.hasOwn( expected, row.label ) || row.a !== 0 || row.b !== expected[ row.label ] ) throw new Error( 'Invalid tile pair.' );
  const key = `${row.size}/${row.seed}/${row.label}`; if ( seen.has( key ) ) throw new Error( 'Duplicate case.' ); seen.add( key );
  const reference = localPhaseSwapDelta( createPhaseMask( row.size, row.seed ), row.a, row.b );
  if ( row.status !== 0 || row.affected !== reference.affectedPixels || ! Number.isFinite( row.delta ) || Math.abs( row.delta - reference.delta ) > TOLERANCE ) throw new Error( `GPU delta mismatch: ${key}` );
  verified.push( { ...row, cpuDelta: reference.delta, absoluteDifference: Math.abs( row.delta - reference.delta ) } );
 }
 const invalid = new Map( output.invalid.map( row => [ row.mode, row ] ) );
 if ( invalid.size !== 3 || ! [ 'self', 'short-ranks', 'bad-tile' ].every( name => invalid.has( name ) && invalid.get( name ).status === 1 && invalid.get( name ).affected === 0 && invalid.get( name ).delta === 0 ) ) throw new Error( 'Invalid-input cases did not fail closed.' );
 return { adapter, tolerance: TOLERANCE, rows: verified, invalid: output.invalid };
}
export async function runPreflight( chrome, puppeteerPath, output ) {
 if ( fs.existsSync( output ) ) throw new Error( 'Output already exists.' );
 const names = [ 'phase3-phase-delta-preflight.html', 'phase3-phase-delta-preflight-page.mjs', 'phase3-phase-delta-wgsl.mjs', 'phase3-phase-energy.mjs', 'phase3-phase-reference.mjs', 'hsn.js', 'steps.js' ];
 const files = new Map( names.map( name => [ `/${name}`, path.join( HERE, name ) ] ) );
 const hashes = () => Object.fromEntries( [ ...files ].map( ( [ route, file ] ) => [ route, sha( fs.readFileSync( file ) ) ] ) );
 const before = hashes(), shaderSha256 = sha( PHASE_DELTA_WGSL );
 const server = http.createServer( ( req, res ) => { const file = files.get( new URL( req.url, 'http://localhost' ).pathname ); if ( ! file ) { res.writeHead( 404 ).end(); return; } res.setHeader( 'Content-Type', file.endsWith( '.html' ) ? 'text/html' : 'text/javascript' ); fs.createReadStream( file ).on( 'error', () => res.destroy() ).pipe( res ); } );
 await new Promise( ( resolve, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', resolve ); } );
 let browser;
 try {
  const puppeteer = createRequire( import.meta.url )( path.resolve( puppeteerPath ) );
  browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 300000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
  const page = await browser.newPage(), errors = []; page.on( 'pageerror', error => errors.push( error.message ) );
  await page.goto( `http://127.0.0.1:${server.address().port}/phase3-phase-delta-preflight.html` ); await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
  const result = await page.evaluate( () => window.runPhaseDeltaGpuPreflight() );
  if ( errors.length ) throw new Error( `Browser errors: ${errors.join( '; ' )}` );
  const verified = verifyPhaseDeltaResults( result );
  if ( JSON.stringify( hashes() ) !== JSON.stringify( before ) ) throw new Error( 'Preflight sources changed during execution.' );
  const browserVersion = await browser.version(); await browser.close(); browser = null;
  const report = { scope: 'Physical GPU serial phase-delta correctness only; no optimization, performance or quality result.', shaderSha256, sourceSha256: before, runnerSha256: sha( fs.readFileSync( fileURLToPath( import.meta.url ) ) ), chromeSha256: sha( fs.readFileSync( chrome ) ), browserVersion, ...verified };
  fs.writeFileSync( output, JSON.stringify( report, null, 2 ) + '\n', { flag: 'wx' } );
  return report;
 } finally { try { if ( browser ) await browser.close(); } finally { if ( server.listening ) await new Promise( resolve => server.close( resolve ) ); } }
}
if ( process.argv[ 1 ] && import.meta.url === pathToFileURL( path.resolve( process.argv[ 1 ] ) ).href ) {
 if ( process.argv.length !== 5 ) throw new Error( 'Usage: node phase3-phase-delta-preflight.mjs CHROME PUPPETEER NEW_OUTPUT_JSON' );
 try { console.log( JSON.stringify( await runPreflight( ...process.argv.slice( 2 ) ), null, 2 ) ); }
 catch ( error ) { console.error( JSON.stringify( { status: 'failed', message: String( error?.stack || error ) } ) ); process.exitCode = 1; }
}
