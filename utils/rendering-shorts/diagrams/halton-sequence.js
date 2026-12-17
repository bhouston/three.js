// The radical inverse in base two as a table (count, binary, mirrored, value), each value landing in the largest gap of a
// number line, then the Halton points of bases two and three filling a square, then that square as one pixel whose sample
// jumps from point to point. The values, the gaps and the points are computed, and the claim about the gaps is checked.

import { C, arrow, circle, group, line, rect, text } from '../shared/draw.js';

const SQ = { x: 220, y: 500, s: 640 };
const COUNT = 36, ROWS = 3, ON_LINE = 7, JUMPS = 8;
const LX0 = 150, LX1 = 930, LY = 1040;
const COLS = [ 170, 390, 640, 890 ], ROW_Y = [ 610, 730, 850 ];

// The digits of `i` in `base`, mirrored around the point.
function radicalInverse( i, base ) {

	let f = 1, r = 0;

	while ( i > 0 ) {

		f /= base;
		r += f * ( i % base );
		i = Math.floor( i / base );

	}

	return r;

}

const gcd = ( a, b ) => b === 0 ? a : gcd( b, a % b );

// A row of the table: the count, its binary digits, the digits mirrored, and the value as a fraction.
function row( k ) {

	const binary = k.toString( 2 ), mirrored = [ ...binary ].reverse().join( '' );
	const den = 2 ** binary.length, num = parseInt( mirrored, 2 ), g = gcd( num, den );

	if ( num / den !== radicalInverse( k, 2 ) ) throw new Error( `halton-sequence: mirroring the digits of ${ k } is not its radical inverse.` );

	return [ String( k ), binary, '.' + mirrored, `${ num / g }/${ den / g }` ];

}

// The gap of the line that point k lands in, as [ start, length ]. It throws unless that is a largest gap: several can be as large.
function landingGap( k ) {

	const points = [ 0, ...Array.from( { length: k - 1 }, ( _, i ) => radicalInverse( i + 1, 2 ) ), 1 ].sort( ( a, b ) => a - b );
	const gaps = points.slice( 0, - 1 ).map( ( t, i ) => [ t, points[ i + 1 ] - t ] ), largest = Math.max( ...gaps.map( ( gap ) => gap[ 1 ] ) );
	const v = radicalInverse( k, 2 ), gap = gaps.find( ( [ start, length ] ) => v > start && v < start + length );

	if ( gap === undefined || gap[ 1 ] < largest - 1e-9 ) throw new Error( `halton-sequence: point ${ k } does not land in a largest gap.` );

	return gap;

}

export default function ( d ) {

	const { tl } = d, S = SQ.s;
	const at = ( i ) => [ SQ.x + radicalInverse( i, 2 ) * S, SQ.y + S - radicalInverse( i, 3 ) * S ];
	const lx = ( v ) => LX0 + v * ( LX1 - LX0 );

	// the square: the first and the last picture
	d.add( group( 'sq', [
		rect( SQ.x, SQ.y, S, S, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		group( 'centre', [ line( SQ.x + S / 2 - 30, SQ.y + S / 2, SQ.x + S / 2 + 30, SQ.y + S / 2, { stroke: C.dim, sw: 5 } ), line( SQ.x + S / 2, SQ.y + S / 2 - 30, SQ.x + S / 2, SQ.y + S / 2 + 30, { stroke: C.dim, sw: 5 } ) ] ),
		Array.from( { length: COUNT }, ( _, i ) => circle( ...at( i + 1 ), 14, { fill: C.sun, cls: 'hp' } ) ),
		group( 'bases', [
			text( SQ.x + S / 2, SQ.y + S + 50, 'x: base 2', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
			text( SQ.x - 28, SQ.y + S / 2, 'y: base 3', { size: 40, weight: 700, anchor: 'middle', fill: C.dim, transform: `rotate( -90 ${ SQ.x - 28 } ${ SQ.y + S / 2 } )` } ),
		] ),
		text( SQ.x + S / 2, SQ.y + S + 50, 'one pixel', { id: 'pixel', size: 40, weight: 700, anchor: 'middle', fill: C.bounce } ),
		circle( SQ.x + S / 2, SQ.y + S / 2, 26, { id: 'cam', fill: C.bounce, stroke: C.ink, sw: 6 } ),
	] ) );

	// the table and the number line
	const head = [ 'count', 'binary', 'mirrored', 'value' ], fills = [ C.ink, C.ink, C.bounce, C.sun ], one = [];

	head.forEach( ( name, c ) => one.push( text( COLS[ c ], 500, name, { id: `h${ c }`, size: 34, weight: 700, anchor: 'middle', fill: C.dim } ) ) );

	for ( let k = 1; k <= ROWS; k ++ ) {

		const cells = row( k ), y = ROW_Y[ k - 1 ];
		const cell = ( c ) => text( COLS[ c ], y, cells[ c ], { size: 64, weight: 700, mono: true, anchor: 'middle', fill: fills[ c ] } );
		const to = ( c ) => arrow( COLS[ c - 1 ] + ( c === 1 ? 50 : 75 ), y - 20, COLS[ c ] - 80, y - 20, { stroke: C.faint, sw: 5 } );

		one.push( group( `r${ k }a`, [ cell( 0 ), to( 1 ), cell( 1 ) ] ), group( `r${ k }b`, [ to( 2 ), cell( 2 ) ], { cls: 'mirror' } ), group( `r${ k }c`, [ to( 3 ), cell( 3 ) ] ) );

	}

	one.push( group( 'axis', [
		line( LX0, LY, LX1, LY, { stroke: C.dim, sw: 6 } ), line( LX0, LY - 24, LX0, LY + 24, { stroke: C.dim, sw: 6 } ), line( LX1, LY - 24, LX1, LY + 24, { stroke: C.dim, sw: 6 } ),
		text( LX0, LY + 84, '0', { size: 44, weight: 700, mono: true, anchor: 'middle', fill: C.dim } ), text( LX1, LY + 84, '1', { size: 44, weight: 700, mono: true, anchor: 'middle', fill: C.dim } ),
	] ) );

	for ( let k = 1; k <= ON_LINE; k ++ ) {

		const [ start, length ] = landingGap( k );
		one.push( line( lx( start ) + 14, LY, lx( start + length ) - 14, LY, { id: `gap${ k }`, stroke: C.sun, sw: 30, opacity: 0.45, 'stroke-linecap': 'butt' } ) );

	}

	for ( let k = 1; k <= ON_LINE; k ++ ) one.push( circle( lx( radicalInverse( k, 2 ) ), LY, 17, { id: `p${ k }`, fill: C.sun, stroke: C.ground, sw: 5 } ) );

	d.add( group( 'one', one ) );

	const binary = d.cue( 'Count in binary' ), mirror = d.cue( 'mirror its digits' ), each = d.cue( 'Each new point lands' ), both = d.cue( 'Do it in base two' ), taa = d.cue( 'Temporal anti-aliasing' );
	const lands = [ d.cue( 'One becomes a half' ), d.cue( 'Two becomes a quarter' ), d.cue( 'Three becomes three quarters' ) ];

	tl.set( '#one, #pixel, #cam, #centre, #h0, #h1, #h2, #h3, #axis, .mirror', { opacity: 0 }, 0 );
	for ( let k = 1; k <= ROWS; k ++ ) tl.set( `#r${ k }a, #r${ k }c`, { opacity: 0 }, 0 );
	for ( let k = 1; k <= ON_LINE; k ++ ) tl.set( `#gap${ k }, #p${ k }`, { opacity: 0 }, 0 );

	// count in binary, and mirror
	tl.to( '#sq', { opacity: 0, duration: 0.3 }, binary - 0.3 );
	tl.to( '#one, #h0, #h1', { opacity: 1, duration: 0.3 }, binary );
	[ 'one, two, three', 'two, three', 'three. Write' ].forEach( ( phrase, i ) => tl.to( `#r${ i + 1 }a`, { opacity: 1, duration: 0.25 }, d.cue( phrase ) ) );
	tl.to( '#h2, #axis', { opacity: 1, duration: 0.3 }, mirror );
	tl.to( '.mirror', { opacity: 1, duration: 0.25, stagger: 0.2 }, mirror );

	// each value lands in a largest gap, which is lit before it does
	const pace = ( both - 0.5 - each - 0.4 ) / ( ON_LINE - ROWS );

	for ( let k = 1; k <= ON_LINE; k ++ ) {

		const land = k <= ROWS ? lands[ k - 1 ] + 0.3 : each + 0.4 + ( k - ROWS ) * pace;
		const lit = k === 1 ? mirror + 0.6 : k <= ROWS ? lands[ k - 2 ] + 0.7 : k === ROWS + 1 ? each : land - pace + 0.15;

		tl.to( `#gap${ k }`, { opacity: 0.45, duration: 0.2 }, lit );
		tl.to( `#gap${ k }`, { opacity: 0, duration: 0.2 }, land );
		tl.fromTo( `#p${ k }`, { opacity: 0, scale: 2.5, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power2.out', immediateRender: false }, land );

		if ( k <= ROWS ) tl.to( k === 1 ? '#h3, #r1c' : `#r${ k }c`, { opacity: 1, duration: 0.25 }, lands[ k - 1 ] );

	}

	// two bases, two axes
	tl.to( '#one', { opacity: 0, duration: 0.3 }, both - 0.3 );
	tl.set( '.hp', { opacity: 0 }, both - 0.05 );
	tl.to( '#sq', { opacity: 1, duration: 0.3 }, both );
	tl.to( '.hp', { opacity: 1, duration: 0.2, stagger: ( taa - both - 1 ) / COUNT }, both + 0.3 );

	// the square is a pixel, and the sample moves in it
	tl.to( '.hp', { opacity: 0.3, duration: 0.3 }, taa );
	tl.to( '#bases', { opacity: 0, duration: 0.3 }, taa );
	tl.to( '#pixel, #cam, #centre', { opacity: 1, duration: 0.3 }, taa + 0.3 );

	const hop = ( d.end - taa - 1 ) / JUMPS;

	for ( let k = 1; k <= JUMPS; k ++ ) {

		const [ cx, cy ] = at( k );
		tl.to( '#cam', { attr: { cx: + cx.toFixed( 1 ), cy: + cy.toFixed( 1 ) }, duration: 0.15, ease: 'power2.out' }, taa + 0.8 + ( k - 1 ) * hop );

	}

	// back to the first picture
	tl.to( '#pixel, #cam, #centre', { opacity: 0, duration: 0.3 }, d.duration - 0.6 );
	tl.to( '.hp, #bases', { opacity: 1, duration: 0.3 }, d.duration - 0.4 );

}
