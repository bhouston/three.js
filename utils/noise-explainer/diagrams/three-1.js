// The agenda of the middle of the video: every number is a dimension, and a setup has to hold up across dimensions,
// across pixels and across frames. Under each, the mark its mistake leaves, computed from the incorrect setup.

import { C, circle, group, panel, rect, text } from '../shared/draw.js';
import { OFFSETS, ROTATIONS, lattice, oneSource, tables } from '../shared/noise.js';
import { AXES, chip, gray, icon, image } from './_intro.js';

const Y = 300, W = 552, H = 570, MARK = 210, card = ( i ) => 96 + i * 588;

// the pairs of one source fall on lines
function lines( x, y ) {

	const dots = [];

	for ( let j = 0; j < 32; j ++ ) for ( let i = 0; i < 32; i ++ ) { const [ u, v ] = oneSource( i, j ); dots.push( circle( x + u * MARK, y + ( 1 - v ) * MARK, 2.6, { fill: C.ink } ) ); }

	return [ rect( x, y, MARK, MARK, { fill: C.ground, stroke: C.faint, sw: 2 } ), dots ];

}

// a lattice is a plane wave: the same weave everywhere
const streaks = ( x, y ) => [ image( x, y, 10, 21, 21, ( i, j ) => gray( lattice( i, j ) ) ), rect( x, y, MARK, MARK, { stroke: C.faint, sw: 2 } ) ];

// two short tables that advance together: the combinations that ever occur
function loop( x, y ) {

	const seen = new Set( Array.from( { length: 240 }, ( _, f ) => String( tables( f ) ) ) ), cells = [], c = MARK / 6;

	ROTATIONS.forEach( ( rotation, i ) => OFFSETS.forEach( ( offset, j ) => {

		const hit = seen.has( String( [ rotation / 360, offset ] ) );
		cells.push( rect( x + i * c + 3, y + j * c + 3 + ( MARK - 4 * c ) / 2, c - 6, c - 6, hit ? { fill: C.violet, rx: 5 } : { stroke: C.warn, sw: 2.5, rx: 5 } ) );

	} ) );

	return cells;

}

const MARKS = [ [ lines, 'points on lines' ], [ streaks, 'visible pattern' ], [ loop, 'a short loop' ] ];

export default function ( d ) {

	const { tl } = d;

	d.add( group( 'numbers', [
		[ 1, 2, 3 ].map( ( n, k ) => chip( 96 + k * 84, 180, 68, 68, String( n ), C.sun, { size: 34 } ) ),
		text( 96 + 3 * 84 + 16, 228, [ 'each number is a ', [ 'dimension', C.sun ] ], { size: 40, weight: 900 } ),
	] ) );

	// alone in the middle of the frame at first, then the heading of the three
	tl.fromTo( '#numbers', { opacity: 0, y: 300 }, { opacity: 1, y: 300, duration: 0.4 }, 0.2 );
	tl.to( '#numbers', { y: 0, duration: 0.6, ease: 'power2.inOut' }, d.cue( 'And a sampling setup' ) );

	AXES.forEach( ( { key, title, color }, i ) => {

		const x = card( i ), [ mark, label ] = MARKS[ i ], [ across, what ] = title.split( ' ' );

		d.add( group( `axis${ i }`, [
			panel( x, Y, W, H, { accent: color } ),
			icon( key, x + 44, Y + 44, 150 ),
			text( x + 44, Y + 268, [ across + ' ', [ what, color ] ], { size: 46, weight: 900 } ),
			group( `mark${ i }`, [
				mark( x + 44, Y + 316 ),
				text( x + 44 + MARK + 30, Y + 316 + MARK / 2 + 12, label, { size: 30, weight: 700, fill: C.warn } ),
			], { cls: 'mark' } ),
		] ) );

		tl.show( `#axis${ i }`, d.cue( title.toLowerCase() ), { y: 24 } );

	} );

	tl.show( '.mark', d.cue( 'its own classic mistake' ), { stagger: 0.5 } );

}
