import { compareFixedWork } from './fast-preflight-comparison.mjs';

export function fixedWorkOrder( repeats ) {
 if ( ! Number.isSafeInteger( repeats ) || repeats < 3 || repeats > 16 ) throw new RangeError( 'Use 3–16 repetitions.' );
 return Array.from( { length: repeats }, ( _, i ) => i % 2 === 0 ? [ 'direct', 'controller' ] : [ 'controller', 'direct' ] );
}
export function validateOverheadPair( direct, controller ) {
 for ( const record of [ direct, controller ] ) {
  const adapter = record?.adapter;
  if ( ! Number.isFinite( record?.elapsedMs ) || record.elapsedMs < 0 || ! Number.isFinite( record.externalMs ) || record.externalMs < 0 || record.optimizerState?.step !== 100 || ! adapter || adapter.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( adapter.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ adapter.vendor, adapter.architecture, adapter.device, adapter.description ].join( ' ' ) ) ) throw new Error( 'Invalid fixed-work timing or adapter.' );
 }
 if ( direct.adapter.vendor !== controller.adapter.vendor || direct.adapter.architecture !== controller.adapter.architecture || ( direct.adapter.device && controller.adapter.device && direct.adapter.device !== controller.adapter.device ) ) throw new Error( 'Adapter metadata mismatch.' );
 compareFixedWork( direct, controller );
 return { directMs: direct.elapsedMs, controllerMs: controller.elapsedMs, differenceMs: controller.elapsedMs - direct.elapsedMs };
}
