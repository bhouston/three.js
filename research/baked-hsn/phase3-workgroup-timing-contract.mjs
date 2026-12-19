import { compareWorkgroupRow } from './phase3-workgroup-preflight-checks.mjs';
export const ORDER = Object.freeze( [ 'compact', 'workgroup', 'workgroup', 'compact' ] );
export const WARMUP = Object.freeze( [ 'compact', 'workgroup' ] );
export async function measureFixedWork( { drain, run, now } ) {
 if ( typeof drain !== 'function' || typeof run !== 'function' || typeof now !== 'function' ) throw new TypeError( 'Drain, run and monotonic clock required.' );
 const samples = [];
 for ( const [ warmup, sequence ] of [ [ true, WARMUP ], [ false, ORDER ] ] ) for ( const arm of sequence ) {
  await drain(); const start = now(); await run( arm ); await drain(); const end = now();
  if ( ! Number.isFinite( start ) || ! Number.isFinite( end ) || end < start ) throw new Error( 'Invalid monotonic timing.' );
  if ( ! warmup ) samples.push( { arm, elapsedMs: end - start } );
 }
 return samples;
}
export function validatePilotSamples( samples ) {
 if ( ! Array.isArray( samples ) || samples.length !== ORDER.length || samples.some( ( row, i ) => row?.arm !== ORDER[ i ] || ! Number.isFinite( row.elapsedMs ) || row.elapsedMs < 0 ) ) throw new Error( 'Timing order or values differ.' );
 return samples;
}
export function validateTimedResult( actual, expected ) {
 if ( JSON.stringify( actual?.config ) !== JSON.stringify( expected?.config ) || ! Array.isArray( actual?.trace ) || actual.trace.length !== expected?.trace?.length || ! actual.finalPhases || actual.finalPhases.length !== expected?.finalPhases?.length ) throw new Error( 'Fixed work or result coverage differs.' );
 for ( let i = 0; i < actual.trace.length; i ++ ) compareWorkgroupRow( actual.trace[ i ], expected.trace[ i ], actual.config.epsilon );
 if ( Array.from( actual.finalPhases ).some( ( x, i ) => x !== expected.finalPhases[ i ] ) ) throw new Error( 'Fixed-work phases differ from correctness evidence.' );
}
export function verifyPilotEvidence( report, size, seed, pins, chromeSha256 ) {
 const result = report?.result, checks = result?.checks, adapter = result?.adapter;
 if ( report?.status !== 'complete' || result.size !== size || result.seed !== seed || checks?.exactDecisions !== true || checks?.exactPhases !== true || checks?.audits?.length !== 2 || result.chromeSha256 !== chromeSha256 || ! adapter || adapter.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( adapter.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ adapter.vendor, adapter.architecture, adapter.device, adapter.description ].join( ' ' ) ) ) throw new Error( 'Passing physical correctness report for this identity and browser required.' );
 for ( const [ name, expected ] of Object.entries( pins ) ) if ( result.sourcePins?.[ name ] !== expected ) throw new Error( `Correctness source pin differs: ${name}` );
 return adapter;
}
