// A limb of two bones. First its two angles are turned and the hand goes where they take it: forward kinematics. Then a
// target is set and the angles are solved from it by the law of cosines, on the triangle of the two bones and the distance
// to the target, while the target moves. Then a chain of four bones reaches a target by cyclic coordinate descent: one
// joint at a time, from the tip to the base, is turned so that the tip lines up with the target, again and again.

import { C, circle, group, line, path, text } from '../shared/draw.js';

const SHOULDER = [ 190, 900 ], A = 380, B = 340; // the limb, in pixels
const HANDLE = [ 800, 620 ], VIA = [ 380, 700 ], TARGET = [ 730, 1020 ]; // the target moves from the first to the last, pulled toward the second
const BASE = [ 150, 1120 ], LINK = 200, LINKS = 4, GOAL = [ 500, 600 ], SLOPE = - 20, NEAR = 3, STEP = 12; // the chain, straight at first; a turn is tweened in pieces of STEP degrees

const fmt = ( p ) => `${ p[ 0 ].toFixed( 1 ) } ${ p[ 1 ].toFixed( 1 ) }`;
const round = ( p ) => p.map( ( c ) => + c.toFixed( 1 ) );
const wrap = ( angle ) => Math.atan2( Math.sin( angle ), Math.cos( angle ) );

// Forward kinematics: the elbow and the hand, from the directions of the two bones.
function forward( upper, lower ) {

	const elbow = [ SHOULDER[ 0 ] + A * Math.cos( upper ), SHOULDER[ 1 ] + A * Math.sin( upper ) ];

	return { upper, lower, elbow, hand: [ elbow[ 0 ] + B * Math.cos( lower ), elbow[ 1 ] + B * Math.sin( lower ) ] };

}

// Inverse kinematics of two bones: the triangle of the bones and the distance to the target, solved by the law of cosines.
function solve( target ) {

	const reach = Math.hypot( target[ 0 ] - SHOULDER[ 0 ], target[ 1 ] - SHOULDER[ 1 ] );

	if ( reach >= A + B || reach <= Math.abs( A - B ) ) throw new Error( 'inverse-kinematics: the target is out of reach.' );

	const inside = Math.acos( ( A * A + B * B - reach * reach ) / ( 2 * A * B ) ); // the angle at the elbow
	const lift = Math.acos( ( A * A + reach * reach - B * B ) / ( 2 * A * reach ) ); // the angle at the shoulder, between the bone and the line to the target
	const upper = Math.atan2( target[ 1 ] - SHOULDER[ 1 ], target[ 0 ] - SHOULDER[ 0 ] ) - lift, pose = forward( upper, upper + Math.PI - inside );

	if ( Math.hypot( pose.hand[ 0 ] - target[ 0 ], pose.hand[ 1 ] - target[ 1 ] ) > 1e-6 ) throw new Error( 'inverse-kinematics: the hand misses the target.' );

	return { ...pose, inside };

}

export default function ( d ) {

	const { tl } = d, hero = solve( TARGET ), shape = ( pose ) => `M ${ fmt( SHOULDER ) } L ${ fmt( pose.elbow ) } L ${ fmt( pose.hand ) }`;
	const aside = ( p, q, by ) => { // beside the middle of a line

		const length = Math.hypot( q[ 0 ] - p[ 0 ], q[ 1 ] - p[ 1 ] );
		return [ ( p[ 0 ] + q[ 0 ] ) / 2 + ( q[ 1 ] - p[ 1 ] ) / length * by, ( p[ 1 ] + q[ 1 ] ) / 2 - ( q[ 0 ] - p[ 0 ] ) / length * by + 16 ];

	};

	// the angle at the elbow, between its two bones
	const toShoulder = Math.atan2( SHOULDER[ 1 ] - hero.elbow[ 1 ], SHOULDER[ 0 ] - hero.elbow[ 0 ] ), toHand = Math.atan2( hero.hand[ 1 ] - hero.elbow[ 1 ], hero.hand[ 0 ] - hero.elbow[ 0 ] );
	const corner = ( angle, r ) => [ hero.elbow[ 0 ] + r * Math.cos( angle ), hero.elbow[ 1 ] + r * Math.sin( angle ) ];

	if ( Math.abs( Math.abs( wrap( toShoulder - toHand ) ) - hero.inside ) > 1e-9 ) throw new Error( 'inverse-kinematics: the law of cosines does not give the angle at the elbow.' );

	d.add( group( 'limb', [
		group( 'reach', [
			line( ...SHOULDER, ...TARGET, { stroke: C.dim, sw: 6, dash: '14 14' } ),
			text( ...aside( SHOULDER, TARGET, - 44 ), 'd', { size: 52, weight: 700, anchor: 'middle', fill: C.dim, 'font-style': 'italic' } ),
		] ),
		group( 'sides', [
			text( ...aside( SHOULDER, hero.elbow, 44 ), 'a', { size: 52, weight: 700, anchor: 'middle', 'font-style': 'italic' } ),
			text( ...aside( hero.elbow, hero.hand, 44 ), 'b', { size: 52, weight: 700, anchor: 'middle', 'font-style': 'italic' } ),
		] ),
		path( `M ${ fmt( corner( toHand, 90 ) ) } A 90 90 0 0 ${ wrap( toShoulder - toHand ) > 0 ? 1 : 0 } ${ fmt( corner( toShoulder, 90 ) ) } L ${ fmt( hero.elbow ) } Z`, { id: 'angle', fill: C.warn, 'fill-opacity': 0.35, stroke: C.warn, sw: 6 } ),
		circle( ...TARGET, 34, { fill: 'none', stroke: C.good, sw: 9, cls: 'target' } ), circle( ...TARGET, 62, { fill: 'none', stroke: C.good, sw: 5, cls: 'target' } ),
		path( shape( hero ), { id: 'bones', stroke: C.ink, sw: 18 } ),
		circle( ...SHOULDER, 24, { fill: C.ground, stroke: C.ink, sw: 8 } ),
		circle( ...hero.elbow, 22, { id: 'elbow', fill: C.ground, stroke: C.ink, sw: 8 } ),
		circle( ...hero.hand, 22, { id: 'hand', fill: C.sun, stroke: C.ground, sw: 5 } ),
	] ) );

	// the limb goes from one pose to another, through the poses that `between` gives
	let pose = hero;

	function move( between, pieces, at, until ) {

		const duration = ( until - at ) / pieces;

		for ( let k = 1; k <= pieces; k ++ ) {

			const { now, target } = between( k / pieces ), t = at + ( k - 1 ) * duration, go = { duration, ease: 'none' };
			const [ ex, ey ] = round( now.elbow ), [ hx, hy ] = round( now.hand );

			tl.to( '#bones', { attr: { d: shape( now ) }, ...go }, t );
			tl.to( '#elbow', { attr: { cx: ex, cy: ey }, ...go }, t );
			tl.to( '#hand', { attr: { cx: hx, cy: hy }, ...go }, t );
			if ( target ) tl.to( '.target', { attr: { cx: + target[ 0 ].toFixed( 1 ), cy: + target[ 1 ].toFixed( 1 ) }, ...go }, t );

			pose = now;

		}

	}

	// forward: the two angles are turned, by `upper` and `lower` degrees
	function turn( upper, lower, at, until ) {

		const from = pose, rad = Math.PI / 180;

		move( ( u ) => ( { now: forward( from.upper + upper * rad * u, from.lower + ( upper + lower ) * rad * u ) } ), Math.ceil( Math.max( Math.abs( upper ), Math.abs( lower ) ) / STEP ), at, until );

	}

	const then = d.cue( 'then an elbow' ), that = d.cue( 'That is forward' ), put = d.cue( 'put the hand' ), work = d.cue( 'work out' ), inverse = d.cue( 'That is inverse' ), two = d.cue( 'the two bone lengths' );
	const distance = d.cue( 'the distance to' ), law = d.cue( 'the law of cosines' ), longer = d.cue( 'Longer chains' ), solved = d.cue( 'are solved' ), feet = d.cue( 'It is how' );

	// forward kinematics
	tl.to( '#reach, #sides, #angle, .target', { opacity: 0, duration: 0.25 }, 0.3 );
	turn( - 40, 0, 0.5, 1.1 );
	turn( 0, 60, then + 0.2, then + 0.8 );
	tl.pulse( '#hand', d.cue( 'the hand ends' ), { amount: 1.5 } );
	turn( 30, 0, that, that + 0.6 );
	turn( 0, - 80, that + 0.7, that + 1.4 );

	// inverse: a target, and the angles that reach it
	tl.set( '.target', { attr: { cx: HANDLE[ 0 ], cy: HANDLE[ 1 ] } }, put - 0.1 );
	tl.to( '.target', { opacity: 1, duration: 0.3 }, put + 0.3 );

	const loose = pose, reached = solve( HANDLE );

	move( ( u ) => ( { now: forward( loose.upper + ( reached.upper - loose.upper ) * u, loose.lower + ( reached.lower - loose.lower ) * u ) } ), 8, work, work + 1 );

	// the target moves, and the limb is solved again at every step
	const along = ( u ) => HANDLE.map( ( c, i ) => c * ( 1 - u ) * ( 1 - u ) + VIA[ i ] * 2 * u * ( 1 - u ) + TARGET[ i ] * u * u );

	move( ( u ) => ( { now: solve( along( u ) ), target: along( u ) } ), 20, inverse, two - 0.4 );

	// the triangle
	tl.to( '#sides', { opacity: 1, duration: 0.3 }, two );
	tl.to( '#reach', { opacity: 1, duration: 0.3 }, distance );
	tl.pulse( '#sides, #reach', d.cue( 'form a triangle' ), { amount: 1.08 } );
	tl.to( '#angle', { opacity: 1, duration: 0.3 }, law + 0.7 );

	// a longer chain, by cyclic coordinate descent
	const joints = Array.from( { length: LINKS + 1 }, ( _, i ) => [ BASE[ 0 ] + i * LINK * Math.cos( SLOPE * Math.PI / 180 ), BASE[ 1 ] + i * LINK * Math.sin( SLOPE * Math.PI / 180 ) ] ), poses = [ { joints: joints.map( ( p ) => [ ...p ] ), pivot: LINKS - 1 } ];
	const miss = () => Math.hypot( joints[ LINKS ][ 0 ] - GOAL[ 0 ], joints[ LINKS ][ 1 ] - GOAL[ 1 ] );

	for ( let pass = 0; pass < 6 && miss() > NEAR; pass ++ ) {

		for ( let j = LINKS - 1; j >= 0 && miss() > NEAR; j -- ) {

			// the turn about joint j that puts the tip on the line to the target
			const by = wrap( Math.atan2( GOAL[ 1 ] - joints[ j ][ 1 ], GOAL[ 0 ] - joints[ j ][ 0 ] ) - Math.atan2( joints[ LINKS ][ 1 ] - joints[ j ][ 1 ], joints[ LINKS ][ 0 ] - joints[ j ][ 0 ] ) );
			const pieces = Math.max( 1, Math.ceil( Math.abs( by ) * 180 / Math.PI / STEP ) ), before = joints.map( ( p ) => [ ...p ] );

			for ( let k = 1; k <= pieces; k ++ ) {

				const cos = Math.cos( by * k / pieces ), sin = Math.sin( by * k / pieces );

				for ( let i = j + 1; i <= LINKS; i ++ ) {

					const x = before[ i ][ 0 ] - before[ j ][ 0 ], y = before[ i ][ 1 ] - before[ j ][ 1 ];
					joints[ i ] = [ before[ j ][ 0 ] + x * cos - y * sin, before[ j ][ 1 ] + x * sin + y * cos ];

				}

				poses.push( { joints: joints.map( ( p ) => [ ...p ] ), pivot: j } );

			}

		}

	}

	if ( miss() > NEAR ) throw new Error( 'inverse-kinematics: the chain does not reach its target.' );

	const chain = ( p ) => 'M ' + p.joints.map( fmt ).join( ' L ' ), dots = ( p ) => p.joints.map( ( q ) => `M ${ fmt( q ) } l 0.01 0` ).join( ' ' );
	const pivotOf = ( p ) => round( p.joints[ p.pivot ] );

	d.add( group( 'chain', [
		`<line id="aim" x1="${ pivotOf( poses[ 0 ] )[ 0 ] }" y1="${ pivotOf( poses[ 0 ] )[ 1 ] }" x2="${ GOAL[ 0 ] }" y2="${ GOAL[ 1 ] }" stroke="${ C.dim }" stroke-width="5" stroke-dasharray="12 14" />`,
		circle( ...GOAL, 34, { fill: 'none', stroke: C.good, sw: 9 } ), circle( ...GOAL, 62, { fill: 'none', stroke: C.good, sw: 5 } ),
		path( chain( poses[ 0 ] ), { id: 'links', stroke: C.ink, sw: 18 } ),
		path( dots( poses[ 0 ] ), { id: 'joints', stroke: C.sun, sw: 34 } ),
		circle( ...pivotOf( poses[ 0 ] ), 34, { id: 'pivot', fill: 'none', stroke: C.warn, sw: 8 } ),
	] ) );

	tl.to( '#limb', { opacity: 0, duration: 0.3 }, longer - 0.2 );
	tl.show( '#chain', longer + 0.1 );

	const from = solved + 0.3, each = ( feet - 0.5 - from ) / ( poses.length - 1 );

	poses.slice( 1 ).forEach( ( p, i ) => {

		const t = from + i * each, [ x, y ] = pivotOf( p );

		if ( p.pivot !== poses[ i ].pivot || i === 0 ) {

			tl.set( '#pivot', { attr: { cx: x, cy: y } }, t );
			tl.set( '#aim', { attr: { x1: x, y1: y } }, t );

		}

		tl.to( '#links', { attr: { d: chain( p ) }, duration: each, ease: 'none' }, t );
		tl.to( '#joints', { attr: { d: dots( p ) }, duration: each, ease: 'none' }, t );

	} );

	tl.to( '#pivot, #aim', { opacity: 0, duration: 0.2 }, feet - 0.5 );

	// the limb on its target again: the first picture
	tl.hide( '#chain', feet - 0.2 );
	tl.to( '#limb', { opacity: 1, duration: 0.4 }, feet );

}
