import { GOLDEN_STEP } from './steps.js';
import { makeSchedule, validateSchedule } from './phase3-tile-schedule.mjs';
import { packMove } from './phase3-serial-optimizer-contract.mjs';

/** Full registered matching schedule repeated exactly the requested pass count. */
export function fullScheduleOptions( size, seed, epsilon, passes, step = GOLDEN_STEP ) {
 if ( ! [ 64, 128 ].includes( size ) || ! [ 1, 2, 3, 4 ].includes( seed ) || ! [ 0, 1, 4, 16 ].includes( passes ) || ! Number.isFinite( epsilon ) || ! Number.isFinite( Math.fround( epsilon ) ) || Math.fround( epsilon ) <= 0 || ! Number.isInteger( step ) || step < 0 || step > 0xffffffff ) throw new RangeError( 'Invalid registered schedule configuration.' );
 const colors = makeSchedule( size, 4, seed ); validateSchedule( size, 4, colors );
 const single = colors.flat(), pairs = [];
 for ( let pass = 0; pass < passes; pass ++ ) for ( const pair of single ) pairs.push( [ ...pair ] );
 return { size, seed, epsilon: Math.fround( epsilon ), passes, step, pairsPerPass: single.length, pairs };
}

/** Bounds checked before allocation; dynamic uniform bindings expose only 32 bytes each. */
export function planBuffers( config, limits ) {
 const alignment = limits?.minUniformBufferOffsetAlignment, maxBuffer = limits?.maxBufferSize, maxStorage = limits?.maxStorageBufferBindingSize, maxUniform = limits?.maxUniformBufferBindingSize, maxDynamic = limits?.maxDynamicUniformBuffersPerPipelineLayout;
 if ( ! Number.isSafeInteger( alignment ) || alignment < 1 || ! Number.isSafeInteger( maxBuffer ) || ! Number.isSafeInteger( maxStorage ) || ! Number.isSafeInteger( maxUniform ) || ! Number.isSafeInteger( maxDynamic ) ) throw new RangeError( 'Missing or invalid GPU limits.' );
 const stride = Math.ceil( 32 / alignment ) * alignment, moves = config.pairs.length;
 const uniformBytes = stride * moves, traceBytes = moves * 16, rankBytes = config.size ** 2 * 4, phaseBytes = ( config.size / 8 ) ** 2 * 4;
 if ( ! Number.isSafeInteger( uniformBytes ) || uniformBytes > 0xffffffff || Math.max( uniformBytes, traceBytes, rankBytes, phaseBytes ) > maxBuffer || Math.max( traceBytes, rankBytes, phaseBytes ) > maxStorage || ( moves && ( maxUniform < 32 || maxDynamic < 1 ) ) ) throw new RangeError( 'Registered schedule exceeds GPU buffer limits.' );
 return { stride, moves, uniformBytes, traceBytes, rankBytes, phaseBytes };
}
export function packSchedule( config, plan ) {
 if ( plan.moves !== config.pairs.length || plan.uniformBytes !== plan.stride * plan.moves ) throw new Error( 'Inconsistent buffer plan.' );
 const bytes = new Uint8Array( plan.uniformBytes );
 config.pairs.forEach( ( pair, index ) => bytes.set( new Uint8Array( packMove( config, pair, index ) ), index * plan.stride ) );
 return bytes;
}
