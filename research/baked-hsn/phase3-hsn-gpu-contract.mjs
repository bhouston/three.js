import { GOLDEN_STEP, R4_STEPS } from './steps.js';
export const STEPS = Object.freeze( [ GOLDEN_STEP, ...R4_STEPS ] );
export const FRAMES = Object.freeze( [ 0, 1, 4000000000, 4294967295, 4294967296 ] );
export const SWAP_CASES = Object.freeze( [ 'none', 'selected' ] );
export function validateCase( size, seed, frame, step, swaps ) {
 if ( ! [ 64, 128 ].includes( size ) || ! [ 1, 2, 3, 4 ].includes( seed ) || ! FRAMES.includes( frame ) || ! STEPS.includes( step ) || ! SWAP_CASES.includes( swaps ) ) throw new RangeError( 'Unsupported development correctness case.' );
 return { size, seed, frame, step, swaps };
}
export function phaseSourceMap( size, swaps ) {
 if ( ! [ 64, 128 ].includes( size ) || ! SWAP_CASES.includes( swaps ) ) throw new RangeError( 'Invalid source map request.' );
 const count = ( size / 8 ) ** 2, map = Uint32Array.from( { length: count }, ( _, i ) => i );
 if ( swaps === 'selected' ) for ( const [ a, b ] of [ [ 0, count - 1 ], [ 1, count - 2 ], [ 3, 17 ], [ 0, 1 ], [ 7, 15 ] ] ) [ map[ a ], map[ b ] ] = [ map[ b ], map[ a ] ];
 return map;
}

/** Strict CLI parsing; frame 2³² deliberately checks u32 wrapping. */
export function parseCaseFields( sizeText, seedText, frameText, stepText, swaps ) {
 if ( ! /^(64|128)$/.test( sizeText || '' ) || ! /^[1-4]$/.test( seedText || '' ) || ! /^(0|1|4000000000|4294967295|4294967296)$/.test( frameText || '' ) || ! /^(golden|r4-[0-3])$/.test( stepText || '' ) ) throw new RangeError( 'Invalid correctness case fields.' );
 const step = stepText === 'golden' ? GOLDEN_STEP : R4_STEPS[ Number( stepText.slice( 3 ) ) ];
 return validateCase( Number( sizeText ), Number( seedText ), Number( frameText ), step, swaps );
}
