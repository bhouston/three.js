import { makeInitialVolumeU32, volumeToFloat24 } from './volume-initializers.js';

/** CPU initializer reference; no GPU or optimizer work. */
export function referenceFastInitialVolume( initializer, root ) {
 if ( ! [ 1, 2, 3, 4 ].includes( root ) || ! [ 'hsn', 'white', 'stratified' ].includes( initializer ) ) throw new Error( 'Invalid development case.' );
 if ( initializer !== 'stratified' ) return volumeToFloat24( makeInitialVolumeU32( initializer, root ) );
 let seed = root;
 const rand = () => { seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0; return seed / 4294967296; };
 const n = 128 * 128, result = new Float32Array( n * 32 );
 for ( let z = 0; z < 32; z ++ ) {
  const perm = Array.from( { length: n }, ( _, i ) => i );
  for ( let i = n - 1; i > 0; i -- ) { const j = Math.floor( rand() * ( i + 1 ) ); [ perm[ i ], perm[ j ] ] = [ perm[ j ], perm[ i ] ]; }
  for ( let i = 0; i < n; i ++ ) result[ z * n + i ] = ( perm[ i ] + rand() ) / n;
 }
 return result;
}
