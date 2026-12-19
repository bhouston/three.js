/* global window */
import fs from 'node:fs';
import { Buffer } from 'node:buffer';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';
import console from 'node:console';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';
import { verifyBundle } from './gsa-single-budget-bridge.mjs';
const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const sha = data => crypto.createHash( 'sha256' ).update( data ).digest( 'hex' );
export function verifyResult( row, seed ) {
 if ( row.seed !== seed || row.iterations !== 2 || row.bytes !== 128 * 128 * 32 * 4 || row.differingBytes !== 0 || row.originalSha256 !== row.candidateSha256 || ! /^[0-9a-f]{64}$/.test( row.originalSha256 ) || row.acceptanceClockIsSynthetic !== true || row.originalDeviceDestroyed !== true || row.candidateDeviceDestroyed !== true || row.verificationFailureRejectedAndDeviceDestroyed !== true ) throw new Error( 'Invalid GSA preflight result.' );
 if ( row.adapter?.isFallbackAdapter !== false || ! /nvidia|amd|intel|apple/i.test( row.adapter?.vendor || '' ) || /swiftshader|llvmpipe|lavapipe/i.test( JSON.stringify( row.adapter ) ) ) throw new Error( 'Physical adapter required.' );
 if ( ! Array.isArray( row.checkpoints ) || row.checkpoints.map( c => c.step ).join( ',' ) !== '0,1,2' ) throw new Error( 'Unexpected checkpoints.' );
 if ( typeof row.volumeBase64 !== 'string' ) throw new Error( 'Volume transport missing.' );
 const data = Buffer.from( row.volumeBase64, 'base64' );
 if ( data.length !== row.bytes || sha( data ) !== row.candidateSha256 ) throw new Error( 'Transported volume differs.' );
 const metadata = { ...row }; delete metadata.volumeBase64;
 return { ...metadata, transportedVolumeSha256: sha( data ) };
}
export async function runPreflight( generated, chrome, output ) {
 const bundle = verifyBundle( generated );
 if ( fs.existsSync( output ) ) throw new Error( 'Output already exists.' );
 const names = [ 'gsa-single-budget-preflight.html', 'gsa-single-budget-open.mjs', 'gsa-checkpoint-adapter.mjs', 'single-budget-control.mjs' ];
 const files = new Map( [ ...names.map( n => [ `/${n}`, path.join( HERE, n ) ] ), ...Object.keys( bundle.files ).map( n => [ `/generated/${n}`, path.join( generated, n ) ] ) ] );
 const hashes = () => Object.fromEntries( [ ...files ].map( ( [ route, file ] ) => [ route, sha( fs.readFileSync( file ) ) ] ) );
 const before = hashes();
 const server = http.createServer( ( req, res ) => { const file = files.get( new URL( req.url, 'http://localhost' ).pathname ); if ( ! file ) { res.writeHead( 404 ).end(); return; } res.setHeader( 'Content-Type', file.endsWith( '.html' ) ? 'text/html' : 'text/javascript' ); fs.createReadStream( file ).on( 'error', () => res.destroy() ).pipe( res ); } );
 server.listen( 0, '127.0.0.1' ); await new Promise( resolve => server.once( 'listening', resolve ) );
 let browser;
 try {
  const { default: puppeteer } = await import( 'puppeteer' );
  browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 0, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
  const page = await browser.newPage(), errors = [];
  page.on( 'pageerror', error => errors.push( error.message ) );
  await page.goto( `http://127.0.0.1:${server.address().port}/gsa-single-budget-preflight.html` ); await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
  const results = [];
  for ( const seed of [ 1, 2 ] ) results.push( verifyResult( await page.evaluate( s => window.runGsaPreflight( s ), seed ), seed ) );
  if ( errors.length ) throw new Error( `Page errors: ${errors.join( '; ' )}` );
  if ( JSON.stringify( hashes() ) !== JSON.stringify( before ) || JSON.stringify( verifyBundle( generated ) ) !== JSON.stringify( bundle ) ) throw new Error( 'GSA inputs changed during preflight.' );
  const report = { scope: 'Fixed two-iteration GSA lifecycle, device teardown, error path and full-volume transport equivalence. Synthetic controller clock; no timing, quality or Phase 2 claim.',
   bundle, inputSha256: before, chromeSha256: sha( fs.readFileSync( chrome ) ), browserVersion: await browser.version(), results };
  fs.writeFileSync( output, JSON.stringify( report, null, 2 ) + '\n', { flag: 'wx' } );
  return report;
 } finally { if ( browser ) await browser.close(); await new Promise( resolve => server.close( resolve ) ); }
}
if ( process.argv[ 1 ] && import.meta.url === pathToFileURL( path.resolve( process.argv[ 1 ] ) ).href ) {
 if ( process.argv.length !== 5 ) throw new Error( 'Usage: node gsa-single-budget-preflight.mjs GENERATED CHROME NEW_OUTPUT' );
 try { console.log( JSON.stringify( await runPreflight( ...process.argv.slice( 2 ) ), null, 2 ) ); }
 catch ( error ) { console.error( JSON.stringify( { status: 'failed', message: String( error?.message || error ) } ) ); process.exitCode = 1; }
}
