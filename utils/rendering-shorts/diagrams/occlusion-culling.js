// Occlusion culling, seen from above. A camera looks up the frame at a wall with small buildings behind and beside
// it. The depth buffer is one row of pixels, drawn at the far end of the view so that each pixel is above the wedge
// of the world that it sees: the wall is drawn into it. Then the bounding box of each building in view is projected
// onto the pixels it covers and its nearest depth is compared with what is stored there; it is skipped when it is
// farther in every one of them. Last, the depth pyramid: each coarser texel keeps the farthest depth of the two under
// it, and one texel answers for the box. The buildings, the depth buffer, the tests, the pyramid and the counts are computed.

import { C, AREA, circle, group, path, polygon, rect, text } from '../shared/draw.js';

const EYE = [ 540, 1075 ], FAR = 495, SPREAD = 440 / 495; // the camera, how far it sees, and the tangent of half its angle
const N = 16, W = 55, STRIP = { x: 100, y: 504, h: 68 }; // the pixels of the depth buffer, and where they are drawn
const WALL = [ 330, 845, 600, 880 ]; // the nearest building: left, top, right, bottom
const COUNT = 22; // the small buildings

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

function mix( a, b, t ) {

	return '#' + [ 1, 3, 5 ].map( ( i ) => Math.round( parseInt( a.slice( i, i + 2 ), 16 ) * ( 1 - t ) + parseInt( b.slice( i, i + 2 ), 16 ) * t ).toString( 16 ).padStart( 2, '0' ) ).join( '' );

}

const depthOf = ( [ , y ] ) => EYE[ 1 ] - y; // how far a point is in front of the camera
const across = ( [ x, y ] ) => ( ( x - EYE[ 0 ] ) / ( depthOf( [ x, y ] ) * SPREAD ) + 1 ) / 2 * N; // where it is on the row of pixels, in pixels
const onFar = ( s ) => STRIP.x + s * W; // and where that is drawn, at the far end

// Squares turned at random, none on another.
function buildings() {

	const random = mulberry32( 3 ), list = [];

	for ( let tries = 0; list.length < COUNT; tries ++ ) {

		const x = 125 + random() * 830, y = 628 + random() * 165, half = 20 + random() * 8, turn = random() * 1.57;

		if ( tries > 5000 ) throw new Error( 'occlusion-culling: no room for the buildings.' );
		if ( list.some( ( other ) => Math.hypot( other.x - x, other.y - y ) < 74 ) ) continue;

		list.push( { x, y, corners: [ 0, 1, 2, 3 ].map( ( k ) => [ x + half * 1.41 * Math.cos( turn + k * 1.5708 ), y + half * 1.41 * Math.sin( turn + k * 1.5708 ) ] ) } );

	}

	return list;

}

export default function ( d ) {

	const { tl } = d, list = buildings();

	// the depth buffer: the wall, seen through the middle of each pixel
	const stored = Array.from( { length: N }, ( _, c ) => {

		const slope = ( ( c + 0.5 ) / N * 2 - 1 ) * SPREAD; // sideways per unit of depth
		let nearest = Infinity;

		for ( let z = 1; z <= FAR; z ++ ) {

			const x = EYE[ 0 ] + slope * z, y = EYE[ 1 ] - z;

			if ( x >= WALL[ 0 ] && x <= WALL[ 2 ] && y >= WALL[ 1 ] && y <= WALL[ 3 ] ) {

				nearest = z; break;

			}

		}

		return nearest;

	} );

	// each building: its bounding box, the pixels the box covers, its nearest depth, and what becomes of it
	for ( const item of list ) {

		const xs = item.corners.map( ( p ) => p[ 0 ] ), ys = item.corners.map( ( p ) => p[ 1 ] );

		item.box = [ Math.min( ...xs ), Math.min( ...ys ), Math.max( ...xs ), Math.max( ...ys ) ];

		const corners = [[ item.box[ 0 ], item.box[ 1 ] ], [ item.box[ 2 ], item.box[ 1 ] ], [ item.box[ 2 ], item.box[ 3 ] ], [ item.box[ 0 ], item.box[ 3 ] ]], spans = corners.map( across );

		item.span = [ Math.min( ...spans ), Math.max( ...spans ) ];
		item.near = EYE[ 1 ] - item.box[ 3 ];
		item.outside = item.span[ 1 ] <= 0 || item.span[ 0 ] >= N;
		item.pixels = [ Math.max( 0, Math.floor( item.span[ 0 ] ) ), Math.min( N - 1, Math.floor( item.span[ 1 ] ) ) ];
		item.hidden = ! item.outside && stored.slice( item.pixels[ 0 ], item.pixels[ 1 ] + 1 ).every( ( z ) => z < item.near );
		item.state = item.outside ? 'outside' : item.hidden ? 'hidden' : 'drawn';

	}

	list.sort( ( a, b ) => a.x - b.x ).forEach( ( item, k ) => item.id = `o${ k }` );

	const inView = list.filter( ( item ) => ! item.outside ), hidden = list.filter( ( item ) => item.hidden ), drawn = inView.length - hidden.length;

	// the pyramid: a coarser texel keeps the farthest of the two under it, so what it says holds for both
	const levels = [ stored ];

	while ( levels.at( - 1 ).length > 1 ) levels.push( Array.from( { length: levels.at( - 1 ).length / 2 }, ( _, i ) => Math.max( levels.at( - 1 )[ 2 * i ], levels.at( - 1 )[ 2 * i + 1 ] ) ) );

	// the level at which one texel covers the pixels of a box
	const levelOf = ( item ) => levels.findIndex( ( _, k ) => item.pixels[ 0 ] >> k === item.pixels[ 1 ] >> k );

	// the building that is followed: hidden, over more than one pixel, and under one texel of a middle level
	const example = hidden.find( ( item ) => item.span[ 0 ] > 0 && item.pixels[ 1 ] > item.pixels[ 0 ] && levelOf( item ) < levels.length - 2 && levels[ levelOf( item ) ][ item.pixels[ 0 ] >> levelOf( item ) ] < item.near );

	if ( hidden.length * 2 <= inView.length ) throw new Error( `occlusion-culling: ${ hidden.length } of ${ inView.length } in view are hidden, which is not most of them.` );
	if ( inView.length === list.length || drawn === 0 ) throw new Error( 'occlusion-culling: nothing is outside the view, or nothing is left to draw.' );
	if ( example === undefined ) throw new Error( 'occlusion-culling: no hidden building is answered by one texel of the pyramid.' );

	const level = levelOf( example ), cell = example.pixels[ 0 ] >> level;

	console.log( `occlusion-culling: ${ list.length } buildings, ${ inView.length } in view, ${ hidden.length } hidden, ${ drawn } drawn. The one followed covers pixels ${ example.pixels.join( ' to ' ) }, at depth ${ example.near.toFixed( 0 ) } behind ${ levels[ level ][ cell ] }: texel ${ cell } of level ${ level }.` );

	// how each state is drawn
	const looks = {
		plain: { fill: C.edge, stroke: C.ink, opacity: 1 },
		outside: { fill: C.edge, stroke: C.ink, opacity: 0.2 },
		hidden: { fill: C.panel, stroke: C.warn, opacity: 0.55 },
		drawn: { fill: mix( C.ground, C.good, 0.55 ), stroke: C.good, opacity: 1 },
	};

	// what the wall hides: from its edges to the far end, inside the view
	const sides = [[ WALL[ 0 ], WALL[ 1 ] ], [ WALL[ 0 ], WALL[ 3 ] ], [ WALL[ 2 ], WALL[ 1 ] ], [ WALL[ 2 ], WALL[ 3 ] ]].map( ( p ) => ( { p, s: across( p ) } ) );
	const left = sides.reduce( ( a, b ) => b.s < a.s ? b : a ), right = sides.reduce( ( a, b ) => b.s > a.s ? b : a ), farY = EYE[ 1 ] - FAR;
	const edge = ( side ) => side.s < 0 ? [ EYE[ 0 ] - SPREAD * depthOf( [ 0, WALL[ 1 ] ] ), WALL[ 1 ] ] : side.p; // an edge outside the view is cut at the side of the view
	const shade = ( z ) => z === Infinity ? C.panel : mix( C.ground, C.ink, 1 - 0.75 * z / FAR );
	const f = ( list ) => 'M ' + list.map( ( [ x, y ] ) => `${ x.toFixed( 1 ) } ${ y.toFixed( 1 ) }` ).join( ' L ' );

	d.add(
		path( f( [ edge( left ), [ onFar( Math.max( 0, left.s ) ), farY ], [ onFar( right.s ), farY ], right.p ] ) + ' Z', { id: 'shadow', fill: '#000000', 'fill-opacity': 0.45, stroke: C.faint, sw: 4, dash: '4 14' } ),
		path( f( [[ onFar( 0 ), farY ], EYE, [ onFar( N ), farY ]] ), { id: 'view', stroke: C.dim, sw: 5 } ),
		list.map( ( item ) => polygon( item.corners, { id: item.id, cls: item.state, sw: 5, 'stroke-linejoin': 'round', ...looks[ item.state ] } ) ),
		rect( WALL[ 0 ], WALL[ 1 ], WALL[ 2 ] - WALL[ 0 ], WALL[ 3 ] - WALL[ 1 ], { id: 'wall', fill: C.sun, stroke: C.sun, sw: 4 } ),
		circle( ...EYE, 16, { fill: C.ink } ),
		group( 'named', [
			rect( WALL[ 0 ] + 10, WALL[ 3 ] + 16, 330, 62, { fill: C.ground, rx: 10 } ),
			text( WALL[ 0 ] + 26, WALL[ 3 ] + 62, 'nearest building', { size: 40, weight: 700, fill: C.sun } ),
		] ),
	);

	// the depth buffer
	d.add( group( 'depth', [
		stored.map( ( z, c ) => rect( STRIP.x + c * W, STRIP.y, W, STRIP.h, { cls: 'px', fill: shade( z ), stroke: C.ground, sw: 4 } ) ),
		rect( STRIP.x, STRIP.y, N * W, STRIP.h, { stroke: C.ink, sw: 4 } ),
		text( STRIP.x + N * W - 16, STRIP.y + 48, 'depth buffer', { id: 'depth-name', size: 40, weight: 700, anchor: 'end' } ),
	] ) );

	// the test of one building: its box, the wedge of the view the box is in, the pixels over it, and the two depths
	const [ x0, y0, x1, y1 ] = example.box, wedge = [ onFar( example.span[ 0 ] ), onFar( example.span[ 1 ] ) ], middle = ( x0 + x1 ) / 2;

	d.add( group( 'test', [
		polygon( [ EYE, [ wedge[ 0 ], farY ], [ wedge[ 1 ], farY ]], { id: 'wedge', fill: C.bounce, 'fill-opacity': 0.16, stroke: C.bounce, sw: 4, 'stroke-linejoin': 'round' } ),
		rect( STRIP.x + example.pixels[ 0 ] * W, STRIP.y - 4, ( example.pixels[ 1 ] - example.pixels[ 0 ] + 1 ) * W, STRIP.h + 8, { id: 'covered', stroke: C.bounce, sw: 8 } ),
		rect( x0 - 7, y0 - 7, x1 - x0 + 14, y1 - y0 + 14, { id: 'bounds', stroke: C.bounce, sw: 6 } ),
		group( 'farther', [
			path( `M ${ middle } ${ WALL[ 1 ] - 8 } V ${ y1 + 14 } M ${ middle - 14 } ${ y1 + 30 } L ${ middle } ${ y1 + 14 } L ${ middle + 14 } ${ y1 + 30 }`, { stroke: C.warn, sw: 6 } ),
			rect( middle + 22, ( WALL[ 1 ] + y1 ) / 2 - 34, 190, 62, { fill: C.ground, rx: 10 } ),
			text( middle + 38, ( WALL[ 1 ] + y1 ) / 2 + 12, 'farther', { size: 42, weight: 700, fill: C.warn } ),
		] ),
	] ) );

	// the pyramid, under the depth buffer
	const ROW = 64, rowY = ( k ) => STRIP.y + STRIP.h + 12 + ( k - 1 ) * ( ROW + 8 );

	d.add( group( 'pyramid', [
		rect( AREA.x, STRIP.y + STRIP.h + 2, AREA.w, ( levels.length - 1 ) * ( ROW + 8 ) + 16, { fill: C.ground, 'fill-opacity': 0.9, rx: 10 } ),
		levels.slice( 1 ).map( ( row, k ) => row.map( ( z, i ) => rect( STRIP.x + i * W * 2 ** ( k + 1 ), rowY( k + 1 ), W * 2 ** ( k + 1 ), ROW, { fill: shade( z ), stroke: C.ground, sw: 4 } ) ) ),
		level === 0 ? '' : rect( STRIP.x + cell * W * 2 ** level, rowY( level ), W * 2 ** level, ROW, { id: 'read', stroke: C.sun, sw: 8 } ),
		rect( STRIP.x + ( cell + 1 ) * W * 2 ** level + 14, rowY( Math.max( 1, level ) ) + 2, 170, ROW - 4, { fill: C.ground, rx: 10 } ),
		text( STRIP.x + ( cell + 1 ) * W * 2 ** level + 30, rowY( Math.max( 1, level ) ) + 47, '1 read', { size: 44, weight: 700, fill: C.sun } ),
	] ) );

	// the counts
	const count = ( id, k, name, value, fill ) => group( id, [
		rect( AREA.x + k * 307, 1104, 286, 90, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		text( AREA.x + k * 307 + 20, 1164, name, { size: 40, weight: 700 } ),
		text( AREA.x + k * 307 + 268, 1168, value, { size: 58, weight: 700, anchor: 'end', fill } ),
	] );

	d.add( count( 'in-view', 0, 'in view', inView.length, C.ink ), count( 'hidden-n', 1, 'hidden', hidden.length, C.warn ), count( 'drawn-n', 2, 'drawn', drawn, C.good ) );

	const outside = d.cue( 'removes what is outside' ), behind = d.cue( 'is hidden behind' ), still = d.cue( 'the GPU would still' ), those = d.cue( 'removes those too' ), first = d.cue( 'Draw the big nearby' ), reuse = d.cue( 'or reuse last' ), each = d.cue( 'for each remaining' ), bounds = d.cue( 'test its bounding box' ), against = d.cue( 'against that depth' ), whole = d.cue( 'If the whole box' ), skip = d.cue( 'so skip it' ), pyramid = d.cue( 'A depth pyramid' ), single = d.cue( 'a single texture read' );
	const to = ( selector, look, at ) => tl.to( selector, { ...looks[ look ], duration: 0.3 }, at );
	const others = '.hidden:not( #' + example.id + ' )';

	tl.set( '#named, #test, #pyramid', { opacity: 0 }, 0 );

	// everything, and what is outside the view
	tl.to( '#shadow, #depth, #hidden-n, #drawn-n, #in-view', { opacity: 0, duration: 0.3 }, 0.4 );
	to( '.outside, .hidden, .drawn', 'plain', 0.4 );
	tl.pulse( '#view', 0.8, { amount: 1.03 } );
	to( '.outside', 'outside', outside );
	tl.to( '#in-view', { opacity: 1, duration: 0.3 }, outside + 0.3 );

	// most of the rest is behind the wall, and still drawn
	tl.to( '#named', { opacity: 1, duration: 0.3 }, d.cue( 'the nearest building' ) );
	tl.to( '#shadow', { opacity: 1, duration: 0.4 }, behind );
	tl.to( '.hidden', { stroke: C.warn, duration: 0.3 }, still );
	tl.pulse( '.hidden', still + 0.3, { amount: 1.2 } );
	to( '.hidden', 'hidden', those );
	tl.to( '#hidden-n', { opacity: 1, duration: 0.3 }, those + 0.2 );

	// how: the wall first, into the depth buffer
	tl.to( '#named, #shadow, #hidden-n', { opacity: 0, duration: 0.3 }, first - 0.3 );
	to( '.hidden', 'plain', first - 0.3 );
	tl.set( '.px, #depth-name', { opacity: 0 }, first - 0.3 );
	tl.pulse( '#wall', first, { amount: 1.08 } );
	tl.to( '#depth', { opacity: 1, duration: 0.2 }, first + 0.2 );
	tl.to( '.px', { opacity: 1, duration: 0.2, stagger: 0.04 }, first + 0.4 );
	tl.to( '#shadow', { opacity: 1, duration: 0.4 }, first + 0.6 );
	tl.to( '#depth-name', { opacity: 1, duration: 0.3 }, reuse );

	// one building: its box against that depth
	tl.set( '#wedge, #covered, #bounds, #farther', { opacity: 0 }, each - 0.3 );
	tl.to( '#test', { opacity: 1, duration: 0.1 }, each - 0.2 );
	tl.pulse( '#' + example.id, each, { amount: 1.25 } );
	tl.to( '#bounds', { opacity: 1, duration: 0.3 }, bounds );
	tl.to( '#wedge, #covered', { opacity: 1, duration: 0.3 }, against );
	tl.to( '#farther', { opacity: 1, duration: 0.3 }, whole + 0.3 );
	to( '#' + example.id, 'hidden', skip );
	tl.to( '#farther, #wedge', { opacity: 0, duration: 0.3 }, skip + 0.2 );

	// and the others
	to( others, 'hidden', skip + 0.3 );
	to( '.drawn', 'drawn', skip + 0.3 );
	tl.to( '#hidden-n, #drawn-n', { opacity: 1, duration: 0.3 }, skip + 0.3 );

	// the pyramid: one texel for the box
	tl.set( '#read', { opacity: 0 }, pyramid - 0.2 );
	tl.to( '#pyramid', { opacity: 1, duration: 0.3 }, pyramid );
	tl.to( '#read', { opacity: 1, duration: 0.3 }, single );

	// back to the first picture
	tl.to( '#pyramid, #test', { opacity: 0, duration: 0.4 }, d.end - 0.2 );

}
