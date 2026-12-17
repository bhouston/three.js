// The Hammersley set of 16 points in a square, on the lines of its columns and rows: one point on each. The points drop to
// the lower edge, where the first coordinate is even steps; the bits of one index are mirrored about the binary point; the
// points rise one by one to the mirrored value, each halving a largest gap; and the set of 17 points moves every point.
// The points, the mirrored bits and the gaps are computed, and what is said of them is checked.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const N = 16, BITS = 4, EXAMPLE = 3;
const SQ = { x: 220, y: 490, s: 640 }, R = 14;
const CELL = 100, ROW = 720, LEFT = 110, RIGHT = 570;

// The bits of `i`, mirrored about the binary point.
function radicalInverse( i ) {

	let f = 1, r = 0;

	while ( i > 0 ) {

		f /= 2;
		r += f * ( i % 2 );
		i = Math.floor( i / 2 );

	}

	return r;

}

const hammersley = ( count ) => Array.from( { length: count }, ( _, i ) => [ i / count, radicalInverse( i ) ] );

// The star discrepancy: the largest difference, over the boxes from the corner, between the share of the points in a box
// and its area. It is reached at a box whose sides are at coordinates of the points, or at 1.
function discrepancy( points ) {

	const n = points.length, sides = ( axis ) => [ ...points.map( ( p ) => p[ axis ] ), 1 ];
	let worst = 0;

	for ( const w of sides( 0 ) ) for ( const h of sides( 1 ) ) {

		const open = points.filter( ( p ) => p[ 0 ] < w && p[ 1 ] < h ).length, closed = points.filter( ( p ) => p[ 0 ] <= w && p[ 1 ] <= h ).length;
		worst = Math.max( worst, w * h - open / n, closed / n - w * h );

	}

	return worst;

}

export default function ( d ) {

	const { tl } = d, S = SQ.s, points = hammersley( N ), more = hammersley( N + 1 );
	const px = ( x ) => + ( SQ.x + x * S ).toFixed( 1 ), py = ( y ) => + ( SQ.y + S - y * S ).toFixed( 1 );

	// one point in each column and in each row
	for ( const axis of [ 0, 1 ] ) if ( new Set( points.map( ( p ) => Math.floor( p[ axis ] * N ) ) ).size !== N ) throw new Error( 'hammersley-points: the points are not one to a column and one to a row.' );

	// each point halves a largest gap of the second coordinates before it
	for ( let k = 1; k < N; k ++ ) {

		const before = [ ...points.slice( 0, k ).map( ( p ) => p[ 1 ] ), 1 ].sort( ( a, b ) => a - b ), gaps = before.slice( 1 ).map( ( v, i ) => [ before[ i ], v - before[ i ] ] );
		const largest = Math.max( ...gaps.map( ( gap ) => gap[ 1 ] ) ), v = points[ k ][ 1 ], gap = gaps.find( ( [ start, length ] ) => v > start && v < start + length );

		if ( gap === undefined || gap[ 1 ] < largest - 1e-12 || Math.abs( v - gap[ 0 ] - gap[ 1 ] / 2 ) > 1e-12 ) throw new Error( `hammersley-points: point ${ k } does not land in the middle of a largest gap.` );

	}

	// more even than as many points of an endless sequence: the Halton sequence of bases two and three, whose first base is the same mirroring
	const third = ( i ) => i === 0 ? 0 : ( i % 3 + third( Math.floor( i / 3 ) ) ) / 3, halton = Array.from( { length: N }, ( _, i ) => [ radicalInverse( i ), third( i ) ] );

	if ( discrepancy( points ) >= discrepancy( halton ) ) throw new Error( `hammersley-points: the set is not more even than the sequence (${ discrepancy( points ) }, ${ discrepancy( halton ) }).` );

	// the bits of the example, and their mirror image
	const bits = [ ...EXAMPLE.toString( 2 ).padStart( BITS, '0' ) ].map( Number ), mirrored = [ ...bits ].reverse();

	if ( mirrored.reduce( ( sum, bit, k ) => sum + bit / 2 ** ( k + 1 ), 0 ) !== points[ EXAMPLE ][ 1 ] ) throw new Error( 'hammersley-points: the mirrored bits are not the second coordinate.' );

	// one more point moves every point but the first
	if ( points.some( ( p, i ) => i > 0 && Math.abs( more[ i ][ 0 ] - p[ 0 ] ) < 1e-9 ) ) throw new Error( 'hammersley-points: a point of the set stays where it was.' );

	// the square: the first and the last picture
	d.add( group( 'sq', [
		rect( SQ.x, SQ.y, S, S, { fill: C.panel } ),
		group( 'cols', points.slice( 1 ).map( ( p ) => line( px( p[ 0 ] ), SQ.y, px( p[ 0 ] ), SQ.y + S, { stroke: C.faint, sw: 4 } ) ) ),
		points.slice( 1 ).map( ( p, k ) => line( SQ.x, py( p[ 1 ] ), SQ.x + S, py( p[ 1 ] ), { id: `row${ k + 1 }`, stroke: C.faint, sw: 4, cls: 'row' } ) ),
		rect( SQ.x, SQ.y, S, S, { stroke: C.ink, sw: 6 } ),
		points.map( ( p ) => circle( px( p[ 0 ] ), py( p[ 1 ] ), R, { fill: 'none', stroke: C.dim, sw: 5, cls: 'ghost' } ) ),
		points.map( ( p, i ) => circle( px( p[ 0 ] ), py( p[ 1 ] ), R, { id: `h${ i }`, fill: C.sun, cls: 'hp' } ) ),
		circle( px( more[ N ][ 0 ] ), py( more[ N ][ 1 ] ), R, { id: 'extra', fill: C.warn } ),
		text( SQ.x + S / 2, SQ.y + S + 60, 'x = i / N', { id: 'xname', size: 42, weight: 700, anchor: 'middle', fill: C.dim } ),
		text( SQ.x - 30, SQ.y + S / 2, 'y = mirrored bits', { id: 'yname', size: 42, weight: 700, anchor: 'middle', fill: C.dim, transform: `rotate( -90 ${ SQ.x - 30 } ${ SQ.y + S / 2 } )` } ),
		text( SQ.x + S / 2, SQ.y - 28, `N = ${ N }`, { id: 'count', size: 48, weight: 700, anchor: 'middle' } ),
		text( SQ.x + S / 2, SQ.y - 28, `N = ${ N + 1 }`, { id: 'count-more', size: 48, weight: 700, anchor: 'middle', fill: C.warn } ),
	] ) );

	// the bits of one index, mirrored about the binary point
	const cell = ( x, bit ) => [
		rect( x + 5, ROW, CELL - 10, CELL, { fill: bit ? C.sun : C.panel, stroke: C.ink, sw: 5, rx: 10 } ),
		text( x + CELL / 2, ROW + 72, String( bit ), { size: 66, weight: 700, mono: true, anchor: 'middle', fill: bit ? C.ground : C.ink } ),
	];
	const middle = ( LEFT + BITS * CELL + RIGHT ) / 2, value = mirrored.reduce( ( sum, bit, k ) => sum + bit * 2 ** ( BITS - 1 - k ), 0 ), shared = 2 ** Math.min( BITS, Math.log2( value & - value ) );

	d.add( group( 'bits', [
		text( LEFT + BITS * CELL / 2, ROW - 50, `i = ${ EXAMPLE }`, { id: 'index', size: 64, weight: 700, anchor: 'middle' } ),
		group( 'binary', bits.map( ( bit, k ) => cell( LEFT + k * CELL, bit ) ) ),
		group( 'point', [
			line( middle, ROW - 110, middle, ROW + 330, { stroke: C.dim, sw: 5, dash: '16 14' } ),
			circle( middle, ROW + CELL - 6, 12, { fill: C.ink } ),
		] ),
		bits.map( ( bit, k ) => {

			// bit k of the index and its image: as far from the point on the other side
			const from = LEFT + ( k + 0.5 ) * CELL, to = RIGHT + ( BITS - 1 - k + 0.5 ) * CELL, depth = 70 + ( BITS - 1 - k ) * 55;

			return group( `m${ k }`, [
				path( `M ${ from } ${ ROW + CELL + 12 } C ${ from } ${ ROW + CELL + depth * 1.3 } ${ to } ${ ROW + CELL + depth * 1.3 } ${ to } ${ ROW + CELL + 12 }`, { stroke: C.bounce, sw: 6 } ),
				cell( RIGHT + ( BITS - 1 - k ) * CELL, bit ),
			], { cls: 'mirror' } );

		} ),
		text( RIGHT + BITS * CELL / 2, ROW - 50, `y = ${ value / shared }/${ 2 ** BITS / shared }`, { id: 'value', size: 64, weight: 700, anchor: 'middle', fill: C.sun } ),
	] ) );

	const first = d.cue( 'the first coordinate' ), second = d.cue( 'For the second' ), write = d.cue( 'write i in binary' ), mirror = d.cue( 'mirror the bits' ), read = d.cue( 'read it back' );
	const each = d.cue( 'Each new point' ), costs = d.cue( 'It costs' ), add = d.cue( 'add one more' );

	tl.set( '#bits, #index, #binary, #point, .mirror, #value, .ghost, #extra, #count-more', { opacity: 0 }, 0 );

	// the first coordinate: the points on the lower edge, in even steps
	tl.to( '.row, #yname', { opacity: 0, duration: 0.3 }, first - 0.3 );
	tl.to( '.hp', { attr: { cy: py( 0 ) }, duration: 0.6, ease: 'power2.inOut' }, first );
	tl.pulse( '#xname', d.cue( 'i over N' ), { amount: 1.15 } );

	// the second: the bits of an index, mirrored
	tl.to( '#sq', { opacity: 0, duration: 0.3 }, second );
	tl.to( '#bits', { opacity: 1, duration: 0.2 }, second + 0.3 );
	tl.to( '#index, #binary', { opacity: 1, duration: 0.3 }, write );
	tl.to( '#point', { opacity: 1, duration: 0.3 }, mirror );
	for ( let k = 0; k < BITS; k ++ ) tl.to( `#m${ BITS - 1 - k }`, { opacity: 1, duration: 0.3 }, mirror + 0.3 + k * ( read - mirror - 0.5 ) / BITS );
	tl.to( '#value', { opacity: 1, duration: 0.3 }, read );

	// the points rise in order, each to the middle of a largest gap
	tl.to( '#bits', { opacity: 0, duration: 0.3 }, each - 0.1 );
	tl.to( '#sq, #yname', { opacity: 1, duration: 0.3 }, each + 0.2 );

	for ( let k = 1; k < N; k ++ ) {

		const land = each + 0.5 + ( k - 1 ) * ( costs - each - 0.6 ) / ( N - 1 );

		tl.to( `#h${ k }`, { attr: { cy: py( points[ k ][ 1 ] ) }, duration: 0.3, ease: 'power2.out' }, land );
		tl.to( `#row${ k }`, { opacity: 1, duration: 0.3 }, land );

	}

	tl.pulse( '.hp', d.cue( 'the standard choice' ), { amount: 1.3 } );

	// one more point, and every point moves
	const back = d.duration - 0.8;

	tl.to( '.ghost', { opacity: 1, duration: 0.2 }, add - 0.2 );
	tl.to( '#cols, #count', { opacity: 0, duration: 0.3 }, add - 0.2 );
	tl.to( '#count-more, #extra', { opacity: 1, duration: 0.3 }, add );
	tl.to( '#cols, #count', { opacity: 1, duration: 0.3 }, back );
	tl.to( '#count-more, #extra, .ghost', { opacity: 0, duration: 0.3 }, back );

	for ( let k = 1; k < N; k ++ ) {

		tl.to( `#h${ k }`, { attr: { cx: px( more[ k ][ 0 ] ) }, duration: 0.5, ease: 'power2.inOut' }, add );
		tl.to( `#h${ k }`, { attr: { cx: px( points[ k ][ 0 ] ) }, duration: 0.5, ease: 'power2.inOut' }, back );

	}

}
