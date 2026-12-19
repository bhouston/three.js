/** Explicit development-only optimizer stream seeds, independent of initializer draws. */
const OPTIMIZER_SEEDS = Object.freeze( [ 0x9e3779b9, 0x3c6ef372, 0xdaa66d2b, 0x78dde6e4 ] );
export function optimizerSeedForRoot( root ) {
 if ( ! Number.isInteger( root ) || root < 1 || root > OPTIMIZER_SEEDS.length ) throw new RangeError( 'Development root must be 1–4.' );
 return OPTIMIZER_SEEDS[ root - 1 ];
}
