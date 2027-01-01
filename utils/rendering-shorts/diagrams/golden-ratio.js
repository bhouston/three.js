// Points around a circle, each one fixed step from the last: by the golden ratio, where every point lands in the
// largest gap, and by a fraction, where they repeat. The positions and the gaps are computed, and the claim is checked.

import { C, circle, group, path, polygon, text } from '../shared/draw.js';

const TAU = Math.PI * 2, CX = 540, CY = 880, R = 320;
const STEP = ( Math.sqrt( 5 ) - 1 ) / 2, COUNT = 55, FIRST = 5, SLOW = 13; // the golden ratio, less one
const FRACTION = 2 / 5, LAPS = 10;

const fract = ( v ) => v - Math.floor( v );
const on = ( t, r = R ) => [ CX + r * Math.sin( t * TAU ), CY - r * Math.cos( t * TAU ) ]; // 0 is at the top, clockwise
const f = ( v ) => v.toFixed( 1 );

// The arc from t0 clockwise to t1.
function arc( t0, t1, r, opts ) {

	const [ x0, y0 ] = on( t0, r ), [ x1, y1 ] = on( t1, r );
	return path( `M ${ f( x0 ) } ${ f( y0 ) } A ${ r } ${ r } 0 ${ fract( t1 - t0 ) > 0.5 ? 1 : 0 } 1 ${ f( x1 ) } ${ f( y1 ) }`, { 'stroke-linecap': 'butt', ...opts } );

}

// The gap between the first `count` points of a step that the next point lands in, as [ start, length ]. It throws unless
// that is a largest gap: several can be as large.
function landingGap( step, count ) {

	const points = Array.from( { length: count }, ( _, i ) => fract( i * step ) ).sort( ( a, b ) => a - b );
	const gaps = points.map( ( t, i ) => [ t, ( points[ i + 1 ] ?? points[ 0 ] + 1 ) - t ] ), largest = Math.max( ...gaps.map( ( gap ) => gap[ 1 ] ) );
	const gap = gaps.find( ( [ start, length ] ) => fract( count * step - start ) < length );

	if ( gap[ 1 ] < largest - 1e-9 ) throw new Error( `golden-ratio: point ${ count } does not land in a largest gap.` );

	return gap;

}

// One step from point k - 1 to point k, inside the circle, with an arrow head.
function hop( k, step, id ) {

	const t0 = fract( ( k - 1 ) * step ), t1 = t0 + step, r = R - 60, [ x, y ] = on( t1 - 0.012, r ), a = t1 * TAU, tx = Math.cos( a ), ty = Math.sin( a ), h = 28;

	return group( id, [
		arc( t0 + 0.012, t1 - 0.03, r, { stroke: C.bounce, sw: 7 } ),
		polygon( [[ x, y ], [ x - tx * h - ty * h * 0.5, y - ty * h + tx * h * 0.5 ], [ x - tx * h + ty * h * 0.5, y - ty * h - tx * h * 0.5 ]], { fill: C.bounce } ),
	], { cls: 'hop' } );

}

export default function ( d ) {

	const { tl } = d, parts = [ circle( CX, CY, R, { fill: 'none', stroke: C.faint, sw: 6 } ) ];

	// the gap each of the first points lands in
	for ( let k = FIRST; k < SLOW; k ++ ) {

		const [ start, length ] = landingGap( STEP, k );

		parts.push( arc( start + 0.008, start + length - 0.008, R, { id: `gap${ k }`, stroke: C.sun, sw: 26, opacity: 0.45 } ) );

	}

	for ( let k = 1; k < SLOW; k ++ ) parts.push( hop( k, STEP, `hop${ k }` ) );
	for ( let k = 0; k < COUNT; k ++ ) parts.push( circle( ...on( fract( k * STEP ) ), 15, { id: `g${ k }`, fill: C.sun, stroke: C.ground, sw: 5, cls: k < FIRST ? 'first' : 'rest' } ) );

	// the fraction: the same five places, again and again
	const again = [];

	for ( let k = 0; k < LAPS; k ++ ) {

		if ( k > 0 ) again.push( hop( k, FRACTION, `turn${ k }` ) );
		again.push( circle( ...on( fract( k * FRACTION ) ), k < 5 ? 15 : 30, { id: `f${ k }`, fill: k < 5 ? C.warn : 'none', stroke: k < 5 ? C.ground : C.warn, sw: k < 5 ? 5 : 7 } ) );

	}

	const middle = ( id, big, small, fill ) => group( id, [ text( CX, CY + 10, big, { size: 84, weight: 900, mono: true, anchor: 'middle', fill } ), text( CX, CY + 76, small, { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ) ] );

	d.add( parts, again,
		middle( 'm-step', 'one step', 'each time', C.bounce ),
		middle( 'm-fraction', '2/5', 'repeats', C.warn ),
		middle( 'm-golden', '0.618…', 'the golden ratio', C.sun ),
		group( 'm-count', [ text( CX, CY + 10, '5', { id: 'n', size: 110, weight: 900, mono: true, anchor: 'middle', fill: C.sun } ), text( CX, CY + 76, 'points', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ) ] ),
	);

	const fraction = d.cue( 'Step by a simple fraction' ), golden = d.cue( 'Step by the golden ratio' ), stop = d.cue( 'Stop after any number' ), why = d.cue( 'That is why' );

	tl.set( '.rest, .hop, #m-step, #m-fraction, #m-golden, #m-count', { opacity: 0 }, 0 );
	for ( let k = FIRST + 1; k < SLOW; k ++ ) tl.set( `#gap${ k }`, { opacity: 0 }, 0 );
	for ( let k = 0; k < LAPS; k ++ ) tl.set( `#f${ k }`, { opacity: 0 }, 0 );

	// one point at a time: its gap, then the point in it. From "one fixed step" on, the step is drawn too.
	const pace = ( fraction - 1 ) / ( SLOW - FIRST ), stepped = d.cue( 'one fixed step' );

	for ( let k = FIRST; k < SLOW; k ++ ) {

		const land = 0.6 + ( k - FIRST ) * pace;

		tl.fromTo( `#g${ k }`, { opacity: 0, scale: 2.5, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power2.out', immediateRender: false }, land );
		tl.to( `#gap${ k }`, { opacity: 0, duration: 0.2 }, land );
		if ( k + 1 < SLOW ) tl.to( `#gap${ k + 1 }`, { opacity: 0.45, duration: 0.2 }, land + 0.25 );

		if ( land + pace > stepped ) {

			tl.to( `#hop${ k }`, { opacity: 1, duration: 0.2 }, land - 0.2 );
			tl.to( `#hop${ k }`, { opacity: 0, duration: 0.2 }, land + pace - 0.2 );

		}

	}

	tl.to( '#m-step', { opacity: 1, duration: 0.3 }, stepped );

	// the fraction
	tl.to( '.first, .rest, #m-step', { opacity: 0, duration: 0.3 }, fraction - 0.3 );
	tl.to( '#m-fraction', { opacity: 1, duration: 0.3 }, fraction );

	const lap = ( golden - fraction - 0.5 ) / LAPS;

	for ( let k = 0; k < LAPS; k ++ ) {

		tl.to( `#f${ k }`, { opacity: 1, duration: 0.15 }, fraction + 0.1 + k * lap );

		if ( k > 0 ) {

			tl.to( `#turn${ k }`, { opacity: 1, duration: 0.1 }, fraction + 0.1 + k * lap - 0.1 );
			tl.to( `#turn${ k }`, { opacity: 0, duration: 0.1 }, fraction + 0.1 + ( k + 1 ) * lap - 0.1 );

		}

	}

	// the golden ratio, to 55 points
	for ( let k = 0; k < LAPS; k ++ ) tl.to( `#f${ k }`, { opacity: 0, duration: 0.3 }, golden - 0.3 );
	tl.to( '#m-fraction', { opacity: 0, duration: 0.3 }, golden - 0.3 );
	tl.to( '#m-golden', { opacity: 1, duration: 0.3 }, golden );
	tl.to( '.first, .rest', { opacity: 1, duration: 0.2, stagger: ( why - golden - 1 ) / COUNT }, golden + 0.3 );
	tl.to( '#m-golden', { opacity: 0, duration: 0.3 }, stop - 0.3 );
	tl.to( '#m-count', { opacity: 1, duration: 0.3 }, stop );
	tl.count( '#n', stop, Math.round( ( stop - golden - 0.3 ) / ( why - golden - 1 ) * COUNT ), COUNT, { duration: why - 0.7 - stop, ease: 'none' } );

	// back to the first picture: five points, and the gap the sixth will land in
	tl.to( '.rest, #m-count', { opacity: 0, duration: 0.4 }, d.duration - 0.6 );
	tl.to( `#gap${ FIRST }`, { opacity: 0.45, duration: 0.3 }, d.duration - 0.4 );

}
