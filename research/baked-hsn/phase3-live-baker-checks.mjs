import { auditFullScheduleColors } from './phase3-color-audit.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { GOLDEN_STEP } from './steps.js';
import { verifyMaterializedTexture } from './phase3-workgroup-texture-checks.mjs';
export function checkLiveBaker( size, seed, data ) {
 const expected = fullScheduleOptions( size, seed, 2e-6, 1, GOLDEN_STEP ), baseline = data?.baseline;
 if ( JSON.stringify( baseline?.config ) !== JSON.stringify( expected ) || data.acquired !== 1 || data.destroyed !== 1 || data.deviceReused !== true ) throw new Error( 'Invalid baseline or lifecycle.' );
 const audit = auditFullScheduleColors( { ...baseline, finalPhases: Uint32Array.from( baseline.finalPhases ) } );
 const firstPixels = verifyMaterializedTexture( size, seed, baseline.finalPhases, data.first );
 const secondPixels = verifyMaterializedTexture( size, seed, baseline.finalPhases, data.second );
 return { audit, firstPixels, secondPixels, deviceReused: true };
}
