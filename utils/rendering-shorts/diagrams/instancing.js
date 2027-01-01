// A forest drawn from one mesh of a tree: every copy is the vertices of that mesh through its own matrix (a scale, a
// small rotation and a position, seeded), in its own colour. First each tree is its own draw call, and the calls are
// counted. Then the mesh is shown once beside the list of what differs per copy (the matrix, drawn as its two axes, and
// the colour), with each copy that comes of it, and the forest is one call. Every vertex drawn is computed from the mesh and a matrix.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const COPIES = 64, ROWS = 8;

// The mesh, in its own space: one unit tall, y up, its foot at the origin.
const MESH = [
	{ part: 'trunk', points: [[ - 0.07, 0 ], [ 0.07, 0 ], [ 0.07, 0.28 ], [ - 0.07, 0.28 ]] },
	{ part: 'leaves', points: [[ - 0.42, 0.2 ], [ 0.42, 0.2 ], [ 0, 0.62 ]] },
	{ part: 'leaves', points: [[ - 0.34, 0.44 ], [ 0.34, 0.44 ], [ 0, 0.82 ]] },
	{ part: 'leaves', points: [[ - 0.24, 0.66 ], [ 0.24, 0.66 ], [ 0, 1 ]] },
];

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// A matrix of a copy: the two columns of its scale and rotation, and its position on screen (y is down there).
const matrix = ( size, angle, x, y ) => [ size * Math.cos( angle ), size * Math.sin( angle ), - size * Math.sin( angle ), size * Math.cos( angle ), x, y ];
const transform = ( [ a, b, c, e, x, y ], [ px, py ] ) => [ x + a * px + c * py, y - ( b * px + e * py ) ];

export default function ( d ) {

	const { tl } = d, random = mulberry32( 8 );

	// the list: a matrix and a colour per copy, from the back of the forest to the front
	const copies = Array.from( { length: COPIES }, ( _, k ) => {

		const row = Math.floor( k / ROWS ), column = k % ROWS, depth = ( row + random() * 0.7 ) / ROWS;
		const size = ( 95 + 120 * depth ) * ( 0.85 + 0.3 * random() ), x = 130 + ( column + ( row % 2 ) * 0.5 + ( random() - 0.5 ) * 0.6 ) * 105;

		return { matrix: matrix( size, ( random() - 0.5 ) * 0.22, Math.min( 990 - 0.45 * size, Math.max( 90 + 0.45 * size, x ) ), 760 + 430 * depth ), colour: `hsl(${ Math.round( 95 + random() * 55 ) },${ Math.round( 45 + random() * 25 ) }%,${ Math.round( 26 + 22 * depth + random() * 8 ) }%)` };

	} ).sort( ( a, b ) => a.matrix[ 5 ] - b.matrix[ 5 ] );

	if ( new Set( copies.map( ( copy ) => copy.matrix.join() ) ).size !== COPIES ) throw new Error( 'instancing: two copies share a matrix.' );

	// a copy: the same vertices through its matrix
	const tree = ( copy, opts = {} ) => group( null, MESH.map( ( { part, points } ) => polygon( points.map( ( p ) => transform( copy.matrix, p ) ), { fill: part === 'trunk' ? '#6b4a2b' : copy.colour, stroke: C.ground, sw: 4, 'stroke-linejoin': 'round' } ) ), opts );

	d.add( group( 'forest', copies.map( ( copy ) => tree( copy, { cls: 'tree' } ) ) ) );

	// the calls and the copies
	const number = ( id, x, value, fill, anchor ) => text( x, 580, value, { id, size: 104, weight: 700, mono: true, fill, anchor } );

	d.add( group( 'counts', [
		text( 90, 472, 'draw calls', { size: 42, weight: 700, fill: C.dim } ),
		number( 'calls', 90, COPIES, C.warn, 'start' ), number( 'one', 90, 1, C.good, 'start' ),
		text( 990, 472, 'trees', { size: 42, weight: 700, fill: C.dim, anchor: 'end' } ),
		number( 'trees', 990, COPIES, C.ink, 'end' ),
	] ) );

	// the mesh, once, and the list of what differs per copy
	const BIG = matrix( 430, 0, 270, 1160 ), SHOWN = [ 3, 17, 30, 44, 58 ].map( ( k ) => copies[ k ] ), mean = copies.reduce( ( a, copy ) => a + Math.hypot( copy.matrix[ 0 ], copy.matrix[ 1 ] ), 0 ) / COPIES;

	d.add( group( 'kit', [
		text( 270, 690, 'one mesh', { size: 46, weight: 700, anchor: 'middle', fill: C.sun } ),
		MESH.map( ( { points } ) => polygon( points.map( ( p ) => transform( BIG, p ) ), { fill: C.panel, stroke: C.sun, sw: 5, 'stroke-linejoin': 'round' } ) ),
		MESH.map( ( { points } ) => points.map( ( p ) => circle( ...transform( BIG, p ), 9, { fill: C.sun } ) ) ),
		group( 'rows', [
			text( 745, 690, 'per copy', { size: 46, weight: 700, anchor: 'middle' } ),
			SHOWN.map( ( copy, r ) => {

				const y = 722 + r * 88, [ a, b, c, e ] = copy.matrix.map( ( v ) => v / mean * 40 ), o = [ 580, y + 62 ];

				return [
					rect( 520, y, 450, 78, { fill: C.panel, stroke: C.edge, sw: 4, rx: 12 } ),
					group( null, [ line( ...o, o[ 0 ] + a, o[ 1 ] - b, { stroke: C.bounce, sw: 6 } ), line( ...o, o[ 0 ] + c, o[ 1 ] - e, { stroke: C.ink, sw: 6 } ), circle( ...o, 7, { fill: C.ink } ) ], { cls: 'axes' } ),
					rect( 690, y + 11, 56, 56, { fill: copy.colour, stroke: C.ink, sw: 4, rx: 8, cls: 'swatch' } ),
					tree( { matrix: [ ...copy.matrix.slice( 0, 4 ).map( ( v ) => v / mean * 72 ), 880, y + 75 ], colour: copy.colour }, { cls: 'made' } ),
				];

			} ),
			[ 0, 1, 2 ].map( ( k ) => circle( 715 + k * 30, 1182, 7, { fill: C.dim } ) ),
		] ),
	] ) );

	const on = ( selector, t ) => tl.to( selector, { opacity: 1, duration: 0.3 }, t ), off = ( selector, t ) => tl.to( selector, { opacity: 0, duration: 0.3 }, t );
	const counting = ( id, to, t, duration ) => tl.to( '#' + id, { textContent: to, snap: { textContent: 1 }, duration, ease: 'none' }, t );

	tl.set( '#calls, #kit, #rows, .axes, .swatch, .made', { opacity: 0 }, 0 );

	// a draw call per tree
	const each = d.cue( 'Sending each tree' ), overhead = d.cue( 'every call has overhead' ), span = overhead - each - 0.3;

	off( '.tree, #one', each - 0.4 );
	tl.set( '#calls, #trees', { textContent: 0 }, each - 0.1 );
	on( '#calls', each );
	tl.to( '.tree', { opacity: 1, duration: 0.1, stagger: span / COPIES }, each + 0.1 );
	counting( 'calls', COPIES, each + 0.1, span );
	counting( 'trees', COPIES, each + 0.1, span );
	tl.pulse( '#calls', overhead, { amount: 1.2 } );

	// the mesh once, and the list
	const once = d.cue( 'Instancing sends the mesh once' ), call = d.cue( 'Then one draw call' ), gpu = d.cue( 'The GPU runs' );

	off( '#forest, #counts', once - 0.3 );
	on( '#kit', once );
	on( '#rows', d.cue( 'a list of what differs' ) );
	on( '.axes', d.cue( 'a transform matrix' ) );
	on( '.swatch', d.cue( 'perhaps a colour' ) );

	// one call
	tl.set( '#calls', { opacity: 0 }, call - 0.1 );
	tl.set( '#one', { opacity: 1 }, call - 0.1 );
	tl.set( '#trees', { textContent: 0 }, call - 0.1 );
	on( '#counts', call );
	tl.pulse( '#one', call + 0.4, { amount: 1.2 } );

	// the same vertices through each matrix
	tl.to( '.made', { opacity: 1, duration: 0.2, stagger: 0.25 }, gpu );
	off( '#kit', gpu + 1.9 );
	tl.set( '.tree', { opacity: 0 }, gpu + 1.9 );
	on( '#forest', gpu + 2.1 );
	tl.to( '.tree', { opacity: 1, duration: 0.1, stagger: 2.2 / COPIES }, gpu + 2.2 );
	counting( 'trees', COPIES, gpu + 2.2, 2.3 );

}
