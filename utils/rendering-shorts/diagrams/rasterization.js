// A triangle over a grid of large pixels. Each edge, extended, splits the grid into an inner and an outer half; the
// edge function is evaluated at every pixel centre, and the pixels whose centre is on the inner side of all three are
// filled, within the bounding box of the triangle. The three edge functions divided by their sum (twice the area of the
// triangle) are the barycentric weights, which blend the colours of the three vertices. All of it is computed.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const COLS = 15, ROWS = 12, CELL = 60, LEFT = 90, TOP = 470;
const TRI = [[ 2.3, 10.4 ], [ 7.2, 1.3 ], [ 13.3, 8.6 ]], COLORS = [[ 255, 86, 74 ], [ 70, 214, 104 ], [ 74, 140, 255 ]]; // vertices, in pixels of the grid

const edge = ( [ ax, ay ], [ bx, by ], [ x, y ] ) => ( bx - ax ) * ( y - ay ) - ( by - ay ) * ( x - ax );
const px = ( [ x, y ] ) => [ LEFT + x * CELL, TOP + y * CELL ];
const rgb = ( c ) => `rgb(${ c.map( Math.round ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d;
	const area = edge( TRI[ 0 ], TRI[ 1 ], TRI[ 2 ] ), sign = Math.sign( area );

	// the edge functions at a point, positive on the inner side: edge k is opposite vertex ( k + 2 ) % 3
	const edges = ( p ) => TRI.map( ( a, k ) => sign * edge( a, TRI[ ( k + 1 ) % 3 ], p ) );

	const xs = TRI.map( ( p ) => p[ 0 ] ), ys = TRI.map( ( p ) => p[ 1 ] );
	const box = { x0: Math.floor( Math.min( ...xs ) ), x1: Math.ceil( Math.max( ...xs ) ), y0: Math.floor( Math.min( ...ys ) ), y1: Math.ceil( Math.max( ...ys ) ) };

	const flat = [], bary = [], dots = [], inner = [], passed = [];
	let example = null;

	for ( let j = 0; j < ROWS; j ++ ) for ( let i = 0; i < COLS; i ++ ) {

		const centre = [ i + 0.5, j + 0.5 ], e = edges( centre ), inside = e.every( ( v ) => v > 0 ), boxed = i >= box.x0 && i < box.x1 && j >= box.y0 && j < box.y1;
		const [ x, y ] = px( centre );

		if ( e.some( ( v ) => v === 0 ) ) throw new Error( 'rasterization: a pixel centre is exactly on an edge.' );
		if ( inside && ! boxed ) throw new Error( 'rasterization: the bounding box should hold every pixel of the triangle.' );

		dots.push( circle( x, y, 8, { fill: C.faint, cls: boxed ? 'dot' : 'dot outbox' } ) );
		if ( e[ 0 ] > 0 ) inner.push( circle( x, y, 10, { fill: C.good, cls: 'p0' } ) );

		if ( ! inside ) continue;

		// the weight of a vertex is the edge function of the edge opposite it, over their sum
		const w = [ e[ 1 ], e[ 2 ], e[ 0 ] ].map( ( v ) => v / Math.abs( area ) );

		if ( Math.abs( w[ 0 ] + w[ 1 ] + w[ 2 ] - 1 ) > 1e-9 ) throw new Error( 'rasterization: the weights should sum to one.' );

		const cell = ( fill, cls ) => rect( x - CELL / 2 + 3, y - CELL / 2 + 3, CELL - 6, CELL - 6, { fill, cls, rx: 6 } );

		flat.push( cell( C.sun, 'flat' ) );
		bary.push( cell( rgb( [ 0, 1, 2 ].map( ( c ) => w[ 0 ] * COLORS[ 0 ][ c ] + w[ 1 ] * COLORS[ 1 ][ c ] + w[ 2 ] * COLORS[ 2 ][ c ] ) ), 'bary' ) );
		passed.push( circle( x, y, 10, { fill: C.ink, stroke: C.ground, sw: 4, cls: 'pall' } ) );

		// the pixel that is read out: the most even weights
		if ( example === null || Math.min( ...w ) > Math.min( ...example.w ) ) example = { x, y, w };

	}

	if ( example.w.some( ( v ) => v < 0.18 ) ) throw new Error( 'rasterization: the example pixel should have three weights that can be read.' );

	// an edge, extended across the grid, and its inner half
	const halves = [], lines = [], signs = [];

	TRI.forEach( ( a, k ) => {

		const b = TRI[ ( k + 1 ) % 3 ], [ ax, ay ] = px( a ), [ bx, by ] = px( b ), length = Math.hypot( bx - ax, by - ay ), ux = ( bx - ax ) / length, uy = ( by - ay ) / length;
		const side = edges( [ ( a[ 0 ] + b[ 0 ] ) / 2 - ( b[ 1 ] - a[ 1 ] ), ( a[ 1 ] + b[ 1 ] ) / 2 + ( b[ 0 ] - a[ 0 ] ) ] )[ k ] > 0 ? 1 : - 1, nx = - uy * side, ny = ux * side, FAR = 2000;

		halves.push( polygon( [[ ax - ux * FAR, ay - uy * FAR ], [ bx + ux * FAR, by + uy * FAR ], [ bx + ux * FAR + nx * FAR, by + uy * FAR + ny * FAR ], [ ax - ux * FAR + nx * FAR, ay - uy * FAR + ny * FAR ]], { id: 'h' + k, fill: C.good, 'fill-opacity': 0.22 } ) );
		lines.push( line( ax - ux * FAR, ay - uy * FAR, bx + ux * FAR, by + uy * FAR, { id: 'e' + k, stroke: C.good, sw: 6 } ) );

		if ( k === 0 ) {

			const mx = ( ax + bx ) / 2, my = ( ay + by ) / 2, mark = ( s, label, fill ) => [ circle( mx + nx * s, my + ny * s, 40, { fill: C.ground, stroke: fill, sw: 5 } ), text( mx + nx * s, my + ny * s + 22, label, { size: 64, weight: 700, anchor: 'middle', fill } ) ];
			signs.push( mark( 110, '+', C.good ), mark( - 110, '−', C.warn ) );

		}

	} );

	const W = COLS * CELL, H = ROWS * CELL, bx0 = LEFT + box.x0 * CELL, by0 = TOP + box.y0 * CELL, bx1 = LEFT + box.x1 * CELL, by1 = TOP + box.y1 * CELL;
	const BAR = { x: 400, y: 1112, w: 560, h: 60 };
	let offset = BAR.x;

	d.add(
		`<defs><clipPath id="screen"><rect x="${ LEFT }" y="${ TOP }" width="${ W }" height="${ H }" /></clipPath></defs>`,
		rect( LEFT, TOP, W, H, { fill: C.panel } ),
		group( 'lattice', [ Array.from( { length: COLS + 1 }, ( _, i ) => line( LEFT + i * CELL, TOP, LEFT + i * CELL, TOP + H, { stroke: C.edge, sw: 4 } ) ), Array.from( { length: ROWS + 1 }, ( _, j ) => line( LEFT, TOP + j * CELL, LEFT + W, TOP + j * CELL, { stroke: C.edge, sw: 4 } ) ) ] ),
		group( 'halves', halves, { 'clip-path': 'url(#screen)' } ),
		flat, bary,
		group( 'bbox', [ rect( bx0, by0, bx1 - bx0, by1 - by0, { stroke: C.bounce, sw: 7, dash: '18 12' } ), rect( bx1 - 344, by1 - 76, 330, 62, { fill: C.ground, rx: 10 } ), text( bx1 - 179, by1 - 31, 'BOUNDING BOX', { size: 38, weight: 700, anchor: 'middle', fill: C.bounce } ) ] ),
		group( 'edges', lines, { 'clip-path': 'url(#screen)' } ),
		polygon( TRI.map( px ), { fill: 'none', stroke: C.ink, sw: 7, 'stroke-linejoin': 'round' } ),
		dots, inner, passed,
		group( 'signs', signs ),
		group( 'corners', TRI.map( ( p, k ) => circle( ...px( p ), 20, { fill: rgb( COLORS[ k ] ), stroke: C.ink, sw: 5 } ) ) ),
		group( 'weights', [
			circle( example.x, example.y, 42, { fill: 'none', stroke: C.ink, sw: 7 } ),
			rect( BAR.x - 10, BAR.y - 10, BAR.w + 20, BAR.h + 20, { fill: C.ground, rx: 12 } ),
			example.w.map( ( w, k ) => {

				const part = [ rect( offset, BAR.y, w * BAR.w, BAR.h, { fill: rgb( COLORS[ k ] ) } ), text( offset + w * BAR.w / 2, BAR.y + 44, w.toFixed( 2 ), { size: 40, weight: 700, anchor: 'middle', fill: '#0d0f12', mono: true } ) ]; offset += w * BAR.w; return part;

			} ),
		] ),
	);

	const start = 1.9, inside = d.cue( 'A pixel is inside' ), gpu = d.cue( 'So the GPU' ), results = d.cue( 'And the three results' ), scaled = d.cue( 'scaled' );
	const on = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 1, duration: 0.3, ...vars }, at ), off = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 0, duration: 0.3, ...vars }, at );
	const extend = ( selector, at ) => tl.fromTo( selector, { opacity: 0 }, { opacity: 1, duration: 0.4 }, at );

	tl.set( '.flat, .dot, .p0, .pall, #h0, #h1, #h2, #signs, #bbox, #weights', { opacity: 0 }, 0 );

	// one edge is a line, with two sides
	off( '.bary, #corners', start );
	extend( '#e0', d.cue( 'is a line' ) );
	on( '#h0, #signs', d.cue( 'splits the screen' ) );

	// the edge function at every pixel centre
	on( '.dot', d.cue( 'For any pixel' ), { stagger: 0.004 } );
	on( '.p0', d.cue( 'says which side' ), { stagger: 0.008 } );

	// all three
	off( '#signs, .p0', inside );
	extend( '#e1', inside + 0.2 );
	on( '#h1', inside + 0.4 );
	extend( '#e2', inside + 1 );
	on( '#h2', inside + 1.2 );
	on( '.pall', d.cue( 'all three edges' ), { stagger: 0.01 } );
	on( '.flat', d.cue( 'all three edges' ) + 0.6 );

	// the bounding box, and every centre in it
	off( '#h0, #h1, #h2, #e0, #e1, #e2, .flat, .pall', gpu );
	on( '#bbox', d.cue( 'bounding box' ) - 0.3 );
	off( '.outbox', d.cue( 'bounding box' ) );
	tl.pulse( '.dot:not(.outbox)', d.cue( 'tests every pixel' ), { amount: 1.5, duration: 0.6 } );
	on( '.pall', d.cue( 'against the three' ), { duration: 0.15, stagger: 0.012 } );
	on( '.flat', d.cue( 'many at once' ), { duration: 0.15, stagger: 0.012 } );

	// the weights
	off( '.dot, .pall, #bbox', results );
	on( '.bary', scaled, { duration: 0.2, stagger: 0.012 } );
	on( '#corners', scaled );
	off( '.flat', scaled + 1.2 );
	on( '#weights', d.cue( 'barycentric weights' ) );
	off( '#weights', d.end - 0.2 );

}
