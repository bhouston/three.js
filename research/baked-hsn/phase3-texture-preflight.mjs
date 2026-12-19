/* global window */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';
import console from 'node:console';
import http from 'node:http';
import { Buffer } from 'node:buffer';
import { createRequire } from 'node:module';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';
import { TEXTURE_WRITE_WGSL, TEXTURE_READ_WGSL, verifyTextureWords } from './phase3-texture-io.mjs';
const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const sha = bytes => crypto.createHash( 'sha256' ).update( bytes ).digest( 'hex' );
const PINNED = { 'phase3-phase-reference.mjs': 'b712b9a7a2a3034eedbf4dc2ccc1ea4b0b1f1f105bf76fda8245318d3b71d646', 'hsn.js': 'c66152c28f2f8b60eaf44bed2b25182f7529cca7992d95d95eeacb85f41530c1', 'steps.js': '5b74d969f427f975bc59e3be4adf30b19689abd2a4babb8fd5610160f4ed9d29' };
export function verifyTexturePreflight( result ) {
 const adapter = result?.adapter;
 if ( adapter?.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( adapter?.vendor || '' ) || /swiftshader|llvmpipe|lavapipe/i.test( JSON.stringify( adapter ) ) ) throw new Error( 'Physical adapter metadata required.' );
 if ( ! Array.isArray( result.rows ) || result.rows.length !== 8 ) throw new Error( 'Texture case coverage differs.' );
 const seen = new Set(), rows = [];
 for ( const row of result.rows ) {
  if ( ! [ 64, 128 ].includes( row.size ) || ! [ 1, 2 ].includes( row.seed ) || ! [ 0, 4000000000 ].includes( row.frame ) ) throw new Error( 'Invalid development case.' );
  const key = `${row.size}/${row.seed}/${row.frame}`; if ( seen.has( key ) ) throw new Error( 'Duplicate texture case.' ); seen.add( key );
  if ( typeof row.rgbaBytesBase64 !== 'string' ) throw new Error( 'Missing texture bytes.' );
  const bytes = Buffer.from( row.rgbaBytesBase64, 'base64' );
  if ( bytes.toString( 'base64' ) !== row.rgbaBytesBase64 ) throw new Error( 'Noncanonical texture base64.' );
  const pixels = verifyTextureWords( row.size, row.seed, row.frame, bytes );
  rows.push( { size: row.size, seed: row.seed, frame: row.frame, pixels, rgbaSha256: sha( bytes ) } );
 }
 return { adapter, rows };
}
export async function runPreflight( chrome, puppeteerPath, output ) {
 if ( fs.existsSync( output ) ) throw new Error( 'Output already exists.' );
 const names = [ 'phase3-texture-preflight.html', 'phase3-texture-preflight-page.mjs', 'phase3-texture-errors.mjs', 'phase3-texture-io.mjs', 'phase3-phase-reference.mjs', 'hsn.js', 'steps.js' ];
 const files = new Map( names.map( name => [ `/${name}`, path.join( HERE, name ) ] ) );
 const hashes = () => Object.fromEntries( [ ...files ].map( ( [ route, file ] ) => [ route, sha( fs.readFileSync( file ) ) ] ) );
 for ( const [ name, expected ] of Object.entries( PINNED ) ) if ( sha( fs.readFileSync( path.join( HERE, name ), 'utf8' ).replace( /\r\n/g, '\n' ) ) !== expected ) throw new Error( `Pinned reference differs: ${name}` );
 const before = hashes();
 const server = http.createServer( ( req, res ) => { const file = files.get( new URL( req.url, 'http://localhost' ).pathname ); if ( ! file ) { res.writeHead( 404 ).end(); return; } res.setHeader( 'Content-Type', file.endsWith( '.html' ) ? 'text/html' : 'text/javascript' ); fs.createReadStream( file ).on( 'error', () => res.destroy() ).pipe( res ); } );
 await new Promise( ( resolve, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', resolve ); } );
 let browser;
 try {
  const puppeteer = createRequire( import.meta.url )( path.resolve( puppeteerPath ) );
  browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 300000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
  const page = await browser.newPage(), errors = []; page.on( 'pageerror', error => errors.push( error.message ) );
  await page.goto( `http://127.0.0.1:${server.address().port}/phase3-texture-preflight.html` ); await page.waitForFunction( 'window.__ready === true', { timeout: 120000 } );
  const response = await page.evaluate( () => window.runTextureIoPreflight() );
  if ( ! response || response.ok !== true ) throw new Error( `Browser texture preflight failed: ${JSON.stringify( response?.error ?? response )}` );
  const result = response.value;
  if ( errors.length ) throw new Error( `Browser errors: ${errors.join( '; ' )}` );
  const verified = verifyTexturePreflight( result );
  if ( JSON.stringify( hashes() ) !== JSON.stringify( before ) ) throw new Error( 'Preflight sources changed during execution.' );
  const browserVersion = await browser.version(); await browser.close(); browser = null;
  const report = { scope: 'Physical GPU integer texture write/load correctness only; no optimization, performance or quality result.',
   sourceSha256: before, normalizedReferencePins: PINNED, writeShaderSha256: sha( TEXTURE_WRITE_WGSL ), readShaderSha256: sha( TEXTURE_READ_WGSL ), runnerSha256: sha( fs.readFileSync( fileURLToPath( import.meta.url ) ) ), chromeSha256: sha( fs.readFileSync( chrome ) ), browserVersion, ...verified };
  fs.writeFileSync( output, JSON.stringify( report, null, 2 ) + '\n', { flag: 'wx' } );
  return report;
 } finally { try { if ( browser ) await browser.close(); } finally { if ( server.listening ) await new Promise( resolve => server.close( resolve ) ); } }
}
if ( process.argv[ 1 ] && import.meta.url === pathToFileURL( path.resolve( process.argv[ 1 ] ) ).href ) {
 if ( process.argv.length !== 5 ) throw new Error( 'Usage: node phase3-texture-preflight.mjs CHROME PUPPETEER NEW_OUTPUT_JSON' );
 try { console.log( JSON.stringify( await runPreflight( ...process.argv.slice( 2 ) ), null, 2 ) ); }
 catch ( error ) { console.error( JSON.stringify( { status: 'failed', message: String( error?.stack || error ) } ) ); process.exitCode = 1; }
}
