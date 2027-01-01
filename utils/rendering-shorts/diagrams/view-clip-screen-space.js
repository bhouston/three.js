// Three squares seen from above, carried through the spaces after the world. View space: a camera at the origin, looking
// up the page, and its frustum. Clip space, plotted as x against w: a real projection matrix makes every side of the
// frustum the plane x = w or x = -w, and the square that crosses one is cut there. Divided by w: the frustum is the
// square from -1 to 1, and the far square is narrower. Screen space: that square stretched over a row of pixels, each
// lit by the nearest square over its centre. Every corner drawn is the corner of view space through the matrix.

import { C, group, line, path, polygon, rect, text } from '../shared/draw.js';

const NEAR = 1, FAR = 4, TAN = Math.tan( 40 * Math.PI / 180 ); // the frustum, and the tangent of half its angle
const SQUARES = [ { x: - 0.3, depth: 1.5 }, { x: 0.5, depth: 3.3 }, { x: - 2, depth: 2.6 } ], HALF = 0.4;
const ORIGIN = [ 540, 1110 ], U = 105; // the camera, and a unit of view space and of clip space, in pixels
const NDC = { x: 540, y: 880, half: 210 };
const WINDOW = { x: 120, y: 670, w: 840, h: 360, columns: 12, row: 1060 };

const f = ( v ) => v.toFixed( 1 );

// The perspective matrix of OpenGL, as rows, for a square image.
const PROJECTION = [[ 1 / TAN, 0, 0, 0 ], [ 0, 1 / TAN, 0, 0 ], [ 0, 0, ( FAR + NEAR ) / ( NEAR - FAR ), 2 * FAR * NEAR / ( NEAR - FAR ) ], [ 0, 0, - 1, 0 ]];

// A point of view space, x across and `depth` in front of the camera, in clip space: ( x, y, z, w ).
const clip = ( x, depth ) => PROJECTION.map( ( row ) => row[ 0 ] * x + row[ 2 ] * - depth + row[ 3 ] );

// Where a point of clip space is drawn, a space.
const PLOTS = [
	( [ x, , , w ] ) => [ ORIGIN[ 0 ] + U * x * TAN, ORIGIN[ 1 ] - U * w ], // view space: x and the depth, which the matrix left in w
	( [ x, , , w ] ) => [ ORIGIN[ 0 ] + U * x, ORIGIN[ 1 ] - U * w ], // clip space: x against w
	( [ x, , z, w ] ) => [ NDC.x + NDC.half * x / w, NDC.y - NDC.half * z / w ], // divided by w
	( [ x, , z, w ] ) => [ WINDOW.x + ( x / w + 1 ) / 2 * WINDOW.w, WINDOW.y + WINDOW.h - ( z / w + 1 ) / 2 * WINDOW.h ], // the window, and the depth
];

// The part of a polygon of clip space where `side` is not negative: Sutherland and Hodgman, one plane.
function cut( points, side ) {

	return points.flatMap( ( a, i ) => {

		const b = points[ ( i + 1 ) % points.length ], da = side( a ), db = side( b ), k = da / ( da - db ), crossing = a.map( ( v, j ) => v + ( b[ j ] - v ) * k );

		return da >= 0 ? ( db >= 0 ? [ a ] : [ a, crossing ] ) : ( db >= 0 ? [ crossing ] : [] );

	} );

}

// The nearest depth of a polygon over x, after the division, or Infinity.
function depthAt( points, x ) {

	const hits = [];

	points.forEach( ( a, i ) => {

		const b = points[ ( i + 1 ) % points.length ], ax = a[ 0 ] / a[ 3 ], bx = b[ 0 ] / b[ 3 ];

		if ( ( ax - x ) * ( bx - x ) < 0 ) hits.push( a[ 2 ] / a[ 3 ] + ( b[ 2 ] / b[ 3 ] - a[ 2 ] / a[ 3 ] ) * ( x - ax ) / ( bx - ax ) );

	} );

	return Math.min( ...hits, Infinity );

}

export default function ( d ) {

	const { tl } = d, colors = [ C.sun, C.bounce, C.ink ];
	const frustum = [ clip( - NEAR * TAN, NEAR ), clip( NEAR * TAN, NEAR ), clip( FAR * TAN, FAR ), clip( - FAR * TAN, FAR ) ];
	const squares = SQUARES.map( ( { x, depth } ) => [[ - 1, - 1 ], [ 1, - 1 ], [ 1, 1 ], [ - 1, 1 ]].map( ( [ sx, sy ] ) => clip( x + sx * HALF, depth + sy * HALF ) ) );
	const left = ( c ) => c[ 0 ] + c[ 3 ], inside = squares.map( ( square ) => cut( square, left ) ), outside = cut( squares[ 2 ], ( c ) => - left( c ) );

	// the claims
	if ( frustum.some( ( c ) => Math.abs( Math.abs( c[ 0 ] ) - c[ 3 ] ) > 1e-12 || Math.abs( Math.abs( c[ 2 ] ) - c[ 3 ] ) > 1e-12 ) ) throw new Error( 'view-clip-screen-space: the sides of the frustum are not the planes of clip space.' );
	if ( frustum.some( ( c ) => Math.abs( Math.abs( c[ 0 ] / c[ 3 ] ) - 1 ) > 1e-12 || Math.abs( Math.abs( c[ 2 ] / c[ 3 ] ) - 1 ) > 1e-12 ) ) throw new Error( 'view-clip-screen-space: the divided frustum does not run from minus one to one.' );
	if ( inside[ 0 ].length !== 4 || inside[ 1 ].length !== 4 || outside.length !== 3 || inside[ 2 ].length !== 5 ) throw new Error( 'view-clip-screen-space: one square, and only one, is not cut by the side of the frustum.' );
	if ( squares.some( ( square ) => square.some( ( c ) => Math.abs( c[ 2 ] ) > c[ 3 ] || c[ 0 ] > c[ 3 ] ) ) ) throw new Error( 'view-clip-screen-space: a square leaves the frustum by another side.' );

	const width = ( square ) => Math.max( ...square.map( ( c ) => c[ 0 ] / c[ 3 ] ) ) - Math.min( ...square.map( ( c ) => c[ 0 ] / c[ 3 ] ) );

	if ( width( squares[ 1 ] ) >= width( squares[ 0 ] ) ) throw new Error( 'view-clip-screen-space: the far square is not narrower after the division.' );

	// the row of pixels: the nearest square over the centre of each
	const { columns } = WINDOW, cell = WINDOW.w / columns;
	const pixels = Array.from( { length: columns }, ( _, i ) => {

		const depths = inside.map( ( points ) => depthAt( points, ( i + 0.5 ) / columns * 2 - 1 ) ), nearest = Math.min( ...depths );

		return { covered: depths.filter( ( depth ) => depth < Infinity ).length, color: nearest < Infinity ? colors[ depths.indexOf( nearest ) ] : null };

	} );

	if ( ! pixels.some( ( pixel ) => pixel.covered > 1 ) || ! colors.every( ( color ) => pixels.some( ( pixel ) => pixel.color === color ) ) ) throw new Error( 'view-clip-screen-space: the pixels do not show every square, one in front of another.' );

	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 44, weight: 700, mono: true, anchor: 'middle', ...opts } );
	const shape = ( points, stage ) => 'M ' + points.map( PLOTS[ stage ] ).map( ( [ x, y ] ) => `${ f( x ) } ${ f( y ) }` ).join( ' L ' ) + ' Z';
	const shapes = [[ 'frustum', frustum ], [ 'out', outside ], ...inside.map( ( points, i ) => [ 'square' + i, points ] ) ];
	const apex = ( stage, i ) => PLOTS[ stage ]( frustum[ i ] );

	d.add(
		[ 'view space', 'clip space', 'divided by w', 'screen space' ].map( ( name, i ) => text( 540, 520, name, { id: 'name' + i, size: 64, weight: 700, head: true, anchor: 'middle' } ) ),
		label( 540, 610, '−w ≤ x ≤ w', { id: 'test', fill: C.good, size: 50 } ),
		label( 540, 610, 'x ÷ w   z ÷ w', { id: 'divide', fill: C.good, size: 50 } ),
		path( shape( frustum, 3 ), { id: 'frustum', fill: C.panel, stroke: C.dim, sw: 5, 'stroke-linejoin': 'round' } ),
		group( 'camera', [
			[ 0, 1 ].map( ( i ) => `<line id="apex${ i }" x1="${ ORIGIN[ 0 ] }" y1="${ ORIGIN[ 1 ] }" x2="${ f( apex( 0, i )[ 0 ] ) }" y2="${ f( apex( 0, i )[ 1 ] ) }" stroke="${ C.dim }" stroke-width="5" stroke-dasharray="10 10" />` ),
			polygon( [[ ORIGIN[ 0 ], ORIGIN[ 1 ] - 34 ], [ ORIGIN[ 0 ] + 30, ORIGIN[ 1 ] + 22 ], [ ORIGIN[ 0 ] - 30, ORIGIN[ 1 ] + 22 ]], { fill: C.ink, stroke: C.ground, sw: 5, 'stroke-linejoin': 'round' } ),
			text( ORIGIN[ 0 ] + 56, ORIGIN[ 1 ] + 22, 'camera', { id: 'lcamera', size: 42, weight: 700, fill: C.dim } ),
		] ),
		label( ORIGIN[ 0 ] - 330, ORIGIN[ 1 ] - 30, '−z ↑', { id: 'lz', fill: C.dim } ),
		label( ORIGIN[ 0 ] - 330, ORIGIN[ 1 ] - 30, 'w ↑', { id: 'lw', fill: C.dim } ),
		path( shape( outside, 0 ), { id: 'out', fill: colors[ 2 ] } ),
		inside.map( ( points, i ) => path( shape( points, 3 ), { id: 'square' + i, fill: colors[ i ], stroke: 'none' } ) ),
		group( 'ticks', [
			label( NDC.x - NDC.half, NDC.y + NDC.half + 56, '−1', { fill: C.dim } ), label( NDC.x + NDC.half, NDC.y + NDC.half + 56, '1', { fill: C.dim } ),
			label( NDC.x - NDC.half - 22, NDC.y + NDC.half - 4, '−1', { fill: C.dim, anchor: 'end' } ), label( NDC.x - NDC.half - 22, NDC.y - NDC.half + 34, '1', { fill: C.dim, anchor: 'end' } ),
		] ),
		group( 'columns', Array.from( { length: columns - 1 }, ( _, i ) => line( WINDOW.x + ( i + 1 ) * cell, WINDOW.y, WINDOW.x + ( i + 1 ) * cell, WINDOW.y + WINDOW.h, { stroke: C.edge, sw: 4 } ) ) ),
		group( 'row', pixels.map( ( pixel, i ) => [
			rect( WINDOW.x + i * cell + 3, WINDOW.row + 3, cell - 6, cell - 6, { fill: C.panel, stroke: C.edge, sw: 4, rx: 6 } ),
			pixel.color === null ? '' : rect( WINDOW.x + i * cell + 3, WINDOW.row + 3, cell - 6, cell - 6, { fill: pixel.color, rx: 6, cls: 'lit' } ),
		] ) ),
	);

	// Every shape, to where it is drawn in a space.
	function stage( to, at, duration ) {

		for ( const [ id, points ] of shapes ) tl.to( '#' + id, { attr: { d: shape( points, to ) }, duration, ease: 'power2.inOut' }, at );

		if ( to < 2 ) for ( const i of [ 0, 1 ] ) tl.to( '#apex' + i, { attr: { x2: apex( to, i )[ 0 ], y2: apex( to, i )[ 1 ] }, duration, ease: 'power2.inOut' }, at );

	}

	const show = ( id, at ) => tl.to( id, { opacity: 1, duration: 0.3 }, at ), hide = ( id, at ) => tl.to( id, { opacity: 0, duration: 0.3 }, at );
	const passes = d.cue( 'It passes' ), first = d.cue( 'First, view' ), sits = d.cue( 'the camera sits' ), looking = d.cue( 'looking down' ), then = d.cue( 'Then the projection' );
	const clipped = d.cue( 'clip space' ), box = d.cue( 'becomes the same simple' ), anything = d.cue( 'anything outside' ), divide = d.cue( 'Divide by w' ), cube = d.cue( 'The frustum is now' );
	const minus = d.cue( 'from minus one' ), stretch = d.cue( 'stretch that cube' ), pixel = d.cue( 'the pixels' ), screen = d.cue( 'That is screen' );

	tl.set( '#name0, #name1, #name2, #test, #divide, #camera, #lcamera, #lz, #lw, #out, #ticks', { opacity: 0 }, 0 );

	// back to where it starts: view space
	hide( '#columns, #row, #name3', passes - 0.3 );
	stage( 0, passes, 1.2 );
	show( '#camera', passes + 1 );
	tl.set( '#out', { opacity: 1 }, passes + 1.2 );
	show( '#name0', first + 0.3 );
	show( '#lcamera', sits );
	show( '#lz', looking );

	// clip space: the sides of the frustum are x = w and x = -w, and what is outside is cut away
	hide( '#name0, #lcamera, #lz', then );
	stage( 1, then + 0.3, 1.3 );
	show( '#name1, #lw', clipped );
	show( '#test', box );
	tl.pulse( '#apex0, #apex1', box + 0.3, { amount: 1.03 } );
	tl.to( '#out', { attr: { fill: C.warn }, duration: 0.3 }, anything );
	hide( '#out', anything + 1.2 );

	// divided by w
	hide( '#test, #name1, #lw, #camera', divide );
	show( '#divide, #name2', divide + 0.2 );
	stage( 2, divide + 0.3, 1.5 );
	show( '#ticks', minus - 0.3 );
	tl.pulse( '#ticks', minus + 0.4, { amount: 1.08 } );
	tl.pulse( '#frustum', cube + 0.2, { amount: 1.03 } );

	// stretched over the pixels
	hide( '#divide, #name2, #ticks', stretch - 0.5 );
	stage( 3, stretch, 1 );
	show( '#columns, #row', pixel );
	tl.fromTo( '.lit', { opacity: 0 }, { opacity: 1, duration: 0.2, stagger: 0.06, immediateRender: false }, pixel + 0.3 );
	show( '#name3', screen );

}
