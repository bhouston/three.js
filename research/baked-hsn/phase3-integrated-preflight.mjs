/* global window */
import process from 'node:process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { Buffer } from 'node:buffer';
import { CASE } from './phase3-full-preflight-checks.mjs';
import { verifyIntegrated } from './phase3-integrated-checks.mjs';
import { SOURCE_PINS } from './phase3-full-preflight-pins.mjs';

const [ chrome, puppeteerPath, reportPath, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! reportPath || extra.length ) throw new Error( 'Usage: node phase3-full-preflight.mjs CHROME PUPPETEER NEW_REPORT.json' );
const EXTRA_PINS = {'phase3-integrated-checks.mjs': '03de5a534ce38133cdde7cb013d6c9640367e3929a03bb8e9ef73e2709c145ac', 'phase3-integrated-browser.mjs': '18faa6868bcc57a36e4781fef1b41ebe579d73c4cc5c9becff7ea0eff6f9fb4e', 'phase3-hsn-gpu-shader.mjs': '0836332eaca9b347d4abff94115076dd387006dc2f66cb1f784ba3e2f4772af9', 'phase3-texture-io.mjs': '52427d3e685c02db19a8b7284630e7c05bc2fa678aed3441a571024d7aeea794'};
const HERE = dirname( fileURLToPath( import.meta.url ) ), sha = input => createHash( 'sha256' ).update( input ).digest( 'hex' );
const report = await open( reportPath, 'wx' );
let server, browser, failure, result;
try {
 const files = new Map();
 for ( const [ name, expected ] of Object.entries( { ...SOURCE_PINS, ...EXTRA_PINS } ) ) {
  const text = ( await readFile( resolve( HERE, name ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  if ( sha( text ) !== expected ) throw new Error( `Unreviewed source ${ name }` );
  files.set( `/${ name }`, text );
 }
 const html = '<!doctype html><meta charset="utf-8"><script type="module">import { runIntegratedPreflight } from "./phase3-integrated-browser.mjs"; window.runCase=runIntegratedPreflight; window.__ready=true;</script>';
 files.set( '/', html );
 server = createServer( ( req, res ) => {
  const path = new URL( req.url, 'http://localhost' ).pathname;
  if ( path === '/favicon.ico' ) { res.writeHead( 204 ).end(); return; }
  if ( ! files.has( path ) ) { res.writeHead( 404 ).end(); return; }
  res.setHeader( 'Content-Type', path === '/' ? 'text/html' : 'text/javascript' ); res.end( files.get( path ) );
 } );
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 480000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
 const page = await browser.newPage(), errors = [];
 page.on( 'pageerror', error => errors.push( error.message ) );
 page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
 await page.goto( `http://127.0.0.1:${ server.address().port }/` ); await page.waitForFunction( 'window.__ready === true', { timeout: 30000 } );
 const data = await page.evaluate( args => window.runCase( args ), CASE );
 if ( errors.length ) throw new Error( `Browser errors: ${ errors.join( '; ' ) }` );
 const a = data.adapter, optimizer = data.optimizer;
 if ( optimizer.requestCount !== 1 || optimizer.destroyCount !== 1 || ! a || a.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( a.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ a.vendor, a.architecture, a.device, a.description ].join( ' ' ) ) ) throw new Error( 'Invalid physical adapter or lifecycle.' );
 const decode = text => { if ( typeof text !== 'string' ) throw new Error( 'Missing base64.' ); const bytes = Buffer.from( text, 'base64' ); if ( bytes.toString( 'base64' ) !== text ) throw new Error( 'Noncanonical base64.' ); return bytes; };
 const checks = verifyIntegrated( optimizer, data.rows.map( row => ( { frame: row.frame, rgba: decode( row.rgbaBase64 ), playback: decode( row.playbackBase64 ) } ) ) );
 result = { config: CASE, adapter: a, limits: optimizer.limits, checks, traceSha256: sha( JSON.stringify( optimizer.trace ) ), phaseSha256: sha( JSON.stringify( optimizer.finalPhases ) ), sourcePins: { ...SOURCE_PINS, ...EXTRA_PINS }, pageSha256: sha( html ), runnerSha256: sha( await readFile( fileURLToPath( import.meta.url ) ) ), pinManifestSha256: sha( await readFile( resolve( HERE, 'phase3-full-preflight-pins.mjs' ) ) ), browser: await browser.version() };
} catch ( error ) { failure = String( error.stack || error ); }
finally {
 if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } );
 if ( server?.listening ) await new Promise( done => server.close( done ) );
}
try { await report.writeFile( JSON.stringify( { status: failure ? 'failed' : 'complete', scope: 'CPU-staged optimizer to HSN GPU initializer and rgba32uint shader playback correctness; two devices; no timing or quality assessment', result, failure }, null, 2 ) + '\n' ); } finally { await report.close(); }
if ( failure ) throw new Error( failure );
