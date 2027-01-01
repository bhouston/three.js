// Sobel and Sobol, side by side. Sobel: a small image of a disc, the two three by three kernels, a window that slides over
// the image, and the gradient magnitude it leaves behind. Sobol: the first points of the two-dimensional sequence landing
// one in each cell of a grid, then 256 of them, then their count in each cell of a coarser grid beside that of 2048
// random points. The image, the gradient, the points and the counts are computed, and what is said of them is checked.

import { C, circle, group, line, rect, text } from '../shared/draw.js';

const N = 11, CELL = 60, IX = 90, IY = 470; // the image
const KX = 780, KS = 70, KY = [ 540, 820 ];
const GX = [[ - 1, 0, 1 ], [ - 2, 0, 2 ], [ - 1, 0, 1 ]], GY = [[ - 1, - 2, - 1 ], [ 0, 0, 0 ], [ 1, 2, 1 ]];
const SQ = { x: 220, y: 480, s: 640 }, FEW = 16, HUNDREDS = 256, THOUSANDS = 2048, R = 11;
const DUO = { y: 660, s: 420, left: 90, right: 570 }, SHOWN = 64, CELLS = 8;

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

// The image: a bright disc on a dark ground, each pixel the share of it that the disc covers.
function image() {

	const pixels = [];

	for ( let y = 0; y < N; y ++ ) for ( let x = 0; x < N; x ++ ) {

		let inside = 0;

		for ( let i = 0; i < 64; i ++ ) if ( Math.hypot( x + ( i % 8 + 0.5 ) / 8 - 5.2, y + ( Math.floor( i / 8 ) + 0.5 ) / 8 - 5.8 ) < 3.3 ) inside ++;

		pixels.push( 0.16 + 0.8 * inside / 64 );

	}

	return pixels;

}

// The Sobel operator: the image under each kernel, and the length of the two sums. The image is repeated past its border.
function sobel( pixels ) {

	const at = ( x, y ) => pixels[ Math.min( N - 1, Math.max( 0, y ) ) * N + Math.min( N - 1, Math.max( 0, x ) ) ];

	return pixels.map( ( _, i ) => {

		const x = i % N, y = Math.floor( i / N );
		let gx = 0, gy = 0;

		for ( let v = 0; v < 3; v ++ ) for ( let u = 0; u < 3; u ++ ) {

			gx += GX[ v ][ u ] * at( x + u - 1, y + v - 1 );
			gy += GY[ v ][ u ] * at( x + u - 1, y + v - 1 );

		}

		return Math.hypot( gx, gy );

	} );

}

// The direction numbers of the first two dimensions of the Sobol sequence: the van der Corput sequence, and the
// primitive polynomial x + 1, whose numbers are m = 1, 3, 5, 15, 17, ...
const DIRECTIONS = [[], []];

for ( let j = 0, m = 1; j < 32; j ++ ) {

	DIRECTIONS[ 0 ].push( 1 << ( 31 - j ) >>> 0 );
	DIRECTIONS[ 1 ].push( m << ( 31 - j ) >>> 0 );
	m = ( m ^ m << 1 ) >>> 0;

}

// Point i of the sequence: the direction numbers of the bits of i, combined by exclusive or.
const sobol = ( i ) => DIRECTIONS.map( ( numbers ) => {

	let x = 0;

	for ( let j = 0; i >> j; j ++ ) if ( i >> j & 1 ) x ^= numbers[ j ];

	return ( x >>> 0 ) / 4294967296;

} );

// How many points are in each cell of a grid.
function counts( points, cells ) {

	const all = Array( cells * cells ).fill( 0 );

	for ( const [ x, y ] of points ) all[ Math.floor( y * cells ) * cells + Math.floor( x * cells ) ] ++;

	return all;

}

// The star discrepancy: the largest difference, over the boxes from the corner, between the share of the points in a box
// and its area. It is reached at a box whose sides are at coordinates of the points, or at 1.
function discrepancy( points ) {

	const n = points.length, byX = [ ...points ].sort( ( a, b ) => a[ 0 ] - b[ 0 ] );
	const ys = [ ...points.map( ( p ) => p[ 1 ] ), 1 ].sort( ( a, b ) => a - b );
	let worst = 0;

	for ( const side of [ ...byX.map( ( p ) => p[ 0 ] ), 1 ] ) {

		const open = byX.filter( ( p ) => p[ 0 ] < side ).map( ( p ) => p[ 1 ] ).sort( ( a, b ) => a - b );
		const closed = byX.filter( ( p ) => p[ 0 ] <= side ).map( ( p ) => p[ 1 ] ).sort( ( a, b ) => a - b );
		let a = 0, b = 0;

		for ( const top of ys ) {

			while ( a < open.length && open[ a ] < top ) a ++;
			while ( b < closed.length && closed[ b ] <= top ) b ++;
			worst = Math.max( worst, side * top - a / n, b / n - side * top );

		}

	}

	return worst;

}

export default function ( d ) {

	const { tl } = d, grey = ( v ) => `rgb(${ Array( 3 ).fill( Math.round( Math.min( 1, Math.max( 0, v ) ) * 255 ) ).join( ',' ) })`;

	// Sobel: edges light up, and nothing else does
	const pixels = image(), edges = sobel( pixels ), strongest = Math.max( ...edges );
	const range = ( i ) => {

		const near = [];

		for ( let v = - 1; v <= 1; v ++ ) for ( let u = - 1; u <= 1; u ++ ) near.push( pixels[ Math.min( N - 1, Math.max( 0, Math.floor( i / N ) + v ) ) * N + Math.min( N - 1, Math.max( 0, i % N + u ) ) ] );

		return Math.max( ...near ) - Math.min( ...near );

	};

	edges.forEach( ( edge, i ) => {

		if ( range( i ) < 0.02 && edge > 0.05 * strongest ) throw new Error( 'sobol-vs-sobel: the filter lights a pixel where the brightness does not change.' );
		if ( range( i ) > 0.6 && edge < 0.25 * strongest ) throw new Error( 'sobol-vs-sobel: the filter does not light an edge.' );

	} );

	// Sobol: the first 16 points are one in each cell of a grid of 4 by 4, the first 256 are four in each cell of 8 by 8,
	// and on each axis every point lands in a largest gap of the points before it
	const points = Array.from( { length: HUNDREDS }, ( _, i ) => sobol( i ) ), few = counts( points.slice( 0, FEW ), 4 ), hundreds = counts( points, CELLS );

	if ( few.some( ( count ) => count !== 1 ) || hundreds.some( ( count ) => count !== HUNDREDS / CELLS ** 2 ) ) throw new Error( 'sobol-vs-sobel: the Sobol points are not spread over the cells.' );

	for ( let k = 1; k < HUNDREDS; k ++ ) for ( const axis of [ 0, 1 ] ) {

		const before = [ ...points.slice( 0, k ).map( ( p ) => p[ axis ] ), 1 ].sort( ( a, b ) => a - b ), gaps = before.slice( 1 ).map( ( v, i ) => [ before[ i ], v - before[ i ] ] );
		const largest = Math.max( ...gaps.map( ( gap ) => gap[ 1 ] ) ), v = points[ k ][ axis ], gap = gaps.find( ( [ start, length ] ) => v > start && v < start + length );

		if ( gap === undefined || gap[ 1 ] < largest - 1e-12 ) throw new Error( `sobol-vs-sobel: point ${ k } does not land in a largest gap.` );

	}

	// a few hundred of them are more even than thousands of random points, for every seed that is tried
	const uniform = ( seed ) => Array.from( { length: THOUSANDS }, ( ( random ) => () => [ random(), random() ] )( rng( seed ) ) );
	const even = discrepancy( points ), random = uniform( 1 ), thousands = counts( random, CELLS );

	for ( let seed = 1; seed <= 8; seed ++ ) if ( discrepancy( uniform( seed ) ) < 1.5 * even ) throw new Error( 'sobol-vs-sobel: 256 Sobol points are not clearly more even than 2048 random ones.' );

	// both, side by side: the first and the last picture
	const inset = ( x0, y0, s, [ x, y ], r ) => [ x0 + r + 4 + x * ( s - 2 * r - 8 ), y0 + s - r - 4 - y * ( s - 2 * r - 8 ) ];
	const small = DUO.s / N;

	d.add(
		group( 'duo-el', [
			text( DUO.left + DUO.s / 2, DUO.y - 34, 'Sobel', { size: 64, weight: 700, anchor: 'middle', fill: C.bounce } ),
			rect( DUO.left, DUO.y, DUO.s, DUO.s, { fill: '#000' } ),
			edges.map( ( edge, i ) => rect( DUO.left + ( i % N ) * small, DUO.y + Math.floor( i / N ) * small, small + 0.5, small + 0.5, { fill: C.bounce, 'fill-opacity': + ( edge / strongest ).toFixed( 3 ) } ) ),
			rect( DUO.left, DUO.y, DUO.s, DUO.s, { stroke: C.ink, sw: 6 } ),
			text( DUO.left + DUO.s / 2, DUO.y + DUO.s + 64, 'a filter', { size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
		] ),
		group( 'duo-ol', [
			text( DUO.right + DUO.s / 2, DUO.y - 34, 'Sobol', { size: 64, weight: 700, anchor: 'middle', fill: C.sun } ),
			rect( DUO.right, DUO.y, DUO.s, DUO.s, { fill: C.panel, stroke: C.ink, sw: 6 } ),
			points.slice( 0, SHOWN ).map( ( p ) => circle( ...inset( DUO.right, DUO.y, DUO.s, p, 9 ), 9, { fill: C.sun } ) ),
			text( DUO.right + DUO.s / 2, DUO.y + DUO.s + 64, 'a sequence', { size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
		] ),
	);

	// Sobel, large: the image, what the filter leaves of it, the window and the two kernels
	const px = ( x ) => IX + x * CELL, py = ( y ) => IY + y * CELL;
	const kernel = ( weights, y0 ) => [
		rect( KX, y0, 3 * KS, 3 * KS, { fill: C.panel } ),
		weights.flatMap( ( row, v ) => row.map( ( w, u ) => [
			rect( KX + u * KS, y0 + v * KS, KS, KS, { stroke: C.faint, sw: 4 } ),
			text( KX + ( u + 0.5 ) * KS, y0 + ( v + 0.5 ) * KS + 13, w === 0 ? '0' : ( w < 0 ? '−' : '+' ) + Math.abs( w ), { size: 36, weight: 700, anchor: 'middle', fill: w === 0 ? C.dim : C.ink } ),
		] ) ),
		rect( KX, y0, 3 * KS, 3 * KS, { stroke: C.ink, sw: 5 } ),
	];

	d.add( group( 'filter', [
		pixels.map( ( v, i ) => rect( px( i % N ), py( Math.floor( i / N ) ), CELL + 0.5, CELL + 0.5, { fill: grey( v ) } ) ),
		edges.map( ( edge, i ) => group( `e${ i }`, [
			rect( px( i % N ), py( Math.floor( i / N ) ), CELL + 0.5, CELL + 0.5, { fill: '#000' } ),
			rect( px( i % N ), py( Math.floor( i / N ) ), CELL + 0.5, CELL + 0.5, { fill: C.bounce, 'fill-opacity': + ( edge / strongest ).toFixed( 3 ) } ),
		], { cls: 'edge' } ) ),
		rect( IX, IY, N * CELL, N * CELL, { stroke: C.ink, sw: 6 } ),
		rect( px( 0 ), py( 0 ), 3 * CELL, 3 * CELL, { id: 'window', stroke: C.warn, sw: 9 } ),
		group( 'kernels', [ text( KX + 1.5 * KS, 515, 'weights', { size: 42, weight: 700, anchor: 'middle', fill: C.warn } ), kernel( GX, KY[ 0 ] ), kernel( GY, KY[ 1 ] ) ] ),
	] ) );

	// Sobol, large: the grid of 4 by 4 with its empty cells lit, and the points
	const S = SQ.s, at = ( p ) => inset( SQ.x, SQ.y, S, p, R );

	d.add( group( 'sequence', [
		rect( SQ.x, SQ.y, S, S, { fill: C.panel } ),
		points.slice( 0, FEW ).map( ( [ x, y ], k ) => rect( SQ.x + Math.floor( x * 4 ) * S / 4, SQ.y + S - ( Math.floor( y * 4 ) + 1 ) * S / 4, S / 4, S / 4, { id: `gap${ k }`, fill: C.bounce, 'fill-opacity': 0.3, cls: 'gap' } ) ),
		group( 'grid', [ 1, 2, 3 ].map( ( i ) => [ line( SQ.x + i * S / 4, SQ.y, SQ.x + i * S / 4, SQ.y + S, { stroke: C.faint, sw: 4 } ), line( SQ.x, SQ.y + i * S / 4, SQ.x + S, SQ.y + i * S / 4, { stroke: C.faint, sw: 4 } ) ] ) ),
		rect( SQ.x, SQ.y, S, S, { stroke: C.ink, sw: 6 } ),
		points.map( ( p, k ) => circle( ...at( p ), k < FEW ? 16 : R, { fill: C.sun, id: k < FEW ? `p${ k }` : undefined, cls: k < FEW ? 'few' : 'many' } ) ),
	] ) );

	// the counts in the cells of a grid: 256 Sobol points and 2048 random ones, each as a share of its own average
	const side = DUO.s / CELLS, Y = 640;
	const heat = ( x0, all, total, name, fill, label ) => [
		text( x0 + DUO.s / 2, Y - 34, name, { size: 60, weight: 700, anchor: 'middle', fill } ),
		all.map( ( count, i ) => rect( x0 + ( i % CELLS ) * side, Y + DUO.s - ( Math.floor( i / CELLS ) + 1 ) * side, side, side, { fill: grey( 0.5 + ( count * CELLS ** 2 / total - 1 ) * 1.1 ), stroke: C.ground, sw: 4 } ) ),
		rect( x0, Y, DUO.s, DUO.s, { stroke: C.ink, sw: 6 } ),
		text( x0 + DUO.s / 2, Y + DUO.s + 58, label, { size: 44, weight: 700, anchor: 'middle' } ),
	];

	d.add( group( 'compare', [
		heat( DUO.left, hundreds, HUNDREDS, 'Sobol', C.sun, `${ HUNDREDS } points` ),
		heat( DUO.right, thousands, THOUSANDS, 'random', C.bounce, `${ THOUSANDS } points` ),
		text( 540, Y + DUO.s + 124, 'how many land in each cell', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
	] ) );

	const filter = d.cue( 'Sobel is a filter' ), slide = d.cue( 'Slide a three' ), over = d.cue( 'of weights' ), light = d.cue( 'Edges light up' );
	const sequence = d.cue( 'Sobol is a sequence' ), each = d.cue( 'Each new point' ), so = d.cue( 'so a few hundred' ), cover = d.cue( 'cover space' ), tracers = d.cue( 'Path tracers' ), one = d.cue( 'One finds edges' );

	tl.set( '#filter, #sequence, #compare, .edge, #window, #kernels, .few, .many', { opacity: 0 }, 0 );

	// Sobel: the image, then the window and its weights
	tl.to( '#duo-el, #duo-ol', { opacity: 0, duration: 0.3 }, filter - 0.3 );
	tl.to( '#filter', { opacity: 1, duration: 0.3 }, filter );
	tl.to( '#window, #kernels', { opacity: 1, duration: 0.3 }, slide );

	// the window slides over the rows, and leaves the gradient under its centre
	const rows = N - 2, pace = ( light - 0.2 - over ) / rows;

	for ( let row = 0; row < rows; row ++ ) {

		const start = over + row * pace;

		if ( row > 0 ) tl.to( '#window', { attr: { x: px( 0 ), y: py( row ) }, duration: pace * 0.15, ease: 'none' }, start - pace * 0.15 );
		tl.to( '#window', { attr: { x: px( N - 3 ) }, duration: pace * 0.85, ease: 'none' }, start );

		for ( let x = 0; x < N; x ++ ) {

			const centre = Math.min( rows - 1, Math.max( 0, x - 1 ) ), ys = row === 0 ? [ 0, 1 ] : row === rows - 1 ? [ row + 1, row + 2 ] : [ row + 1 ];

			tl.to( ys.map( ( y ) => `#e${ y * N + x }` ).join( ', ' ), { opacity: 1, duration: 0.1 }, start + pace * 0.85 * centre / ( rows - 1 ) );

		}

	}

	tl.to( '#window', { opacity: 0, duration: 0.3 }, light );
	tl.to( '#kernels', { opacity: 0.3, duration: 0.3 }, light );

	// Sobol: the first points, each in an empty cell, and then a few hundred
	tl.to( '#filter', { opacity: 0, duration: 0.3 }, sequence - 0.3 );
	tl.to( '#sequence', { opacity: 1, duration: 0.3 }, sequence );

	for ( let k = 0; k < FEW; k ++ ) {

		const land = k < 4 ? sequence + 0.5 + k * ( each - sequence - 0.6 ) / 4 : each + ( k - 4 ) * ( so - each - 0.2 ) / ( FEW - 4 );

		tl.fromTo( `#p${ k }`, { opacity: 0, scale: 2.5, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.25, ease: 'power2.out', immediateRender: false }, land );
		tl.to( `#gap${ k }`, { opacity: 0, duration: 0.25 }, land );

	}

	tl.to( '#grid', { opacity: 0, duration: 0.3 }, so );
	tl.to( '.few', { attr: { r: R }, duration: 0.3 }, so );
	tl.to( '.many', { opacity: 1, duration: 0.15, stagger: ( cover - so - 0.2 ) / ( HUNDREDS - FEW ) }, so );

	// against thousands of random points
	tl.to( '#sequence', { opacity: 0, duration: 0.3 }, cover - 0.1 );
	tl.to( '#compare', { opacity: 1, duration: 0.3 }, cover + 0.2 );

	// back to the first picture, one name at a time
	tl.to( '#compare', { opacity: 0, duration: 0.3 }, tracers - 0.3 );
	tl.to( '#duo-ol', { opacity: 1, duration: 0.3 }, tracers );
	tl.to( '#duo-el', { opacity: 1, duration: 0.3 }, one );
	tl.pulse( '#duo-el', one + 0.1, { amount: 1.05 } );
	tl.pulse( '#duo-ol', d.cue( 'The other picks' ), { amount: 1.05 } );

}
