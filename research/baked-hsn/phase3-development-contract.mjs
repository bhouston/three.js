import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { GOLDEN_STEP } from './steps.js';
import { SOURCE_PINS } from './phase3-full-preflight-pins.mjs';

// Deliberately closed until a dated protocol review commits a manifest hash and enables it.
export const STUDY_ENABLED = false;
export const FROZEN_MANIFEST_SHA256 = null;
export const EXPECTED_DESIGN = Object.freeze( { sizes: [ 64, 128 ], seeds: [ 1, 2, 3, 4 ], passes: [ 0, 1, 4, 16 ], repetitions: [ 1, 2, 3 ], adapterVendor: 'nvidia', adapterArchitecture: 'pascal', epsilon: Math.fround( 2e-6 ), step: GOLDEN_STEP, deltaTolerance: 2e-6, timeoutMs: 570000 } );
export const CONTROL_NAMES = Object.freeze( [ 'phase3-development-contract.mjs', 'phase3-development-validation.mjs', 'phase3-color-audit.mjs', 'phase3-trace-replay.mjs', 'phase3-development-worker.mjs', 'phase3-development-bounded.mjs', 'phase3-development-supervisor.mjs', 'phase3-artifact-import.mjs' ] );
export const hash = bytes => createHash( 'sha256' ).update( bytes ).digest( 'hex' );

/** Canonicalize only the hash literal to avoid a self-referential digest. */
export function controlSourceHash( name, source ) {
 if ( ! CONTROL_NAMES.includes( name ) ) throw new Error( 'Unexpected control source.' );
 let text = source.replace( /\r\n/g, '\n' );
 if ( name === 'phase3-development-contract.mjs' ) {
  const pattern = /export const FROZEN_MANIFEST_SHA256 = (?:null|'[0-9a-f]{64}');/g;
  if ( [ ...text.matchAll( pattern ) ].length !== 1 ) throw new Error( 'Invalid manifest-hash declaration.' );
  text = text.replace( pattern, "export const FROZEN_MANIFEST_SHA256 = '<canonical>';" );
 }
 return hash( text );
}
export async function verifyControlSources( doc, directory ) {
 for ( const name of CONTROL_NAMES ) if ( controlSourceHash( name, await readFile( resolve( directory, name ), 'utf8' ) ) !== doc.controlSources[ name ] ) throw new Error( `Control source changed: ${ name }` );
}
export function checkManifest( bytes, expectedHash ) {
 if ( ! /^[0-9a-f]{64}$/.test( expectedHash || '' ) || hash( bytes ) !== expectedHash ) throw new Error( 'Frozen manifest hash unavailable or mismatched.' );
 const doc = JSON.parse( bytes.toString( 'utf8' ) );
 if ( doc.schema !== 'hsn-phase3-study-v1' || doc.status !== 'frozen' || JSON.stringify( doc.design ) !== JSON.stringify( EXPECTED_DESIGN ) || JSON.stringify( doc.sources ) !== JSON.stringify( SOURCE_PINS ) || JSON.stringify( Object.keys( doc.controlSources || {} ) ) !== JSON.stringify( CONTROL_NAMES ) || Object.values( doc.controlSources || {} ).some( value => ! /^[0-9a-f]{64}$/.test( value ) ) || typeof doc.freezeDecision !== 'string' || ! doc.freezeDecision.trim() ) throw new Error( 'Unreviewed or inconsistent Phase 3 manifest.' );
 return doc;
}
export function checkIdentity( size, seed, passes, repetition ) {
 const d = EXPECTED_DESIGN;
 if ( ! d.sizes.includes( size ) || ! d.seeds.includes( seed ) || ! d.passes.includes( passes ) || ! d.repetitions.includes( repetition ) ) throw new RangeError( 'Unsupported development run identity.' );
 return { size, seed, passes, repetition, epsilon: d.epsilon, step: d.step };
}

/** Verify one closed worker report and bind its exact bytes for the supervisor record. */
export function bindWorkerArtifact( bytes, identity, manifestHash ) {
 const worker = JSON.parse( bytes.toString( 'utf8' ) );
 if ( worker.status !== 'complete' || Object.hasOwn( worker, 'failure' ) || worker.scope !== 'Phase 3 development artifact; CPU replay and invariants, not FAST parity or production bake timing' || ! Number.isFinite( worker.workerWallMsBeforeReport ) || worker.workerWallMsBeforeReport < 0 || JSON.stringify( worker.identity ) !== JSON.stringify( identity ) || ! worker.raw ) throw new Error( 'Missing or inconsistent worker output.' );
 const adapter = worker.raw.adapter;
 if ( worker.validation?.replayPassed !== true || worker.validation?.colorAuditPassed !== true || worker.details?.manifestSha256 !== manifestHash || worker.raw.requestCount !== 1 || worker.raw.destroyCount !== 1 || adapter?.isFallbackAdapter !== false || adapter.vendor !== EXPECTED_DESIGN.adapterVendor || adapter.architecture !== EXPECTED_DESIGN.adapterArchitecture || /swiftshader|llvmpipe|lavapipe/i.test( [ adapter.vendor, adapter.architecture, adapter.device, adapter.description ].join( ' ' ) ) ) throw new Error( 'Missing replay, provenance, hardware, or teardown evidence.' );
 return hash( bytes );
}
