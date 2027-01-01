// A paper plane turns from a pose A to a pose B, three ways, each computed: by blending the Euler angles of the two poses
// (its nose strays from the direct arc), by blending their matrices (it shrinks and skews), and by slerp (Shoemake 1985),
// which turns it about one fixed axis at a steady rate. Beside it, the two rotations as unit quaternions: the plane through
// both and the middle of the sphere of quaternions is laid, without stretching, into a sphere of three dimensions that
// stands for the one of four. The straight blend is the chord through the inside, slerp is the great arc on the surface.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const E0 = [ - 40, 30, - 30 ], E1 = [ 90, - 30, - 30 ]; // the two poses, as yaw, pitch and roll in degrees
const AZIMUTH = - 25, ELEVATION = 20; // where the plane is seen from, in degrees
const BIG = [[ 500, 775 ], 345 ], SMALL = [[ 815, 1010 ], 140 ]; // the plane alone, and beside the sphere: its middle and the pixels of a unit
const BALL = [ 400, 790 ], R = 300; // the sphere of quaternions
const LEAN = 60, TILT = - 10; // how far the middle of the arc is turned away from the viewer, and the tilt of the chord, in degrees
const PIECES = 24; // straight pieces of a tween of a blend

// the plane, nose along x: a wing, a fin and a body
const WING = [[ 0.55, 0, 0 ], [ - 0.6, 0, 0.75 ], [ - 0.6, 0, - 0.75 ]], FIN = [[ - 0.1, 0, 0 ], [ - 0.75, 0, 0 ], [ - 0.75, 0.5, 0 ]], TAIL = [ - 0.75, 0, 0 ], NOSE = [ 1, 0, 0 ];

const rad = ( deg ) => deg * Math.PI / 180;
const deg = ( r ) => r * 180 / Math.PI;
const f = ( v ) => v.toFixed( 1 );
const dot = ( a, b ) => a.reduce( ( sum, c, i ) => sum + c * b[ i ], 0 );
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const unit = ( v ) => v.map( ( c ) => c / Math.hypot( ...v ) );
const mix = ( a, b, ka, kb ) => a.map( ( c, i ) => c * ka + b[ i ] * kb );
const lerp = ( a, b, t ) => mix( a, b, 1 - t, t );

// quaternions, as x, y, z, w
const about = ( axis, turn ) => [ ...axis.map( ( c ) => c * Math.sin( rad( turn ) / 2 ) ), Math.cos( rad( turn ) / 2 ) ];
const mul = ( a, b ) => [
	a[ 3 ] * b[ 0 ] + a[ 0 ] * b[ 3 ] + a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ],
	a[ 3 ] * b[ 1 ] - a[ 0 ] * b[ 2 ] + a[ 1 ] * b[ 3 ] + a[ 2 ] * b[ 0 ],
	a[ 3 ] * b[ 2 ] + a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] + a[ 2 ] * b[ 3 ],
	a[ 3 ] * b[ 3 ] - a[ 0 ] * b[ 0 ] - a[ 1 ] * b[ 1 ] - a[ 2 ] * b[ 2 ],
];
const conjugate = ( q ) => [ - q[ 0 ], - q[ 1 ], - q[ 2 ], q[ 3 ] ];
const rotate = ( q, v ) => mul( mul( q, [ ...v, 0 ] ), conjugate( q ) ).slice( 0, 3 );
const fromEuler = ( [ yaw, pitch, roll ] ) => mul( mul( about( [ 0, 1, 0 ], yaw ), about( [ 1, 0, 0 ], - pitch ) ), about( [ 0, 0, 1 ], roll ) );

// Spherical linear interpolation, as Shoemake 1985 writes it.
function slerp( a, b, t ) {

	const angle = Math.acos( dot( a, b ) );
	return mix( a, b, Math.sin( ( 1 - t ) * angle ) / Math.sin( angle ), Math.sin( t * angle ) / Math.sin( angle ) );

}

// a pose as a matrix: its three columns
const matrix = ( q ) => [[ 1, 0, 0 ], [ 0, 1, 0 ], [ 0, 0, 1 ]].map( ( axis ) => rotate( q, axis ) );
const apply = ( m, p ) => [ 0, 1, 2 ].map( ( i ) => m[ 0 ][ i ] * p[ 0 ] + m[ 1 ][ i ] * p[ 1 ] + m[ 2 ][ i ] * p[ 2 ] );

// the view of the plane: orthographic
const TOWARD = [ Math.sin( rad( AZIMUTH ) ) * Math.cos( rad( ELEVATION ) ), Math.sin( rad( ELEVATION ) ), Math.cos( rad( AZIMUTH ) ) * Math.cos( rad( ELEVATION ) ) ];
const RIGHT = [ Math.cos( rad( AZIMUTH ) ), 0, - Math.sin( rad( AZIMUTH ) ) ], UP = cross( TOWARD, RIGHT );
const seen = ( [[ cx, cy ], k ] ) => ( p ) => [ cx + k * dot( p, RIGHT ), cy - k * dot( p, UP ) ];

const list = ( points ) => points.map( ( p ) => p.map( f ).join( ',' ) ).join( ' ' );
const through = ( points ) => 'M ' + points.map( ( p ) => p.map( f ).join( ' ' ) ).join( ' L ' );

// How far along its length on the screen each point of a path is, from 0 to 1.
function lengths( points ) {

	const along = [ 0 ];

	for ( let i = 1; i < points.length; i ++ ) along.push( along[ i - 1 ] + Math.hypot( points[ i ][ 0 ] - points[ i - 1 ][ 0 ], points[ i ][ 1 ] - points[ i - 1 ][ 1 ] ) );

	return along.map( ( length ) => length / along.at( - 1 ) );

}

export default function ( d ) {

	const { tl } = d, q0 = fromEuler( E0 ), q1 = fromEuler( E1 ), m0 = matrix( q0 ), m1 = matrix( q1 );

	if ( dot( q0, q1 ) <= 0 ) throw new Error( 'slerp: the two quaternions are not on the same half of their sphere.' );

	const turn = mul( q1, conjugate( q0 ) ), axis = unit( turn.slice( 0, 3 ) ), omega = Math.acos( dot( q0, q1 ) );

	// the three blends, each a matrix at t
	const blends = {
		euler: ( t ) => matrix( fromEuler( lerp( E0, E1, t ) ) ),
		matrix: ( t ) => m0.map( ( column, i ) => lerp( column, m1[ i ], t ) ),
		slerp: ( t ) => matrix( slerp( q0, q1, t ) ),
	};

	for ( const blend of Object.values( blends ) ) for ( const [ t, m ] of [[ 0, m0 ], [ 1, m1 ]] ) if ( Math.hypot( ...blend( t ).flat().map( ( c, i ) => c - m.flat()[ i ] ) ) > 1e-9 ) throw new Error( 'slerp: a blend does not start at one pose and end at the other.' );

	// slerp: every step is the same small turn, about the same axis
	const step = mul( slerp( q0, q1, 1 / 64 ), conjugate( q0 ) );

	if ( dot( unit( step.slice( 0, 3 ) ), axis ) < 1 - 1e-9 ) throw new Error( 'slerp: it does not turn about the axis from one pose to the other.' );

	for ( let i = 0; i < 64; i ++ ) if ( Math.hypot( ...mix( mul( slerp( q0, q1, ( i + 1 ) / 64 ), conjugate( slerp( q0, q1, i / 64 ) ) ), step, 1, - 1 ) ) > 1e-9 ) throw new Error( 'slerp: its axis or its rate varies.' );

	// the Euler angles: the nose leaves the arc that slerp gives it
	const course = Array.from( { length: 201 }, ( _, i ) => apply( blends.slerp( i / 200 ), NOSE ) );
	let stray = 0;

	for ( let i = 0; i <= 100; i ++ ) {

		const nose = apply( blends.euler( i / 100 ), NOSE );

		stray = Math.max( stray, Math.min( ...course.map( ( p ) => deg( Math.acos( Math.min( 1, dot( p, nose ) ) ) ) ) ) );

	}

	if ( stray < 12 ) throw new Error( 'slerp: blending the Euler angles does not take the nose off the arc.' );

	// the matrices: halfway, the blend is no rotation
	const half = blends.matrix( 0.5 ), volume = dot( half[ 0 ], cross( half[ 1 ], half[ 2 ] ) ), sizes = half.map( ( column ) => Math.hypot( ...column ) );
	const skew = Math.max( ...[[ 0, 1 ], [ 0, 2 ], [ 1, 2 ]].map( ( [ i, j ] ) => Math.abs( 90 - deg( Math.acos( dot( unit( half[ i ] ), unit( half[ j ] ) ) ) ) ) ) );

	if ( volume > 0.5 || Math.min( ...sizes ) > 0.7 ) throw new Error( 'slerp: blending the matrices does not shrink the plane.' );
	if ( skew < 10 ) throw new Error( 'slerp: blending the matrices does not skew the plane.' );
	if ( Math.abs( dot( axis, TOWARD ) ) > 0.45 ) throw new Error( 'slerp: the axis points at the viewer.' );

	// the plane, drawn: what the parts of one are, for a matrix
	const parts = ( m, at ) => {

		const [ x1, y1 ] = at( apply( m, TAIL ) ), [ x2, y2 ] = at( apply( m, NOSE ) );

		return { wing: list( WING.map( ( p ) => at( apply( m, p ) ) ) ), fin: list( FIN.map( ( p ) => at( apply( m, p ) ) ) ), body: { x1, y1, x2, y2 } };

	};

	function plane( id, m, at, ghost ) {

		const { wing, fin, body: { x1, y1, x2, y2 } } = parts( m, at ), look = ghost ? `fill="none" stroke="${ C.faint }" stroke-width="5"` : `fill="${ C.bounce }" fill-opacity="0.4" stroke="${ C.bounce }" stroke-width="6"`;

		return group( id, [
			`<polygon id="${ id }-wing" points="${ wing }" ${ look } stroke-linejoin="round" />`,
			`<polygon id="${ id }-fin" points="${ fin }" ${ look } stroke-linejoin="round" />`,
			`<line id="${ id }-body" x1="${ f( x1 ) }" y1="${ f( y1 ) }" x2="${ f( x2 ) }" y2="${ f( y2 ) }" stroke="${ ghost ? C.faint : C.ink }" stroke-width="${ ghost ? 5 : 10 }" stroke-linecap="round" />`,
			ghost ? '' : circle( x2, y2, 13, { id: id + '-nose', fill: C.sun } ),
		], ghost ? { opacity: 0.6 } : {} );

	}

	// the path of the nose in a blend, as a stroke that a timeline draws
	const trail = ( id, blend, at, opts ) => {

		const points = Array.from( { length: PIECES * 2 + 1 }, ( _, i ) => at( apply( blend( i / ( PIECES * 2 ) ), NOSE ) ) );

		return { id, along: lengths( points ), svg: path( through( points ), { id, pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 0, 'stroke-linecap': 'butt', ...opts } ) };

	};

	const big = seen( BIG ), small = seen( SMALL );
	const strayed = trail( 'trE', blends.euler, big, { stroke: C.warn, sw: 8 } ), cut = trail( 'trM', blends.matrix, big, { stroke: C.warn, sw: 8 } ), swept = trail( 'trS', blends.slerp, small, { stroke: C.sun, sw: 8 } );
	const letter = ( name, m ) => {

		const [ x, y ] = big( apply( m, NOSE ) ), far = Math.hypot( x - BIG[ 0 ][ 0 ], y - BIG[ 0 ][ 1 ] );

		return text( x + ( x - BIG[ 0 ][ 0 ] ) / far * 56, y + ( y - BIG[ 0 ][ 1 ] ) / far * 56 + 18, name, { size: 52, weight: 700, anchor: 'middle' } );

	};

	const plate = ( id, label ) => group( id, [ rect( 320, 1112, 440, 84, { fill: C.panel, stroke: C.warn, sw: 5, rx: 14 } ), text( 540, 1169, label, { size: 44, weight: 700, anchor: 'middle' } ) ] );

	// the sphere of quaternions. The plane of q0 and q1 is drawn as a great circle of it: x is right, y is up and z is toward the viewer.
	const e2 = unit( mix( q1, q0, 1, - dot( q0, q1 ) ) ); // with q0, a frame of that plane
	const middle = [ 0, - Math.sin( rad( LEAN ) ), Math.cos( rad( LEAN ) ) ], side = mix( [ 1, 0, 0 ], [ 0, Math.cos( rad( LEAN ) ), Math.sin( rad( LEAN ) ) ], Math.cos( rad( TILT ) ), Math.sin( rad( TILT ) ) );
	const a3 = mix( middle, side, Math.cos( omega / 2 ), - Math.sin( omega / 2 ) ), e3 = mix( middle, side, Math.sin( omega / 2 ), Math.cos( omega / 2 ) );
	const flat = ( [ x, y ] ) => [ BALL[ 0 ] + R * x, BALL[ 1 ] - R * y ];

	// where a quaternion of the plane, or a blend that is not of length one, is on the screen
	const onBall = ( q ) => {

		const u = dot( q, q0 ), v = dot( q, e2 );

		if ( Math.hypot( ...mix( q, mix( q0, e2, u, v ), 1, - 1 ) ) > 1e-12 ) throw new Error( 'slerp: a blend leaves the plane of the two quaternions.' );

		return flat( mix( a3, e3, u, v ) );

	};

	for ( let i = 0; i <= 64; i ++ ) {

		const s = slerp( q0, q1, i / 64 );

		if ( Math.abs( Math.hypot( ...s ) - 1 ) > 1e-12 || Math.abs( Math.atan2( dot( s, e2 ), dot( s, q0 ) ) - omega * i / 64 ) > 1e-9 ) throw new Error( 'slerp: it does not follow the great arc at a steady speed.' );

	}

	if ( Math.hypot( ...lerp( q0, q1, 0.5 ) ) > 0.9 ) throw new Error( 'slerp: the chord does not go through the inside of the sphere.' );

	const arc = Array.from( { length: PIECES * 2 + 1 }, ( _, i ) => onBall( slerp( q0, q1, i / ( PIECES * 2 ) ) ) ), arcAlong = lengths( arc );
	const A = onBall( q0 ), B = onBall( q1 ), mid = [ ( A[ 0 ] + B[ 0 ] ) / 2, ( A[ 1 ] + B[ 1 ] ) / 2 ];
	const ring = ( u, v, from, to ) => through( Array.from( { length: 37 }, ( _, i ) => flat( mix( u, v, Math.cos( from + ( to - from ) * i / 36 ), Math.sin( from + ( to - from ) * i / 36 ) ) ) ) );
	const facing = Math.atan2( side[ 2 ], middle[ 2 ] ), level = [ 0, - Math.sin( rad( 20 ) ), Math.cos( rad( 20 ) ) ]; // where the great circle is nearest the viewer, and the front of a level ring
	const named = ( point, name ) => {

		const far = Math.hypot( point[ 0 ] - mid[ 0 ], point[ 1 ] - mid[ 1 ] );

		return text( point[ 0 ] + ( point[ 0 ] - mid[ 0 ] ) / far * 52, point[ 1 ] + ( point[ 1 ] - mid[ 1 ] ) / far * 52 + 4, name, { size: 52, weight: 700, anchor: 'middle' } );

	};

	const halfway = blends.slerp( 0.5 ), pivot = SMALL[ 0 ], reach = ( k ) => small( axis.map( ( c ) => c * k ) );

	d.add(
		// the sphere, the chord through it and the arc on it
		group( 'ball', [
			circle( ...BALL, R, { fill: C.panel, stroke: C.faint, sw: 6 } ),
			path( ring( [ 1, 0, 0 ], level, Math.PI, 2 * Math.PI ), { stroke: C.edge, sw: 4, dash: '4 14' } ),
			path( ring( [ 1, 0, 0 ], level, 0, Math.PI ), { stroke: C.edge, sw: 5 } ),
			path( ring( middle, side, facing + Math.PI / 2, facing + Math.PI * 3 / 2 ), { stroke: C.faint, sw: 4, dash: '4 14' } ),
			path( ring( middle, side, facing - Math.PI / 2, facing + Math.PI / 2 ), { stroke: C.faint, sw: 5 } ),
			path( through( [ A, BALL, B ] ), { stroke: C.faint, sw: 4, dash: '4 14' } ),
			circle( ...BALL, 9, { fill: C.faint } ),
			path( through( [ A, B ] ), { id: 'chord', stroke: C.warn, sw: 7, opacity: 0.5, pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 0, 'stroke-linecap': 'butt' } ),
			path( through( arc ), { id: 'arc', stroke: C.sun, sw: 11, pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 0, 'stroke-linecap': 'butt' } ),
			group( 'ptA', [ circle( ...A, 16, { fill: C.ink } ), named( A, 'A' ) ] ),
			group( 'ptB', [ circle( ...B, 16, { fill: C.ink } ), named( B, 'B' ) ] ),
			circle( ...arc[ PIECES ], 27, { id: 'mk', fill: 'none', stroke: C.ink, sw: 8 } ),
		] ),

		// its name
		group( 'name', [
			text( 664, 492, 'slerp', { id: 'nm0', size: 68, weight: 700, fill: C.sun } ),
			group( 'nm1', [ 'spherical', 'linear', 'interpolation' ].map( ( word, i ) => text( 664, 548 + i * 46, word, { size: 40, weight: 700 } ) ) ),
			text( 700, 694, 'Shoemake 1985', { id: 'nm2', size: 36, weight: 700, fill: C.dim } ),
		] ),

		// the plane beside the sphere, turning about one axis
		group( 'small', [
			line( ...reach( - 1.25 ), ...reach( 1.25 ), { id: 'axis', stroke: C.sun, sw: 5, dash: '4 14' } ),
			swept.svg,
			plane( 'ps', halfway, small, false ),
			circle( ...pivot, 9, { fill: C.sun } ),
		] ),

		// the plane alone, between its two poses
		group( 'big', [
			path( through( Array.from( { length: 49 }, ( _, i ) => big( apply( blends.slerp( i / 48 ), NOSE ) ) ) ), { stroke: C.dim, sw: 5, dash: '4 14' } ),
			plane( 'ga', m0, big, true ), plane( 'gb', m1, big, true ),
			letter( 'A', m0 ), letter( 'B', m1 ),
			strayed.svg, cut.svg,
			plane( 'pb', m0, big, false ),
		] ),
		plate( 'byEuler', 'Euler angles' ), plate( 'byMatrix', 'matrices' ),
	);

	// The plane `id` is put at t of a blend.
	function put( id, blend, at, t, when ) {

		const { wing, fin, body } = parts( blend( t ), at );

		tl.set( `#${ id }-wing`, { attr: { points: wing } }, when );
		tl.set( `#${ id }-fin`, { attr: { points: fin } }, when );
		tl.set( `#${ id }-body`, { attr: body }, when );
		tl.set( `#${ id }-nose`, { attr: { cx: body.x2, cy: body.y2 } }, when );

	}

	// The plane `id` goes from `from` to `to` of a blend, in straight pieces, and the path of its nose is drawn up to it.
	function fly( id, blend, at, [ from, to ], [ start, until ], drawn ) {

		const duration = ( until - start ) / PIECES;

		for ( let k = 1; k <= PIECES; k ++ ) {

			const t = from + ( to - from ) * k / PIECES, { wing, fin, body } = parts( blend( t ), at ), when = start + ( k - 1 ) * duration, go = { duration, ease: 'none' };

			tl.to( `#${ id }-wing`, { attr: { points: wing }, ...go }, when );
			tl.to( `#${ id }-fin`, { attr: { points: fin }, ...go }, when );
			tl.to( `#${ id }-body`, { attr: body, ...go }, when );
			tl.to( `#${ id }-nose`, { attr: { cx: body.x2, cy: body.y2 }, ...go }, when );
			if ( drawn ) tl.to( '#' + drawn.id, { strokeDashoffset: 1 - drawn.along[ Math.round( t * PIECES * 2 ) ], autoRound: false, ...go }, when );

		}

	}

	// The mark on the sphere goes along a blend of the two quaternions, and a stroke is drawn up to it.
	function mark( blend, [ from, to ], [ start, until ], stroke, along ) {

		const duration = ( until - start ) / PIECES;

		for ( let k = 1; k <= PIECES; k ++ ) {

			const t = from + ( to - from ) * k / PIECES, [ cx, cy ] = onBall( blend( q0, q1, t ) ), when = start + ( k - 1 ) * duration, go = { duration, ease: 'none' };

			tl.to( '#mk', { attr: { cx, cy }, ...go }, when );
			if ( stroke ) tl.to( stroke, { strokeDashoffset: 1 - along( t ), autoRound: false, ...go }, when );

		}

	}

	const euler = d.cue( 'Blend their Euler' ), matrices = d.cue( 'Blend their matrices' ), simple = d.cue( 'Quaternions make' ), every = d.cue( 'Every rotation' ), straight = d.cue( 'The straight line' ), cuts = d.cue( 'cuts through' ), follow = d.cue( 'So follow' ), great = d.cue( 'the great arc' ), named2 = d.cue( 'slerp, spherical' ), one = d.cue( 'One rotation' ), single = d.cue( 'about a single' );
	const fade = { duration: 0.3 };

	tl.set( '#big, #byEuler, #byMatrix', { opacity: 0 }, 0 );

	// the plane alone. By its Euler angles: off course
	tl.to( '#ball, #small, #name', { opacity: 0, ...fade }, euler - 0.7 );
	tl.set( '#trE, #trM', { strokeDashoffset: 1 }, euler - 0.4 );
	tl.to( '#big', { opacity: 1, ...fade }, euler - 0.35 );
	tl.to( '#byEuler', { opacity: 1, ...fade }, euler );
	fly( 'pb', blends.euler, big, [ 0, 1 ], [ euler + 0.5, matrices - 0.45 ], strayed );

	// by its matrices: smaller, and skewed
	tl.to( '#pb, #trE, #byEuler', { opacity: 0, duration: 0.2 }, matrices - 0.3 );
	put( 'pb', blends.matrix, big, 0, matrices - 0.05 );
	tl.to( '#pb, #byMatrix', { opacity: 1, duration: 0.2 }, matrices );
	fly( 'pb', blends.matrix, big, [ 0, 1 ], [ d.cue( 'matrices' ) + 0.1, simple - 0.3 ], cut );

	// the two rotations as points of a sphere
	tl.to( '#big, #byMatrix', { opacity: 0, ...fade }, simple );
	tl.set( '#arc, #mk, #axis', { opacity: 0 }, simple );
	tl.set( '#chord, #arc, #trS', { strokeDashoffset: 1 }, simple );
	tl.set( '#chord', { opacity: 1 }, simple );
	tl.set( '#mk', { attr: { cx: A[ 0 ], cy: A[ 1 ] } }, simple );
	put( 'ps', blends.slerp, small, 0, simple );
	tl.to( '#ball', { opacity: 1, duration: 0.5 }, simple + 0.4 );
	tl.to( '#small, #mk', { opacity: 1, ...fade }, every );
	tl.pulse( '#ptA', every + 0.3, { amount: 1.25 } );
	tl.pulse( '#ptB', d.cue( 'a point on' ), { amount: 1.25 } );

	// the straight line between them: through the inside, where no rotation is
	mark( lerp, [ 0, 1 ], [ straight + 0.2, follow - 0.5 ], '#chord', ( t ) => t );
	tl.to( '#small', { opacity: 0.25, ...fade }, cuts );

	// the great arc, at a steady speed: the plane turns with it
	tl.to( '#mk', { opacity: 0, duration: 0.15 }, follow - 0.3 );
	tl.set( '#mk', { attr: { cx: A[ 0 ], cy: A[ 1 ] } }, follow - 0.1 );
	tl.to( '#mk, #small, #arc', { opacity: 1, ...fade }, follow );
	tl.to( '#chord', { opacity: 0.5, ...fade }, follow );
	mark( slerp, [ 0, 1 ], [ great, d.cue( 'That is' ) - 0.3 ], '#arc', ( t ) => arcAlong[ Math.round( t * PIECES * 2 ) ] );
	fly( 'ps', blends.slerp, small, [ 0, 1 ], [ great, d.cue( 'That is' ) - 0.3 ], swept );

	// its name
	tl.set( '#nm0, #nm1, #nm2', { opacity: 0 }, simple );
	tl.set( '#name', { opacity: 1 }, simple + 0.1 );
	tl.to( '#nm0', { opacity: 1, ...fade }, named2 );
	tl.to( '#nm1', { opacity: 1, ...fade }, d.cue( 'spherical linear' ) );
	tl.to( '#nm2', { opacity: 1, ...fade }, d.cue( 'Ken Shoemake' ) );

	// once more, about its axis, and back to the first picture
	mark( slerp, [ 1, 0 ], [ one - 0.5, one ] );
	fly( 'ps', blends.slerp, small, [ 1, 0 ], [ one - 0.5, one ] );
	tl.to( '#axis', { opacity: 1, ...fade }, one + 0.1 );
	mark( slerp, [ 0, 1 ], [ one + 0.2, single + 0.6 ] );
	fly( 'ps', blends.slerp, small, [ 0, 1 ], [ one + 0.2, single + 0.6 ] );
	tl.pulse( '#axis', single + 0.3, { amount: 1.1 } );
	mark( slerp, [ 1, 0.5 ], [ single + 0.75, d.end - 0.1 ] );
	fly( 'ps', blends.slerp, small, [ 1, 0.5 ], [ single + 0.75, d.end - 0.1 ] );

}
