// The double cover of rotations by unit quaternions. On the left, the circle of the quaternions that turn about one
// axis, where a rotation is at half its angle: q and −q are opposite ends of a diameter. On the right, an arm turned by
// them. Both give the same pose. Then the blend from a pose p to that rotation, by slerp: to q it is a short arc and a
// small turn of the arm, to −q it is the long arc and nearly a full spin. All of it is computed with quaternions.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const QC = [ 305, 800 ], QR = 200; // the circle of quaternions
const AC = [ 775, 800 ], ARM = 160, TRAIL = 205; // the pivot of the arm, its length and the radius of the path of its hand
const FROM = 60, TO = 120; // the two poses, in degrees about the axis
const PIECES = 30; // straight pieces of a tween of a blend

const rad = ( deg ) => deg * Math.PI / 180;
const f = ( v ) => v.toFixed( 1 );
const dot4 = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ] + a[ 3 ] * b[ 3 ];

// quaternions, as x, y, z, w
const about = ( axis, deg ) => [ ...axis.map( ( c ) => c * Math.sin( rad( deg ) / 2 ) ), Math.cos( rad( deg ) / 2 ) ];
const mul = ( a, b ) => [
	a[ 3 ] * b[ 0 ] + a[ 0 ] * b[ 3 ] + a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ],
	a[ 3 ] * b[ 1 ] - a[ 0 ] * b[ 2 ] + a[ 1 ] * b[ 3 ] + a[ 2 ] * b[ 0 ],
	a[ 3 ] * b[ 2 ] + a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] + a[ 2 ] * b[ 3 ],
	a[ 3 ] * b[ 3 ] - a[ 0 ] * b[ 0 ] - a[ 1 ] * b[ 1 ] - a[ 2 ] * b[ 2 ],
];
const conjugate = ( q ) => [ - q[ 0 ], - q[ 1 ], - q[ 2 ], q[ 3 ] ];
const rotate = ( q, v ) => mul( mul( q, [ ...v, 0 ] ), conjugate( q ) ).slice( 0, 3 );

// Spherical linear interpolation, as Shoemake 1985 writes it: with no flip of b.
function slerp( a, b, t ) {

	const angle = Math.acos( Math.max( - 1, Math.min( 1, dot4( a, b ) ) ) );
	return a.map( ( c, i ) => ( c * Math.sin( ( 1 - t ) * angle ) + b[ i ] * Math.sin( t * angle ) ) / Math.sin( angle ) );

}

export default function ( d ) {

	const { tl } = d, p = about( [ 0, 0, 1 ], FROM ), q = about( [ 0, 0, 1 ], TO ), minus = q.map( ( c ) => - c );

	// q and −q turn a vector the same
	for ( const v of [[ 1, 0, 0 ], [ 0.3, - 0.8, 0.52 ], [ - 0.6, 0.1, 0.79 ]] ) if ( Math.hypot( ...rotate( q, v ).map( ( c, i ) => c - rotate( minus, v )[ i ] ) ) > 1e-12 ) throw new Error( 'quaternion-double-cover: q and −q do not give the same rotation.' );
	if ( dot4( p, q ) <= 0 || dot4( p, minus ) >= 0 ) throw new Error( 'quaternion-double-cover: the dot products do not tell the near quaternion from the far one.' );

	// A blend from p: the quaternions of its steps, and the angle of the arm at each, in degrees and without jumps.
	function blend( target ) {

		const steps = Array.from( { length: PIECES + 1 }, ( _, i ) => slerp( p, target, i / PIECES ) ), angles = [];

		for ( const step of steps ) {

			if ( Math.abs( Math.hypot( ...step ) - 1 ) > 1e-12 || Math.abs( step[ 0 ] ) + Math.abs( step[ 1 ] ) > 1e-12 ) throw new Error( 'quaternion-double-cover: a blend leaves the circle.' );

			const [ x, y ] = rotate( step, [ 1, 0, 0 ] ), angle = Math.atan2( y, x ) * 180 / Math.PI, last = angles.at( - 1 ) ?? angle;

			angles.push( angle + 360 * Math.round( ( last - angle ) / 360 ) );

		}

		return { steps, angles, turn: Math.abs( angles.at( - 1 ) - angles[ 0 ] ) };

	}

	const near = blend( q ), far = blend( minus );

	if ( Math.abs( near.turn - ( TO - FROM ) ) > 1e-9 || near.turn > 90 ) throw new Error( 'quaternion-double-cover: the blend to the near quaternion is not the small turn.' );
	if ( Math.abs( far.turn + near.turn - 360 ) > 1e-9 || far.turn < 270 ) throw new Error( 'quaternion-double-cover: the blend to the far quaternion is not nearly a full spin.' );
	if ( Math.abs( ( ( far.angles.at( - 1 ) - near.angles.at( - 1 ) ) % 360 + 360 ) % 360 ) > 1e-9 ) throw new Error( 'quaternion-double-cover: the two blends do not end in the same pose.' );

	// on the screen
	const onCircle = ( s, r = QR ) => [ QC[ 0 ] + r * s[ 3 ], QC[ 1 ] - r * s[ 2 ] ]; // a quaternion about the axis: its w across, its z up
	const onTrail = ( deg, r = TRAIL ) => [ AC[ 0 ] + r * Math.cos( rad( deg ) ), AC[ 1 ] - r * Math.sin( rad( deg ) ) ];
	const through = ( points ) => 'M ' + points.map( ( point ) => point.map( f ).join( ' ' ) ).join( ' L ' );

	// A path that a timeline draws, shown whole at first, and the arrow head at its end.
	function trail( id, points, stroke ) {

		const [ x, y ] = points.at( - 1 ), [ px, py ] = points.at( - 2 ), length = Math.hypot( x - px, y - py ), tx = ( x - px ) / length, ty = ( y - py ) / length, h = 34;

		return group( 'g' + id, [
			path( through( points.slice( 0, - 1 ) ), { id, stroke, sw: 12, pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 0, 'stroke-linecap': 'butt' } ),
			polygon( [[ x + tx * 6, y + ty * 6 ], [ x - tx * h - ty * h * 0.6, y - ty * h + tx * h * 0.6 ], [ x - tx * h + ty * h * 0.6, y - ty * h - tx * h * 0.6 ]], { id: 'h' + id, fill: stroke } ),
		] );

	}

	// The arm, turned by a quaternion: from the pivot to the hand, with a bend at the elbow.
	const pose = ( s ) => [[ 0, 0, 0 ], [ 0.5, - 0.14, 0 ], [ 1, 0, 0 ]].map( ( point ) => rotate( s, point ) ).map( ( [ x, y ] ) => [ AC[ 0 ] + ARM * x, AC[ 1 ] - ARM * y ] );
	const arm = ( id, s, stroke, opts = {}, hand = { fill: stroke }, r = 20 ) => group( id, [ path( through( pose( s ) ), { stroke, sw: 18, ...opts } ), circle( ...pose( s )[ 2 ], r, hand ) ] );
	const point = ( id, s, name, fill ) => group( id, [
		circle( ...onCircle( s ), 17, { fill, stroke: C.ground, sw: 5 } ),
		text( onCircle( s, QR + 52 )[ 0 ], onCircle( s, QR + 52 )[ 1 ] + 17, name, { size: 50, weight: 700, anchor: 'middle', fill } ),
	] );

	const across = [ - p[ 2 ], p[ 3 ] ]; // the diameter at right angles to p, as w and z: it parts the quaternions near p from those far from it
	const identity = [ 0, 0, 0, 1 ], half = Array.from( { length: 25 }, ( _, i ) => onCircle( about( [ 0, 0, 1 ], FROM - 180 + i * 15 ) ) );

	d.add(
		text( QC[ 0 ], 540, 'quaternions', { size: 42, weight: 700, anchor: 'middle', fill: C.dim } ),
		text( AC[ 0 ], 540, 'rotation', { size: 42, weight: 700, anchor: 'middle', fill: C.dim } ),

		// the circle of quaternions
		group( 'half', [
			polygon( half, { fill: C.panel } ),
			line( QC[ 0 ] - ( QR + 30 ) * across[ 0 ], QC[ 1 ] + ( QR + 30 ) * across[ 1 ], QC[ 0 ] + ( QR + 30 ) * across[ 0 ], QC[ 1 ] - ( QR + 30 ) * across[ 1 ], { stroke: C.dim, sw: 5, dash: '4 14' } ),
		] ),
		circle( ...QC, QR, { fill: 'none', stroke: C.faint, sw: 6 } ),
		line( ...onCircle( q ), ...onCircle( minus ), { id: 'dia', stroke: C.ink, sw: 5, dash: '4 14' } ),
		trail( 'longL', far.steps.map( ( s ) => onCircle( s ) ), C.warn ),
		trail( 'shortL', near.steps.map( ( s ) => onCircle( s ) ), C.good ),
		point( 'pn', minus, '−q', C.bounce ),
		point( 'pq', q, 'q', C.sun ),
		point( 'pp', p, 'p', C.ink ),
		circle( ...onCircle( p ), 26, { id: 'mk', fill: 'none', stroke: C.ink, sw: 7 } ),

		// the arm
		circle( ...AC, TRAIL, { fill: 'none', stroke: C.edge, sw: 5 } ),
		trail( 'longR', far.angles.map( ( angle ) => onTrail( angle ) ), C.warn ),
		trail( 'shortR', near.angles.map( ( angle ) => onTrail( angle ) ), C.good ),
		arm( 'rest', identity, C.faint ),
		arm( 'ghost', p, C.faint ),
		group( 'arm', [ arm( null, identity, C.ink ) ] ),
		arm( 'twin', minus, C.bounce, { sw: 7, dash: '2 16' }, { fill: 'none', stroke: C.bounce, sw: 7 }, 30 ),
		circle( ...AC, 15, { fill: C.ink } ),

		// under them
		group( 'legend', [
			line( 130, 1124, 210, 1124, { stroke: C.warn, sw: 12 } ), text( 230, 1140, 'long way', { size: 46, weight: 700, fill: C.warn } ),
			line( 590, 1124, 670, 1124, { stroke: C.good, sw: 12 } ), text( 690, 1140, 'short way', { size: 46, weight: 700, fill: C.good } ),
		] ),
		group( 'same', [ rect( 270, 1080, 540, 104, { fill: C.panel, stroke: C.good, sw: 5, rx: 14 } ), text( 540, 1150, 'same pose', { size: 52, weight: 700, anchor: 'middle', fill: C.good } ) ] ),
		[[ 'neg', '−q', dot4( p, minus ), C.warn ], [ 'pos', 'q', dot4( p, q ), C.good ]].map( ( [ id, name, value, fill ] ) => group( id, [
			rect( 230, 1080, 620, 104, { fill: C.panel, stroke: fill, sw: 5, rx: 14 } ),
			text( 540, 1150, `p · ${ name } = ${ value < 0 ? '−' : '+' }${ Math.abs( value ).toFixed( 2 ) }`, { size: 52, weight: 700, anchor: 'middle', mono: true, fill } ),
		] ) ),
	);

	// The arm and the mark on the circle go back to p, unseen.
	function rewind( at ) {

		const [ cx, cy ] = onCircle( p );

		tl.to( '#arm, #mk', { opacity: 0, duration: 0.15 }, at );
		tl.set( '#arm', { rotation: - FROM }, at + 0.2 );
		tl.set( '#mk', { attr: { cx, cy } }, at + 0.2 );
		tl.to( '#arm, #mk', { opacity: 1, duration: 0.2 }, at + 0.25 );

	}

	// A blend, from `at` to `until`: the arm turns, the mark goes round the circle and the two paths are drawn.
	function play( { steps, angles }, ids, at, until ) {

		const duration = ( until - at ) / PIECES;

		for ( const id of ids ) {

			tl.set( `#${ id }`, { strokeDashoffset: 1 }, at - 0.1 );
			tl.set( `#h${ id }`, { opacity: 0 }, at - 0.1 );
			tl.to( `#g${ id }`, { opacity: 1, duration: 0.05 }, at - 0.05 );
			tl.to( `#${ id }`, { strokeDashoffset: 0, duration: until - at, ease: 'none' }, at );
			tl.to( `#h${ id }`, { opacity: 1, duration: 0.15 }, until - 0.1 );

		}

		for ( let i = 1; i <= PIECES; i ++ ) {

			const [ cx, cy ] = onCircle( steps[ i ] ), t = at + ( i - 1 ) * duration;

			tl.to( '#arm', { rotation: - angles[ i ], duration, ease: 'none' }, t );
			tl.to( '#mk', { attr: { cx, cy }, duration, ease: 'none' }, t );

		}

	}

	const either = d.cue( 'with either one' ), harmless = d.cue( 'That seems harmless' ), until = d.cue( 'until you blend' ), opposite = d.cue( 'If they sit' ), long = d.cue( 'the blend takes' ), fix = d.cue( 'The fix' ), dotted = d.cue( 'if the dot product' ), flip = d.cue( 'flip one' ), forget = d.cue( 'Forget it' ), whips = d.cue( 'suddenly whips' );
	const fade = { duration: 0.3 };

	tl.set( '#arm', { rotation: - far.angles.at( - 1 ), svgOrigin: AC.join( ' ' ) }, 0 );
	tl.set( '#mk, #dia, #rest, #twin, #same, #neg, #pos', { opacity: 0 }, 0 );

	// q and −q: one pose
	tl.to( '#pp, #half, #glongL, #gshortL, #glongR, #gshortR, #ghost, #legend', { opacity: 0, ...fade }, 0.5 );
	tl.to( '#dia', { opacity: 1, ...fade }, d.cue( 'q, and' ) );
	tl.pulse( '#pq', d.cue( 'q, and' ), { amount: 1.3 } );
	tl.pulse( '#pn', d.cue( 'minus q' ), { amount: 1.3 } );
	tl.to( '#rest', { opacity: 1, ...fade }, d.cue( 'Rotate a vector' ) );
	tl.pulse( '#pq', either, { amount: 1.3 } );
	tl.pulse( '#pn', either + 0.6, { amount: 1.3 } );
	tl.to( '#twin', { opacity: 1, ...fade }, either + 0.6 );
	tl.to( '#same', { opacity: 1, ...fade }, d.cue( 'exactly the same' ) );

	// a blend from p, to q: a small turn
	tl.to( '#same, #twin, #rest, #dia', { opacity: 0, ...fade }, harmless + 0.4 );
	rewind( until - 0.4 );
	tl.to( '#pp, #ghost', { opacity: 1, ...fade }, until - 0.2 );
	play( near, [ 'shortL', 'shortR' ], until + 0.5, opposite - 0.4 );

	// and to −q, on the far side: the long way round
	tl.to( '#gshortL, #gshortR', { opacity: 0, ...fade }, opposite - 0.1 );
	tl.to( '#pq', { opacity: 0.3, ...fade }, opposite );
	tl.to( '#half', { opacity: 1, ...fade }, opposite );
	rewind( opposite + 0.2 );
	tl.pulse( '#pp, #pn', d.cue( 'opposite sides' ), { amount: 1.3 } );
	play( far, [ 'longL', 'longR' ], long + 0.2, fix - 0.5 );

	// the fix: the dot product is negative, so −q is flipped to q
	tl.to( '#neg', { opacity: 1, ...fade }, dotted );
	tl.pulse( '#neg', d.cue( 'is negative' ), { amount: 1.06 } );
	tl.to( '#glongL, #glongR', { opacity: 0, ...fade }, flip - 0.5 );
	rewind( flip - 0.5 );
	tl.to( '#neg', { opacity: 0, duration: 0.2 }, flip );
	tl.to( '#pos', { opacity: 1, duration: 0.2 }, flip + 0.2 );
	tl.to( '#pn', { opacity: 0.3, ...fade }, flip );
	tl.to( '#pq', { opacity: 1, ...fade }, flip );
	tl.pulse( '#pq', flip + 0.1, { amount: 1.3 } );
	play( near, [ 'shortL', 'shortR' ], flip + 0.5, forget - 0.2 );

	// without it: back to the first picture
	tl.to( '#pos', { opacity: 0, ...fade }, forget );
	tl.to( '#pn', { opacity: 1, ...fade }, forget );
	tl.to( '#gshortR, #gshortL', { opacity: 0.999, ...fade }, forget );
	rewind( forget + 0.3 );
	play( far, [ 'longL', 'longR' ], whips, whips + 0.8 );
	tl.to( '#mk', { opacity: 0, ...fade }, whips + 0.9 );
	tl.to( '#legend', { opacity: 1, ...fade }, whips + 0.9 );

}
