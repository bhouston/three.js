// What ghost-1, depth-1 and clamp-1 to clamp-4 share: a figure that walks past a wall on a pixel grid, the history
// of TAA over that walk with each defence against stale history, and the plot of a neighbourhood in colour space.
// Run `node diagrams/_ghost.js` to check it.

import { C, SAFE, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';
import { DARK, blend, clamped, clipVariance, css, haltonPoints, neighbourhood, render, sample, shifted, view } from '../shared/taa2d.js';

export const W = 28, H = 9;
export const STEP = 3; // whole pixels the figure walks each frame
export const ALPHA = 0.2; // the share of the new frame in the blend
export const JITTER = haltonPoints( 16 );

const NEAR = 2, FAR = 8, START = 4;

// the colour of the figure: warm against the wall, and not so far from it that a plot of both is mostly empty
export const SKIN = [ 0.82, 0.62, 0.42 ];

// a wall of plaster: every pixel of it a little different, so a neighbourhood is a cloud of colours and not one
const hash = ( i, j, s ) => {

	const v = Math.sin( i * 12.9898 + j * 78.233 + s * 37.719 ) * 43758.5453;
	return v - Math.floor( v );

};

const tiles = [];

for ( let j = 0; j < H; j ++ ) for ( let i = 0; i < W; i ++ ) {

	const r = hash( i, j, 0 ) - 0.5, g = hash( i, j, 1 ) - 0.5;
	tiles.push( { points: [[ i, j ], [ i + 1, j ], [ i + 1, j + 1 ], [ i, j + 1 ]], color: [ 0.22 + 0.17 * r, 0.31 + 0.17 * g, 0.47 + 0.06 * ( r + g ) ], depth: FAR } );

}

// a poster on the wall: the one neighbour that is unlike the others
const poster = { points: [[ 5, 2 ], [ 9, 2 ], [ 9, 5 ], [ 5, 5 ]], color: [ 0.56, 0.5, 0.72 ], depth: FAR };

// the figure, around x = 0 with its feet on the bottom row
const HALF = [[ 0.7, 0.7 ], [ 1.2, 1.5 ], [ 1.2, 2.3 ], [ 0.5, 3 ], [ 0.5, 3.4 ], [ 2, 3.9 ], [ 2.3, 6.6 ], [ 1.5, 6.8 ], [ 1.5, 9 ]];
const FIGURE = [ ...HALF, ...HALF.map( ( [ x, y ] ) => [ - x, y ] ).reverse() ];

export const FIG = tiles.length + 1; // the index of the figure in the scene

const figureAt = ( k, step ) => ( { points: FIGURE.map( ( [ x, y ] ) => [ x + START + step * k, y ] ), color: SKIN, depth: NEAR } );

// the scene `k` frames into the walk
export const sceneAt = ( k, step = STEP ) => ( { background: DARK, far: FAR, shapes: [ ...tiles, poster, figureAt( k, step ) ] } );

// the wall alone
export const wall = { background: DARK, far: FAR, shapes: [ ...tiles, poster ] };

// the figure alone, for its outline
export const outlineAt = ( k, step = STEP ) => ( { shapes: [ figureAt( k, step ) ] } );

/**
 * The walk under TAA. Every frame the history is fetched where the motion vector points (the figure moves,
 * the wall does not), defended, and blended with the new frame.
 *
 * @param {Object} options
 * @param {number} options.frames - Frames after the first.
 * @param {('none'|'depth'|'minmax'|'variance')} [options.mode='none'] - The defence against stale history.
 * @param {number} [options.gamma] - The size of the variance box.
 * @param {boolean} [options.jitter=false] - One Halton sample a frame instead of the centre.
 * @param {number} [options.step] - Pixels the figure walks each frame.
 * @param {number} [options.from=0] - The frame of the walk it starts at.
 * @return {Array<Object>} Per frame: `image` (the output), `frame` (the render), `history` (what was fetched, undefended),
 * `depth` (near is true), `before` (the depth fetched from the last frame), `stale` (the depths disagree), `off` (the history is off screen).
 */
export function run( { frames, mode = 'none', gamma, jitter = false, step = STEP, alpha = ALPHA, from = 0 } ) {

	const list = [];

	for ( let k = 0; k <= frames; k ++ ) {

		const scene = sceneAt( from + k, step ), [ ox, oy ] = jitter ? JITTER[ k % JITTER.length ] : [ 0.5, 0.5 ];
		const frame = render( scene, W, H, [[ ox, oy ]] );
		const hits = frame.map( ( row, j ) => row.map( ( _, i ) => sample( scene, i + ox, j + oy ) ) );
		const depth = hits.map( ( row ) => row.map( ( hit ) => hit.depth === NEAR ) );
		const last = list[ k - 1 ];

		if ( last === undefined ) {

			list.push( { image: frame, frame, history: frame, depth, before: depth, stale: depth.map( ( row ) => row.map( () => false ) ), off: depth.map( ( row ) => row.map( () => false ) ) } );
			continue;

		}

		// reprojection: a pixel of the figure reads the history `step` pixels back, a pixel of the wall where it is
		const back = shifted( last.image, step, 0, null ), backDepth = shifted( last.depth, step, 0, null );
		const fetch = ( here, moved ) => hits.map( ( row, j ) => row.map( ( hit, i ) => hit.shape === FIG ? moved[ j ][ i ] : here[ j ][ i ] ) );
		const fetched = fetch( last.image, back ), before = fetch( last.depth, backDepth );

		const off = fetched.map( ( row ) => row.map( ( color ) => color === null ) );
		const stale = before.map( ( row, j ) => row.map( ( near, i ) => near !== null && near !== depth[ j ][ i ] ) );
		const history = fetched.map( ( row, j ) => row.map( ( color, i ) => color ?? frame[ j ][ i ] ) );

		let kept = history;

		if ( mode === 'depth' ) kept = history.map( ( row, j ) => row.map( ( color, i ) => stale[ j ][ i ] ? frame[ j ][ i ] : color ) );
		if ( mode === 'minmax' ) kept = clamped( history, frame );
		if ( mode === 'variance' ) kept = clamped( history, frame, gamma );

		list.push( { image: blend( kept, frame, alpha ), frame, history, depth, before, stale, off } );

	}

	return list;

}

// The pixels of a mask, as [ i, j ].
export const pixels = ( mask ) => mask.flatMap( ( row, j ) => row.map( ( on, i ) => on ? [ i, j ] : null ) ).filter( ( p ) => p !== null );

// the frame of the walk that the diagrams stop at, and the pixel of the disocclusion they look at
export const NOW = 3, PIXEL = [ 9, 5 ];
export const GAMMA = 1; // of the variance box that is drawn: not a value to show

// that pixel: its neighbours in the new frame, its stale history, and where each box sends it
export function study() {

	const [ i, j ] = PIXEL, { frame, history } = run( { frames: NOW } )[ NOW ];
	const box = neighbourhood( frame, i, j ), stale = history[ j ][ i ];
	const clamp = ( lo, hi ) => stale.map( ( v, k ) => Math.min( Math.max( v, lo[ k ] ), hi[ k ] ) );
	const lo = box.mean.map( ( m, k ) => m - GAMMA * box.deviation[ k ] ), hi = box.mean.map( ( m, k ) => m + GAMMA * box.deviation[ k ] );
	const variance = clipVariance( stale, frame[ j ][ i ], box, GAMMA );
	const mix = ( color ) => color.map( ( v, k ) => v * ( 1 - ALPHA ) + frame[ j ][ i ][ k ] * ALPHA );

	return {
		frame, box, stale, lo, hi, centre: frame[ j ][ i ],
		minmax: clamp( box.min, box.max ), corner: clamp( lo, hi ), variance,
		blended: { stale: mix( stale ), minmax: mix( clamp( box.min, box.max ) ), variance: mix( variance ) },
	};

}

// what the diagrams share of the look

export const head = ( id, label, { x = SAFE.x, ...opts } = {} ) => text( x, 230, label, { id, size: 52, weight: 900, ...opts } );

// A pixel grid's pixels marked: a frame around each, <rect class="mark">.
export const marks = ( v, list, { id, stroke = C.warn, sw = 4, fill = stroke, fillOpacity = 0.25, ...opts } = {} ) => group( id, list.map( ( [ i, j ] ) => rect( v.X( i ) + sw / 2, v.Y( j ) + sw / 2, v.cell - sw, v.cell - sw, { stroke, sw, fill, 'fill-opacity': fillOpacity, cls: 'mark' } ) ), opts );

// A swatch of a colour with a name under it.
export const swatch = ( x, y, size, color, label, { id, stroke = C.dim, fill = C.dim } = {} ) => group( id, [
	rect( x, y, size, size, { fill: css( color ), stroke, sw: 4 } ),
	text( x + size / 2, y + size + 34, label, { size: 26, weight: 700, anchor: 'middle', fill } ),
] );

/**
 * Two colour channels as a plane: red across, green up, to the same scale.
 *
 * @param {number} x - Left of the plane, in the frame.
 * @param {number} y - Top.
 * @param {number} w - Width.
 * @param {Array<number>} red - The range of red, [ from, to ].
 * @param {Array<number>} green - The range of green.
 * @return {Object} `X`, `Y` (channel to frame), `h`, `axes`, `dot` (a colour as a point), `box` (two corners as a rectangle).
 */
export function plane( x, y, w, red, green ) {

	const scale = w / ( red[ 1 ] - red[ 0 ] ), h = scale * ( green[ 1 ] - green[ 0 ] );
	const X = ( r ) => x + ( r - red[ 0 ] ) * scale, Y = ( g ) => y + h - ( g - green[ 0 ] ) * scale;

	return {
		X, Y, h,
		axes: ( opts = {} ) => group( opts.id, [
			rect( x, y, w, h, { fill: C.panel, stroke: C.edge, sw: 2 } ),
			line( x, y + h, x + w, y + h, { stroke: C.dim, sw: 3 } ), line( x, y, x, y + h, { stroke: C.dim, sw: 3 } ),
			text( x + w, y + h + 36, 'red →', { size: 26, fill: C.dim, anchor: 'end' } ),
			text( x + 16, y + 36, '↑ green', { size: 26, fill: C.dim } ),
		] ),
		dot: ( color, { r = 13, stroke = C.ink, sw = 3, ...opts } = {} ) => circle( X( color[ 0 ] ), Y( color[ 1 ] ), r, { fill: css( color ), stroke, sw, ...opts } ),
		box: ( lo, hi, opts = {} ) => rect( X( lo[ 0 ] ), Y( hi[ 1 ] ), X( hi[ 0 ] ) - X( lo[ 0 ] ), Y( lo[ 1 ] ) - Y( hi[ 1 ] ), { stroke: C.sun, sw: 4, ...opts } ),
	};

}

/**
 * The picture of clamp-2 and clamp-3: the frame with the pixel of `study`, its 3 by 3 neighbours enlarged,
 * the history of the pixel on its way to the output, and the neighbours as points of the colour plane with their box.
 * Everything has an id, for the timeline of the diagram to show.
 *
 * @param {Object} d - The diagram.
 * @param {boolean} [clipping=false] - Label the correction as clipping.
 * @return {Object} `s` (the study), `p` (the plane), and `move` (from the history to where each box sends it, in the frame).
 */
export function stage( d, clipping = false ) {

	const s = study(), [ pi, pj ] = PIXEL;
	const vf = view( 120, 270, 30 ), vn = view( 120, 600, 84 ), p = plane( 1090, 258, 720, [ 0.1, 0.86 ], [ 0.14, 0.7 ] );

	// the frame, the pixel, and its neighbours

	d.add( group( 'frame', [ vf.image( s.frame ), vf.grid( W, H, { stroke: C.edge } ) ] ) );
	d.add( rect( vf.X( pi ), vf.Y( pj ), 30, 30, { id: 'pixel', stroke: C.sun, sw: 5 } ) );

	const near = s.frame.slice( pj - 1, pj + 2 ).map( ( row ) => row.slice( pi - 1, pi + 2 ) );

	d.add( group( 'near', [
		line( vf.X( pi - 1 ), vf.Y( pj + 2 ), vn.X( 0 ), vn.Y( 0 ), { stroke: C.faint, sw: 2 } ), line( vf.X( pi + 2 ), vf.Y( pj + 2 ), vn.X( 3 ), vn.Y( 0 ), { stroke: C.faint, sw: 2 } ),
		rect( vf.X( pi - 1 ), vf.Y( pj - 1 ), 90, 90, { stroke: C.sun, sw: 3 } ),
		vn.image( near ), vn.grid( 3, 3, { stroke: C.ground, sw: 3 } ),
		rect( vn.X( 1 ), vn.Y( 1 ), 84, 84, { stroke: C.sun, sw: 5 } ),
	] ) );

	// the history of the pixel, clamped, and blended with the new frame

	const y = 668, size = 100, xs = [ 440, 640, 840 ];
	const step = ( id, x, label ) => group( id, [
		arrow( x - 96, y + size / 2, x - 16, y + size / 2, { stroke: C.dim, sw: 4 } ),
		text( x - 60, y + size / 2 - 18, label, { size: 24, fill: C.dim, anchor: 'middle' } ),
	] );

	d.add( swatch( xs[ 0 ], y, size, s.stale, 'history', { id: 'was', stroke: C.bounce, fill: C.bounce } ) );
	d.add( group( 'kept', [ step( null, xs[ 1 ], clipping ? 'clip' : 'clamp' ), swatch( xs[ 1 ], y, size, s.minmax, clipping ? 'clipped' : 'clamped', { id: 'kept-s', stroke: C.bounce, fill: C.bounce } ) ] ) );
	d.add( group( 'out', [ step( null, xs[ 2 ], 'blend' ), swatch( xs[ 2 ], y, size, s.blended.minmax, 'output', { id: 'out-s', stroke: C.ink, fill: C.ink } ) ] ) );

	// the colour plane: the nine neighbours, their box, and the history

	const far = s.box.colors.reduce( ( a, b ) => b[ 0 ] > a[ 0 ] ? b : a );

	d.add( p.axes( { id: 'axes' } ) );
	d.add( group( 'minmax', [
		p.box( s.box.min, s.box.max, { id: 'minmax-box', fill: C.sun, 'fill-opacity': 0.1 } ),
		group( 'ends', [
			text( p.X( s.box.min[ 0 ] ), p.Y( s.box.min[ 1 ] ) + 34, 'min', { size: 26, weight: 700, fill: C.sun } ),
			text( p.X( s.box.max[ 0 ] ) - 34, p.Y( s.box.max[ 1 ] ) - 14, 'max', { size: 26, weight: 700, fill: C.sun, anchor: 'end' } ),
		] ),
	] ) );
	d.add( group( 'dots', s.box.colors.map( ( color ) => p.dot( color, { cls: 'n', ...( color === far ? { id: 'far' } : {} ), ...( color === s.centre ? { stroke: C.sun, sw: 5 } : {} ) } ) ) ) );

	const hx = p.X( s.stale[ 0 ] ), hy = p.Y( s.stale[ 1 ] );

	d.add( group( 'history', [
		p.dot( s.stale, { r: 17, stroke: C.bounce, sw: 5 } ),
		text( hx - 34, hy + 11, 'history', { size: 30, weight: 700, fill: C.bounce, anchor: 'end' } ),
	] ) );
	d.add( line( hx, hy, p.X( s.minmax[ 0 ] ), p.Y( s.minmax[ 1 ] ), { id: 'pull', stroke: C.bounce, sw: 3, dash: '4 10' } ) );
	d.add( circle( hx, hy, 22, { id: 'ring', fill: 'none', stroke: C.bounce, sw: 6 } ) );

	const move = ( color ) => ( { x: p.X( color[ 0 ] ) - hx, y: p.Y( color[ 1 ] ) - hy } );

	return { s, p, hx, hy, move: { minmax: move( s.minmax ), corner: move( s.corner ), variance: move( s.variance ) } };

}

// A check mark and a cross, centred at ( x, y ).
export const check = ( x, y, opts = {} ) => path( `M ${ x - 13 } ${ y } L ${ x - 4 } ${ y + 10 } L ${ x + 14 } ${ y - 12 }`, { stroke: C.good, sw: 5, ...opts } );
export const cross = ( x, y, opts = {} ) => path( `M ${ x - 11 } ${ y - 11 } L ${ x + 11 } ${ y + 11 } M ${ x + 11 } ${ y - 11 } L ${ x - 11 } ${ y + 11 }`, { stroke: C.warn, sw: 5, ...opts } );

// the check

if ( import.meta.url === `file://${ process.argv[ 1 ] }` ) {

	const assert = ( await import( 'assert' ) ).default;
	const [ i, j ] = PIXEL, frames = 7;
	const error = ( image, truth ) => image.flat( 2 ).reduce( ( sum, v, n ) => sum + Math.abs( v - truth.flat( 2 )[ n ] ), 0 ) / image.flat( 2 ).length;

	// the pixel is wall now and was the figure a frame ago, and so are its neighbours across
	const plain = run( { frames } ), now = plain[ NOW ];
	assert.ok( now.stale[ j ][ i - 1 ] && now.stale[ j ][ i ] && now.stale[ j ][ i + 1 ] && ! now.depth[ j ][ i ] );
	assert.ok( now.history[ j ][ i ].every( ( v, n ) => Math.abs( v - SKIN[ n ] ) < 1e-9 ) );

	// undefended, the walk leaves a trail; each defence removes most of it
	const truth = plain[ frames ].frame, ghost = error( plain[ frames ].image, truth );
	const left = Object.fromEntries( [ 'depth', 'minmax', 'variance' ].map( ( mode ) => [ mode, error( run( { frames, mode, gamma: GAMMA } )[ frames ].image, truth ) ] ) );
	assert.ok( left.depth < 1e-9 && left.minmax < ghost / 2 && left.variance < left.minmax );

	// the variance box is the smaller one, it ends before the stale history does, and it leaves one neighbour out: the poster
	const s = study(), outside = s.box.colors.filter( ( c ) => c.some( ( v, k ) => k < 2 && ( v < s.lo[ k ] || v > s.hi[ k ] ) ) );
	assert.ok( [ 0, 1 ].every( ( k ) => s.hi[ k ] < s.box.max[ k ] - 0.1 && s.hi[ k ] - s.lo[ k ] < 0.7 * ( s.box.max[ k ] - s.box.min[ k ] ) ) );
	assert.equal( s.box.colors.length, 9 );
	assert.deepEqual( outside, [ poster.color ] );
	assert.ok( Math.abs( s.variance[ 0 ] - s.hi[ 0 ] ) < 1e-12 && s.variance[ 1 ] < s.corner[ 1 ] );
	assert.deepEqual( clipVariance( s.centre, s.centre, s.box, GAMMA ), s.centre );
	assert.deepEqual( clipVariance( s.stale, poster.color, s.box, 0 ), s.box.mean );

	const f = ( c ) => c.map( ( v ) => v.toFixed( 2 ) ).join( ' ' );
	console.log( '_ghost: ok, error of the trail', ghost.toFixed( 3 ), 'left by', Object.entries( left ).map( ( [ mode, v ] ) => `${ mode } ${ v.toFixed( 3 ) }` ).join( ', ' ) );
	console.log( '  neighbours', s.box.colors.map( f ).join( ' | ' ) );
	console.log( '  min', f( s.box.min ), 'max', f( s.box.max ), 'mean', f( s.box.mean ), 'deviation', f( s.box.deviation ) );
	console.log( '  variance box', f( s.lo ), 'to', f( s.hi ), 'history', f( s.stale ), 'clamped', f( s.minmax ), 'clipped', f( s.variance ) );

}
