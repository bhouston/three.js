import { createPhaseMask, materializePhaseMask } from './phase3-phase-reference.mjs';
import { replayFullSchedule } from './phase3-full-schedule-replay.mjs';
import { auditFullScheduleColors } from './phase3-color-audit.mjs';
import { EXPECTED_DESIGN } from './phase3-development-contract.mjs';

/** Validate full raw trace and derived invariants without evaluating quality. */
export function validateDevelopmentResult( data, identity ) {
 const config = data?.config;
 if ( ! config || config.size !== identity.size || config.seed !== identity.seed || config.passes !== identity.passes || config.step !== identity.step || config.epsilon !== identity.epsilon || ! Array.isArray( data.trace ) || data.trace.some( row => ! Number.isFinite( row.delta ) || ! Object.is( Math.fround( row.delta ), row.delta ) ) || ! Array.isArray( data.finalPhases ) || data.finalPhases.some( n => ! Number.isInteger( n ) || n < 0 || n > 0xffffffff ) ) throw new Error( 'Invalid development result or identity.' );
 const finalPhases = Uint32Array.from( data.finalPhases );
 const replay = replayFullSchedule( { config, trace: data.trace, finalPhases }, EXPECTED_DESIGN.deltaTolerance );
 const colorAudit = auditFullScheduleColors( { config, trace: data.trace, finalPhases } );
 if ( colorAudit.proposals !== data.trace.length || colorAudit.acceptedCount !== replay.accepted ) throw new Error( 'Independent color audit disagrees.' );
 const before = createPhaseMask( identity.size, identity.seed ), after = createPhaseMask( identity.size, identity.seed ); after.phases.set( finalPhases );
 for ( const frame of [ 0, 1, 3, 4000000000, 0xffffffff, 0x100000000 ] ) {
  const initial = materializePhaseMask( before, frame, identity.step ), final = materializePhaseMask( after, frame, identity.step );
  const a = initial.slice().sort(), b = final.slice().sort();
  if ( ! a.every( ( n, i ) => n === b[ i ] ) ) throw new Error( 'Whole-mask histogram changed.' );
  for ( const width of [ 2, 4, 8 ] ) for ( let y = 0; y < identity.size; y += width ) for ( let x = 0; x < identity.size; x += width ) {
   const words = [];
   for ( let dy = 0; dy < width; dy ++ ) for ( let dx = 0; dx < width; dx ++ ) words.push( final[ ( y + dy ) * identity.size + x + dx ] );
   words.sort( ( left, right ) => left - right );
   for ( let i = 0; i < words.length; i ++ ) if ( ( ( words[ ( i + 1 ) % words.length ] - words[ i ] ) >>> 0 ) !== 0x100000000 / ( width * width ) ) throw new Error( 'Circular spacing changed.' );
  }
 }
 return { replayPassed: true, colorAuditPassed: true, colorAudit, accepted: replay.accepted, framesChecked: [ 0, 1, 3, 4000000000, 0xffffffff, 0x100000000 ] };
}
