import { hsnBits } from './hsn.js';
import { GOLDEN_STEP } from './steps.js';

// Mean non-DC periodogram power inside 0.1 Nyquist, relative to Bernoulli(0.5) white noise.
// Periodic 128² field, no window; the same coordinates and bins are used at every frame.
const n = 128;
const bins = [];
for ( let ky = - 6; ky <= 6; ky ++ ) {

	for ( let kx = - 6; kx <= 6; kx ++ ) {

		if ( kx * kx + ky * ky > 0 && kx * kx + ky * ky <= 6.4 ** 2 ) bins.push( [ kx, ky ] );

	}

}

for ( const seed of [ 1, 2, 3, 4 ] ) {

	const db = [];
	for ( let frame = 0; frame < 8; frame ++ ) {

		const mask = new Uint8Array( n * n );
		for ( let y = 0; y < n; y ++ ) for ( let x = 0; x < n; x ++ ) mask[ y * n + x ] = Number( hsnBits( x, y, frame, seed, GOLDEN_STEP ) < 0x80000000 );
		let power = 0;
		for ( const [ kx, ky ] of bins ) {

			let real = 0, imaginary = 0;
			for ( let y = 0; y < n; y ++ ) for ( let x = 0; x < n; x ++ ) {

				const angle = 2 * Math.PI * ( kx * x + ky * y ) / n;
				real += mask[ y * n + x ] * Math.cos( angle );
				imaginary += mask[ y * n + x ] * Math.sin( angle );

			}

			power += real * real + imaginary * imaginary;

		}

		db.push( 10 * Math.log10( power / ( bins.length * n * n * 0.25 ) ) );

	}

	console.log( JSON.stringify( { seed, bins: bins.length, db } ) );

}
