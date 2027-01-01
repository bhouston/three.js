// Five easing curves, each a remapping of time: how far through the animation goes in, and how far the object has moved
// comes out. Linear, a cubic ease in, a cubic ease out, smoothstep, and an ease out that overshoots (Penner's "back").
// A plot shows each curve with a dot at the current time, and under it a dot crosses the screen at the remapped position.

import { C, circle, group, line, path, text } from '../shared/draw.js';

const BACK = 1.70158; // Penner's constant: an overshoot of a tenth

const EASES = [
	[ 'linear', ( t ) => t ],
	[ 'ease in', ( t ) => t ** 3 ],
	[ 'ease out', ( t ) => 1 - ( 1 - t ) ** 3 ],
	[ 'S curve', ( t ) => t * t * ( 3 - 2 * t ) ],
	[ 'overshoot', ( t ) => 1 + ( BACK + 1 ) * ( t - 1 ) ** 3 + BACK * ( t - 1 ) ** 2 ],
];

const PLOT = { x: 200, y: 880, w: 560, h: 360 }, ROW = { x: 330, w: 540, y: 975, gap: 54 }; // the plot, and the rows of moving dots
const HERO = 0.3, PIECES = 16; // the time of the first frame; a run is tweened in PIECES pieces

const px = ( t ) => PLOT.x + t * PLOT.w, py = ( v ) => PLOT.y - v * PLOT.h, rx = ( v ) => ROW.x + v * ROW.w, ry = ( i ) => ROW.y + i * ROW.gap;
const one = ( v ) => + v.toFixed( 1 );

export default function ( d ) {

	const { tl } = d, colors = [ C.ink, C.bounce, C.good, C.sun, C.warn ];
	const slope = ( f, t ) => ( f( Math.min( 1, t + 1e-6 ) ) - f( Math.max( 0, t - 1e-6 ) ) ) / ( Math.min( 1, t + 1e-6 ) - Math.max( 0, t - 1e-6 ) );
	const [ linear, easeIn, easeOut, both, overshoot ] = EASES.map( ( [ , f ] ) => f ), peak = Math.max( ...Array.from( { length: 101 }, ( _, i ) => overshoot( i / 100 ) ) );

	if ( EASES.some( ( [ , f ] ) => Math.abs( f( 0 ) ) > 1e-12 || Math.abs( f( 1 ) - 1 ) > 1e-12 ) ) throw new Error( 'easing-curves: a curve does not go from zero to one.' );
	if ( Math.abs( slope( linear, 0.2 ) - slope( linear, 0.9 ) ) > 1e-6 ) throw new Error( 'easing-curves: the straight line is not a constant speed.' );
	if ( slope( easeIn, 0 ) > 1e-3 || slope( easeIn, 1 ) < 1 ) throw new Error( 'easing-curves: ease in does not start flat.' );
	if ( slope( easeOut, 1 ) > 1e-3 || slope( easeOut, 0 ) < 1 ) throw new Error( 'easing-curves: ease out does not end flat.' );
	if ( slope( both, 0 ) > 1e-3 || slope( both, 1 ) > 1e-3 ) throw new Error( 'easing-curves: the S curve is not flat at both ends.' );
	if ( peak < 1.05 || peak > 1.2 ) throw new Error( 'easing-curves: the last curve does not overshoot past one and settle.' );

	d.add(
		group( 'axes', [
			path( `M ${ PLOT.x } ${ py( 1 ) - 30 } V ${ PLOT.y } H ${ PLOT.x + PLOT.w + 20 }`, { stroke: C.dim, sw: 5 } ),
			line( PLOT.x, py( 1 ), PLOT.x + PLOT.w, py( 1 ), { stroke: C.faint, sw: 4, dash: '8 12' } ),
			line( px( 1 ), PLOT.y, px( 1 ), py( 1 ), { stroke: C.faint, sw: 4, dash: '8 12' } ),
			group( 'ends', [
				text( PLOT.x - 24, PLOT.y + 14, '0', { size: 42, weight: 700, anchor: 'end' } ), text( PLOT.x - 24, py( 1 ) + 14, '1', { size: 42, weight: 700, anchor: 'end' } ),
				text( px( 1 ), PLOT.y + 56, '1', { size: 42, weight: 700, anchor: 'middle' } ),
			] ),
			text( PLOT.x + PLOT.w + 40, PLOT.y + 14, 'time', { id: 'in', size: 42, weight: 700, fill: C.dim } ),
			text( PLOT.x + PLOT.w + 40, py( 1 ) + 14, 'moved', { id: 'out', size: 42, weight: 700, fill: C.dim } ),
		] ),
		`<line id="head" x1="${ px( HERO ) }" y1="${ PLOT.y }" x2="${ px( HERO ) }" y2="${ py( 1 ) }" stroke="${ C.dim }" stroke-width="5" stroke-dasharray="6 12" />`,
		line( rx( 0 ), ry( 0 ) - 30, rx( 0 ), ry( 4 ) + 22, { stroke: C.faint, sw: 4 } ), line( rx( 1 ), ry( 0 ) - 30, rx( 1 ), ry( 4 ) + 22, { stroke: C.faint, sw: 4 } ),
		EASES.map( ( [ name, f ], i ) => [
			group( 'curve' + i, [
				path( 'M ' + Array.from( { length: 61 }, ( _, k ) => `${ px( k / 60 ).toFixed( 1 ) } ${ py( f( k / 60 ) ).toFixed( 1 ) }` ).join( ' L ' ), { stroke: colors[ i ], sw: 8 } ),
				circle( px( HERO ), py( f( HERO ) ), 15, { id: 'on' + i, fill: colors[ i ], stroke: C.ground, sw: 4 } ),
			], { cls: 'curve' } ),
			group( 'row' + i, [
				text( 90, ry( i ) + 14, name, { size: 40, weight: 700, fill: colors[ i ] } ),
				circle( rx( f( HERO ) ), ry( i ), 20, { id: 'mover' + i, fill: colors[ i ] } ),
			], { cls: 'row' } ),
		] ),
	);

	// puts time at `u` for the curves `which`
	const place = ( which, u ) => [[ '#head', { x1: one( px( u ) ), x2: one( px( u ) ) } ], ...which.flatMap( ( i ) => [[ '#on' + i, { cx: one( px( u ) ), cy: one( py( EASES[ i ][ 1 ]( u ) ) ) } ], [ '#mover' + i, { cx: one( rx( EASES[ i ][ 1 ]( u ) ) ) } ]] ) ];

	// time runs from `from` to `to` at a constant rate, and the dots of the curves `which` are moved by them
	function run( which, from, to, at, until ) {

		const duration = ( until - at ) / PIECES;

		place( which, from ).forEach( ( [ id, attr ] ) => tl.set( id, { attr }, at ) );

		for ( let k = 1; k <= PIECES; k ++ ) place( which, from + ( to - from ) * k / PIECES ).forEach( ( [ id, attr ] ) => tl.to( id, { attr, duration, ease: 'none' }, at + ( k - 1 ) * duration ) );

	}

	const all = [ 0, 1, 2, 3, 4 ], nothing = d.cue( 'Nothing real' ), fixes = d.cue( 'An easing curve' ), feed = d.cue( 'Feed in' ), back = d.cue( 'get back' ), same = d.cue( 'Same motion' );
	const told = [ d.cue( 'A straight line' ), d.cue( 'A curve that starts' ), d.cue( 'One that ends' ), d.cue( 'Use both' ), d.cue( 'Overshoot past' ), same ];

	// a constant speed, alone
	tl.to( '#axes, #head, .curve, #row1, #row2, #row3, #row4', { opacity: 0, duration: 0.3 }, 0.3 );
	run( [ 0 ], 0, 1, 0.7, 2.6 );
	run( [ 0 ], 1, 0, nothing + 0.2, fixes - 0.4 );

	// time in, distance out
	tl.to( '#axes', { opacity: 1, duration: 0.4 }, fixes + 0.3 );
	tl.to( '#head', { opacity: 1, duration: 0.3 }, feed );
	tl.pulse( '#in', feed, { amount: 1.2 } );
	run( [ 0 ], 0, 1, feed + 0.3, back - 0.3 );
	tl.pulse( '#ends', d.cue( 'zero to one' ), { amount: 1.1 } );
	tl.pulse( '#out', back + 0.3, { amount: 1.2 } );

	// one curve after another
	all.forEach( ( i ) => {

		tl.to( `#curve${ i }, #row${ i }`, { opacity: 1, duration: 0.3 }, told[ i ] );
		run( [ i ], 0, 1, told[ i ] + ( i === 0 ? 0.4 : 0.9 ), told[ i + 1 ] - 0.3 );
		if ( i < 4 ) tl.to( `#curve${ i }, #row${ i }`, { opacity: 0.25, duration: 0.3 }, told[ i + 1 ] - 0.1 );

	} );

	// all of them at once, and the first picture
	tl.to( '.curve, .row', { opacity: 1, duration: 0.2 }, same - 0.1 );
	run( all, 0, 1, same + 0.1, d.end - 0.5 );
	run( all, 0, HERO, d.end - 0.45, d.end - 0.1 );

}
