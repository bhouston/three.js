import { createHash } from 'node:crypto';
import { FAST_SOURCE_SHA256 } from './fast-single-budget-instrument.mjs';
const replaceOne = ( source, from, to ) => {
 if ( source.split( from ).length !== 2 ) throw new Error( 'Pinned FAST factory marker changed.' );
 return source.replace( from, to );
};
/** Derive browser module from pinned original; no frozen file is modified. */
export function makeSharedFastFactorySource( original ) {
 const source = original.replace( /\r\n/g, '\n' );
 if ( createHash( 'sha256' ).update( source ).digest( 'hex' ) !== FAST_SOURCE_SHA256 ) throw new Error( 'Unreviewed FAST source.' );
 const start = 'const initialize = async () => {', end = '\nconst verifyDevice = async () => {';
 if ( source.split( start ).length !== 2 || source.split( end ).length !== 2 ) throw new Error( 'FAST factory boundaries changed.' );
 let body = source.split( start )[ 1 ].split( end )[ 0 ];
 body = replaceOne( body, 'const q = new URLSearchParams( location.search );', 'const q = new URLSearchParams( { size: "128", depth: "32", batch: "1", initializer: requestedInitializer, seed: String( root ) } );' );
 const from = `const adapter = await navigator.gpu.requestAdapter();
const adapterInfo = adapter?.info;
if ( ! adapterInfo || adapterInfo.isFallbackAdapter !== false || ! /nvidia|amd|intel|apple/i.test( adapterInfo.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( \`${ '${ adapterInfo.vendor } ${ adapterInfo.architecture } ${ adapterInfo.description }' }\` ) ) throw new Error( 'A verified hardware WebGPU adapter is required.' );
const timestampRequested = q.get( 'timestamps' ) === '1';
const timestampSupported = timestampRequested && adapter.features.has( 'timestamp-query' );
const device = await adapter.requestDevice( timestampSupported ? { requiredFeatures: [ 'timestamp-query' ] } : {} );
queueDevice = device;
device.pushErrorScope( 'validation' ); scopeOpen = true;
device.lost.then( info => { lostInfo = info; } );`;
 body = replaceOne( body, from, `seed = optimizerSeedForRoot( rootSeed );
const timestampRequested = false, timestampSupported = false;
const createBuffer = descriptor => track( device.createBuffer( descriptor ) );
const createQuerySet = descriptor => track( device.createQuerySet( descriptor ) );` );
 body = body.replaceAll( 'device.createBuffer( ', 'createBuffer( ' ).replaceAll( 'device.createQuerySet( ', 'createQuerySet( ' );
 body = replaceOne( body, 'const createBuffer = descriptor => track( createBuffer( descriptor ) );', 'const createBuffer = descriptor => track( device.createBuffer( descriptor ) );' );
 body = replaceOne( body, 'const createQuerySet = descriptor => track( createQuerySet( descriptor ) );', 'const createQuerySet = descriptor => track( device.createQuerySet( descriptor ) );' );
 return `import { nextFastBatch, updateFastSuppression } from './fast-batch-schedule.mjs';
import { makeInitialVolumeU32, volumeToFloat24, VOLUME_SIZE, VOLUME_DEPTH } from './volume-initializers.js';
import { optimizerSeedForRoot } from './fast-optimizer-seeds.mjs';
export const createPinnedFast = async ( { adapter, device, initializer: requestedInitializer, root, track } ) => {\n${ body }\n`;
}
