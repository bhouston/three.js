// Meshlets, seen from above: a camera with its view, a wall, and a building whose surface is a band of triangles, each
// facing the way its part of the wall faces. The band is cut into clusters of neighbouring triangles, each with a bounding
// circle (its sphere) and the cone of its normals. Each cluster is tested as a whole: against the sides of the view, by
// its cone against the direction to the camera, and against a row of depths rendered from the wall. The three tests are
// computed, and checked against the triangles themselves: a cluster is only dropped when none of its triangles is seen.

import { AREA, C, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const CAMERA = [ 470, 1150 ], HALF = 30 * Math.PI / 180; // the camera looks up the frame
const HOUSE = { cx: 615, cy: 708, w: 245, h: 170, round: 70, turn: - 0.26 }, THICK = 42;
const WALL = { x0: 365, x1: 520, y0: 962, y1: 994 };
const SEGMENTS = 56, PER = 4; // the pieces of the outline, and how many are a cluster: two triangles a piece
const TEXELS = 24; // the row of depths
const DROPPED = 0.25; // how faint a cluster that is dropped is drawn

const sub = ( a, b ) => [ a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ] ], dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ];
const unit = ( a ) => [ a[ 0 ] / Math.hypot( ...a ), a[ 1 ] / Math.hypot( ...a ) ];

// The outline of the building: a rounded rectangle, as points evenly spaced along it, clockwise on the screen.
function outline() {

	const { cx, cy, w, h, round, turn } = HOUSE, dense = [];

	for ( const [ sx, sy, from ] of [[ 1, - 1, - 90 ], [ 1, 1, 0 ], [ - 1, 1, 90 ], [ - 1, - 1, 180 ]] ) for ( let a = 0; a <= 90; a += 3 ) {

		const t = ( from + a ) * Math.PI / 180;
		dense.push( [ sx * ( w - round ) + round * Math.cos( t ), sy * ( h - round ) + round * Math.sin( t ) ] );

	}

	dense.push( dense[ 0 ] );

	const lengths = [ 0 ];

	for ( let i = 1; i < dense.length; i ++ ) lengths.push( lengths[ i - 1 ] + Math.hypot( ...sub( dense[ i ], dense[ i - 1 ] ) ) );

	return Array.from( { length: SEGMENTS }, ( _, k ) => {

		const s = lengths[ lengths.length - 1 ] * k / SEGMENTS, i = lengths.findLastIndex( ( length ) => length <= s ), t = ( s - lengths[ i ] ) / ( lengths[ i + 1 ] - lengths[ i ] );
		const x = dense[ i ][ 0 ] + ( dense[ i + 1 ][ 0 ] - dense[ i ][ 0 ] ) * t, y = dense[ i ][ 1 ] + ( dense[ i + 1 ][ 1 ] - dense[ i ][ 1 ] ) * t;

		return [ cx + x * Math.cos( turn ) - y * Math.sin( turn ), cy + x * Math.sin( turn ) + y * Math.cos( turn ) ];

	} );

}

// Where the ray from the camera through `point` first meets the wall, as a part of the way to the point, or Infinity.
function blocked( point ) {

	const d = sub( point, CAMERA );
	let first = Infinity;

	for ( const [ a, b ] of [[[ WALL.x0, WALL.y0 ], [ WALL.x1, WALL.y0 ]], [[ WALL.x0, WALL.y1 ], [ WALL.x1, WALL.y1 ]], [[ WALL.x0, WALL.y0 ], [ WALL.x0, WALL.y1 ]], [[ WALL.x1, WALL.y0 ], [ WALL.x1, WALL.y1 ]]] ) {

		const e = sub( b, a ), det = d[ 0 ] * e[ 1 ] - d[ 1 ] * e[ 0 ];

		if ( Math.abs( det ) < 1e-12 ) continue;

		const o = sub( a, CAMERA ), t = ( o[ 0 ] * e[ 1 ] - o[ 1 ] * e[ 0 ] ) / det, s = ( o[ 0 ] * d[ 1 ] - o[ 1 ] * d[ 0 ] ) / det;

		if ( t > 0 && s >= 0 && s <= 1 ) first = Math.min( first, t );

	}

	return first;

}

export default function ( d ) {

	const { tl } = d, points = outline(), n = points.length, forward = [ 0, - 1 ];

	// the pieces of the outline: each has its ends, its outward normal, and its two triangles of the band
	const centre = [ HOUSE.cx, HOUSE.cy ], inner = points.map( ( p ) => {

		const out = unit( sub( p, centre ) ); return [ p[ 0 ] - out[ 0 ] * THICK, p[ 1 ] - out[ 1 ] * THICK ];

	} );

	const pieces = points.map( ( a, i ) => {

		const j = ( i + 1 ) % n, b = points[ j ], e = unit( sub( b, a ) ), normal = [ e[ 1 ], - e[ 0 ] ], middle = [ ( a[ 0 ] + b[ 0 ] ) / 2, ( a[ 1 ] + b[ 1 ] ) / 2 ];

		if ( dot( normal, sub( middle, centre ) ) <= 0 ) throw new Error( 'meshlets: a normal points into the building.' );

		// what is true of the piece itself: it is seen when it is in the view, faces the camera and is not behind the wall
		const inView = [ a, b ].some( ( p ) => Math.abs( Math.atan2( p[ 0 ] - CAMERA[ 0 ], CAMERA[ 1 ] - p[ 1 ] ) ) < HALF );
		const facing = dot( normal, sub( middle, CAMERA ) ) < 0, open = [ a, b, middle ].some( ( p ) => blocked( p ) >= 1 );

		return { a, b, normal, middle, seen: inView && facing && open, facing, triangles: [[ a, b, inner[ i ] ], [ b, inner[ j ], inner[ i ] ]] };

	} );

	const unseen = pieces.filter( ( piece ) => ! piece.seen ).length / n;

	if ( unseen < 0.5 ) throw new Error( 'meshlets: less than half of the building is hidden.' );

	// the row of depths that the wall renders: a texel holds a depth only where the wall covers it all
	const edge = Math.tan( HALF ), ray = ( s ) => [ CAMERA[ 0 ] + s * 100, CAMERA[ 1 ] - 100 ];
	const depths = Array.from( { length: TEXELS }, ( _, i ) => {

		const hits = [ i, i + 1 ].map( ( k ) => blocked( ray( ( k / TEXELS * 2 - 1 ) * edge ) ) * 100 ); // the depth along the view of a hit on each side of the texel
		return Math.max( ...hits );

	} );

	// the clusters: runs of pieces, each with a bounding circle and the cone of its normals
	const clusters = Array.from( { length: n / PER }, ( _, k ) => {

		const mine = pieces.slice( k * PER, ( k + 1 ) * PER ), corners = mine.flatMap( ( piece ) => piece.triangles.flat() );
		const middle = [ 0, 1 ].map( ( i ) => ( Math.min( ...corners.map( ( p ) => p[ i ] ) ) + Math.max( ...corners.map( ( p ) => p[ i ] ) ) ) / 2 ), radius = Math.max( ...corners.map( ( p ) => Math.hypot( ...sub( p, middle ) ) ) );
		const axis = unit( mine.reduce( ( sum, piece ) => [ sum[ 0 ] + piece.normal[ 0 ], sum[ 1 ] + piece.normal[ 1 ] ], [ 0, 0 ] ) ), spread = Math.max( ...mine.map( ( piece ) => Math.acos( Math.min( 1, dot( axis, piece.normal ) ) ) ) );

		const to = sub( middle, CAMERA ), far = Math.hypot( ...to ), angle = Math.atan2( to[ 0 ], - to[ 1 ] ), wide = Math.asin( Math.min( 1, radius / far ) );
		let fate = 'drawn';

		// 1. outside the view: the circle is wholly beyond one of its sides
		if ( Math.abs( angle ) - wide > HALF ) fate = 'outside';

		// 2. facing away: every normal of the cone points away from every point of the circle
		else if ( Math.acos( dot( axis, to ) / far ) + spread < Math.PI / 2 && far * Math.cos( Math.acos( dot( axis, to ) / far ) + spread ) > radius ) fate = 'away';

		// 3. hidden: the nearest point of the circle is farther than every depth it covers
		else {

			const span = [ angle - wide, angle + wide ].map( ( a ) => ( Math.tan( Math.max( - HALF, Math.min( HALF, a ) ) ) / edge + 1 ) / 2 * TEXELS ), near = dot( to, forward ) - radius;

			if ( depths.slice( Math.floor( span[ 0 ] + 1e-9 ), Math.ceil( span[ 1 ] - 1e-9 ) ).every( ( depth ) => depth < near ) ) fate = 'hidden';

		}

		// a cluster is only dropped when none of its triangles is seen
		if ( fate !== 'drawn' && mine.some( ( piece ) => piece.seen ) ) throw new Error( `meshlets: cluster ${ k } is dropped as ${ fate }, and a triangle of it is seen.` );
		if ( fate === 'away' && mine.some( ( piece ) => piece.facing ) ) throw new Error( 'meshlets: a cluster that faces away has a triangle that faces the camera.' );

		return { k, mine, middle, radius, axis, spread, fate, color: `hsl(${ Math.round( k * 137.5 % 360 ) }, 78%, 64%)` };

	} );

	const fates = ( fate ) => clusters.filter( ( cluster ) => cluster.fate === fate );

	if ( [ 'outside', 'away', 'hidden' ].some( ( fate ) => fates( fate ).length < 2 ) || fates( 'drawn' ).length < 2 || fates( 'drawn' ).length > clusters.length / 3 ) throw new Error( 'meshlets: the three tests do not each drop clusters and leave a few: ' + clusters.map( ( cluster ) => cluster.fate ).join( ' ' ) );

	// the view, the camera and the wall
	const reach = ( CAMERA[ 1 ] - AREA.y ), sides = [ - 1, 1 ].map( ( side ) => {

		const x = CAMERA[ 0 ] + side * edge * reach, clip = x < AREA.x ? ( CAMERA[ 0 ] - AREA.x ) / ( CAMERA[ 0 ] - x ) : x > AREA.right ? ( AREA.right - CAMERA[ 0 ] ) / ( x - CAMERA[ 0 ] ) : 1;
		return [ CAMERA[ 0 ] + side * edge * reach * clip, CAMERA[ 1 ] - reach * clip ];

	} );

	// the shadow of the wall: what is behind it, from the camera
	const corners = [[ WALL.x0, WALL.y0 ], [ WALL.x1, WALL.y0 ], [ WALL.x1, WALL.y1 ], [ WALL.x0, WALL.y1 ]], angles = corners.map( ( p ) => Math.atan2( p[ 0 ] - CAMERA[ 0 ], CAMERA[ 1 ] - p[ 1 ] ) );
	const rim = [ corners[ angles.indexOf( Math.min( ...angles ) ) ], corners[ angles.indexOf( Math.max( ...angles ) ) ] ], beyond = ( p ) => {

		const k = reach / ( CAMERA[ 1 ] - p[ 1 ] ); return [ CAMERA[ 0 ] + ( p[ 0 ] - CAMERA[ 0 ] ) * k, AREA.y ];

	};

	const tile = ( corners, opts ) => polygon( corners, { stroke: C.ground, sw: 4, 'stroke-linejoin': 'round', ...opts } );
	const label = ( id, content, fill ) => text( 985, 1140, content, { id, size: 52, weight: 700, fill, anchor: 'end' } );

	d.add(
		polygon( [ CAMERA, sides[ 0 ], [ sides[ 0 ][ 0 ], AREA.y ], [ sides[ 1 ][ 0 ], AREA.y ], sides[ 1 ] ], { id: 'view', fill: C.panel, stroke: 'none' } ),
		polygon( [ rim[ 0 ], beyond( rim[ 0 ] ), beyond( rim[ 1 ] ), rim[ 1 ] ], { id: 'shadow', fill: C.ground, 'fill-opacity': 0.7, stroke: 'none' } ),
		group( 'sides', sides.map( ( p ) => line( ...CAMERA, ...p, { stroke: C.dim, sw: 5 } ) ) ),
		group( 'ghost', pieces.flatMap( ( piece ) => piece.triangles.map( ( corners ) => tile( corners, { fill: C.edge } ) ) ) ),
		group( 'plain', pieces.flatMap( ( piece ) => piece.triangles.map( ( corners ) => tile( corners, { fill: C.dim, cls: piece.seen ? 'tri' : 'tri unseen' } ) ) ) ),
		clusters.map( ( cluster ) => group( 'm' + cluster.k, cluster.mine.flatMap( ( piece ) => piece.triangles.map( ( corners ) => tile( corners, { fill: cluster.color } ) ) ), { cls: 'meshlet ' + cluster.fate } ) ),
		circle( HOUSE.cx, HOUSE.cy, Math.max( ...points.map( ( p ) => Math.hypot( ...sub( p, centre ) ) ) ) + 14, { id: 'whole', fill: 'none', stroke: C.warn, sw: 6, dash: '14 14' } ),
		clusters.map( ( cluster ) => {

			const tip = [ cluster.middle[ 0 ] + cluster.axis[ 0 ] * 92, cluster.middle[ 1 ] + cluster.axis[ 1 ] * 92 ], turn = Math.atan2( cluster.axis[ 1 ], cluster.axis[ 0 ] ), wide = Math.max( cluster.spread, 0.06 );
			const arm = ( a ) => [ cluster.middle[ 0 ] + Math.cos( turn + a ) * 92, cluster.middle[ 1 ] + Math.sin( turn + a ) * 92 ];

			return [
				circle( ...cluster.middle, cluster.radius, { fill: 'none', stroke: cluster.color, sw: 4, cls: 'ball ' + cluster.fate } ),
				group( undefined, [ polygon( [ cluster.middle, ...Array.from( { length: 7 }, ( _, i ) => arm( wide * ( i / 3 - 1 ) ) ) ], { fill: cluster.color, 'fill-opacity': 0.45, stroke: cluster.color, sw: 4, 'stroke-linejoin': 'round' } ), line( ...cluster.middle, ...tip, { stroke: C.ink, sw: 4 } ) ], { cls: 'cone ' + cluster.fate } ),
			];

		} ),
		rect( WALL.x0, WALL.y0, WALL.x1 - WALL.x0, WALL.y1 - WALL.y0, { id: 'wall', fill: C.ink, stroke: C.ground, sw: 4 } ),
		group( 'camera', [ polygon( [ CAMERA, [ CAMERA[ 0 ] - 30, CAMERA[ 1 ] + 46 ], [ CAMERA[ 0 ] + 30, CAMERA[ 1 ] + 46 ]], { fill: C.sun } ), rect( CAMERA[ 0 ] - 36, CAMERA[ 1 ] + 20, 72, 30, { fill: C.sun, rx: 6 } ) ] ),
		label( 'say-half', `${ Math.round( unseen * 100 ) }% not seen`, C.warn ),
		label( 'say-outside', 'outside', C.warn ), label( 'say-away', 'facing away', C.warn ), label( 'say-hidden', 'hidden', C.warn ),
		label( 'say-drawn', `${ fates( 'drawn' ).length } of ${ clusters.length } drawn`, C.good ),
	);

	const each = d.cue( 'Deciding triangle by triangle' ), object = d.cue( 'Deciding object by object' ), half = d.cue( 'half a building' ), cut = d.cue( 'So modern engines' );
	const sphere = d.cue( 'each with its own bounding' ), cone = d.cue( 'and a cone' ), tests = d.cue( 'The GPU tests' ), outside = d.cue( 'Outside the view' ), away = d.cue( 'Facing away' ), hidden = d.cue( 'Hidden behind' ), whole = d.cue( 'Whole clusters' );
	const fade = { duration: 0.35 };

	tl.set( '#plain, #whole, .ball, .cone, #shadow, #say-half, #say-outside, #say-away, #say-hidden, #say-drawn', { opacity: 0 }, 0 );
	tl.set( '.meshlet.outside, .meshlet.away, .meshlet.hidden', { opacity: DROPPED }, 0 );

	// triangle by triangle
	tl.to( '#plain', { opacity: 1, ...fade }, each - 0.3 );
	tl.to( '.meshlet', { opacity: 0, ...fade }, each - 0.3 );
	tl.to( '.tri', { keyframes: [ { fill: C.sun, duration: 0.08 }, { fill: C.dim, duration: 0.25 } ], stagger: ( object - each - 0.6 ) / ( 2 * n ) }, each );

	// the object as a whole: much of it is not seen
	tl.to( '#whole', { opacity: 1, ...fade }, object );
	tl.to( '.unseen', { opacity: 0, ...fade }, half );
	tl.to( '#say-half', { opacity: 1, ...fade }, half );

	// clusters, their circles and their cones
	tl.to( '#whole, #say-half', { opacity: 0, ...fade }, cut - 0.2 );
	tl.to( '.meshlet', { opacity: 1, duration: 0.3, stagger: Math.min( 0.15, ( sphere - cut - 0.5 ) / clusters.length ) }, cut + 0.2 );
	tl.set( '#plain', { opacity: 0 }, sphere - 0.1 );
	tl.to( '.ball', { opacity: 1, duration: 0.3, stagger: 0.05 }, sphere );
	tl.to( '.cone', { opacity: 1, duration: 0.3, stagger: 0.05 }, cone );

	// the three tests
	tl.pulse( '#camera', tests, { amount: 1.4 } );

	[[ 'outside', outside, away ], [ 'away', away, hidden ], [ 'hidden', hidden, whole ]].forEach( ( [ fate, at, until ] ) => {

		tl.to( '#say-' + fate, { opacity: 1, duration: 0.2 }, at );
		tl.to( `.ball.${ fate }, .cone.${ fate }`, { opacity: 0, duration: 0.4 }, at + 0.25 );
		tl.to( `.meshlet.${ fate }`, { opacity: DROPPED, duration: 0.4 }, at + 0.25 );
		tl.to( '#say-' + fate, { opacity: 0, duration: 0.2 }, until - 0.2 );

	} );

	tl.to( '#sides', { opacity: 0.4, duration: 0.2 }, away );
	tl.to( '#shadow', { opacity: 1, ...fade }, hidden );

	// what is left
	tl.to( '.ball, .cone', { opacity: 0, ...fade }, whole + 0.3 );
	tl.to( '#say-drawn', { opacity: 1, ...fade }, d.cue( 'are dropped' ) );

	// back to the first picture
	tl.to( '#say-drawn, #shadow', { opacity: 0, duration: 0.4 }, d.end );
	tl.to( '#sides', { opacity: 1, duration: 0.4 }, d.end );

}
