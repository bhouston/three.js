// Random points against the R2 sequence at the same count, and the error of an integral over the number of
// samples: measured here, with the square root of the count for random numbers and nearly the count for R2.

import { C, group, line, path, text } from '../shared/draw.js';
import { additive, rSteps, random, rSequence } from '../shared/noise.js';
import { dots, range, square } from './_gold.js';

// A smooth function over the unit square, and its integral.
const bump = ( x, c ) => Math.exp( - 3 * ( x - c ) ** 2 );
const smooth = ( x, y ) => bump( x, 0.3 ) * bump( y, 0.6 );
const mean = ( c ) => range( 4096, ( i ) => bump( ( i + 0.5 ) / 4096, c ) ).reduce( ( a, b ) => a + b ) / 4096;
const EXACT = mean( 0.3 ) * mean( 0.6 );

// The root mean square error of the average of the first n samples, over `RUNS` runs: seeded random numbers,
// and the R2 sequence from a random start.
const MAX = 1024, RUNS = 256;
const COUNTS = [ ...new Set( range( 41, ( k ) => Math.round( 2 ** ( k / 4 ) ) ) ) ];

function measure() {

	const next = random( 7 ), steps = rSteps( 2 ).map( ( s ) => s / 2 ** 32 );
	const white = COUNTS.map( () => 0 ), r2 = COUNTS.map( () => 0 );

	for ( let run = 0; run < RUNS; run ++ ) {

		const start = [ next(), next() ];
		let a = 0, b = 0, k = 0;

		for ( let n = 1; n <= MAX; n ++ ) {

			a += smooth( next(), next() );
			b += smooth( ...additive( n, steps, 0 ).map( ( v, i ) => ( v + start[ i ] ) % 1 ) );

			if ( n === COUNTS[ k ] ) {

				white[ k ] += ( a / n - EXACT ) ** 2 / RUNS;
				r2[ k ] += ( b / n - EXACT ) ** 2 / RUNS;
				k ++;

			}

		}

	}

	return { white: white.map( Math.sqrt ), r2: r2.map( Math.sqrt ) };

}

// The slope of a curve in the log-log plot, from 4 samples on.
const slope = ( errors ) => Math.log( errors.at( - 1 ) / errors[ COUNTS.indexOf( 4 ) ] ) / Math.log( MAX / 4 );

const SIZE = 400, TOP = 300, LEFT = [ 96, 536 ], POINTS = 256;
const PX = 1090, PY = 250, PW = 700, PH = 500, HIGH = 0.4, LOW = 2.5e-4;

const px = ( n ) => PX + PW * Math.log( n ) / Math.log( MAX );
const py = ( e ) => PY + PH * Math.log( HIGH / e ) / Math.log( HIGH / LOW );
const curve = ( errors, opts ) => path( errors.map( ( e, k ) => `${ k ? 'L' : 'M' } ${ px( COUNTS[ k ] ).toFixed( 1 ) } ${ py( e ).toFixed( 1 ) }` ).join( ' ' ), { sw: 6, draw: true, ...opts } );

export default function ( d ) {

	const { tl } = d, { white, r2 } = measure();

	if ( Math.abs( slope( white ) + 0.5 ) > 0.1 || slope( r2 ) > - 0.8 ) throw new Error( `gold-4: slopes ${ slope( white ) } and ${ slope( r2 ) }.` );

	// the two point sets
	const next = random( 3 );

	d.add( group( 'sets', [
		square( LEFT[ 0 ], TOP, SIZE ), square( LEFT[ 1 ], TOP, SIZE ),
		dots( LEFT[ 0 ], TOP, SIZE, range( POINTS, () => [ next(), next() ] ), { r: 5.5, fill: C.bounce } ),
		dots( LEFT[ 1 ], TOP, SIZE, range( POINTS, ( i ) => rSequence( i + 1, 2 ) ), { r: 5.5, fill: C.sun } ),
		text( LEFT[ 0 ], TOP - 22, 'random', { size: 40, weight: 900, fill: C.bounce } ),
		text( LEFT[ 1 ], TOP - 22, 'R2 sequence', { size: 40, weight: 900, fill: C.sun } ),
		text( LEFT[ 0 ] + SIZE + 20, TOP + SIZE + 56, 'the same number of points', { size: 34, anchor: 'middle', fill: C.dim } ),
	] ) );

	d.add( text( LEFT[ 1 ] + SIZE, TOP + SIZE + 130, 'low-discrepancy sequence', { id: 'low', size: 40, weight: 700, anchor: 'end', fill: C.sun } ) );

	// the plot
	d.add( group( 'axes', [
		line( PX, PY - 20, PX, PY + PH, { stroke: C.dim, sw: 3 } ),
		line( PX, PY + PH, PX + PW + 20, PY + PH, { stroke: C.dim, sw: 3 } ),
		[ 1, 4, 16, 64, 256, 1024 ].map( ( n ) => [
			line( px( n ), PY + PH, px( n ), PY + PH + 12, { stroke: C.dim, sw: 3 } ),
			text( px( n ), PY + PH + 46, String( n ), { size: 28, mono: true, anchor: 'middle', fill: C.dim } ),
		] ),
		text( PX + PW / 2, PY + PH + 96, 'frames', { size: 34, weight: 700, anchor: 'middle' } ),
		text( PX - 24, PY + 10, 'error', { size: 34, weight: 700, anchor: 'end' } ),
	] ) );

	d.add( curve( white, { id: 'white', stroke: C.bounce } ), curve( r2, { id: 'r2', stroke: C.sun } ) );

	d.add( group( 'half-white', [
		text( PX + PW, py( white.at( - 1 ) ) - 200, '4× the frames', { size: 40, weight: 900, anchor: 'end', fill: C.bounce } ),
		text( PX + PW, py( white.at( - 1 ) ) - 150, '→ ½ the error', { size: 40, weight: 900, anchor: 'end', fill: C.bounce } ),
	] ) );

	d.add( group( 'half-r2', [
		text( PX + 40, PY + PH - 110, '2× the frames', { size: 40, weight: 900, fill: C.sun } ),
		text( PX + 40, PY + PH - 60, '→ ≈ ½ the error', { size: 40, weight: 900, fill: C.sun } ),
	] ) );

	const random_ = d.cue( 'With random numbers' ), low = d.cue( 'A low discrepancy sequence' );

	tl.show( '#sets', 0.3 );
	tl.show( '#axes', d.cue( 'how fast the error falls' ) );
	tl.draw( '#white', random_ + 0.2, { duration: 1.6 } );
	tl.show( '#half-white', d.cue( 'four times the frames' ), { y: 16 } );
	tl.show( '#low', low, { y: 16 } );
	tl.draw( '#r2', low + 0.4, { duration: 1.6 } );
	tl.show( '#half-r2', d.cue( 'twice the frames' ), { y: 16 } );

}
