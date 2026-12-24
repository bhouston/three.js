// Random points against the Halton sequence at the same count, and the error of an integral over the number of
// samples: measured here, with the square root of the count for random numbers and nearly the count for Halton.

import { C, group, line, path, rect, text } from '../shared/draw.js';
import { random } from '../shared/noise.js';
import { dots, range, square } from './_gold.js';

// A smooth function over the unit square, and its integral.
const bump = ( x, c ) => Math.exp( - 3 * ( x - c ) ** 2 );
const smooth = ( x, y ) => bump( x, 0.3 ) * bump( y, 0.6 );
const mean = ( c ) => range( 4096, ( i ) => bump( ( i + 0.5 ) / 4096, c ) ).reduce( ( a, b ) => a + b ) / 4096;
const EXACT = mean( 0.3 ) * mean( 0.6 );

// The Halton sequence in bases 2 and 3: the classic low-discrepancy sequence of the theory.
const radical = ( i, base ) => { let f = 1, r = 0; for ( ; i > 0; i = Math.floor( i / base ) ) { f /= base; r += f * ( i % base ); } return r; };
const halton = ( i ) => [ radical( i, 2 ), radical( i, 3 ) ];

// The root mean square error of the average of the first n samples, over `RUNS` runs: seeded random numbers,
// and the Halton sequence from a random start.
const MAX = 1024, RUNS = 256;
const COUNTS = [ ...new Set( range( 41, ( k ) => Math.round( 2 ** ( k / 4 ) ) ) ) ];

function measure() {

	const next = random( 7 );
	const white = COUNTS.map( () => 0 ), low = COUNTS.map( () => 0 );

	for ( let run = 0; run < RUNS; run ++ ) {

		const start = [ next(), next() ];
		let a = 0, b = 0, k = 0;

		for ( let n = 1; n <= MAX; n ++ ) {

			a += smooth( next(), next() );
			b += smooth( ...halton( n ).map( ( v, i ) => ( v + start[ i ] ) % 1 ) );

			if ( n === COUNTS[ k ] ) {

				white[ k ] += ( a / n - EXACT ) ** 2 / RUNS;
				low[ k ] += ( b / n - EXACT ) ** 2 / RUNS;
				k ++;

			}

		}

	}

	return { white: white.map( Math.sqrt ), low: low.map( Math.sqrt ) };

}

// The slope of a curve in the log-log plot, from 4 samples on.
const slope = ( errors ) => Math.log( errors.at( - 1 ) / errors[ COUNTS.indexOf( 4 ) ] ) / Math.log( MAX / 4 );

const SIZE = 400, TOP = 300, LEFT = [ 96, 536 ], POINTS = 256;
const PX = 1090, PY = 250, PW = 700, PH = 500, HIGH = 0.4, LOW = 2.5e-4;

const px = ( n ) => PX + PW * Math.log( n ) / Math.log( MAX );
const py = ( e ) => PY + PH * Math.log( HIGH / e ) / Math.log( HIGH / LOW );
const curve = ( errors, opts ) => path( errors.map( ( e, k ) => `${ k ? 'L' : 'M' } ${ px( COUNTS[ k ] ).toFixed( 1 ) } ${ py( e ).toFixed( 1 ) }` ).join( ' ' ), { sw: 6, draw: true, ...opts } );

// Discrepancy is about the worst rectangle: of the rectangles of a quarter of the square on a coarse grid, the one
// whose share of the random points is furthest from a quarter.
const inside = ( points, box ) => points.filter( ( [ u, v ] ) => u >= box[ 0 ] && u < box[ 0 ] + box[ 2 ] && v >= box[ 1 ] && v < box[ 1 ] + box[ 3 ] ).length;

function worst( points ) {

	let best = null;

	for ( const [ w, h ] of [ [ 0.5, 0.5 ], [ 0.625, 0.4 ], [ 0.4, 0.625 ] ] ) for ( let x = 0.05; x + w <= 0.96; x += 0.05 ) for ( let y = 0.05; y + h <= 0.96; y += 0.05 ) {

		const miss = Math.abs( inside( points, [ x, y, w, h ] ) - points.length / 4 );
		if ( best === null || miss > best.miss ) best = { miss, box: [ x, y, w, h ] };

	}

	return best.box;

}

// `rate` shows random numbers alone, the baseline. `lds-1` sets a low-discrepancy sequence against them.
export default function ( d ) {

	const { tl } = d, { white, low } = measure(), baseline = d.id === 'rate';

	if ( Math.abs( slope( white ) + 0.5 ) > 0.1 || slope( low ) > - 0.8 ) throw new Error( `gold-4: slopes ${ slope( white ) } and ${ slope( low ) }.` );

	// the two point sets
	const next = random( 3 ), sets = [ range( POINTS, () => [ next(), next() ] ), range( POINTS, ( i ) => halton( i + 1 ) ) ];
	const names = [ 'random', 'Halton sequence' ], fills = [ C.bounce, C.sun ], BOX = worst( sets[ 0 ] );

	sets.forEach( ( points, k ) => {

		if ( baseline && k === 1 ) return;

		d.add( group( 'set' + k, [
			square( LEFT[ k ], TOP, SIZE ),
			dots( LEFT[ k ], TOP, SIZE, points, { r: 5.5, fill: fills[ k ] } ),
			text( LEFT[ k ], TOP - 22, names[ k ], { size: 40, weight: 900, fill: fills[ k ] } ),
			group( null, [
				rect( LEFT[ k ] + BOX[ 0 ] * SIZE, TOP + ( 1 - BOX[ 1 ] - BOX[ 3 ] ) * SIZE, BOX[ 2 ] * SIZE, BOX[ 3 ] * SIZE, { stroke: C.ink, sw: 4 } ),
			], { cls: 'box' } ),
			text( LEFT[ k ] + SIZE / 2, TOP + SIZE + 56, `${ inside( points, BOX ) } of ${ POINTS } inside`, { size: 34, weight: 700, anchor: 'middle', fill: fills[ k ], cls: 'inside' } ),
		] ) );

	} );

	d.add( text( LEFT[ 1 ] + SIZE, TOP + SIZE + 130, baseline ? '' : 'a quarter is 64', { id: 'low', size: 40, weight: 700, anchor: 'end', fill: C.dim } ) );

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

	d.add( curve( white, { id: 'white', stroke: C.bounce } ) );

	d.add( group( 'half-white', [
		text( PX + PW, py( white.at( - 1 ) ) - 200, '4× the frames', { size: 40, weight: 900, anchor: 'end', fill: C.bounce } ),
		text( PX + PW, py( white.at( - 1 ) ) - 150, '→ ½ the error', { size: 40, weight: 900, anchor: 'end', fill: C.bounce } ),
	] ) );

	tl.show( '#set0', 0.3 );
	tl.show( '#axes', d.cue( 'how fast the error falls' ) );
	tl.draw( '#white', d.cue( 'With random numbers' ) + 0.2, { duration: 1.6 } );
	tl.show( '#half-white', d.cue( 'four times the frames' ), { y: 16 } );

	if ( baseline ) {

		tl.set( '.box, .inside', { opacity: 0 }, 0 );
		return;

	}

	d.add( curve( low, { id: 'low-curve', stroke: C.sun } ) );

	d.add( group( 'half-low', [
		text( PX + 40, PY + PH - 110, '2× the frames', { size: 40, weight: 900, fill: C.sun } ),
		text( PX + 40, PY + PH - 60, '→ ≈ ½ the error', { size: 40, weight: 900, fill: C.sun } ),
	] ) );

	tl.show( '#set1', d.cue( 'A low discrepancy sequence' ), { y: 16 } );
	tl.show( '.box', d.cue( 'Pick a rectangle' ) );
	tl.show( '.inside, #low', d.cue( 'a quarter of the points' ) );
	tl.draw( '#low-curve', d.cue( 'Here, twice' ), { duration: 1.6 } );
	tl.show( '#half-low', d.cue( 'twice the frames' ), { y: 16 } );

}
