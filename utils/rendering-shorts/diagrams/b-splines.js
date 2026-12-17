// One cubic Bézier curve, which changes everywhere when one of its control points moves, and a chain of them over a row
// of control points, with a corner at every join. Then the uniform cubic B-spline over the same row: the control points
// that a point of the curve blends, drawn as discs of the size of their weights; one control point moved, and the spans
// that change; the joins; and how far the curve stays from each control point. Last, a circle as a quadratic NURBS curve
// of nine weighted control points. Every curve is computed, and every claim is checked.

import { C, circle, group, line, path, text } from '../shared/draw.js';

// the row of control points
const OFFSETS = [ 205, 30, 230, - 20, 55, - 260, - 80, - 185, 125, - 5, 230, 45, 185 ];
const ROW = OFFSETS.map( ( offset, i ) => [ 110 + i * 71.5, 880 + offset ] );
const EDIT = 6, LIFT = 280, SPANS = ROW.length - 3, STEPS = 12;

// the single Bézier curve, and where its second control point goes
const BEZIER = [[ 150, 1050 ], [ 330, 650 ], [ 750, 650 ], [ 930, 1050 ]], BEZIER_TO = [ 470, 1010 ];

const distance = ( a, b ) => Math.hypot( a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ] );
const blend = ( points, weights ) => weights.reduce( ( p, w, k ) => [ p[ 0 ] + w * points[ k ][ 0 ], p[ 1 ] + w * points[ k ][ 1 ] ], [ 0, 0 ] );
const bezier = ( points, t ) => blend( points, [ ( 1 - t ) ** 3, 3 * ( 1 - t ) ** 2 * t, 3 * ( 1 - t ) * t ** 2, t ** 3 ] );

// The uniform cubic B-spline: span i blends control points i to i + 3 with these weights, and their first and second derivatives.
const basis = ( u ) => [ ( 1 - u ) ** 3 / 6, ( 3 * u ** 3 - 6 * u ** 2 + 4 ) / 6, ( - 3 * u ** 3 + 3 * u ** 2 + 3 * u + 1 ) / 6, u ** 3 / 6 ];
const basis1 = ( u ) => [ - ( ( 1 - u ) ** 2 ) / 2, ( 3 * u ** 2 - 4 * u ) / 2, ( - 3 * u ** 2 + 2 * u + 1 ) / 2, u ** 2 / 2 ];
const basis2 = ( u ) => [ 1 - u, 3 * u - 2, - 3 * u + 1, u ];
const spline = ( points, span, u, weights = basis ) => blend( points.slice( span, span + 4 ), weights( u ) );
const sampled = ( points, span ) => Array.from( { length: STEPS + 1 }, ( _, i ) => spline( points, span, i / STEPS ) );

const LIFTED = ROW.map( ( p, i ) => i === EDIT ? [ p[ 0 ], p[ 1 ] + LIFT ] : p );
const CHANGED = Array.from( { length: SPANS }, ( _, span ) => sampled( ROW, span ).some( ( p, i ) => distance( p, sampled( LIFTED, span )[ i ] ) > 0 ) );
const FIRST = CHANGED.indexOf( true ), LAST = CHANGED.lastIndexOf( true ), LOCAL = CHANGED.filter( Boolean ).length;

for ( let i = 0; i <= 20; i ++ ) {

	const weights = basis( i / 20 );
	if ( Math.abs( weights.reduce( ( a, b ) => a + b ) - 1 ) > 1e-12 || weights.some( ( w ) => w < 0 ) ) throw new Error( 'b-splines: the weights of a blend are not a share each of one.' );

}

if ( FIRST !== EDIT - 3 || LAST !== EDIT || LOCAL !== 4 || LOCAL > SPANS / 2 ) throw new Error( 'b-splines: the edit is not local.' );

for ( let span = 0; span + 1 < SPANS; span ++ ) for ( const weights of [ basis, basis1, basis2 ] ) {

	if ( distance( spline( ROW, span, 1, weights ), spline( ROW, span + 1, 0, weights ) ) > 1e-9 ) throw new Error( 'b-splines: two spans do not join smoothly.' );

}

// where the curve is nearest to each control point
const CURVE = Array.from( { length: SPANS }, ( _, span ) => sampled( ROW, span ) ).flat();
const NEAREST = ROW.map( ( p ) => CURVE.reduce( ( best, q ) => distance( p, q ) < distance( p, best ) ? q : best ) );

if ( ROW.some( ( p, i ) => distance( p, NEAREST[ i ] ) < 20 ) ) throw new Error( 'b-splines: the curve passes through a control point.' );

// the single Bézier curve changes everywhere but at its ends
const BEZIER_MOVED = BEZIER.map( ( p, i ) => i === 1 ? BEZIER_TO : p ), TS = Array.from( { length: 41 }, ( _, i ) => i / 40 );
const SHIFTS = TS.slice( 1, - 1 ).map( ( t ) => distance( bezier( BEZIER, t ), bezier( BEZIER_MOVED, t ) ) );

if ( SHIFTS.some( ( shift ) => shift === 0 ) || SHIFTS.filter( ( shift ) => shift > 4 ).length < 0.85 * SHIFTS.length ) throw new Error( 'b-splines: the Bézier curve does not change everywhere.' );

// a chain of Bézier curves over the row has a corner wherever two of them meet
const JOINS = [ 3, 6, 9 ], turn = ( i ) => Math.abs( Math.atan2( ROW[ i + 1 ][ 1 ] - ROW[ i ][ 1 ], ROW[ i + 1 ][ 0 ] - ROW[ i ][ 0 ] ) - Math.atan2( ROW[ i ][ 1 ] - ROW[ i - 1 ][ 1 ], ROW[ i ][ 0 ] - ROW[ i - 1 ][ 0 ] ) );

if ( JOINS.some( ( i ) => turn( i ) < 0.5 ) ) throw new Error( 'b-splines: the chain of Bézier curves has no corner at a join.' );

// The circle: a quadratic NURBS curve of nine control points on a square, the corners weighted by the cosine of 45 degrees.
const KNOTS = [ 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4 ], CORNER = Math.SQRT1_2;
const SQUARE = [[ 1, 0 ], [ 1, 1 ], [ 0, 1 ], [ - 1, 1 ], [ - 1, 0 ], [ - 1, - 1 ], [ 0, - 1 ], [ 1, - 1 ], [ 1, 0 ]];

// the Cox-de Boor recursion
function coxDeBoor( i, degree, u ) {

	if ( degree === 0 ) return KNOTS[ i ] <= u && u < KNOTS[ i + 1 ] ? 1 : 0;

	const a = KNOTS[ i + degree ] - KNOTS[ i ], b = KNOTS[ i + degree + 1 ] - KNOTS[ i + 1 ];
	return ( a > 0 ? ( u - KNOTS[ i ] ) / a * coxDeBoor( i, degree - 1, u ) : 0 ) + ( b > 0 ? ( KNOTS[ i + degree + 1 ] - u ) / b * coxDeBoor( i + 1, degree - 1, u ) : 0 );

}

function nurbs( u, corner ) {

	const weights = SQUARE.map( ( _, i ) => ( i % 2 === 1 ? corner : 1 ) * coxDeBoor( i, 2, u ) ), sum = weights.reduce( ( a, b ) => a + b );
	return blend( SQUARE, weights.map( ( w ) => w / sum ) );

}

const US = Array.from( { length: 120 }, ( _, i ) => i / 30 );

if ( US.some( ( u ) => Math.abs( Math.hypot( ...nurbs( u, CORNER ) ) - 1 ) > 1e-12 ) ) throw new Error( 'b-splines: the NURBS curve is not an exact circle.' );
if ( US.every( ( u ) => Math.abs( Math.hypot( ...nurbs( u, 1 ) ) - 1 ) < 0.01 ) ) throw new Error( 'b-splines: the circle does not need its weights.' );

export default function ( d ) {

	const { tl } = d, n = ( v ) => + v.toFixed( 1 );
	const trace = ( points ) => 'M ' + points.map( ( p ) => `${ n( p[ 0 ] ) } ${ n( p[ 1 ] ) }` ).join( ' L ' );
	const spans = ( points, from, to ) => trace( Array.from( { length: to - from + 1 }, ( _, k ) => sampled( points, from + k ) ).flat() );
	const title = ( id, content ) => text( 90, 510, content, { id, size: 64, weight: 700, head: true } );
	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );

	// one Bézier curve
	d.add( group( 'bz', [
		path( trace( TS.map( ( t ) => bezier( BEZIER, t ) ) ), { id: 'bzGhost', stroke: C.dim, sw: 6, dash: '6 16' } ),
		path( trace( BEZIER ), { id: 'bzPoly', stroke: C.dim, sw: 5, dash: '16 14' } ),
		path( trace( TS.map( ( t ) => bezier( BEZIER, t ) ) ), { id: 'bzCurve', stroke: C.bounce, sw: 11 } ),
		BEZIER.map( ( p, i ) => circle( p[ 0 ], p[ 1 ], 20, { id: 'bz' + i, fill: i === 1 ? C.warn : C.ink, stroke: C.ground, sw: 5 } ) ),
	] ) );

	// the row, with the discs of the blend under it
	const knots = Array.from( { length: SPANS + 1 }, ( _, i ) => i < SPANS ? spline( ROW, i, 0 ) : spline( ROW, SPANS - 1, 1 ) );
	const knotsLifted = knots.map( ( _, i ) => i < SPANS ? spline( LIFTED, i, 0 ) : spline( LIFTED, SPANS - 1, 1 ) );
	const radius = ( w ) => n( 64 * Math.sqrt( w ) ), share = ( s ) => ROW.map( ( _, i ) => {

		const span = Math.min( SPANS - 1, Math.floor( s ) ), k = i - span;
		return k >= 0 && k < 4 ? basis( s - span )[ k ] : 0;

	} ); // the weight of every control point at `s`, a span and a fraction of it

	const START = 1, STOP = 8;

	d.add(
		group( 'discs', ROW.map( ( p, i ) => circle( p[ 0 ], p[ 1 ], radius( share( START )[ i ] ), { id: 'disc' + i, fill: C.bounce, opacity: 0.6 } ) ) ),
		group( 'row', [
			path( trace( ROW ), { id: 'poly', stroke: C.dim, sw: 5, dash: '16 14' } ),
		] ),
		group( 'chain', [
			[ 0, 3, 6, 9 ].map( ( i ) => path( trace( TS.map( ( t ) => bezier( ROW.slice( i, i + 4 ), t ) ) ), { stroke: C.bounce, sw: 11 } ) ),
			group( 'kinks', JOINS.map( ( i ) => circle( ROW[ i ][ 0 ], ROW[ i ][ 1 ], 44, { fill: 'none', stroke: C.warn, sw: 7 } ) ) ),
		] ),
		group( 'spl', [
			path( spans( ROW, FIRST, LAST ), { id: 'ghost', stroke: C.dim, sw: 6, dash: '6 16' } ),
			path( spans( ROW, 0, FIRST - 1 ), { stroke: C.sun, sw: 11 } ),
			path( spans( ROW, LAST + 1, SPANS - 1 ), { stroke: C.sun, sw: 11 } ),
			path( spans( ROW, FIRST, LAST ), { id: 'mid', stroke: C.sun, sw: 11 } ),
			group( 'gaps', ROW.map( ( p, i ) => i > 0 && i < ROW.length - 1 ? line( p[ 0 ], p[ 1 ], NEAREST[ i ][ 0 ], NEAREST[ i ][ 1 ], { stroke: C.warn, sw: 8, cls: 'gap' } ) : '' ) ),
			group( 'knots', knots.map( ( p, i ) => circle( p[ 0 ], p[ 1 ], 11, { id: 'knot' + i, fill: C.ink, stroke: C.ground, sw: 4 } ) ) ),
			circle( ...spline( ROW, START, 0 ), 20, { id: 'pt', fill: C.ink, stroke: C.sun, sw: 8 } ),
		] ),
		group( 'points', ROW.map( ( p, i ) => circle( p[ 0 ], p[ 1 ], 15, { id: 'cp' + i, cls: 'cp', fill: C.ink, stroke: C.ground, sw: 4 } ) ) ),
		title( 'tBez', 'Bézier' ), title( 'tSpl', 'B-spline' ), title( 'tNurbs', 'NURBS' ),
		text( 990, 506, `${ LOCAL } of ${ SPANS } pieces move`, { id: 'local', size: 46, weight: 700, fill: C.bounce, anchor: 'end' } ),
	);

	// the circle
	const O = [ 540, 860 ], R = 232, at = ( [ x, y ] ) => [ O[ 0 ] + R * x, O[ 1 ] - R * y ];

	d.add( group( 'nurbs', [
		path( trace( SQUARE.map( at ) ), { stroke: C.dim, sw: 5, dash: '16 14' } ),
		path( trace( US.map( ( u ) => at( nurbs( u, CORNER ) ) ) ) + ' Z', { id: 'ring', stroke: C.sun, sw: 11, draw: true } ),
		SQUARE.slice( 1 ).map( ( p, i ) => circle( ...at( p ), 26 * ( i % 2 === 0 ? CORNER : 1 ), { fill: i % 2 === 0 ? C.bounce : C.ink, stroke: C.ground, sw: 4 } ) ),
		text( O[ 0 ] + R + 34, O[ 1 ] + 16, 'w = 1', { size: 46, weight: 700, mono: true } ),
		text( O[ 0 ] + R + 6, O[ 1 ] - R - 34, 'w = √2/2', { size: 46, weight: 700, mono: true, fill: C.bounce, anchor: 'middle' } ),
	] ) );

	const move = d.cue( 'move one' ), join = d.cue( 'joining many' ), fix = d.cue( 'B-splines fix' ), each = d.cue( 'each point on' ), edit = d.cue( 'So an edit' ), price = d.cue( 'The price' ), weight = d.cue( 'Add a weight' );

	tl.set( '#bz, #bzGhost, #chain, #kinks, #discs, #pt, #ghost, #gaps, #knots, #local, #tBez, #tNurbs, #nurbs', { opacity: 0 }, 0 );

	// one Bézier curve: a control point moves, and all of the curve with it
	off( '#row, #points, #spl, #tSpl', 0.6 );
	on( '#bz, #tBez', 0.8 );
	on( '#bzGhost', move );
	tl.to( '#bz1', { attr: { cx: BEZIER_TO[ 0 ], cy: BEZIER_TO[ 1 ] }, duration: 1, ease: 'power2.inOut' }, move + 0.1 );
	tl.to( '#bzPoly', { attr: { d: trace( BEZIER_MOVED ) }, duration: 1, ease: 'power2.inOut' }, move + 0.1 );
	tl.to( '#bzCurve', { attr: { d: trace( TS.map( ( t ) => bezier( BEZIER_MOVED, t ) ) ) }, duration: 1, ease: 'power2.inOut' }, move + 0.1 );

	// a chain of them over the row
	off( '#bz', join - 0.3 );
	on( '#row, #points, #chain', join );
	on( '#kinks', d.cue( 'smoothly takes' ) );
	tl.pulse( '#kinks', d.cue( 'smoothly takes' ) + 0.3, { amount: 1.06 } );

	// the B-spline over the same row
	off( '#chain, #tBez', fix - 0.2 );
	on( '#spl, #tSpl', fix );
	tl.pulse( '.cp', d.cue( 'One long row' ), { amount: 1.5 } );

	// a point of the curve, and the control points it blends
	on( '#discs, #pt', each );

	const pieces = ( STOP - START ) * 4, length = ( edit - 0.5 - each - 0.3 ) / pieces;

	for ( let i = 1; i <= pieces; i ++ ) {

		const s = START + i / 4, before = share( s - 0.25 ), now = share( s ), span = Math.min( SPANS - 1, Math.floor( s ) ), [ x, y ] = spline( ROW, span, s - span ), t = each + 0.3 + ( i - 1 ) * length;

		tl.to( '#pt', { attr: { cx: n( x ), cy: n( y ) }, duration: length, ease: 'none' }, t );
		ROW.forEach( ( _, k ) => {

			if ( before[ k ] > 0 || now[ k ] > 0 ) tl.to( '#disc' + k, { attr: { r: radius( now[ k ] ) }, duration: length, ease: 'none' }, t );

		} );

	}

	// one control point moves: a curve is linear in its control points, so every tween here is exact
	const shift = ( at, points, joints ) => {

		const go = { duration: 0.7, ease: 'power2.inOut' };

		tl.to( '#cp' + EDIT, { attr: { cy: points[ EDIT ][ 1 ] }, ...go }, at );
		tl.to( '#poly', { attr: { d: trace( points ) }, ...go }, at );
		tl.to( '#mid', { attr: { d: spans( points, FIRST, LAST ) }, ...go }, at );
		for ( let i = FIRST + 1; i <= LAST; i ++ ) tl.to( '#knot' + i, { attr: { cx: n( joints[ i ][ 0 ] ), cy: n( joints[ i ][ 1 ] ) }, ...go }, at );

	};

	off( '#discs, #pt', edit - 0.4 );
	on( '#ghost', edit );
	shift( edit + 0.1, LIFTED, knotsLifted );
	tl.to( '#mid', { stroke: C.bounce, duration: 0.3 }, edit + 0.1 );
	on( '#local', d.cue( 'stays local' ) );
	on( '#knots', d.cue( 'the pieces join' ) );
	tl.pulse( '#knots circle', d.cue( 'smoothly, automatically' ), { amount: 1.6 } );

	// it does not pass through its control points
	shift( price - 0.7, ROW, knots );
	tl.to( '#mid', { stroke: C.sun, duration: 0.3 }, price - 0.4 );
	off( '#ghost, #local, #knots', price - 0.4 );
	tl.to( '#gaps', { opacity: 1, duration: 0.01 }, price );
	tl.fromTo( '.gap', { opacity: 0 }, { opacity: 1, duration: 0.2, stagger: 0.07 }, d.cue( 'no longer passes' ) );

	// weights: a circle
	off( '#row, #points, #spl, #tSpl', weight - 0.3 );
	on( '#nurbs, #tNurbs', weight );
	tl.draw( '#ring', d.cue( 'which can draw' ), { duration: 1.2 } );

	// back to the first picture
	off( '#nurbs, #tNurbs', d.end - 0.5 );
	off( '#gaps', d.end - 0.5 );
	on( '#row, #points, #spl, #tSpl', d.end - 0.3 );

}
