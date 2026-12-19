/** CPU model of a proposed 64-lane workgroup reduction, not a GPU optimizer. */
export const REDUCTION_LANES = 64;
export function reducePhaseContributions( pixelCount, contributionAt, divisor ) {
 if ( ! Number.isSafeInteger( pixelCount ) || pixelCount < 1 || pixelCount > 512 || typeof contributionAt !== 'function' || ! Number.isSafeInteger( divisor ) || divisor <= 0 || ! Number.isFinite( Math.fround( divisor ) ) ) throw new RangeError( 'Invalid reduction input.' );
 const partials = new Float32Array( REDUCTION_LANES );
 for ( let lane = 0; lane < REDUCTION_LANES; lane ++ ) {
  let sum = 0;
  for ( let pixel = lane; pixel < pixelCount; pixel += REDUCTION_LANES ) for ( let integrand = 0; integrand < 28; integrand ++ ) {
   const term = contributionAt( pixel, integrand );
   if ( ! Number.isFinite( term ) || Math.fround( term ) !== term ) throw new Error( 'Expected finite f32 contribution.' );
   sum = Math.fround( sum + term );
   if ( ! Number.isFinite( sum ) ) throw new Error( 'Non-finite partial sum.' );
  }
  partials[ lane ] = sum;
 }
 for ( let stride = REDUCTION_LANES / 2; stride >= 1; stride /= 2 ) for ( let lane = 0; lane < stride; lane ++ ) {
  partials[ lane ] = Math.fround( partials[ lane ] + partials[ lane + stride ] );
  if ( ! Number.isFinite( partials[ lane ] ) ) throw new Error( 'Non-finite tree sum.' );
 }
 const delta = Math.fround( partials[ 0 ] / Math.fround( divisor ) );
 if ( ! Number.isFinite( delta ) ) throw new Error( 'Non-finite normalized delta.' );
 return delta;
}
/** Proposed strict rule; must not be mistaken for a proven numerical error bound. */
export function reductionAccept( delta, epsilon ) {
 if ( ! Number.isFinite( delta ) || Math.fround( delta ) !== delta || ! Number.isFinite( epsilon ) || epsilon <= 0 || Math.fround( epsilon ) !== epsilon ) throw new RangeError( 'Finite f32 delta and positive f32 epsilon required.' );
 return delta < -epsilon;
}
