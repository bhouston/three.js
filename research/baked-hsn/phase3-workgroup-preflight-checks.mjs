import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { GOLDEN_STEP } from './steps.js';
import { auditFullScheduleColors } from './phase3-color-audit.mjs';

export const DELTA_TOLERANCE = 2e-6;
export function compareWorkgroupRow( baseline, candidate, epsilon ) {
 for ( const row of [ baseline, candidate ] ) {
  if ( ! row || row.status !== 0 || ! Number.isFinite( row.delta ) || Math.fround( row.delta ) !== row.delta || ! Number.isInteger( row.affected ) || row.affected < 1 || typeof row.accepted !== 'boolean' || row.accepted !== ( row.delta < -epsilon ) ) throw new Error( 'Invalid trace row.' );
 }
 const error = Math.abs( baseline.delta - candidate.delta );
 if ( error > DELTA_TOLERANCE || baseline.affected !== candidate.affected || baseline.accepted !== candidate.accepted ) throw new Error( 'GPU trace mismatch.' );
 return error;
}
export function checkWorkgroupComparison( size, seed, data ) {
 const expected = fullScheduleOptions( size, seed, 2e-6, 1, GOLDEN_STEP );
 const results = [ data?.compact, data?.workgroup ];
 for ( const result of results ) {
  if ( JSON.stringify( result?.config ) !== JSON.stringify( expected ) || ! Array.isArray( result.trace ) || result.trace.length !== expected.pairs.length || ! Array.isArray( result.finalPhases ) || result.finalPhases.length !== ( size / 8 ) ** 2 || result.finalPhases.some( x => ! Number.isInteger( x ) || x < 0 || x > 0xffffffff ) ) throw new Error( 'Invalid config, trace or phase coverage.' );
 }
 let maxDeltaDifference = 0, nearestBoundary = Infinity, nearBoundary = 0;
 for ( let i = 0; i < expected.pairs.length; i ++ ) {
  const [ baseline, candidate ] = results.map( r => r.trace[ i ] );
  try { maxDeltaDifference = Math.max( maxDeltaDifference, compareWorkgroupRow( baseline, candidate, expected.epsilon ) ); } catch ( error ) { throw new Error( `GPU trace mismatch at ${i}.`, { cause: error } ); }
  const distance = Math.min( ...[ baseline, candidate ].map( r => Math.abs( r.delta + expected.epsilon ) ) ); nearestBoundary = Math.min( nearestBoundary, distance ); if ( distance <= 2e-7 ) nearBoundary ++;
 }
 if ( results[ 0 ].finalPhases.some( ( n, i ) => n !== results[ 1 ].finalPhases[ i ] ) ) throw new Error( 'Final phases differ.' );
 const audits = results.map( result => auditFullScheduleColors( { ...result, finalPhases: Uint32Array.from( result.finalPhases ) } ) );
 return { moves: expected.pairs.length, epsilon: expected.epsilon, deltaTolerance: DELTA_TOLERANCE, maxDeltaDifference, exactDecisions: true, exactPhases: true, nearestBoundary, nearBoundary, boundaryWindow: 2e-7, audits };
}
