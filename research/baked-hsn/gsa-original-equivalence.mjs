/* global navigator */
/** Hardware-only fixed-work correctness harness; never a quality or timing experiment.
 * node gsa-original-equivalence.mjs CHROME PUPPETEER THREE_GSA BACKEND_DIR MANIFEST_JSON
 */
import { createHash } from 'node:crypto';
import process from 'node:process';
import console from 'node:console';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire, stripTypeScriptTypes } from 'node:module';
import { resolve, join } from 'node:path';
import { URL } from 'node:url';
import { BACKEND_FILES, validateManifest, validateComparison, validateVolumeBytes, responseStatus, parseGsaEquivalenceCase } from './gsa-equivalence-contract.mjs';

const [ chrome, puppeteerPath, originalRoot, backendRoot, manifestPath, ...caseArgs ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! originalRoot || ! backendRoot || ! manifestPath ) throw new Error( 'Expected CHROME PUPPETEER THREE_GSA BACKEND_DIR MANIFEST_JSON [128 32 SEED ITERATIONS]' );
const { size, depth, seeds, endpoints } = parseGsaEquivalenceCase( caseArgs );
const manifest = JSON.parse( readFileSync( resolve( manifestPath ), 'utf8' ).replace( /^\uFEFF/, '' ) );
validateManifest( manifest );
const sha = raw => createHash( 'sha256' ).update( raw ).digest( 'hex' );
const normalized = raw => raw.toString( 'utf8' ).replaceAll( '\r\n', '\n' );
const originalHashes = {
 'index.ts': '689f56ca187c8c4bb9595fa81bc3c6385a1b25867feea3cfcef74e911af46256',
 'generator.ts': '575773261d1634f8dd61eac3b7bacb5d6d121fd7d54f3243aaf21e41584e5e27',
 'kernel.ts': 'dc5507c58a93640b49578e1a2db6139011b3769b644cd988d1434a08e2897f8c',
 'shader.ts': 'c5084aabf231c77e854294a5e61568f0aec5a3b5ddfd7492c5a5bc4564ff5078'
};
const served = new Map();
for ( const [ name, expected ] of Object.entries( originalHashes ) ) {
 const text = normalized( readFileSync( join( resolve( originalRoot ), 'packages/three-gsa/src', name ) ) );
 if ( sha( text ) !== expected ) throw new Error( `Original source hash mismatch: ${name}` );
 served.set( `/original/${name.replace( /\.ts$/, '.js' )}`, stripTypeScriptTypes( text, { mode: 'strip' } ) );
}
for ( const name of BACKEND_FILES ) {
 const text = normalized( readFileSync( join( resolve( backendRoot ), name ) ) );
 if ( sha( text ) !== manifest[ name ] ) throw new Error( `Backend source hash mismatch: ${name}` );
 served.set( `/backend/${name}`, text );
}
const contract = normalized( readFileSync( new URL( './gsa-equivalence-contract.mjs', import.meta.url ) ) );
served.set( '/harness/gsa-equivalence-contract.mjs', contract );
const server = createServer( ( req, res ) => {
 const path = new URL( req.url, 'http://localhost' ).pathname;
 const status = responseStatus( path, served.has( path ) );
 if ( status === 204 ) { res.writeHead( 204 ).end(); return; }
 if ( path === '/' ) { res.setHeader( 'Content-Type', 'text/html' ); res.end( '<!doctype html><title>GSA correctness only</title>' ); return; }
 if ( status === 404 ) { res.writeHead( 404 ).end(); return; }
 res.setHeader( 'Content-Type', 'text/javascript' ); res.end( served.get( path ) );
} );
await new Promise( ( done, fail ) => { server.once( 'error', fail ); server.listen( 0, '127.0.0.1', done ); } );
let browser;
try {
 const puppeteer = createRequire( import.meta.url )( resolve( puppeteerPath ) );
 browser = await puppeteer.launch( { executablePath: chrome, headless: true, protocolTimeout: 480000, args: [ '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist' ] } );
 const page = await browser.newPage();
 const errors = [];
 page.on( 'pageerror', error => errors.push( error.message ) );
 page.on( 'console', message => { if ( message.type() === 'error' ) errors.push( message.text() ); } );
 await page.goto( `http://127.0.0.1:${server.address().port}/` );
 const results = [];
 // Fresh physical adapter per device; no held-out seeds.
 for ( const seed of seeds ) for ( const steps of endpoints ) {
  const output = await page.evaluate( async ( { seed, steps, size, depth } ) => {
   const { isPhysicalAdapter, encodeVolumeBase64 } = await import( '/harness/gsa-equivalence-contract.mjs' );
   const { generateGSA } = await import( '/original/generator.js' );
   const { openGsaBackend } = await import( '/backend/gsa-webgpu-backend.js' );
   const { runGsaCheckpoints } = await import( '/backend/gsa-checkpoint-control.mjs' );
   const gpu = navigator.gpu;
   const originalRequestAdapter = gpu?.requestAdapter;
   if ( ! originalRequestAdapter ) throw new Error( 'WebGPU unavailable.' );
   const requestAdapter = originalRequestAdapter.bind( gpu );
   const adapter = await requestAdapter( { powerPreference: 'high-performance' } );
   const info = adapter?.info;
   if ( ! isPhysicalAdapter( info ) ) throw new Error( 'Physical GPU required.' );
   const previousDescriptor = Object.getOwnPropertyDescriptor( gpu, 'requestAdapter' );
   let backendInfo, backendRequests = 0, backendDevices = 0;
   Object.defineProperty( gpu, 'requestAdapter', { configurable: true, value: async options => {
    backendRequests ++;
    const next = await requestAdapter( options );
    const nextInfo = next?.info;
    if ( ! isPhysicalAdapter( nextInfo ) || next === adapter || nextInfo.vendor !== info.vendor || nextInfo.architecture !== info.architecture || ( info.device && nextInfo.device && info.device !== nextInfo.device ) ) throw new Error( 'Fresh backend adapter metadata mismatch.' );
    backendInfo = { vendor: nextInfo.vendor, architecture: nextInfo.architecture, device: nextInfo.device, isFallbackAdapter: nextInfo.isFallbackAdapter };
    const requestDevice = next.requestDevice.bind( next );
    Object.defineProperty( next, 'requestDevice', { configurable: true, value: async ( ...args ) => { backendDevices ++; return requestDevice( ...args ); } } );
    return next;
   } } );
   let device;
   try {
    device = await adapter.requestDevice();
    let lost; device.lost.then( value => { if ( value.reason !== 'destroyed' ) lost = value; } );
    device.pushErrorScope( 'validation' );
    let original, originalError, scopeError;
    try {
     original = await generateGSA( { size, depth, seed, steps, device } );
     await device.queue.onSubmittedWorkDone();
    } catch ( error ) {
     originalError = error;
    } finally {
     try { scopeError = await device.popErrorScope(); } catch ( error ) { scopeError = error; }
    }
    if ( originalError ) throw originalError;
    if ( scopeError ) throw new Error( `Original validation: ${scopeError.message}` );
    if ( lost ) throw new Error( 'Original device lost.' );
    device.destroy(); device = null;
    let boundInfo;
    const checkpoints = await runGsaCheckpoints( { budgetsMs: [ 3600000 ], totalValues: size * size * depth, batchSize: 100, maxBatches: steps / 100,
     open: async register => openGsaBackend( backend => { boundInfo = backend.adapter; register( backend ); }, { size, depth, seed } ) } );
    const state = checkpoints[ 0 ]?.result?.state;
    if ( ! state || ! boundInfo || ! backendInfo || backendRequests !== 1 || backendDevices !== 1 || boundInfo.isFallbackAdapter !== false || boundInfo.vendor !== backendInfo.vendor || boundInfo.architecture !== backendInfo.architecture ) throw new Error( 'Backend device metadata mismatch or snapshot missing.' );
    return { originalAdapter: { vendor: info.vendor, architecture: info.architecture, device: info.device, isFallbackAdapter: info.isFallbackAdapter }, backendAdapter: backendInfo, original: encodeVolumeBase64( original.values ), adapted: encodeVolumeBase64( state.values ), step: state.step, suppression: state.suppression, intervalSwaps: state.intervalSwaps };
   } finally {
    if ( device ) { await device.queue.onSubmittedWorkDone().catch( () => {} ); device.destroy(); }
    if ( previousDescriptor ) Object.defineProperty( gpu, 'requestAdapter', previousDescriptor ); else delete gpu.requestAdapter;
   }
  }, { seed, steps, size, depth } );
  if ( errors.length ) throw new Error( errors.join( '; ' ) );
  const original = Buffer.from( output.original, 'base64' ), adapted = Buffer.from( output.adapted, 'base64' );
  validateVolumeBytes( original, size * size * depth * 4 );
  validateVolumeBytes( adapted, size * size * depth * 4 );
  const a = { length: original.length, hash: sha( original ) }, b = { length: adapted.length, hash: sha( adapted ), step: output.step, intervalSwaps: output.intervalSwaps };
  validateComparison( a, b, size * size * depth * 4, steps );
  results.push( { seed, steps, originalAdapter: output.originalAdapter, backendAdapter: output.backendAdapter, original: a, adapted: b, suppression: output.suppression } );
 }
 await page.close();
 console.log( JSON.stringify( { scope: 'Hardware fixed-work correctness only; no quality or timing result', originalCommit: '37cfff66b5ed62111ee1518ca8871534a5fa696b', originalHashes, backendHashes: manifest, contractHash: sha( contract ), size, depth, browser: await browser.version(), results }, null, 2 ) );
} finally {
 if ( browser ) await browser.close();
 await new Promise( done => server.close( done ) );
}
