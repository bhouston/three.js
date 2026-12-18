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
