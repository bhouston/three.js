// A grid of large pixels, in 2 by 2 quads. One quad with the steps of the texture coordinates between its pixels, whose
// larger one, in texels, gives the mip level. Then a small triangle that covers one pixel in each of three quads: the
// covered pixels, and the helper pixels that are shaded with them and thrown away. Then a mesh of triangles about a
// pixel in size: every pixel has its one useful shading and, over it, the helper shadings it gets from the triangles
// that touch its quad, and a bar gives the share thrown away. Every triangle is rasterized at the pixel centres, the
// quads it touches are counted, and the claims of the narration are checked.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const COLS = 12, ROWS = 8, CELL = 70, LEFT = 120, TOP = 500, W = COLS * CELL, H = ROWS * CELL;
const QUAD = [ 2, 1 ]; // the quad whose mip level is found, in quads
const TEXELS = 256, UV = ( x, y ) => [ 0.0145 * x + 0.004 * y, - 0.003 * x + 0.0152 * y ]; // a texture, and the coordinates of a pixel
const SMALL = [[ 5.1, 3.2 ], [ 6.9, 3.2 ], [ 6.8, 4.9 ]]; // a small triangle, in pixels
const PITCH = 1.37, JITTER = 0.5; // the mesh: the spacing of its vertices and how far they stray, in pixels

const px = ( [ x, y ] ) => [ LEFT + x * CELL, TOP + y * CELL ];
const edge = ( [ ax, ay ], [ bx, by ], [ x, y ] ) => ( bx - ax ) * ( y - ay ) - ( by - ay ) * ( x - ax );

function mulberry32( seed ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// The pixels whose centre is in a triangle, and the pixels of the quads they are in that are not: shaded, and discarded.
function rasterize( triangle ) {

	const sign = Math.sign( edge( ...triangle ) ), covered = [], quads = new Set();

	for ( let j = 0; j < ROWS; j ++ ) for ( let i = 0; i < COLS; i ++ ) {

		const e = triangle.map( ( a, k ) => sign * edge( a, triangle[ ( k + 1 ) % 3 ], [ i + 0.5, j + 0.5 ] ) );

		if ( e.some( ( v ) => v === 0 ) ) throw new Error( 'pixel-quads: a pixel centre is exactly on an edge.' );
		if ( e.every( ( v ) => v > 0 ) ) {

			covered.push( i + j * COLS );
			quads.add( ( i >> 1 ) + ( j >> 1 ) * COLS );

		}

	}

	const helpers = [];

	for ( const quad of quads ) for ( const [ di, dj ] of [[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ]] ) {

		const pixel = ( quad % COLS ) * 2 + di + ( Math.floor( quad / COLS ) * 2 + dj ) * COLS;
		if ( ! covered.includes( pixel ) ) helpers.push( pixel );

	}

	return { covered, helpers, quads: quads.size };

}

export default function ( d ) {

	const { tl } = d;
	const cell = ( pixel, inset, opts ) => rect( LEFT + ( pixel % COLS ) * CELL + inset, TOP + Math.floor( pixel / COLS ) * CELL + inset, CELL - 2 * inset, CELL - 2 * inset, { rx: 6, ...opts } );

	// the grid, and its quads
	d.add(
		rect( LEFT, TOP, W, H, { fill: C.panel } ),
		Array.from( { length: COLS + 1 }, ( _, i ) => line( LEFT + i * CELL, TOP, LEFT + i * CELL, TOP + H, { stroke: C.edge, sw: 4 } ) ), Array.from( { length: ROWS + 1 }, ( _, j ) => line( LEFT, TOP + j * CELL, LEFT + W, TOP + j * CELL, { stroke: C.edge, sw: 4 } ) ),
	);

	// 1. the mesh of small triangles

	const random = mulberry32( 7 ), NX = Math.floor( ( COLS - 0.6 ) / PITCH ), NY = Math.floor( ( ROWS - 0.6 ) / PITCH );
	const ox = ( COLS - NX * PITCH ) / 2, oy = ( ROWS - NY * PITCH ) / 2;
	const vertices = Array.from( { length: ( NX + 1 ) * ( NY + 1 ) }, ( _, k ) => [ ox + ( k % ( NX + 1 ) ) * PITCH + ( random() - 0.5 ) * JITTER, oy + Math.floor( k / ( NX + 1 ) ) * PITCH + ( random() - 0.5 ) * JITTER ] );
	const mesh = [];

	for ( let j = 0; j < NY; j ++ ) for ( let i = 0; i < NX; i ++ ) {

		const a = i + j * ( NX + 1 ), b = a + 1, c = a + NX + 1, e = c + 1;
		mesh.push( [ vertices[ a ], vertices[ b ], vertices[ e ] ], [ vertices[ a ], vertices[ e ], vertices[ c ] ] );

	}

	const used = new Array( COLS * ROWS ).fill( 0 ), wasted = new Array( COLS * ROWS ).fill( 0 );
	let shaded = 0, area = 0;

	for ( const triangle of mesh ) {

		const { covered, helpers, quads } = rasterize( triangle );

		covered.forEach( ( pixel ) => used[ pixel ] ++ );
		helpers.forEach( ( pixel ) => wasted[ pixel ] ++ );
		shaded += 4 * quads;
		area += Math.abs( edge( ...triangle ) ) / 2;

	}

	const useful = used.reduce( ( a, b ) => a + b ), thrown = wasted.reduce( ( a, b ) => a + b ), waste = thrown / shaded, most = Math.max( ...wasted );

	if ( used.some( ( n ) => n > 1 ) || useful + thrown !== shaded ) throw new Error( 'pixel-quads: a pixel is covered by one triangle of a mesh, and every shading is either used or thrown away.' );
	if ( area / mesh.length > 1.2 ) throw new Error( 'pixel-quads: the triangles of the mesh should be about a pixel in size.' );
	if ( waste < 0.66 || waste > 0.75 ) throw new Error( `pixel-quads: the mesh wastes ${ ( waste * 100 ).toFixed( 1 ) }% of its shading, not about three quarters.` );

	const BAR = { y: 1100, h: 76 }, split = LEFT + W * ( 1 - waste );

	d.add(
		group( 'mesh', [
			wasted.map( ( n, pixel ) => n > 0 ? cell( pixel, 2, { fill: C.warn, opacity: 0.25 + 0.75 * n / most } ) : '' ),
			used.map( ( n, pixel ) => n > 0 ? cell( pixel, 21, { fill: C.good, stroke: C.ground, sw: 4, rx: 4 } ) : '' ),
			mesh.map( ( triangle ) => polygon( triangle.map( px ), { fill: 'none', stroke: C.ink, sw: 4, 'stroke-linejoin': 'round', opacity: 0.85 } ) ),
		] ),
		group( 'bar', [
			rect( LEFT, BAR.y, split - LEFT, BAR.h, { fill: C.good } ),
			rect( split, BAR.y, LEFT + W - split, BAR.h, { fill: C.warn } ),
			text( ( LEFT + split ) / 2, BAR.y + 53, 'used', { size: 42, weight: 700, anchor: 'middle', fill: '#0d0f12' } ),
			text( ( split + LEFT + W ) / 2, BAR.y + 53, Math.round( waste * 100 ) + '% thrown away', { size: 42, weight: 700, anchor: 'middle', fill: '#0d0f12' } ),
		] ),
	);

	// the borders of the quads, over the pixels
	d.add( group( 'quads', [ Array.from( { length: COLS / 2 + 1 }, ( _, i ) => line( LEFT + 2 * i * CELL, TOP, LEFT + 2 * i * CELL, TOP + H, { stroke: C.dim, sw: 6 } ) ), Array.from( { length: ROWS / 2 + 1 }, ( _, j ) => line( LEFT, TOP + 2 * j * CELL, LEFT + W, TOP + 2 * j * CELL, { stroke: C.dim, sw: 6 } ) ) ] ) );

	// 2. one pixel, then its quad, and the steps of the texture coordinates across it and down it

	const qx = QUAD[ 0 ] * 2, qy = QUAD[ 1 ] * 2, centre = ( i, j ) => px( [ qx + i + 0.5, qy + j + 0.5 ] );
	const here = UV( qx + 0.5, qy + 0.5 ), step = ( to ) => Math.hypot( to[ 0 ] - here[ 0 ], to[ 1 ] - here[ 1 ] ) * TEXELS;
	const across = step( UV( qx + 1.5, qy + 0.5 ) ), down = step( UV( qx + 0.5, qy + 1.5 ) ), level = Math.log2( Math.max( across, down ) );

	if ( Math.abs( level - Math.round( level ) ) > 0.05 || Math.round( level ) < 1 ) throw new Error( 'pixel-quads: the example should land on a whole mip level above the base.' );

	const plate = ( x, y, w, content, opts = {} ) => [ rect( x, y - 48, w, 66, { fill: C.ground, rx: 10 } ), text( x + w / 2, y, content, { size: 42, weight: 700, anchor: 'middle', ...opts } ) ];
	const [ p00, p10, p01, p11 ] = [ centre( 0, 0 ), centre( 1, 0 ), centre( 0, 1 ), centre( 1, 1 ) ];

	d.add(
		cell( qx + qy * COLS, 5, { id: 'one', fill: C.sun } ),
		group( 'group', [
			[[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ]].map( ( [ i, j ] ) => cell( qx + i + ( qy + j ) * COLS, 5, { fill: C.sun, opacity: 0.3 } ) ),
			rect( LEFT + qx * CELL, TOP + qy * CELL, 2 * CELL, 2 * CELL, { stroke: C.sun, sw: 8 } ),
		] ),
		group( 'steps', [
			line( ...p00, ...p10, { stroke: C.bounce, sw: 8 } ), line( ...p00, ...p01, { stroke: C.ink, sw: 8 } ),
			[ p00, p10, p01, p11 ].map( ( p ) => circle( ...p, 11, { fill: C.ink, stroke: C.ground, sw: 4 } ) ),
			plate( p10[ 0 ] + 60, p10[ 1 ] + 14, 290, across.toFixed( 1 ) + ' texels', { fill: C.bounce } ),
			plate( p01[ 0 ] - 145, p01[ 1 ] + 110, 290, down.toFixed( 1 ) + ' texels' ),
		] ),
		group( 'mip', [ text( 540, BAR.y + 56, [ down.toFixed( 1 ) + ' texels a pixel: ', [ 'mip ' + Math.round( level ), C.sun ]], { size: 46, weight: 700, anchor: 'middle' } ) ] ),
	);

	// 3. a small triangle that covers one pixel in each of three quads

	const small = rasterize( SMALL );

	if ( small.covered.length !== small.quads || small.quads < 2 ) throw new Error( 'pixel-quads: the small triangle should cover one pixel in each quad it touches.' );
	if ( small.helpers.length !== 3 * small.covered.length ) throw new Error( 'pixel-quads: three pixels should be shaded and thrown away for each one that is covered.' );

	d.add(
		group( 'small', [
			small.helpers.map( ( pixel ) => cell( pixel, 5, { fill: C.warn, cls: 'helper' } ) ),
			small.covered.map( ( pixel ) => cell( pixel, 5, { fill: C.good } ) ),
			polygon( SMALL.map( px ), { fill: 'none', stroke: C.ink, sw: 7, 'stroke-linejoin': 'round' } ),
		] ),
		group( 'counts', [
			text( 300, BAR.y + 56, [[ String( small.covered.length ), C.good ], ' used' ], { id: 'kept', size: 50, weight: 700, anchor: 'middle' } ),
			text( 720, BAR.y + 56, [[ String( small.helpers.length ), C.warn ], ' thrown away' ], { id: 'thrown', size: 50, weight: 700, anchor: 'middle' } ),
		] ),
	);

	const never = d.cue( 'never runs' ), groups = d.cue( 'two by two groups' ), but = d.cue( 'But when a triangle' ), many = d.cue( 'A mesh made' );
	const on = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 1, duration: 0.3, ...vars }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );

	tl.set( '#one, #group, #steps, #mip, #small, .helper, #counts, #thrown', { opacity: 0 }, 0 );

	// never one pixel: a quad
	off( '#mesh, #bar, #quads', never - 0.2 );
	on( '#one', never + 0.3 );
	on( '#quads', groups - 0.6 );
	on( '#group', groups );
	off( '#one', groups + 0.3 );

	// the mip level, from the steps between its pixels
	on( '#steps', d.cue( 'compares the texture' ) );
	on( '#mip', d.cue( 'how fast they change' ) );

	// a small triangle
	off( '#group, #steps, #mip', but - 0.2 );
	on( '#small', but );
	on( '#counts', d.cue( 'covers only one' ) );
	on( '.helper', d.cue( 'the other three' ), { duration: 0.2, stagger: 0.06 } );
	on( '#thrown', d.cue( 'thrown away' ) );

	// a mesh of them: the first picture again
	off( '#small, #counts', many - 0.2 );
	on( '#mesh', many );
	on( '#bar', d.cue( 'can waste' ) );
	tl.pulse( '#bar', d.cue( 'three quarters' ), { amount: 1.04 } );

}
