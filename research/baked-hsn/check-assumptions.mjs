import { hsnBits } from './hsn.js';
import { GOLDEN_STEP } from './steps.js';

const size = 128;
for ( const seed of [ 1, 2, 3, 4 ] ) {

	let repeatMatches = 0;
	let rotatedThresholdChanges = 0;
	let largeFrameMatches = 0;
	for ( let y = 0; y < size; y ++ ) {

		for ( let x = 0; x < size; x ++ ) {

			const v = hsnBits( x, y, 0, seed, GOLDEN_STEP );
			repeatMatches += Number( v === hsnBits( x + size, y, 0, seed, GOLDEN_STEP ) );
			largeFrameMatches += Number( v === hsnBits( x, y, 4000000000, seed, GOLDEN_STEP ) );
			rotatedThresholdChanges += Number( ( v < 0x80000000 ) !== ( hsnBits( x, y, 1, seed, GOLDEN_STEP ) < 0x80000000 ) );
			if ( v !== hsnBits( x, y, 2 ** 32, seed, GOLDEN_STEP ) ) throw new Error( 'u32 period mismatch' );

		}

	}

	console.log( JSON.stringify( { seed, pixels: size * size, repeatMatches, rotatedThresholdChanges, largeFrameMatches } ) );

}
