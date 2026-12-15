// The two details of the pull request, a panel each: the color box is wider at rest, so it keeps a history that the
// narrow box would clip, and the depth test takes the farthest of five previous depths, so a line thinner than a pixel
// that this frame's sample misses does not look like a disocclusion.

import { C, arrow, circle, group, line, panel, polygon, rect, text } from '../shared/draw.js';

const TOP = 262, H = 623, W = 844, LEFT = 96, RIGHT = 980;

// The colors of a 3 by 3 neighbourhood, as points of a plane of color, in pixels of the frame.
const NEIGHBOURS = [ [ - 184, 40 ], [ - 120, - 96 ], [ - 80, 100 ], [ - 16, - 28 ], [ 24, 76 ], [ 50, - 75 ], [ 104, 16 ], [ 152, - 64 ], [ 92, 112 ] ];

function clamp( d ) {

	const cx = LEFT + W / 2, cy = 546, count = NEIGHBOURS.length;
	const mean = [ 0, 1 ].map( ( k ) => NEIGHBOURS.reduce( ( sum, p ) => sum + p[ k ], 0 ) / count );
	const sigma = [ 0, 1 ].map( ( k ) => Math.sqrt( NEIGHBOURS.reduce( ( sum, p ) => sum + ( p[ k ] - mean[ k ] ) ** 2, 0 ) / count ) );
	const box = ( k, opts ) => rect( cx + mean[ 0 ] - k * sigma[ 0 ], cy + mean[ 1 ] - k * sigma[ 1 ], 2 * k * sigma[ 0 ], 2 * k * sigma[ 1 ], { sw: 4, rx: 6, ...opts } );

	// the history: outside the narrow box, inside the wide one. Clipped, it moves to the narrow box along the line to the mean.
	const offset = [ 1.5 * sigma[ 0 ], - 1.7 * sigma[ 1 ] ], scale = 1 / Math.max( Math.abs( offset[ 0 ] ) / sigma[ 0 ], Math.abs( offset[ 1 ] ) / sigma[ 1 ] );
	const hx = cx + mean[ 0 ] + offset[ 0 ], hy = cy + mean[ 1 ] + offset[ 1 ];
	const kx = cx + mean[ 0 ] + offset[ 0 ] * scale, ky = cy + mean[ 1 ] + offset[ 1 ] * scale;

	d.add( group( 'clamp', [
		NEIGHBOURS.map( ( [ x, y ] ) => circle( cx + x, cy + y, 11, { fill: C.sun } ) ),
		text( cx + mean[ 0 ], cy + mean[ 1 ] + 2 * sigma[ 1 ] + 38, 'colors around the pixel', { size: 24, fill: C.sun, anchor: 'middle' } ),
		group( 'narrow', [
			box( 1, { stroke: C.ink, dash: '12 10' } ),
			text( cx + mean[ 0 ] - sigma[ 0 ] + 12, cy + mean[ 1 ] + sigma[ 1 ] - 14, 'moving', { size: 24 } ),
		] ),
		group( 'clipped', [
			arrow( hx - 14, hy + 9, kx + 12, ky - 8, { stroke: C.warn, sw: 4 } ),
			circle( kx, ky, 12, { fill: C.ground, stroke: C.warn, sw: 4 } ),
		] ),
		group( 'wide', [
			box( 2, { stroke: C.good, sw: 5 } ),
			text( cx + mean[ 0 ] - 2 * sigma[ 0 ], cy + mean[ 1 ] - 2 * sigma[ 1 ] - 16, 'at rest: 2σ', { size: 26, weight: 700, fill: C.good } ),
		] ),
		circle( hx, hy, 13, { fill: C.bounce } ),
		text( hx - 24, hy + 8, 'history', { size: 24, fill: C.bounce, anchor: 'end' } ),
	] ) );

	d.add(
		text( LEFT + 40, TOP + 552, 'moving: history clipped', { id: 'clamp-old', size: 28, weight: 700, fill: C.warn } ),
		text( LEFT + 40, TOP + 596, 'at rest: history kept', { id: 'clamp-new', size: 28, weight: 700, fill: C.good } ),
		text( LEFT + W - 32, TOP + 596, 'as FSR 2, Godot', { id: 'like', size: 24, fill: C.dim, anchor: 'end' } ),
	);

	const at = d.cue( 'The color clamp' ), wider = d.cue( 'wider' );

	d.tl.show( '#clamp', at );
	d.tl.show( '#clamp-old', at + 0.5 );
	d.tl.show( '#wide', wider, { scale: 0.6 } );
	d.tl.to( '#clipped, #clamp-old', { opacity: 0.3, duration: 0.3 }, wider + 0.2 );
	d.tl.show( '#clamp-new', wider + 0.3 );
	d.tl.show( '#like', d.cue( 'FSR 2 and Godot' ) );

}

// Pixels of the depth buffer, with a line of 0.2 pixels across them.
const COLS = 5, ROWS = 3, CELL = 130, HALF = 0.1;
const centre = ( y ) => 2.5 + ( y - 1.5 ) * 0.2; // of the line, at height y
const hit = ( x, y ) => Math.abs( x - centre( y ) ) < HALF;
const PREVIOUS = [ 0.5, 0.5 ], CURRENT = [ 0.82, 0.24 ]; // the jitter of the last frame and of this one, in the pixel
const CROSS = [ [ 2, 1 ], [ 1, 1 ], [ 3, 1 ], [ 2, 0 ], [ 2, 2 ] ];

function depth( d ) {

	const gx = RIGHT + ( W - COLS * CELL ) / 2, gy = TOP + 84, px = ( x ) => gx + x * CELL, py = ( y ) => gy + y * CELL;
	const cells = [], taps = [];

	for ( let j = 0; j < ROWS; j ++ ) for ( let i = 0; i < COLS; i ++ ) {

		const near = hit( i + PREVIOUS[ 0 ], j + PREVIOUS[ 1 ] ), right = Math.abs( i + 0.22 - centre( j + 0.88 ) ) < HALF + 0.25;

		cells.push(
			rect( px( i ), py( j ), CELL, CELL, { fill: near ? C.bounce : C.panel, 'fill-opacity': near ? 0.22 : 1, stroke: C.edge, sw: 2 } ),
			// the depth of the pixel, in the corner that the line leaves free
			text( px( i + ( right ? 1 : 0 ) ) + ( right ? - 8 : 8 ), py( j + 1 ) - 12, near ? 'near' : 'far', { size: 22, weight: near ? 700 : 400, fill: near ? C.bounce : C.dim, anchor: right ? 'end' : 'start' } ),
		);
		taps.push( circle( px( i + PREVIOUS[ 0 ] ), py( j + PREVIOUS[ 1 ] ), 7, { fill: C.bounce } ) );

	}

	// what the samples see: the same test as `hit`
	if ( ! hit( 2 + PREVIOUS[ 0 ], 1 + PREVIOUS[ 1 ] ) || hit( 2 + CURRENT[ 0 ], 1 + CURRENT[ 1 ] ) ) throw new Error( 'acc-3: the last frame must hit the line and this one miss it.' );
	if ( CROSS.every( ( [ i, j ] ) => hit( i + PREVIOUS[ 0 ], j + PREVIOUS[ 1 ] ) ) ) throw new Error( 'acc-3: the cross must reach behind the line.' );

	const [ mx, my ] = [ px( 2.5 ), py( 1.5 ) ], sx = px( 2 + CURRENT[ 0 ] ), sy = py( 1 + CURRENT[ 1 ] ), legend = gy + ROWS * CELL + 38;

	d.add( group( 'depth', [
		cells,
		polygon( [ [ centre( 0 ) - HALF, 0 ], [ centre( 0 ) + HALF, 0 ], [ centre( ROWS ) + HALF, ROWS ], [ centre( ROWS ) - HALF, ROWS ] ].map( ( [ x, y ] ) => [ px( x ), py( y ) ] ), { fill: C.ink, opacity: 0.85 } ),
		taps,
		circle( gx + 10, legend - 8, 7, { fill: C.bounce } ),
		text( gx + 28, legend, 'depth, last frame', { size: 24, fill: C.bounce } ),
	] ) );

	d.add(
		group( 'now', [
			circle( sx, sy, 11, { fill: C.sun, stroke: C.ground, sw: 3 } ),
			circle( gx + COLS * CELL - 286, legend - 8, 9, { fill: C.sun } ),
			text( gx + COLS * CELL, legend, 'this frame’s sample: far', { size: 24, fill: C.sun, anchor: 'end' } ),
		] ),
		circle( mx, my, 24, { id: 'one', fill: 'none', stroke: C.warn, sw: 5 } ),
		group( 'cross', [
			line( px( 1.5 ), my, px( 3.5 ), my, { stroke: C.good, sw: 4 } ),
			line( mx, py( 0.5 ), mx, py( 2.5 ), { stroke: C.good, sw: 4 } ),
			CROSS.map( ( [ i, j ] ) => circle( px( i + 0.5 ), py( j + 0.5 ), 24, { fill: 'none', stroke: C.good, sw: 5 } ) ),
		] ),
		text( RIGHT + 40, TOP + 552, '1 tap: near, so reset', { id: 'depth-old', size: 28, weight: 700, fill: C.warn } ),
		text( RIGHT + 40, TOP + 596, 'farthest of 5: far, so kept', { id: 'depth-new', size: 28, weight: 700, fill: C.good } ),
	);

	const feature = d.cue( 'a feature thinner' ), kept = d.cue( 'reset its own history' );

	d.tl.show( '#depth', d.cue( 'the depth test' ) );
	d.tl.show( '#now', feature, { scale: 0.6 } );
	d.tl.show( '#one, #depth-old', feature + 0.4 );
	d.tl.hide( '#one', kept );
	d.tl.to( '#depth-old', { opacity: 0.3, duration: 0.3 }, kept );
	d.tl.show( '#cross', kept + 0.1 );
	d.tl.show( '#depth-new', kept + 0.3 );

}

export default function ( d ) {

	d.add(
		group( 'pr', [
			rect( 330, 166, 1260, 72, { fill: C.panel, stroke: C.edge, sw: 2, rx: 12 } ),
			text( 362, 214, '#35989', { size: 34, weight: 900, mono: true, fill: C.sun } ),
			text( 540, 213, 'TAAUNode: Accumulate a per-pixel sample weight', { size: 30 } ),
		] ),
		group( 'left', [ panel( LEFT, TOP, W, H ), text( LEFT + 40, TOP + 58, 'Wider clamp at rest', { size: 36, weight: 700 } ) ] ),
		group( 'right', [ panel( RIGHT, TOP, W, H ), text( RIGHT + 40, TOP + 58, 'Thin features keep their history', { size: 36, weight: 700 } ) ] ),
	);

	d.tl.show( '#pr', 0.2, { y: 12 } );
	d.tl.show( '#left, #right', d.cue( 'two details' ), { y: 16, stagger: 0.25 } );

	clamp( d );
	depth( d );

}
