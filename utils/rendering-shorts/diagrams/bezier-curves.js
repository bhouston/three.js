// A cubic Bézier curve with its four control points, and de Casteljau's construction of one point of it: a point slides
// along each of the three lines of the control polygon by one fraction, the two lines that join those are slid along by
// the same fraction, and so is the one line that joins those. The construction is then run over the whole range of the
// fraction, and its last point is checked to be the point of the curve.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const P = [[ 130, 1070 ], [ 250, 625 ], [ 790, 610 ], [ 950, 1050 ]]; // the control points
const T = 0.4; // the fraction of the first and the last picture
const SLIDER = { x: 160, w: 760, y: 1165 };

const lerp = ( a, b, t ) => [ a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * t, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * t ];

// De Casteljau's algorithm, with a fraction for each of its three rounds, so that a round can be shown on its own.
function construct( t, second = t, third = t ) {

	const a = lerp( P[ 0 ], P[ 1 ], t ), b = lerp( P[ 1 ], P[ 2 ], t ), c = lerp( P[ 2 ], P[ 3 ], t );
	const d = lerp( a, b, second ), e = lerp( b, c, second ), f = lerp( d, e, third );

	return { a, b, c, d, e, f, t };

}

// the curve as a polynomial, to check the construction against
const bernstein = ( t ) => [ 0, 1 ].map( ( k ) => ( 1 - t ) ** 3 * P[ 0 ][ k ] + 3 * ( 1 - t ) ** 2 * t * P[ 1 ][ k ] + 3 * ( 1 - t ) * t ** 2 * P[ 2 ][ k ] + t ** 3 * P[ 3 ][ k ] );
const distance = ( a, b ) => Math.hypot( a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ] );

const SAMPLES = Array.from( { length: 101 }, ( _, i ) => construct( i / 100 ).f );

SAMPLES.forEach( ( f, i ) => {

	if ( distance( f, bernstein( i / 100 ) ) > 1e-9 ) throw new Error( 'bezier-curves: the construction does not give the point of the curve.' );

} );

if ( distance( SAMPLES[ 0 ], P[ 0 ] ) > 1e-9 || distance( SAMPLES[ 100 ], P[ 3 ] ) > 1e-9 ) throw new Error( 'bezier-curves: the curve does not start at the first point and end at the last.' );
if ( [ P[ 1 ], P[ 2 ] ].some( ( p ) => Math.min( ...SAMPLES.map( ( f ) => distance( f, p ) ) ) < 60 ) ) throw new Error( 'bezier-curves: the curve touches a point in between.' );

export default function ( d ) {

	const { tl } = d, hero = construct( T ), n = ( v ) => + v.toFixed( 1 );
	const dot = ( id, p, r, opts ) => circle( p[ 0 ], p[ 1 ], r, { id, cls: 'cons', stroke: C.ground, sw: 4, ...opts } );
	const join = ( id, a, b, stroke ) => `<line id="${ id }" class="cons" x1="${ n( a[ 0 ] ) }" y1="${ n( a[ 1 ] ) }" x2="${ n( b[ 0 ] ) }" y2="${ n( b[ 1 ] ) }" stroke="${ stroke }" stroke-width="7" stroke-linecap="round" />`;
	const knobX = ( t ) => SLIDER.x + SLIDER.w * t;

	d.add(
		path( 'M ' + P.map( ( p ) => p.join( ' ' ) ).join( ' L ' ), { stroke: C.dim, sw: 5, dash: '16 14' } ),
		path( 'M ' + SAMPLES.map( ( f ) => `${ n( f[ 0 ] ) } ${ n( f[ 1 ] ) }` ).join( ' L ' ), { id: 'curve', stroke: C.sun, sw: 12 } ),
		join( 'ab', hero.a, hero.b, C.bounce ), join( 'bc', hero.b, hero.c, C.bounce ), join( 'de', hero.d, hero.e, C.good ),
		P.map( ( p, i ) => circle( p[ 0 ], p[ 1 ], 20, { id: 'p' + i, fill: C.ink, stroke: C.ground, sw: 5 } ) ),
		dot( 'a', hero.a, 15, { fill: C.bounce } ), dot( 'b', hero.b, 15, { fill: C.bounce } ), dot( 'c', hero.c, 15, { fill: C.bounce } ),
		dot( 'd', hero.d, 15, { fill: C.good } ), dot( 'e', hero.e, 15, { fill: C.good } ),
		dot( 'f', hero.f, 22, { fill: C.ink, stroke: C.sun, sw: 8 } ),

		// the fraction
		group( 'slider', [
			line( SLIDER.x, SLIDER.y, SLIDER.x + SLIDER.w, SLIDER.y, { stroke: C.faint, sw: 8 } ),
			text( SLIDER.x - 42, SLIDER.y + 15, '0', { size: 42, weight: 700, fill: C.dim, anchor: 'middle' } ),
			text( SLIDER.x + SLIDER.w + 42, SLIDER.y + 15, '1', { size: 42, weight: 700, fill: C.dim, anchor: 'middle' } ),
			circle( knobX( T ), SLIDER.y, 20, { id: 'knob', fill: C.bounce, stroke: C.ground, sw: 5 } ),
		], { cls: 'cons' } ),

		group( 'name', [
			rect( 300, 440, 480, 96, { fill: C.panel, stroke: C.sun, sw: 4, rx: 16 } ),
			text( 540, 506, 'de Casteljau', { size: 56, weight: 700, anchor: 'middle' } ),
		] ),
	);

	// Moves the construction to `state` over `duration`, from wherever it is.
	const pose = ( at, state, duration, ease = 'none' ) => {

		const go = { duration, ease };

		for ( const key of [ 'a', 'b', 'c', 'd', 'e', 'f' ] ) tl.to( '#' + key, { attr: { cx: n( state[ key ][ 0 ] ), cy: n( state[ key ][ 1 ] ) }, ...go }, at );
		for ( const [ from, to ] of [ 'ab', 'bc', 'de' ] ) tl.to( '#' + from + to, { attr: { x1: n( state[ from ][ 0 ] ), y1: n( state[ from ][ 1 ] ), x2: n( state[ to ][ 0 ] ), y2: n( state[ to ][ 1 ] ) }, ...go }, at );

		tl.to( '#knob', { attr: { cx: n( knobX( state.t ) ) }, ...go }, at );

	};

	// Runs the whole construction from one fraction to another. Its points are not linear in the fraction, so it goes in pieces.
	const sweep = ( from, to, start, end, pieces = 24 ) => {

		for ( let i = 1; i <= pieces; i ++ ) {

			const u = i / pieces, smooth = u * u * ( 3 - 2 * u );
			pose( start + ( end - start ) * ( i - 1 ) / pieces, construct( from + ( to - from ) * smooth ), ( end - start ) / pieces );

		}

	};

	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at );
	const slide = d.cue( 'Slide along each' ), again = d.cue( 'slide again' ), more = d.cue( 'slide once more' ), onCurve = d.cue( 'that point is on' ), nothing = d.cue( 'Nothing but' );

	// the curve and its four points
	tl.to( '.cons', { opacity: 0, duration: 0.3 }, 1.9 );
	tl.pulse( '#p0', d.cue( 'starts at the first' ), { amount: 1.6 } );
	tl.pulse( '#p3', d.cue( 'ends at the last' ), { amount: 1.6 } );
	tl.pulse( '#p1, #p2', d.cue( 'pulled toward' ), { amount: 1.6 } );

	// one point of it, round by round: within a round every point moves in a straight line
	tl.to( '#curve', { opacity: 0.22, duration: 0.4 }, d.cue( 'Here is how' ) );
	pose( slide - 0.4, construct( 0, 0, 0 ), 0 );
	on( '#a, #b, #c, #slider', slide );
	pose( slide + 0.3, construct( T, 0, 0 ), d.cue( 'Join those,' ) - slide - 0.6, 'power1.inOut' );
	tl.pulse( '#knob', d.cue( 'same fraction' ), { amount: 1.5 } );
	on( '#ab, #bc', d.cue( 'Join those,' ) );
	on( '#d, #e', again - 0.1 );
	pose( again, construct( T, T, 0 ), 0.7, 'power1.inOut' );
	on( '#de', d.cue( 'Join those two' ) );
	on( '#f', more - 0.1 );
	pose( more, construct( T, T, T ), 0.7, 'power1.inOut' );
	on( '#curve', onCurve );
	tl.pulse( '#f', onCurve + 0.3, { amount: 1.5 } );

	// every point of it, and back to the first picture
	sweep( T, 1, nothing, nothing + 1.9 );
	sweep( 1, 0, nothing + 2.1, d.end - 2.3, 36 );
	sweep( 0, T, d.end - 2.1, d.end - 0.1 );
	tl.show( '#name', d.cue( 'de Casteljau' ), { y: - 20 } );
	tl.hide( '#name', d.end - 0.4 );

}
