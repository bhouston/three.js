import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { makeSchedule, validateSchedule } from './phase3-tile-schedule.mjs';

/** Bind each trace slot to one immutable move and each pass to validated colors. */
export function colorPlan( size, seed, epsilon, passes, step ) {
 const config = fullScheduleOptions( size, seed, epsilon, passes, step );
 const colors = makeSchedule( size, 4, seed ); validateSchedule( size, 4, colors );
 const commands = []; let offset = 0;
 for ( let pass = 0; pass < passes; pass ++ ) for ( const color of colors ) {
  const seen = new Set();
  for ( const pair of color ) for ( const tile of pair ) { if ( seen.has( tile ) ) throw new Error( 'Color has overlapping writes.' ); seen.add( tile ); }
  commands.push( { offset, count: color.length } ); offset += color.length;
 }
 if ( offset !== config.pairs.length ) throw new Error( 'Color schedule coverage differs.' );
 const moves = new Uint32Array( offset * 2 ); config.pairs.forEach( ( pair, index ) => { moves[ 2 * index ] = pair[ 0 ]; moves[ 2 * index + 1 ] = pair[ 1 ]; } );
 return { config, commands, moves };
}
export function packColorUniforms( plan, alignment ) {
 if ( ! Number.isSafeInteger( alignment ) || alignment < 1 ) throw new RangeError( 'Invalid alignment.' );
 const stride = Math.ceil( 32 / alignment ) * alignment, size = stride * plan.commands.length;
 if ( ! Number.isSafeInteger( size ) || size > 0xffffffff ) throw new RangeError( 'Uniform buffer too large.' );
 const bytes = new ArrayBuffer( size ), view = new DataView( bytes );
 plan.commands.forEach( ( command, i ) => { const o = i * stride; [ plan.config.size, plan.config.step, command.offset, command.count ].forEach( ( n, j ) => view.setUint32( o + 4 * j, n, true ) ); view.setFloat32( o + 16, plan.config.epsilon, true ); } );
 return { stride, bytes };
}
/** Caller supplies already checked GPU objects and creates one pass per color. */
export function encodeColorCommands( encoder, plan, pipeline, bindGroup, phases, snapshot, phaseBytes, stride ) {
 plan.commands.forEach( ( command, i ) => {
  encoder.copyBufferToBuffer( phases, 0, snapshot, 0, phaseBytes );
  const pass = encoder.beginComputePass(); pass.setPipeline( pipeline ); pass.setBindGroup( 0, bindGroup, [ i * stride ] ); pass.dispatchWorkgroups( command.count ); pass.end();
 } );
}
