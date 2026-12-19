/* global window */
import process from 'node:process';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { createPhaseMask, swapTilePhases, materializePhaseMask } from './phase3-phase-reference.mjs';
import { parseCaseFields, phaseSourceMap } from './phase3-hsn-gpu-contract.mjs';

const [ chrome, puppeteerPath, sizeText, seedText, frameText, stepText, swaps, reportPath, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! reportPath || extra.length ) throw new Error( 'Usage: node phase3-hsn-gpu-preflight.mjs CHROME PUPPETEER SIZE SEED FRAME golden|r4-0|r4-1|r4-2|r4-3 none|selected REPORT.json' );
const testCase = parseCaseFields( sizeText, seedText, frameText, stepText, swaps );
const { size, seed, frame, step } = testCase;
const HERE = dirname( fileURLToPath( import.meta.url ) ), sha = value => createHash( 'sha256' ).update( value ).digest( 'hex' );
const pins = {
 'hsn.js': 'c66152c28f2f8b60eaf44bed2b25182f7529cca7992d95d95eeacb85f41530c1',
 'steps.js': '5b74d969f427f975bc59e3be4adf30b19689abd2a4babb8fd5610160f4ed9d29',
 'phase3-phase-reference.mjs': 'b712b9a7a2a3034eedbf4dc2ccc1ea4b0b1f1f105bf76fda8245318d3b71d646',
 'phase3-hsn-gpu-shader.mjs': '0836332eaca9b347d4abff94115076dd387006dc2f66cb1f784ba3e2f4772af9',
 'phase3-hsn-gpu-browser.mjs': '44d096cade1f976e6fb98b0f77f5aa7cb47aef588ae53b6b199144a53925c814',
 'phase3-hsn-gpu-contract.mjs': '6ddbeea4ac4fe6ea76679905e447a07ead67a233684d96df43301f4b79d42cfa'
};
const report = await open( reportPath, 'wx' );
let server, browser, failure, result;
try {
 const files = new Map();
 for ( const [ name, expected ] of Object.entries( pins ) ) {
  const text = ( await readFile( resolve( HERE, name ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  if ( sha( text ) !== expected ) throw new Error( `Unreviewed source ${ name }` );
  if ( name === 'phase3-hsn-gpu-browser.mjs' || name === 'phase3-hsn-gpu-shader.mjs' ) files.set( `/${ name }`, text );
 }
 const html = '<!doctype html><meta charset="utf-8"><script type="module">import { runPhase3HsnGpuCase } from "./phase3-hsn-gpu-browser.mjs"; window.runCase=runPhase3HsnGpuCase; window.__ready=true;</script>';
 files.set( '/', html );
 const mask = createPhaseMask( size, seed );
 if ( swaps === 'selected' ) for ( const [ a, b ] of [ [ 0, mask.phases.length - 1 ], [ 1, mask.phases.length - 2 ], [ 3, 17 ], [ 0, 1 ], [ 7, 15 ] ] ) swapTilePhases( mask, a, b );
 const expected = materializePhaseMask( mask, frame, step );
 server = createServer( ( req, res ) => {
  const path = new URL( req.url, 'http://localhost' ).pathname;
  if ( path === '/favicon.ico' ) { res.writeHead( 204 ).end(); return; }
  if ( ! files.has( path ) ) { res.writeHead( 404 ).end(); return; }
  res.setHeader( 'Content-Type', path === '/' ? 'text/html' : 'text/javascript' ); res.end( files.get( path ) );
 } );
 await new Promise( ( ok, reject ) => { server.once( 'error', reject ); server.listen( 0, '127.0.0.1', ok ); } );
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 120000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync' ] } );
 const page = await browser.newPage(), errors = [];
 page.on( 'pageerror', error => errors.push( error.message ) );
 page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
 await page.goto( `http://127.0.0.1:${ server.address().port }/` ); await page.waitForFunction( 'window.__ready === true', { timeout: 30000 } );
 const data = await page.evaluate( args => window.runCase( args ), { size, seed, frame, step, sourceMap: Array.from( phaseSourceMap( size, swaps ) ) } );
 if ( errors.length ) throw new Error( `Browser errors: ${ errors.join( '; ' ) }` );
 const adapter = data.adapter;
 if ( ! data.destroyed || adapter?.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( adapter.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ adapter.vendor, adapter.architecture, adapter.device, adapter.description ].join( ' ' ) ) ) throw new Error( 'Invalid physical adapter or cleanup.' );
 const bytes = Buffer.from( data.base64, 'base64' );
 if ( bytes.length !== size * size * 4 || bytes.toString( 'base64' ) !== data.base64 ) throw new Error( 'Invalid GPU output transport.' );
 for ( let i = 0; i < expected.length; i ++ ) if ( bytes.readUInt32LE( i * 4 ) !== expected[ i ] ) throw new Error( `CPU/GPU mismatch at pixel ${ i }.` );
 result = { case: testCase, adapter, wordsCompared: expected.length, gpuBytesSha256: sha( bytes ), browser: await browser.version(), sourcePins: pins, pageSha256: sha( html ), runnerSha256: sha( await readFile( fileURLToPath( import.meta.url ) ) ) };
} catch ( error ) { failure = String( error.stack || error ); }
finally {
 if ( browser ) await browser.close().catch( error => { failure ||= String( error ); } );
 if ( server?.listening ) await new Promise( done => server.close( done ) );
}
try { await report.writeFile( JSON.stringify( { status: failure ? 'failed' : 'complete', scope: 'HSN rank/phase shader fixed-work correctness only; no timing or quality', result, failure }, null, 2 ) + '\n' ); } finally { await report.close(); }
if ( failure ) throw new Error( failure );
