/* global btoa */
/** Validate bounded correctness-only GSA equivalence inputs and outputs. */
export const BACKEND_FILES = [ 'gsa-webgpu-backend.js', 'gsa-kernel.js', 'gsa-shader.js', 'gsa-checkpoint-control.mjs', 'budget-checkpoints.mjs', 'fast-batch-schedule.mjs' ];
export function validateManifest( manifest ) {
 if ( ! manifest || Object.keys( manifest ).sort().join( ',' ) !== [ ...BACKEND_FILES ].sort().join( ',' ) ) throw new Error( 'Manifest must name the exact backend module graph.' );
 for ( const name of BACKEND_FILES ) if ( ! /^[0-9a-f]{64}$/.test( manifest[ name ] ) ) throw new Error( `Invalid SHA-256: ${name}` );
}
export function validateComparison( original, adapted, expectedLength, expectedSteps ) {
 if ( original.length !== expectedLength || adapted.length !== expectedLength || adapted.step !== expectedSteps || adapted.intervalSwaps !== 0 ) throw new Error( 'Unexpected completed work or volume length.' );
 if ( ! /^[0-9a-f]{64}$/.test( original.hash ) || original.hash !== adapted.hash ) throw new Error( 'GSA volume hash differs.' );
}

/** Read explicit GPUAdapterInfo properties: WebIDL attributes need not enumerate. */
export function isPhysicalAdapter( info ) {
 if ( ! info || info.isFallbackAdapter !== false || ! /nvidia|amd|intel|apple/i.test( info.vendor ) ) return false;
 return ! /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) );
}

/** Source-server route, including Chrome's automatic favicon request. */
export function responseStatus( path, known ) {
 if ( path === '/favicon.ico' ) return 204;
 return path === '/' || known ? 200 : 404;
}

/** Reject corrupted values even if two invalid buffers have equal bit hashes. */
export function validateVolumeBytes( buffer, expectedLength ) {
 if ( buffer.length !== expectedLength || buffer.length % 4 !== 0 ) throw new Error( 'Unexpected volume byte length.' );
 const view = new DataView( buffer.buffer, buffer.byteOffset, buffer.byteLength );
 for ( let i = 0; i < buffer.length; i += 4 ) {
  const value = view.getFloat32( i, true );
  if ( ! Number.isFinite( value ) || value < 0 || value >= 1 ) throw new Error( `Invalid volume value at ${i / 4}.` );
 }
}


/** Restrict full-volume correctness cases to one development seed and endpoint. */
export function parseGsaEquivalenceCase( args ) {
 if ( args.length === 0 ) return { size: 8, depth: 2, seeds: [ 1, 2 ], endpoints: [ 100, 200 ] };
 if ( args.length !== 4 || args[ 0 ] !== '128' || args[ 1 ] !== '32' || ! [ '1', '2' ].includes( args[ 2 ] ) || ! [ '100', '200', '300' ].includes( args[ 3 ] ) ) throw new Error( 'Expected 128 32 SEED ITERATIONS, seed 1/2 and iterations 100/200/300.' );
 return { size: 128, depth: 32, seeds: [ Number( args[ 2 ] ) ], endpoints: [ Number( args[ 3 ] ) ] };
}

/** Encode float bytes without spreading a full 128²×32 volume into the JS stack. */
export function encodeVolumeBase64( array ) {
 const bytes = new Uint8Array( array.buffer, array.byteOffset, array.byteLength );
 let out = '';
 for ( let i = 0; i < bytes.length; i += 24576 ) out += btoa( String.fromCharCode( ...bytes.subarray( i, i + 24576 ) ) );
 return out;
}
