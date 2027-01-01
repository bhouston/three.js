// Four keyframes of a camera's rotation, as unit quaternions, and the rotations between them. What is drawn is where the
// camera looks, on a sphere about it, with its view as a small frame that also shows its roll. Chained slerp turns about
// one axis from each keyframe to the next, so the rate of turning jumps at a keyframe. Squad (Shoemake 1987) gives every
// keyframe a helper, s = q exp( −( log( q⁻¹ next ) + log( q⁻¹ previous ) ) / 4 ), and a segment is three slerps:
// slerp( slerp( q, next, t ), slerp( s, s of next, t ), 2t( 1 − t ) ). The first and last keyframes are their own helpers.
// Both paths are computed with quaternions, and the rate of turning on both sides of every keyframe is compared.

import { C, circle, group, line, path, text } from '../shared/draw.js';

const KEYS = [[ - 62, - 12, 0 ], [ - 20, 22, 10 ], [ 22, - 20, - 10 ], [ 62, 14, 0 ]]; // the keyframes, as yaw, pitch and roll in degrees
const CENTER = [ 540, 775 ], R = 330; // the sphere, in pixels
const ELEVATION = 12; // where the sphere is seen from, in degrees
const LOOK = [ 0, 0, 1 ], FRAME = [[ - 0.17, - 0.115, 1 ], [ 0.17, - 0.115, 1 ], [ 0.17, 0.115, 1 ], [ - 0.17, 0.115, 1 ]]; // the camera: where it looks, and the corners of its view
const PIECES = 12; // straight pieces of a tween of one segment
const SEGMENT = 1; // the segment whose construction is shown

const rad = ( deg ) => deg * Math.PI / 180;
const f = ( v ) => v.toFixed( 1 );
const dot = ( a, b ) => a.reduce( ( sum, c, i ) => sum + c * b[ i ], 0 );
const unit = ( v ) => v.map( ( c ) => c / Math.hypot( ...v ) );
const mix = ( a, b, ka, kb ) => a.map( ( c, i ) => c * ka + b[ i ] * kb );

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

// the logarithm of a unit quaternion, a vector along its axis of half its angle, and the quaternion of such a vector
const log = ( q ) => {

	const length = Math.hypot( q[ 0 ], q[ 1 ], q[ 2 ] );
	return length < 1e-12 ? [ 0, 0, 0 ] : q.slice( 0, 3 ).map( ( c ) => c * Math.atan2( length, q[ 3 ] ) / length );

};

const exp = ( v ) => {

	const length = Math.hypot( ...v );
	return length < 1e-12 ? [ 0, 0, 0, 1 ] : [ ...v.map( ( c ) => c * Math.sin( length ) / length ), Math.cos( length ) ];

};

function slerp( a, b, t ) {

	const angle = Math.acos( Math.max( - 1, Math.min( 1, dot( a, b ) ) ) );

	if ( angle < 1e-9 ) return a;

	return mix( a, b, Math.sin( ( 1 - t ) * angle ) / Math.sin( angle ), Math.sin( t * angle ) / Math.sin( angle ) );

}

// the view of the sphere: orthographic, from a little above
const TOWARD = [ 0, Math.sin( rad( ELEVATION ) ), Math.cos( rad( ELEVATION ) ) ], UP = [ 0, Math.cos( rad( ELEVATION ) ), - Math.sin( rad( ELEVATION ) ) ];
const screen = ( p ) => [ CENTER[ 0 ] + R * p[ 0 ], CENTER[ 1 ] - R * dot( p, UP ) ];
const through = ( points ) => 'M ' + points.map( ( p ) => p.map( f ).join( ' ' ) ).join( ' L ' );

// How far along its length on the screen each point of a path is, from 0 to 1.
function lengths( points ) {

	const along = [ 0 ];

	for ( let i = 1; i < points.length; i ++ ) along.push( along[ i - 1 ] + Math.hypot( points[ i ][ 0 ] - points[ i - 1 ][ 0 ], points[ i ][ 1 ] - points[ i - 1 ][ 1 ] ) );

	return along.map( ( length ) => length / along.at( - 1 ) );

}

export default function ( d ) {

	const { tl } = d, keys = [], last = KEYS.length - 1;

	// a quaternion and its negative are one rotation: each keyframe is taken on the side of the one before it
	for ( const angles of KEYS ) {

		const q = fromEuler( angles );

		keys.push( keys.length > 0 && dot( q, keys.at( - 1 ) ) < 0 ? q.map( ( c ) => - c ) : q );

	}

	const between = ( a, b ) => log( mul( conjugate( a ), b ) );
	const helpers = keys.map( ( q, i ) => i === 0 || i === last ? q : mul( q, exp( mix( between( q, keys[ i + 1 ] ), between( q, keys[ i - 1 ] ), - 0.25, - 0.25 ) ) ) );

	// the two paths, on segment i at t
	const chained = ( i, t ) => slerp( keys[ i ], keys[ i + 1 ], t );
	const inner = ( i, t ) => slerp( helpers[ i ], helpers[ i + 1 ], t );
	const squad = ( i, t ) => slerp( chained( i, t ), inner( i, t ), 2 * t * ( 1 - t ) );

	// How much the rate of turning of a path changes at keyframe i, as a part of the rate before it.
	function jump( curve, i ) {

		const h = 1e-5, before = between( curve( i - 1, 1 - h ), keys[ i ] ), after = between( keys[ i ], curve( i, h ) );

		return Math.hypot( ...mix( after, before, 1, - 1 ) ) / Math.hypot( ...before );

	}

	for ( let i = 0; i < last; i ++ ) if ( Math.hypot( ...mix( squad( i, 0 ), keys[ i ], 1, - 1 ) ) > 1e-9 || Math.hypot( ...mix( squad( i, 1 ), keys[ i + 1 ], 1, - 1 ) ) > 1e-9 ) throw new Error( 'squad: it does not go through a keyframe.' );

	for ( let i = 1; i < last; i ++ ) {

		if ( jump( chained, i ) < 0.5 ) throw new Error( 'squad: chained slerp does not change direction at a keyframe.' );
		if ( jump( squad, i ) > 0.01 * jump( chained, i ) ) throw new Error( 'squad: its direction changes at a keyframe.' );
		if ( Math.hypot( ...mix( helpers[ i ], keys[ i ], 1, - 1 ) ) < 0.05 ) throw new Error( 'squad: a helper is its keyframe.' );

	}

	// on the screen: where the camera looks, and its view
	const on = ( q ) => {

		const p = rotate( q, LOOK );

		if ( dot( p, TOWARD ) < 0.15 ) throw new Error( 'squad: a path goes behind the sphere.' );

		return screen( p );

	};

	const view = ( q ) => FRAME.map( ( corner ) => screen( rotate( q, unit( corner ) ) ) ).map( ( p ) => p.map( f ).join( ',' ) ).join( ' ' );
	const whole = ( curve, per = PIECES * 2 ) => Array.from( { length: last * per + 1 }, ( _, k ) => on( k === last * per ? keys[ last ] : curve( Math.floor( k / per ), k % per / per ) ) );
	const part = ( curve, per = PIECES * 2 ) => Array.from( { length: per + 1 }, ( _, k ) => on( curve( k / per ) ) );
	const drawn = ( id, points, opts ) => ( { id, along: lengths( points ), svg: path( through( points ), { id, pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 0, 'stroke-linecap': 'butt', ...opts } ) } );

	const chain = drawn( 'chain', whole( chained ), { stroke: C.dim, sw: 7, opacity: 0.7 } ), curve = drawn( 'curve', whole( squad ), { stroke: C.sun, sw: 12 } );
	const traced = drawn( 'traced', part( ( t ) => squad( SEGMENT, t ) ), { stroke: C.sun, sw: 12 } );
	const dots = keys.map( on );

	// the lines of the globe, where they face the viewer
	const grid = [];

	for ( const latitude of [ - 50, - 25, 0, 25, 50 ] ) grid.push( Array.from( { length: 73 }, ( _, i ) => [ Math.cos( rad( latitude ) ) * Math.sin( rad( i * 5 ) ), Math.sin( rad( latitude ) ), Math.cos( rad( latitude ) ) * Math.cos( rad( i * 5 ) ) ] ) );
	for ( const longitude of [ - 60, - 30, 0, 30, 60, 90 ] ) grid.push( Array.from( { length: 73 }, ( _, i ) => [ Math.cos( rad( i * 5 ) ) * Math.sin( rad( longitude ) ), Math.sin( rad( i * 5 ) ), Math.cos( rad( i * 5 ) ) * Math.cos( rad( longitude ) ) ] ) );

	const front = ( points ) => {

		const runs = [];
		let run = null;

		for ( const p of points ) {

			if ( dot( p, TOWARD ) < 0 ) run = null;
			else if ( run === null ) runs.push( run = [ screen( p ) ] );
			else run.push( screen( p ) );

		}

		return runs.filter( ( run ) => run.length > 1 ).map( through ).join( ' ' );

	};

	// a spline of positions, through the keyframes as they are on the screen: Catmull-Rom
	const flat = [];

	for ( let i = 0; i < last; i ++ ) for ( let k = 0; k < 16; k ++ ) {

		const [ p0, p1, p2, p3 ] = [ i - 1, i, i + 1, i + 2 ].map( ( j ) => dots[ Math.max( 0, Math.min( last, j ) ) ] ), t = k / 16;

		flat.push( [ 0, 1 ].map( ( c ) => 0.5 * ( 2 * p1[ c ] + ( p2[ c ] - p0[ c ] ) * t + ( 2 * p0[ c ] - 5 * p1[ c ] + 4 * p2[ c ] - p3[ c ] ) * t * t + ( 3 * p1[ c ] - p0[ c ] - 3 * p2[ c ] + p3[ c ] ) * t * t * t ) ) );

	}

	flat.push( dots[ last ] );

	const legend = ( id, x, name, mark ) => group( id, [ mark, text( x + 100, 1178, name, { size: 46, weight: 700 } ) ] );
	const stroke = ( x, fill ) => line( x, 1162, x + 76, 1162, { stroke: fill, sw: 12 } );
	const link = ( t ) => through( Array.from( { length: 9 }, ( _, k ) => on( slerp( chained( SEGMENT, t ), inner( SEGMENT, t ), k / 8 ) ) ) );

	d.add(
		group( 'globe', [
			circle( ...CENTER, R, { fill: C.panel, stroke: C.faint, sw: 6 } ),
			grid.map( ( points ) => path( front( points ), { stroke: C.edge, sw: 4 } ) ),
		] ),

		// positions: straight lines, and a spline
		group( 'flat', [
			path( through( dots ), { stroke: C.dim, sw: 7 } ),
			path( through( flat ), { id: 'spline', stroke: C.good, sw: 12, draw: true } ),
		] ),

		chain.svg, curve.svg,

		// one segment of squad: its helpers, the two slerps and the slerp between them
		group( 'build', [
			path( through( part( ( t ) => chained( SEGMENT, t ) ) ), { id: 'arcK', stroke: C.ink, sw: 7, draw: true } ),
			path( through( part( ( t ) => inner( SEGMENT, t ) ) ), { id: 'arcH', stroke: C.bounce, sw: 7, draw: true } ),
			traced.svg,
			path( link( 0 ), { id: 'link', stroke: C.ink, sw: 5, dash: '3 12' } ),
		] ),
		[ SEGMENT, SEGMENT + 1 ].map( ( i ) => group( 'h' + i, [
			path( through( Array.from( { length: 7 }, ( _, k ) => on( slerp( keys[ i ], helpers[ i ], k / 6 ) ) ) ), { stroke: C.bounce, sw: 5, dash: '3 12' } ),
			circle( ...on( helpers[ i ] ), 17, { fill: C.bounce, stroke: C.panel, sw: 5 } ),
		], { cls: 'helper' } ) ),

		[ 1, 2 ].map( ( i ) => circle( ...dots[ i ], 34, { id: 'turn' + i, fill: 'none', stroke: C.warn, sw: 8, cls: 'turn' } ) ),
		dots.map( ( p, i ) => circle( ...p, 17, { id: 'k' + i, fill: C.ink, stroke: C.panel, sw: 5 } ) ),

		circle( ...on( helpers[ SEGMENT ] ), 24, { id: 'pb', fill: 'none', stroke: C.bounce, sw: 8 } ),
		circle( ...dots[ SEGMENT ], 24, { id: 'pa', fill: 'none', stroke: C.ink, sw: 8 } ),
		circle( ...dots[ SEGMENT ], 15, { id: 'pc', fill: C.sun, stroke: C.panel, sw: 5 } ),

		// the view of the camera
		group( 'cam', [
			`<polygon id="camView" points="${ view( keys[ last ] ) }" fill="${ C.ink }" fill-opacity="0.15" stroke="${ C.ink }" stroke-width="7" stroke-linejoin="round" />`,
			circle( ...dots[ last ], 9, { id: 'camLook', fill: C.ink } ),
		] ),

		legend( 'lgSquad', 150, 'squad', stroke( 150, C.sun ) ), legend( 'lgSpline', 150, 'spline', stroke( 150, C.good ) ), legend( 'lgKey', 110, 'keyframe', circle( 170, 1162, 17, { fill: C.ink } ) ),
		legend( 'lgSlerp', 610, 'slerp', stroke( 610, C.dim ) ), legend( 'lgHelp', 590, 'helper', circle( 650, 1162, 17, { fill: C.bounce } ) ),
	);

	// The camera goes along a path from `from` to `to`, counted in segments, in straight pieces, and a stroke is drawn up to it.
	function ride( path, [ from, to ], [ start, until ], trail ) {

		const count = Math.round( Math.abs( to - from ) * PIECES ), duration = ( until - start ) / count;

		for ( let k = 1; k <= count; k ++ ) {

			const u = from + ( to - from ) * k / count, i = Math.min( last - 1, Math.floor( u + 1e-9 ) ), q = path( i, u - i ), [ cx, cy ] = on( q ), when = start + ( k - 1 ) * duration, go = { duration, ease: 'none' };

			tl.to( '#camView', { attr: { points: view( q ) }, ...go }, when );
			tl.to( '#camLook', { attr: { cx, cy }, ...go }, when );
			if ( trail ) tl.to( '#' + trail.id, { strokeDashoffset: 1 - trail.along[ Math.round( u * PIECES * 2 ) ], autoRound: false, ...go }, when );

		}

	}

	function park( q, when ) {

		const [ cx, cy ] = on( q );

		tl.set( '#camView', { attr: { points: view( q ) } }, when );
		tl.set( '#camLook', { attr: { cx, cy } }, when );

	}

	// The marks of the construction go from `from` to `to` of the segment: each is an id and where it is at t.
	function slide( marks, [ from, to ], [ start, until ], trail ) {

		const duration = ( until - start ) / PIECES;

		for ( let k = 1; k <= PIECES; k ++ ) {

			const t = from + ( to - from ) * k / PIECES, when = start + ( k - 1 ) * duration, go = { duration, ease: 'none' };

			for ( const [ id, at ] of marks ) {

				const [ cx, cy ] = on( at( t ) );

				tl.to( id, { attr: { cx, cy }, ...go }, when );

			}

			if ( trail ) {

				tl.to( '#link', { attr: { d: link( t ) }, ...go }, when );
				tl.to( '#traced', { strokeDashoffset: 1 - traced.along[ Math.round( t * PIECES * 2 ) ], autoRound: false, ...go }, when );

			}

		}

	}

	const chainCue = d.cue( 'But chain' ), each = d.cue( 'at each one' ), jerks = d.cue( 'The camera jerks' ), positions = d.cue( 'For positions' ), spline = d.cue( 'a spline' ), named = d.cue( 'Squad is' ), segment = d.cue( 'Each segment' ), two = d.cue( 'the two keyframes' ), help = d.cue( 'and two helpers' ), neighbours = d.cue( 'computed from' ), first = d.cue( 'Slerp the keyframes' ), second = d.cue( 'slerp the helpers' ), third = d.cue( 'then slerp between' ), bends = d.cue( 'the path bends' );
	const fade = { duration: 0.3 }, onA = ( t ) => chained( SEGMENT, t ), onB = ( t ) => inner( SEGMENT, t ), onC = ( t ) => squad( SEGMENT, t );

	tl.set( '#flat, .helper, .turn, #pa, #pb, #pc, #link, #traced, #lgSpline, #lgKey, #lgHelp', { opacity: 0 }, 0 );

	// slerp between two keyframes
	tl.to( '#curve, #lgSquad, #cam, #chain', { opacity: 0, ...fade }, 0.4 );
	tl.to( '#k2, #k3', { opacity: 0.3, ...fade }, 0.4 );
	tl.set( '#chain', { strokeDashoffset: 1 }, 0.75 );
	park( keys[ 0 ], 0.75 );
	tl.to( '#chain, #cam', { opacity: 1, ...fade }, 0.8 );
	ride( chained, [ 0, 1 ], [ 1, chainCue - 0.2 ], chain );

	// and on through the others: at each, a turn
	tl.to( '#k2, #k3', { opacity: 1, ...fade }, chainCue + 0.2 );
	ride( chained, [ 1, 2 ], [ each - 0.4, each + 1 ], chain );
	ride( chained, [ 2, 3 ], [ each + 1, each + 2.4 ], chain );
	tl.to( '#turn1', { opacity: 1, duration: 0.2 }, each - 0.4 );
	tl.to( '#turn2', { opacity: 1, duration: 0.2 }, each + 1 );
	tl.pulse( '#turn1', each - 0.4, { amount: 1.4 } );
	tl.pulse( '#turn2', each + 1, { amount: 1.4 } );

	// once more, faster
	tl.to( '#cam', { opacity: 0, duration: 0.15 }, jerks - 0.2 );
	park( keys[ 0 ], jerks );
	tl.to( '#cam', { opacity: 1, duration: 0.15 }, jerks );
	ride( chained, [ 0, 3 ], [ jerks + 0.2, positions - 0.35 ] );
	tl.pulse( '#turn1', jerks + 0.2 + ( positions - 0.55 - jerks ) / 3, { amount: 1.4 } );
	tl.pulse( '#turn2', jerks + 0.2 + ( positions - 0.55 - jerks ) * 2 / 3, { amount: 1.4 } );

	// positions: straight lines, then a spline
	tl.to( '#globe, #chain, #cam, .turn, #lgSlerp', { opacity: 0, ...fade }, positions - 0.25 );
	tl.to( '#flat', { opacity: 1, ...fade }, positions );
	tl.to( '#spline', { strokeDashoffset: 0, autoRound: false, duration: 0.9, ease: 'power1.inOut' }, spline - 0.4 ); // not tl.draw: it would be rounded to whole pixels
	tl.to( '#lgSpline', { opacity: 1, ...fade }, spline - 0.2 );

	// squad: the same for rotations
	tl.to( '#flat, #lgSpline', { opacity: 0, ...fade }, named - 0.2 );
	tl.set( '#curve', { strokeDashoffset: 1 }, named );
	tl.to( '#globe, #curve, #lgSquad, #lgSlerp', { opacity: 1, ...fade }, named + 0.1 );
	tl.to( '#chain', { opacity: 0.7, ...fade }, named + 0.1 );
	tl.to( '#curve', { strokeDashoffset: 0, autoRound: false, duration: segment - named - 0.8, ease: 'power1.inOut' }, named + 0.3 );

	// one segment: two keyframes and two helpers
	tl.to( '#curve, #chain, #k0, #k3', { opacity: 0.25, ...fade }, segment );
	tl.to( '#lgSquad, #lgSlerp', { opacity: 0, ...fade }, segment );
	tl.to( '#lgKey', { opacity: 1, ...fade }, two );
	tl.pulse( '#k1, #k2', two, { amount: 1.5 } );
	tl.to( '.helper, #lgHelp', { opacity: 1, ...fade }, help );
	tl.to( '#k0, #k3', { opacity: 1, ...fade }, neighbours );
	tl.pulse( '#k0, #k3', neighbours + 0.2, { amount: 1.5 } );
	tl.to( '#k0, #k3', { opacity: 0.25, ...fade }, first - 0.3 );

	// three slerps
	tl.to( '#pa', { opacity: 1, duration: 0.2 }, first );
	tl.to( '#arcK', { strokeDashoffset: 0, autoRound: false, duration: 0.6, ease: 'none' }, first + 0.1 );
	slide( [[ '#pa', onA ]], [ 0, 1 ], [ first + 0.1, first + 0.7 ] );
	slide( [[ '#pa', onA ]], [ 1, 0 ], [ first + 0.75, second - 0.05 ] );
	tl.to( '#pb', { opacity: 1, duration: 0.2 }, second );
	tl.to( '#arcH', { strokeDashoffset: 0, autoRound: false, duration: 0.6, ease: 'none' }, second + 0.1 );
	slide( [[ '#pb', onB ]], [ 0, 1 ], [ second + 0.1, second + 0.7 ] );
	slide( [[ '#pb', onB ]], [ 1, 0 ], [ second + 0.75, third - 0.05 ] );
	tl.set( '#traced', { strokeDashoffset: 1, opacity: 1 }, third - 0.1 );
	tl.to( '#link, #pc', { opacity: 1, duration: 0.2 }, third );
	slide( [[ '#pa', onA ], [ '#pb', onB ], [ '#pc', onC ]], [ 0, 1 ], [ third + 0.3, bends - 0.25 ], true );

	// the whole path, and the camera along it: back to the first picture
	tl.to( '#arcK, #arcH, #link, #pa, #pb, #pc, .helper, #lgKey, #lgHelp', { opacity: 0, ...fade }, bends - 0.1 );
	tl.to( '#curve, #k0, #k3, #lgSquad, #lgSlerp', { opacity: 1, ...fade }, bends );
	tl.to( '#chain', { opacity: 0.7, ...fade }, bends );
	tl.to( '#traced', { opacity: 0, ...fade }, bends + 0.3 );
	park( keys[ 0 ], bends );
	tl.to( '#cam', { opacity: 1, ...fade }, bends + 0.1 );
	ride( squad, [ 0, 3 ], [ bends + 0.4, d.end - 0.15 ] );

}
