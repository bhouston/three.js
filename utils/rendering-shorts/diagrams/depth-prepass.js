// Three triangles rasterized into a grid of pixels twice. Far to near with no prepass: the left grid counts how many
// times each pixel was shaded (overdraw, as heat) beside the image. Then a depth-only pass fills the right grid with the
// nearest depth, and the shading pass shades each covered pixel once. Two bars compare the pixels shaded, both counted
// from the coverage at the centre of each pixel.

import { C, group, rect, text } from '../shared/draw.js';

const N = 12, CELL = 36, SIZE = N * CELL, TOP = 690, LEFT = [ 90, 558 ]; // the grid of work and the grid of the image

// The triangles, far to near, in pixels of the grid: 0 is at the camera, 1 is the far plane.
const SHAPES = [
	{ name: 'far', points: [[ 0.3, 0.5 ], [ 11.8, 1.5 ], [ 5, 11.9 ]], depth: 0.8 },
	{ name: 'mid', points: [[ 2, 10.6 ], [ 8.5, 1 ], [ 11.7, 9.5 ]], depth: 0.55 },
	{ name: 'near', points: [[ 0.5, 6 ], [ 7, 3.4 ], [ 8.2, 11.4 ]], depth: 0.3 },
];

const HEAT = [ '#2f7fb8', '#f0a030', '#ff3d2e' ]; // shaded once, twice, three times
const BAR = { x: 330, w: 500, h: 52, y: [ 440, 524 ] };

const edge = ( [ ax, ay ], [ bx, by ], x, y ) => ( bx - ax ) * ( y - ay ) - ( by - ay ) * ( x - ax );

function covers( { points: [ a, b, c ] }, i, j ) {

	const x = i + 0.5, y = j + 0.5, e = [ edge( a, b, x, y ), edge( b, c, x, y ), edge( c, a, x, y ) ];
	return e.every( ( v ) => v >= 0 ) || e.every( ( v ) => v <= 0 );

}

// near is bright in the depth buffer
const grey = ( depth ) => `rgb(${ Array( 3 ).fill( Math.round( 255 - depth * 215 ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d, colours = { far: '#9b7be0', mid: C.bounce, near: C.sun };
	const cell = ( left, i, j, fill, cls ) => rect( left + i * CELL + 1.5, TOP + j * CELL + 1.5, CELL - 3, CELL - 3, { fill, cls, rx: 4 } );

	// drawn far to near, every covered pixel of a triangle passes the depth test and is shaded
	const heat = [], image = [], depth = [], once = [], final = [], drawn = { far: 0, mid: 0, near: 0 };
	let covered = 0, most = 0;

	for ( const shape of SHAPES ) for ( let j = 0; j < N; j ++ ) for ( let i = 0; i < N; i ++ ) {

		if ( ! covers( shape, i, j ) ) continue;

		const times = SHAPES.slice( 0, SHAPES.indexOf( shape ) + 1 ).filter( ( other ) => covers( other, i, j ) ).length;

		drawn[ shape.name ] ++;
		most = Math.max( most, times );
		heat.push( cell( LEFT[ 0 ], i, j, HEAT[ times - 1 ], 'ha ' + shape.name ) );
		image.push( cell( LEFT[ 1 ], i, j, colours[ shape.name ], 'im ' + shape.name ) );
		depth.push( cell( LEFT[ 1 ], i, j, grey( shape.depth ), 'zb ' + shape.name ) );

	}

	// with the prepass, a pixel is shaded by the nearest triangle that covers it, and by no other
	for ( let j = 0; j < N; j ++ ) for ( let i = 0; i < N; i ++ ) {

		const nearest = SHAPES.findLast( ( shape ) => covers( shape, i, j ) );

		if ( nearest === undefined ) continue;

		covered ++;
		once.push( cell( LEFT[ 0 ], i, j, HEAT[ 0 ], 'hb' ) );
		final.push( cell( LEFT[ 1 ], i, j, colours[ nearest.name ], 'ib' ) );

	}

	const total = drawn.far + drawn.mid + drawn.near, wasted = total - covered;

	if ( most < 3 || wasted < covered * 0.3 ) throw new Error( 'depth-prepass: the triangles do not overlap enough to show overdraw.' );

	const board = ( left, name, id ) => [
		rect( left - 6, TOP - 6, SIZE + 12, SIZE + 12, { fill: C.panel, stroke: C.edge, sw: 3, rx: 10 } ),
		text( left + SIZE / 2, TOP - 28, name, { id, size: 40, weight: 700, anchor: 'middle' } ),
	];

	const width = ( count ) => count / total * BAR.w;
	const bar = ( k, name, count, fill ) => group( 'row' + k, [
		text( 90, BAR.y[ k ] + 40, name, { size: 36, weight: 700 } ),
		rect( BAR.x, BAR.y[ k ], width( count ), BAR.h, { id: 'bar' + k, fill, rx: 6 } ),
		text( 990, BAR.y[ k ] + 44, count, { id: 'num' + k, size: 52, weight: 700, anchor: 'end', mono: true, fill } ),
	] );

	d.add(
		bar( 0, 'far first', total, C.warn ), bar( 1, 'prepass', covered, C.good ),
		board( LEFT[ 0 ], 'TIMES SHADED' ), board( LEFT[ 1 ], 'IMAGE', 'name-image' ),
		text( LEFT[ 1 ] + SIZE / 2, TOP - 28, 'DEPTH ONLY', { id: 'name-depth', size: 40, weight: 700, anchor: 'middle' } ),
		once, heat, depth, image, final,
		HEAT.map( ( fill, k ) => [ rect( LEFT[ 0 ] + k * 150, TOP + SIZE + 24, 48, 48, { fill, rx: 6 } ), text( LEFT[ 0 ] + k * 150 + 60, TOP + SIZE + 62, `${ k + 1 }×`, { size: 40, weight: 700 } ) ] ),
		text( LEFT[ 1 ] + SIZE, TOP + SIZE + 62, `${ wasted } thrown away`, { id: 'waste', size: 40, weight: 700, anchor: 'end', fill: C.warn } ),
	);

	const clear = d.cue( 'If far things' ) - 0.4, fix = d.cue( 'The fix is' ), first = d.cue( 'First, depth only' ), again = d.cue( 'Then draw again' );

	// a bar and its number follow the pixels shaded so far
	const count = ( k, to, at, duration ) => {

		tl.to( '#bar' + k, { attr: { width: + width( to ).toFixed( 1 ) }, duration, ease: 'none' }, at );
		tl.to( '#num' + k, { textContent: to, snap: { textContent: 1 }, duration, ease: 'none' }, at );

	};

	const fill = ( selector, at, span, n ) => tl.to( selector, { opacity: 1, duration: 0.12, stagger: span / n }, at );

	// the bars come with the counting: the cover is over them at first
	tl.set( '.zb, .hb, .ib, #waste, #name-depth, #row0, #row1', { opacity: 0 }, 0 );

	// no prepass, far to near: the far triangle is shaded whole, then the nearer ones are shaded over it
	tl.to( '.ha, .im', { opacity: 0, duration: 0.3 }, clear );
	tl.set( '#bar0', { attr: { width: 0 } }, clear );
	tl.set( '#num0', { textContent: 0 }, clear );
	tl.to( '#row0', { opacity: 1, duration: 0.3 }, clear + 0.1 );

	const passes = [[ 'far', d.cue( 'If far things' ), 1.8 ], [ 'mid', d.cue( 'and then painted', 0.1 ), 0.8 ], [ 'near', d.cue( 'by nearer ones' ), 0.8 ]];
	let sum = 0;

	for ( const [ name, at, span ] of passes ) {

		fill( '.ha.' + name, at, span, drawn[ name ] );
		fill( '.im.' + name, at, span, drawn[ name ] );
		count( 0, sum += drawn[ name ], at, span );

	}

	tl.to( '#waste', { opacity: 1, duration: 0.3 }, d.cue( 'thrown away' ) );
	tl.pulse( '#num0', d.cue( 'That is overdraw' ), { amount: 1.2 } );

	// the prepass: depth only, nothing is shaded
	tl.to( '.ha, .im, #waste, #name-image', { opacity: 0, duration: 0.3 }, fix );
	tl.set( '#bar1', { attr: { width: 0 } }, fix );
	tl.set( '#num1', { textContent: 0 }, fix );
	tl.to( '#row1, #name-depth', { opacity: 1, duration: 0.3 }, fix + 0.3 );
	SHAPES.forEach( ( shape, k ) => fill( '.zb.' + shape.name, first + k * 0.7, 0.6, drawn[ shape.name ] ) );

	// the shading pass: a pixel is shaded where its depth matches, so once
	tl.to( '#name-depth', { opacity: 0, duration: 0.3 }, again );
	tl.to( '#name-image', { opacity: 1, duration: 0.3 }, again );
	fill( '.hb', again + 0.3, 3, covered );
	fill( '.ib', again + 0.3, 3, covered );
	count( 1, covered, again + 0.3, 3.1 );
	tl.pulse( '#num1', d.cue( 'exactly once' ), { amount: 1.2 } );

	// back to the first picture: the overdraw of the first way
	tl.to( '.ha, .im', { opacity: 1, duration: 0.4 }, d.end );
	tl.to( '#row0, #row1', { opacity: 0, duration: 0.4 }, d.end );

}
