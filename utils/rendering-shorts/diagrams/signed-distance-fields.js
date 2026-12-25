// The signed distance field of a circle and a box, as a grid of pixels: bands of distance, one colour outside and
// another inside, and the zero contour. A point is asked its distance; a ray is sphere traced, each circle the distance
// at its centre; the union is the smaller of the two fields and the smooth union is the polynomial smooth minimum.
// Then a letter stored as a small texture of distances, and the zero contour of that texture read with a linear
// filter. All of it is computed: the fields, the contours, the march, and how close the contour stays to the letter.

import { C, AREA, circle, group, line, path, rect, text, textWidth } from '../shared/draw.js';

const CELL = 30, COLS = 30, ROWS = 19, X0 = AREA.x, Y0 = 610, X1 = X0 + COLS * CELL, Y1 = Y0 + ROWS * CELL;
const BALL = { x: 390, y: 830, r: 150 }, BOX = { x: 660, y: 960, w: 180, h: 100 };
const BAND = 40, SMOOTH = 110; // the width of a band of distance, and the reach of the smooth union

const f = ( v ) => v.toFixed( 1 );

const ball = ( x, y ) => Math.hypot( x - BALL.x, y - BALL.y ) - BALL.r;

function box( x, y ) {

	const dx = Math.abs( x - BOX.x ) - BOX.w, dy = Math.abs( y - BOX.y ) - BOX.h;
	return Math.hypot( Math.max( dx, 0 ), Math.max( dy, 0 ) ) + Math.min( Math.max( dx, dy ), 0 );

}

const union = ( x, y ) => Math.min( ball( x, y ), box( x, y ) );

// the polynomial smooth minimum
function smooth( x, y ) {

	const a = ball( x, y ), b = box( x, y ), h = Math.max( SMOOTH - Math.abs( a - b ), 0 ) / SMOOTH;
	return Math.min( a, b ) - h * h * SMOOTH / 4;

}

// The zero contour of a field over a rectangle, by marching squares: a list of segments.
function contour( field, x0, y0, x1, y1, step ) {

	const segments = [], cross = ( ax, ay, a, bx, by, b ) => [ ax + ( bx - ax ) * a / ( a - b ), ay + ( by - ay ) * a / ( a - b ) ];

	for ( let y = y0; y < y1 - 1e-6; y += step ) for ( let x = x0; x < x1 - 1e-6; x += step ) {

		const corners = [[ x, y ], [ x + step, y ], [ x + step, y + step ], [ x, y + step ]].map( ( [ px, py ] ) => [ px, py, field( px, py ) ] ), points = [];

		corners.forEach( ( a, i ) => {

			const b = corners[ ( i + 1 ) % 4 ];
			if ( ( a[ 2 ] < 0 ) !== ( b[ 2 ] < 0 ) ) points.push( cross( ...a, ...b ) );

		} );

		for ( let i = 0; i + 1 < points.length; i += 2 ) segments.push( [ points[ i ], points[ i + 1 ] ] );

	}

	return segments;

}

const outline = ( segments ) => segments.map( ( [ a, b ] ) => `M ${ f( a[ 0 ] ) } ${ f( a[ 1 ] ) } L ${ f( b[ 0 ] ) } ${ f( b[ 1 ] ) }` ).join( ' ' );

// the letter A, in a square of side 1: its outline and its counter
const LETTER = [
	[[ 0.38, 0.06 ], [ 0.62, 0.06 ], [ 0.95, 0.94 ], [ 0.72, 0.94 ], [ 0.66, 0.76 ], [ 0.34, 0.76 ], [ 0.28, 0.94 ], [ 0.05, 0.94 ]],
	[[ 0.5, 0.26 ], [ 0.6, 0.58 ], [ 0.4, 0.58 ]],
];

function letter( x, y ) {

	let distance = Infinity, inside = false;

	for ( const loop of LETTER ) loop.forEach( ( a, i ) => {

		const b = loop[ ( i + 1 ) % loop.length ], ex = b[ 0 ] - a[ 0 ], ey = b[ 1 ] - a[ 1 ], t = Math.min( 1, Math.max( 0, ( ( x - a[ 0 ] ) * ex + ( y - a[ 1 ] ) * ey ) / ( ex * ex + ey * ey ) ) );

		distance = Math.min( distance, Math.hypot( x - a[ 0 ] - ex * t, y - a[ 1 ] - ey * t ) );
		if ( ( a[ 1 ] > y ) !== ( b[ 1 ] > y ) && x < a[ 0 ] + ex * ( y - a[ 1 ] ) / ey ) inside = ! inside;

	} );

	return inside ? - distance : distance;

}

export default function ( d ) {

	const { tl } = d;

	// a field as pixels: bands of distance that fade away from the surface
	const pixels = ( id, field ) => group( id, Array.from( { length: COLS * ROWS }, ( _, k ) => {

		const col = k % COLS, row = Math.floor( k / COLS ), distance = field( X0 + ( col + 0.5 ) * CELL, Y0 + ( row + 0.5 ) * CELL ), band = Math.floor( Math.abs( distance ) / BAND ) % 2;

		return rect( X0 + col * CELL, Y0 + row * CELL, CELL + 0.5, CELL + 0.5, { fill: distance < 0 ? C.sun : C.bounce, 'fill-opacity': ( distance < 0 ? ( band ? 0.6 : 0.95 ) : ( band ? 0.2 : 0.55 ) * Math.exp( - distance / 400 ) ).toFixed( 2 ) } );

	} ) );

	const edge = ( id, field, opts = {} ) => path( outline( contour( field, X0, Y0, X1, Y1, 10 ) ), { id, stroke: C.ink, sw: 7, ...opts } );

	// asking a point: the distance, the nearest point of the surface, and the circle that touches it
	const ask = ( id, x, y, sign ) => {

		const distance = union( x, y ), gx = ( union( x + 1, y ) - union( x - 1, y ) ) / 2, gy = ( union( x, y + 1 ) - union( x, y - 1 ) ) / 2, nearest = [ x - gx * distance, y - gy * distance ];

		if ( Math.abs( union( ...nearest ) ) > 1.5 ) throw new Error( 'signed-distance-fields: the nearest point is not on the surface.' );
		if ( ( distance > 0 ) !== ( sign === '+' ) ) throw new Error( 'signed-distance-fields: the sign of a point is wrong.' );

		return group( id, [
			circle( x, y, Math.abs( distance ), { fill: 'none', stroke: C.ink, sw: 5, dash: '6 12' } ),
			line( x, y, ...nearest, { stroke: C.ink, sw: 7 } ),
			circle( ...nearest, 10, { fill: C.ink } ),
			circle( x, y, 34, { fill: C.ground, stroke: C.ink, sw: 5 } ),
			text( x, y + 17, sign, { size: 50, weight: 700, anchor: 'middle' } ),
		] );

	};

	// sphere tracing: step by the distance, ask again
	const from = [ 125, 1140 ], aim = [ 480, 985 ], length = Math.hypot( aim[ 0 ] - from[ 0 ], aim[ 1 ] - from[ 1 ] ), dir = [ ( aim[ 0 ] - from[ 0 ] ) / length, ( aim[ 1 ] - from[ 1 ] ) / length ];
	const jumps = [];
	let p = from;

	while ( jumps.length < 40 && union( ...p ) > 2 ) {

		const r = union( ...p );
		jumps.push( { p, r } );
		p = [ p[ 0 ] + dir[ 0 ] * r, p[ 1 ] + dir[ 1 ] * r ];

	}

	if ( union( ...p ) > 2 || jumps.length < 4 || jumps.length > 12 ) throw new Error( `signed-distance-fields: the march takes ${ jumps.length } steps.` );
	for ( const jump of jumps ) for ( let a = 0; a < 6.28; a += 0.1 ) if ( union( jump.p[ 0 ] + Math.cos( a ) * jump.r, jump.p[ 1 ] + Math.sin( a ) * jump.r ) < - 0.01 ) throw new Error( 'signed-distance-fields: a step is not safe.' );

	// the letter as a texture of distances, and its contour through a linear filter
	const N = 12, TEXEL = 30, TEX = { x: 100, y: 700 }, BIG = { x: 500, y: 640, size: 480 };
	const stored = Array.from( { length: N * N }, ( _, k ) => letter( ( k % N + 0.5 ) / N, ( Math.floor( k / N ) + 0.5 ) / N ) * N ); // in texels
	const filtered = ( x, y ) => {

		const u = Math.min( N - 1, Math.max( 0, x * N - 0.5 ) ), v = Math.min( N - 1, Math.max( 0, y * N - 0.5 ) ), i = Math.min( N - 2, Math.floor( u ) ), j = Math.min( N - 2, Math.floor( v ) ), s = u - i, t = v - j;
		const at = ( a, b ) => stored[ b * N + a ];

		return ( at( i, j ) * ( 1 - s ) + at( i + 1, j ) * s ) * ( 1 - t ) + ( at( i, j + 1 ) * ( 1 - s ) + at( i + 1, j + 1 ) * s ) * t;

	};

	const glyph = contour( filtered, 0, 0, 1, 1, 1 / 80 ), error = glyph.reduce( ( sum, [ a ] ) => sum + Math.abs( letter( ...a ) ) * N, 0 ) / glyph.length;

	if ( glyph.length < 100 || error > 0.12 ) throw new Error( `signed-distance-fields: the contour is ${ error.toFixed( 2 ) } texels from the letter.` );

	const name = ( id, label ) => text( X0, Y0 - 26, label, { id, cls: 'name', size: 46, weight: 700 } );
	const plate = ( x, y, label, fill ) => {

		const w = textWidth( label, 42 ) + 60;
		return [ rect( x - w / 2, y - 46, w, 66, { fill: C.ground, stroke: fill, sw: 4, rx: 12 } ), text( x, y, label, { size: 42, weight: 700, anchor: 'middle', fill } ) ];

	};

	d.add(
		`<defs><clipPath id="field-clip"><rect x="${ X0 }" y="${ Y0 }" width="${ X1 - X0 }" height="${ Y1 - Y0 }" /></clipPath></defs>`,
		rect( X0, Y0, X1 - X0, Y1 - Y0, { id: 'ground', fill: C.ground } ),
		pixels( 'melted', smooth ), pixels( 'merged', union ),
		edge( 'melted-edge', smooth ), edge( 'merged-edge', union ),
		group( 'two', [ edge( null, ball, { stroke: C.good, sw: 9 } ), edge( null, box, { stroke: C.ink, sw: 9, dash: '4 16' } ) ] ),

		name( 'name-ask', 'distance to the surface' ), name( 'name-march', 'sphere tracing' ), name( 'name-min', 'union: the smaller' ), name( 'name-melt', 'smooth union' ), name( 'name-text', 'distances in a texture' ),
		ask( 'outside', 800, 740, '+' ), ask( 'inside', 380, 850, '\u2212' ),
		group( 'zero', plate( 815, 790, 'zero', C.ink ) ),

		group( 'march', [
			line( ...from, ...p, { stroke: C.ink, sw: 6 } ),
			jumps.map( ( jump ) => group( null, [ circle( ...jump.p, jump.r, { fill: C.ground, 'fill-opacity': 0.35, stroke: C.ink, sw: 5 } ), circle( ...jump.p, 9, { fill: C.ink } ) ], { cls: 'jump' } ) ),
			circle( ...p, 15, { id: 'landed', fill: C.good, stroke: C.ground, sw: 4 } ),
		], { 'clip-path': 'url(#field-clip)' } ),

		// the letter
		group( 'texture', [
			stored.map( ( distance, k ) => rect( TEX.x + k % N * TEXEL, TEX.y + Math.floor( k / N ) * TEXEL, TEXEL + 0.5, TEXEL + 0.5, { fill: `rgb(${ Array( 3 ).fill( Math.round( 255 * Math.min( 1, Math.max( 0, 0.5 - distance / 5 ) ) ) ).join( ',' ) })` } ) ),
			rect( TEX.x, TEX.y, N * TEXEL, N * TEXEL, { stroke: C.ink, sw: 4 } ),
			text( TEX.x, TEX.y + N * TEXEL + 52, 'texture', { size: 42, weight: 700 } ),
		] ),
		group( 'sharp', [
			path( outline( glyph.map( ( segment ) => segment.map( ( [ x, y ] ) => [ BIG.x + x * BIG.size, BIG.y + y * BIG.size ] ) ) ), { stroke: C.sun, sw: 8 } ),
			text( BIG.x + BIG.size, BIG.y + BIG.size + 46, 'sharp outline', { size: 42, weight: 700, anchor: 'end', fill: C.sun } ),
		] ),
	);

	const give = d.cue( 'give it any point' ), positive = d.cue( 'Positive outside' ), negative = d.cue( 'negative inside' ), zero = d.cue( 'zero exactly' ), makes = d.cue( 'It makes hard' ), rays = d.cue( 'Ray marching' ), far = d.cue( 'how far you can' ), again = d.cue( 'and jump.' );
	const smaller = d.cue( 'Take the smaller' ), mergedAt = d.cue( 'merged two shapes' ), blend = d.cue( 'Blend them' ), storedAt = d.cue( 'Stored in a texture' ), draws = d.cue( 'it draws text' );

	tl.set( '.name, #outside, #inside, #zero, #march, .jump, #landed, #two, #texture, #sharp, #melted, #melted-edge', { opacity: 0 }, 0 );

	// a point, and its distance
	tl.to( '#name-ask', { opacity: 1, duration: 0.3 }, Math.max( give, 1.8 ) );
	tl.to( '#outside', { opacity: 1, duration: 0.3 }, give + 0.4 );
	tl.pulse( '#outside', positive, { amount: 1.05 } );
	tl.to( '#inside', { opacity: 1, duration: 0.3 }, negative );
	tl.to( '#outside', { opacity: 0, duration: 0.3 }, negative );
	tl.to( '#inside', { opacity: 0, duration: 0.3 }, zero );
	tl.to( '#zero', { opacity: 1, duration: 0.3 }, zero );
	tl.pulse( '#merged-edge', zero + 0.2, { amount: 1.03 } );
	tl.to( '#zero, #name-ask', { opacity: 0, duration: 0.3 }, makes );

	// sphere tracing
	tl.to( '#merged', { opacity: 0.3, duration: 0.3 }, rays - 0.2 );
	tl.to( '#name-march, #march', { opacity: 1, duration: 0.3 }, rays );
	tl.to( '.jump', { opacity: 1, duration: 0.2, stagger: ( again + 0.3 - far ) / jumps.length }, far );
	tl.to( '#landed', { opacity: 1, duration: 0.2 }, again + 0.4 );

	// the smaller of two fields, and their blend
	tl.to( '#march, #name-march', { opacity: 0, duration: 0.3 }, smaller - 0.3 );
	tl.to( '#merged', { opacity: 1, duration: 0.3 }, smaller - 0.3 );
	tl.to( '#name-min, #two', { opacity: 1, duration: 0.3 }, smaller );
	tl.to( '#two', { opacity: 0, duration: 0.4 }, mergedAt );
	tl.pulse( '#merged-edge', mergedAt, { amount: 1.03 } );
	tl.set( '#melted, #melted-edge', { opacity: 1 }, blend - 0.1 );
	tl.to( '#merged, #merged-edge, #name-min', { opacity: 0, duration: 0.5 }, blend );
	tl.to( '#name-melt', { opacity: 1, duration: 0.3 }, blend + 0.2 );

	// a letter in a texture
	tl.to( '#melted, #melted-edge, #name-melt', { opacity: 0, duration: 0.3 }, storedAt - 0.3 );
	tl.to( '#texture, #name-text', { opacity: 1, duration: 0.3 }, storedAt );
	tl.to( '#sharp', { opacity: 1, duration: 0.3 }, draws );

	// back to the first picture
	tl.to( '#texture, #sharp, #name-text', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#merged, #merged-edge', { opacity: 1, duration: 0.4 }, d.end + 0.2 );

}
