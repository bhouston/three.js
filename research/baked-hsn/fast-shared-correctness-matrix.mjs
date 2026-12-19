import { proposedSharedDeviceSchedule } from './fast-shared-device-proposal.mjs';

/** Minimal position-balanced correctness matrix. This plans no quality measurements. */
export function sharedCorrectnessMatrix() {
 const schedule = proposedSharedDeviceSchedule(), rows = [];
 for ( let root = 1; root <= 4; root ++ ) for ( let repetition = 0; repetition < 3; repetition ++ ) {
  const block = schedule.find( item => item.root === root && item.repetition === repetition && item.budgetMs === 10 );
  if ( ! block ) throw new Error( 'Missing registered block.' );
  for ( const steps of [ 0, root < 3 ? 100 : 2 ] ) rows.push( { block: block.block, root, repetition, steps, arms: [ ...block.arms ] } );
 }
 return rows;
}

/** Readiness from independently audited identity records, not raw preflight self-reports. */
export function assessSharedCorrectnessCoverage( audited ) {
 if ( ! Array.isArray( audited ) ) throw new TypeError( 'Audited evidence array required.' );
 const rows = sharedCorrectnessMatrix(), wanted = new Map( rows.map( row => [ `${ row.block }:${ row.steps }`, row ] ) ), found = new Map();
 for ( const record of audited ) {
  const key = `${ record?.block }:${ record?.steps }`, row = wanted.get( key );
  if ( ! row || found.has( key ) || record.status !== 'independently-audited-complete' || ! /^[a-f0-9]{64}$/.test( record.auditSha256 || '' ) ) throw new Error( 'Unexpected, duplicate or unaudited evidence.' );
  found.set( key, record.auditSha256 );
 }
 const missing = rows.filter( row => ! found.has( `${ row.block }:${ row.steps }` ) );
 return { required: rows.length, complete: found.size, missing, coverageComplete: missing.length === 0, scope: 'Identity coverage only; not artifact authentication, study approval, timing or quality.' };
}
