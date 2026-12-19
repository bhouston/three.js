import { GOLDEN_STEP } from './steps.js';
import { makeSchedule, validateSchedule } from './phase3-tile-schedule.mjs';

export function optimizerOptions( size, seed, epsilon, step = GOLDEN_STEP, moveLimit = 1 ) {
 if ( ! [ 64, 128 ].includes( size ) || ! [ 1, 2, 3, 4 ].includes( seed ) || ! Number.isFinite( epsilon ) || Math.fround( epsilon ) <= 0 || ! Number.isFinite( Math.fround( epsilon ) ) || ! Number.isInteger( step ) || step < 0 || step > 0xffffffff ) throw new RangeError( 'Invalid correctness-only optimizer options.' );
 const colors = makeSchedule( size, 4, seed ); validateSchedule( size, 4, colors );
 const pairs = colors.flat();
 if ( ! Number.isSafeInteger( moveLimit ) || moveLimit < 1 || moveLimit > pairs.length ) throw new RangeError( 'Invalid deterministic schedule prefix.' );
 return { size, seed, epsilon: Math.fround( epsilon ), step, moveLimit, pairs: pairs.slice( 0, moveLimit ).map( pair => [ ...pair ] ) };
}
export function packMove( options, pair, index ) {
 const count = ( options.size / 8 ) ** 2;
 if ( ! Array.isArray( pair ) || pair.length !== 2 || pair.some( n => ! Number.isSafeInteger( n ) || n < 0 || n >= count ) || pair[ 0 ] === pair[ 1 ] || ! Number.isSafeInteger( index ) || index < 0 || index > 0xffffffff ) throw new RangeError( 'Invalid move.' );
 const bytes = new ArrayBuffer( 32 ), view = new DataView( bytes );
 [ options.size, pair[ 0 ], pair[ 1 ], options.step, index ].forEach( ( value, i ) => view.setUint32( i * 4, value, true ) );
 view.setFloat32( 20, options.epsilon, true );
 return bytes;
}
export function decodeTrace( bytes, count, epsilon ) {
 if ( ! ( bytes instanceof ArrayBuffer ) || bytes.byteLength !== count * 16 ) throw new Error( 'Invalid trace byte length.' );
 const view = new DataView( bytes ), trace = [];
 for ( let i = 0; i < count; i ++ ) {
  const offset = i * 16, delta = view.getFloat32( offset, true ), affected = view.getUint32( offset + 4, true ), status = view.getUint32( offset + 8, true ), accepted = view.getUint32( offset + 12, true );
  if ( ! Number.isFinite( delta ) || status !== 0 || affected < 1 || accepted > 1 || Boolean( accepted ) !== ( delta < -epsilon ) ) throw new Error( `Invalid optimizer trace at ${ i }.` );
  trace.push( { delta, affected, status, accepted: Boolean( accepted ) } );
 }
 return trace;
}
