// The colour buffer and the depth buffer as two grids of pixels, and two triangles rasterized into them: the near one,
// then the far one, whose pixels pass or fail the depth test, and then both again in the other order. Coverage is
// computed at the centre of each pixel.

import { C, circle, group, path, rect, text } from '../shared/draw.js';

const N = 12, CELL = 36, SIZE = N * CELL, TOP = 670, LEFT = [ 90, 558 ]; // the colour grid and the depth grid

// The triangles, in pixels of the grid, each at one depth: 0 is at the camera, 1 is the far plane.
const NEAR = { points: [[ 1, 10.5 ], [ 6.5, 1 ], [ 9, 11 ]], depth: 0.3 };
const FAR = { points: [[ 4, 3 ], [ 11.5, 2 ], [ 8, 11.5 ]], depth: 0.7 };

const edge = ( [ ax, ay ], [ bx, by ], x, y ) => ( bx - ax ) * ( y - ay ) - ( by - ay ) * ( x - ax );

function covers( { points: [ a, b, c ] }, i, j ) {

	const x = i + 0.5, y = j + 0.5, e = [ edge( a, b, x, y ), edge( b, c, x, y ), edge( c, a, x, y ) ];
	return e.every( ( v ) => v >= 0 ) || e.every( ( v ) => v <= 0 );

}

// near is bright in the depth buffer
const grey = ( depth ) => `rgb(${ Array( 3 ).fill( Math.round( 255 - depth * 215 ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d, cells = { far: [], near: [], farDepth: [], nearDepth: [] }, marks = [];
	const cell = ( left, i, j, fill, cls ) => rect( left + i * CELL + 1.5, TOP + j * CELL + 1.5, CELL - 3, CELL - 3, { fill, cls, rx: 4 } );
	let passed, failed;

	for ( let j = 0; j < N; j ++ ) for ( let i = 0; i < N; i ++ ) {

		const near = covers( NEAR, i, j ), far = covers( FAR, i, j );

		if ( far ) {

			// a pixel of the far triangle that the near one already holds fails the test
			cells.far.push( cell( LEFT[ 0 ], i, j, C.bounce, near ? 'c far lose' : 'c far win' ) );
			cells.farDepth.push( cell( LEFT[ 1 ], i, j, grey( FAR.depth ), near ? 'z far lose' : 'z far win' ) );

			if ( near ) marks.push( path( `M ${ LEFT[ 0 ] + i * CELL + 9 } ${ TOP + j * CELL + 9 } l 18 18 m 0 -18 l -18 18`, { stroke: C.warn, sw: 5, cls: 'miss' } ) );
			if ( near && i === 7 && j === 7 ) failed = [ i, j ];
			if ( ! near && i === 9 && j === 4 ) passed = [ i, j ];

		}

		if ( near ) {

			cells.near.push( cell( LEFT[ 0 ], i, j, C.sun, 'c near' ) );
			cells.nearDepth.push( cell( LEFT[ 1 ], i, j, grey( NEAR.depth ), 'z near' ) );

		}

	}

	if ( ! passed || ! failed ) throw new Error( 'depth-buffer: the two example pixels are not where the triangles are.' );

	const board = ( left, name ) => [
		rect( left - 6, TOP - 6, SIZE + 12, SIZE + 12, { fill: C.panel, stroke: C.edge, sw: 3, rx: 10 } ),
		text( left + SIZE / 2, TOP - 30, name, { size: 40, weight: 700, anchor: 'middle' } ),
	];

	// the far triangle is under the near one in both grids, so the picture is the same in either order
	d.add(
		board( LEFT[ 0 ], 'COLOUR' ), board( LEFT[ 1 ], 'DEPTH' ),
		cells.far, cells.farDepth, cells.near, cells.nearDepth, marks,
		group( 'legend', [ text( LEFT[ 1 ], TOP + SIZE + 56, 'near', { size: 32 } ), ...[ 0, 0.25, 0.5, 0.75, 1 ].map( ( depth, i ) => rect( LEFT[ 1 ] + 96 + i * 48, TOP + SIZE + 26, 44, 40, { fill: grey( depth ), rx: 4 } ) ), text( LEFT[ 1 ] + SIZE, TOP + SIZE + 56, 'far', { size: 32, anchor: 'end' } ) ] ),
	);

	// the two pixels that are read out, and what the test says of each
	const ring = ( [ i, j ], id, stroke ) => group( id, LEFT.map( ( left ) => circle( left + ( i + 0.5 ) * CELL, TOP + ( j + 0.5 ) * CELL, 30, { fill: 'none', stroke, sw: 7 } ) ) );
	const verdict = ( y, id, numbers, word, fill ) => group( id, [ text( 90, y, numbers, { size: 52, weight: 700, mono: true } ), text( 990, y, word, { size: 52, weight: 700, anchor: 'end', fill } ) ] );

	d.add(
		ring( passed, 'ring-win', C.good ), ring( failed, 'ring-lose', C.warn ),
		verdict( 490, 'win', `${ FAR.depth } < 1.0`, 'CLOSER: WRITE', C.good ),
		verdict( 566, 'lose', `${ FAR.depth } > ${ NEAR.depth }`, 'FARTHER: DROP', C.warn ),
		text( 540, 530, 'ANY ORDER, SAME PICTURE', { id: 'order', size: 52, weight: 700, anchor: 'middle', fill: C.good } ),
	);

	// a triangle fills both grids at once, pixel by pixel
	const fill = ( selector, at, span ) => [ '.c', '.z' ].forEach( ( grid ) => tl.to( grid + selector, { opacity: 1, duration: 0.15, stagger: span / 40 }, at ) );
	const remembers = d.cue( 'Every pixel remembers' ), closer = d.cue( 'Closer wins' ), farther = d.cue( 'Farther loses' ), order = d.cue( 'So opaque triangles' );

	tl.set( '#ring-win, #ring-lose, #win, #lose, #order, .miss', { opacity: 0 }, 0 );
	tl.show( '#legend', remembers );

	// cleared, then the near triangle
	tl.to( '.near, .far', { opacity: 0, duration: 0.3 }, remembers - 0.4 );
	fill( '.near', d.cue( 'the distance to the nearest' ), 1.6 );

	// the far triangle: its pixels pass where nothing nearer is stored, and fail behind the near triangle
	fill( '.far.win', closer, 1 );
	tl.to( '#ring-win, #win', { opacity: 1, duration: 0.3 }, closer );
	tl.to( '.miss', { opacity: 1, duration: 0.15, stagger: 0.03 }, farther );
	tl.to( '#ring-lose, #lose', { opacity: 1, duration: 0.3 }, farther );

	// the other order: the far triangle whole, then the near one over it
	tl.to( '.near, .far, .miss, #ring-win, #ring-lose, #win, #lose', { opacity: 0, duration: 0.3 }, order - 0.3 );
	tl.to( '#order', { opacity: 1, duration: 0.3 }, order + 0.2 );
	fill( '.far', order + 0.1, 1 );
	fill( '.near', d.cue( 'in any order' ), 1 );
	tl.to( '#order', { opacity: 0, duration: 0.3 }, d.end - 0.2 );

}
