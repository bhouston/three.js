// The hash fract( sin( x ) * 43758.5453 ) as a grid of pixels: the sine, then the hash that looks random; the digits of one
// sine, of which the hash reads only the late ones; the same pixels on two graphics cards whose sines differ, and in single
// precision far from the origin, where the hash turns into stripes; then the bits of an integer shuffled by the steps of
// the PCG hash, and that hash on the pixels that made stripes. Every pixel, digit and bit is computed: single precision
// with Math.fround after every operation, the integers with Math.imul and again with BigInt, and the claims are checked.

import { C, arrow, group, rect, text } from '../shared/draw.js';

const N = 12, NEAR = 100, FAR = 12000000; // the pixels, and where the grid is: near the origin, and far from it
const DUO = { y: 640, s: 420, left: 90, right: 570 }, BIG = { x: 228, y: 560, cell: 52 };
const DIGITS = 10, KEPT = 4, DW = 70, DX = 120, DY = 720;
const BW = 54, BX = 108, BY = [ 640, 740 ], BH = 84;

const f = Math.fround, fract = ( v ) => v - Math.floor( v );

// The sine and the hash, in double precision.
const sine = ( x, y ) => Math.sin( x * 12.9898 + y * 78.233 );
const hash = ( x, y, s = sine( x, y ) ) => fract( s * 43758.5453 );

// The hash in single precision: every operation is rounded to 24 bits. `sin` is the sine of the card.
function single( x, y, sin = Math.sin ) {

	const angle = f( f( f( x ) * f( 12.9898 ) ) + f( f( y ) * f( 78.233 ) ) ), scaled = f( f( sin( angle ) ) * f( 43758.5453 ) );

	return f( scaled - Math.floor( scaled ) );

}

// The sine of another card: the angle is first brought near zero with a single precision 2 pi.
const TWO_PI = f( 2 * Math.PI ), otherSine = ( angle ) => Math.sin( f( angle - f( Math.round( angle / TWO_PI ) * TWO_PI ) ) );

// The steps of the PCG hash (Jarzynski and Olano), and the state after each.
function pcgSteps( v ) {

	const steps = [ v >>> 0 ];

	steps.push( Math.imul( steps.at( - 1 ), 747796405 ) + 2891336453 >>> 0 ); // multiply
	steps.push( steps.at( - 1 ) >>> ( steps.at( - 1 ) >>> 28 ) + 4 ); // shift
	steps.push( ( steps.at( - 1 ) ^ steps.at( - 2 ) ) >>> 0 ); // xor
	steps.push( Math.imul( steps.at( - 1 ), 277803737 ) >>> 0 ); // multiply
	steps.push( ( steps.at( - 1 ) >>> 22 ^ steps.at( - 1 ) ) >>> 0 ); // shift and xor

	return steps;

}

const pcg = ( v ) => pcgSteps( v ).at( - 1 );

// The same hash with integers of any size, cut to 32 bits by hand: another machine.
function pcgBig( v ) {

	const M = 0xffffffffn, state = BigInt( v >>> 0 ) * 747796405n + 2891336453n & M, word = ( state >> ( state >> 28n ) + 4n ^ state ) * 277803737n & M;

	return Number( ( word >> 22n ^ word ) & M );

}

// The share of the pixels that equal their left neighbour, and how far apart two grids are (the values wrap at 1).
const runs = ( grid ) => grid.filter( ( v, i ) => i % N > 0 && Math.abs( v - grid[ i - 1 ] ) < 1e-6 ).length / ( N * ( N - 1 ) );
const apart = ( a, b ) => a.reduce( ( sum, v, i ) => sum + Math.min( Math.abs( v - b[ i ] ), 1 - Math.abs( v - b[ i ] ) ), 0 ) / a.length;

export default function ( d ) {

	const { tl } = d, pixels = ( value, origin ) => Array.from( { length: N * N }, ( _, i ) => value( origin + i % N, origin + Math.floor( i / N ) ) );
	const grey = ( v ) => `rgb(${ Array( 3 ).fill( Math.round( v * 255 ) ).join( ',' ) })`;

	const waves = pixels( ( x, y ) => sine( x, y ) / 2 + 0.5, NEAR ), random = pixels( hash, NEAR );
	const cardA = pixels( single, NEAR ), cardB = pixels( ( x, y ) => single( x, y, otherSine ), NEAR ), stripes = pixels( single, FAR );
	const integer = ( x, y ) => pcg( x + pcg( y ) ), exact = pixels( ( x, y ) => integer( x, y ) / 4294967296, FAR );

	// it looks random, two cards give different noise, and far from the origin single precision repeats along the rows
	if ( runs( random ) > 0.02 || runs( cardA ) > 0.02 || runs( cardB ) > 0.02 ) throw new Error( 'sin-hash: the hash does not look random near the origin.' );
	if ( apart( cardA, cardB ) < 0.15 ) throw new Error( 'sin-hash: the two cards give the same noise.' );
	if ( runs( stripes ) < 0.7 ) throw new Error( `sin-hash: single precision does not make stripes (${ runs( stripes ) }).` );

	// the integer hash is the same on another machine, and it has no stripes where the sine had them
	for ( const origin of [ NEAR, FAR ] ) for ( let i = 0; i < N * N; i ++ ) {

		const x = origin + i % N, y = origin + Math.floor( i / N );

		if ( integer( x, y ) !== pcgBig( x + pcgBig( y ) ) || integer( x, y ) !== integer( x, y ) ) throw new Error( 'sin-hash: the integer hash is not the same twice.' );

	}

	if ( runs( exact ) > 0.02 ) throw new Error( 'sin-hash: the integer hash has stripes.' );

	// the digits of one sine: the hash is lost without those after the fourth, and is told by the ten that are shown
	const sines = pixels( sine, NEAR ), cut = ( places ) => sines.map( ( s ) => fract( Math.round( s * 10 ** places ) / 10 ** places * 43758.5453 ) );

	if ( apart( cut( KEPT ), random ) < 0.2 || apart( cut( DIGITS ), random ) > 0.001 ) throw new Error( 'sin-hash: the hash does not read the late digits of the sine.' );

	const one = sines.find( ( s ) => s > 0.2 && s < 0.9 ), digits = [ '0', '.', ...one.toFixed( DIGITS + 2 ).slice( 2, 2 + DIGITS ) ];

	const grid = ( id, x0, y0, cell, values ) => group( id, values.map( ( v, i ) => rect( x0 + ( i % N ) * cell, y0 + Math.floor( i / N ) * cell, cell + 0.5, cell + 0.5, { fill: grey( v ) } ) ), { 'shape-rendering': 'crispEdges' } );
	const small = DUO.s / N, name = ( id, x0, label, fill ) => text( x0 + DUO.s / 2, DUO.y - 34, label, { id, size: 56, weight: 700, anchor: 'middle', fill } );
	const under = ( id, x0, label ) => text( x0 + DUO.s / 2, DUO.y + DUO.s + 62, label, { id, size: 42, weight: 700, anchor: 'middle', fill: C.dim } );

	// two grids side by side. The first and the last picture: the sine hash in stripes, and the integer hash
	d.add(
		grid( 'g-a', DUO.left, DUO.y, small, cardA ), grid( 'g-stripes', DUO.left, DUO.y, small, stripes ),
		grid( 'g-b', DUO.right, DUO.y, small, cardB ), grid( 'g-int', DUO.right, DUO.y, small, exact ),
		rect( DUO.left, DUO.y, DUO.s, DUO.s, { id: 'frame-l', stroke: C.ink, sw: 6 } ), rect( DUO.right, DUO.y, DUO.s, DUO.s, { id: 'frame-r', stroke: C.ink, sw: 6 } ),
		group( 'first', [
			name( 'n-sin', DUO.left, 'sine hash', C.warn ), name( 'n-int', DUO.right, 'integer hash', C.good ),
			under( 'u-sin', DUO.left, 'in low precision' ), under( 'u-int', DUO.right, 'on every GPU' ),
		] ),
		name( 'n-a', DUO.left, 'one GPU', C.ink ), name( 'n-b', DUO.right, 'another GPU', C.ink ), name( 'n-low', DUO.left, 'low precision', C.warn ),
	);

	// the three steps, and a large grid: the sine, then the hash
	const chip = ( id, x, label ) => group( id, [ rect( x, 440, 240, 90, { fill: C.panel, stroke: C.sun, sw: 5, rx: 16 } ), text( x + 120, 501, label, { size: 44, weight: 700, anchor: 'middle' } ) ] );

	d.add( group( 'recipe', [
		chip( 'c0', 100, 'sine' ), group( 'c1', [ arrow( 352, 485, 408, 485, { stroke: C.dim, sw: 6, head: 18 } ), chip( null, 420, '× 43758' ) ] ), group( 'c2', [ arrow( 672, 485, 728, 485, { stroke: C.dim, sw: 6, head: 18 } ), chip( null, 740, 'fraction' ) ] ),
		grid( 'g-waves', BIG.x, BIG.y, BIG.cell, waves ), grid( 'g-random', BIG.x, BIG.y, BIG.cell, random ),
		rect( BIG.x, BIG.y, N * BIG.cell, N * BIG.cell, { stroke: C.ink, sw: 6 } ),
	] ) );

	// the digits of one sine
	const span = ( id, label, fill ) => group( id, [
		rect( DX + ( 2 + KEPT ) * DW - 6, DY - 12, ( DIGITS - KEPT ) * DW + 12, 124, { stroke: fill, sw: 8, rx: 14 } ),
		text( DX + ( 2 + KEPT + ( DIGITS - KEPT ) / 2 ) * DW, DY + 200, label, { size: 52, weight: 700, anchor: 'middle', fill } ),
	] );

	d.add( group( 'digits', [
		text( 540, DY - 70, 'the sine of one pixel', { size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
		digits.map( ( digit, k ) => group( null, [
			digit === '.' ? '' : rect( DX + k * DW + 4, DY, DW - 8, 100, { fill: C.panel, stroke: C.edge, sw: 4, rx: 10 } ),
			text( DX + ( k + 0.5 ) * DW, DY + 72, digit, { size: 62, weight: 700, mono: true, anchor: 'middle' } ),
		], { cls: k < 2 + KEPT ? 'early' : 'late' } ) ),
		span( 'far', 'becomes the noise', C.sun ), span( 'risk', 'not guaranteed', C.warn ),
	] ) );

	// the bits of an integer, in two rows, and the three kinds of step
	const steps = pcgSteps( NEAR ), bit = ( v, k ) => v >>> 31 - k & 1, fills = [ C.panel, C.good ];
	const kinds = [ 'multiply', 'shift', 'xor' ], kx = [ 250, 540, 830 ];

	if ( steps.slice( 1 ).some( ( v, i ) => v === steps[ i ] ) ) throw new Error( 'sin-hash: a step of the integer hash changes nothing.' );

	d.add( group( 'bits', [
		text( 540, BY[ 0 ] - 60, 'the bits of an integer', { size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
		Array.from( { length: 32 }, ( _, k ) => rect( BX + ( k % 16 ) * BW + 4, BY[ Math.floor( k / 16 ) ], BW - 8, BH, { id: `b${ k }`, fill: fills[ bit( steps[ 0 ], k ) ], stroke: C.faint, sw: 4, rx: 8 } ) ),
		kinds.map( ( kind, i ) => group( `k${ i }`, [ rect( kx[ i ] - 130, 900, 260, 96, { fill: C.panel, stroke: C.good, sw: 5, rx: 16 } ), text( kx[ i ], 965, kind, { size: 46, weight: 700, anchor: 'middle' } ) ] ) ),
	] ) );

	const takes = d.cue( 'takes the sine' ), keeps = d.cue( 'keeps the fraction' ), but = d.cue( 'But it works' ), far = d.cue( 'the digits far after' ), those = d.cue( 'those are exactly' );
	const cards = d.cue( 'Different graphics cards' ), low = d.cue( 'in low precision' ), fix = d.cue( 'Integer hashes' ), exactly = d.cue( 'They\'re exact' );
	const duo = '#frame-l, #frame-r';

	tl.set( '#g-a, #g-b, #n-a, #n-b, #n-low, #recipe, #c0, #c1, #c2, #g-random, #digits, #far, #risk, #bits', { opacity: 0 }, 0 );
	tl.set( '#k0, #k1, #k2', { opacity: 0.4 }, 0 );

	// the recipe: the sine, times a large number, and its fraction
	tl.to( `${ duo }, #first, #g-stripes, #g-int`, { opacity: 0, duration: 0.3 }, takes - 0.4 );
	tl.to( '#recipe, #c0', { opacity: 1, duration: 0.3 }, takes );
	tl.to( '#c1', { opacity: 1, duration: 0.3 }, d.cue( 'multiplies it' ) );
	tl.to( '#c2, #g-random', { opacity: 1, duration: 0.4 }, keeps );

	// the digits it reads, and that they are not promised
	tl.to( '#recipe', { opacity: 0, duration: 0.3 }, but - 0.1 );
	tl.to( '#digits', { opacity: 1, duration: 0.3 }, but + 0.2 );
	tl.to( '.early', { opacity: 0.3, duration: 0.3 }, far );
	tl.to( '#far', { opacity: 1, duration: 0.3 }, far );
	tl.to( '#far', { opacity: 0, duration: 0.3 }, those + 0.6 );
	tl.to( '#risk', { opacity: 1, duration: 0.3 }, those + 0.6 );

	// two cards, and then single precision far from the origin
	tl.to( '#digits', { opacity: 0, duration: 0.3 }, cards - 0.3 );
	tl.to( `${ duo }, #g-a, #g-b, #n-a, #n-b`, { opacity: 1, duration: 0.3 }, cards );
	tl.to( '#n-a', { opacity: 0, duration: 0.3 }, low );
	tl.to( '#frame-r, #g-b, #n-b', { opacity: 0.25, duration: 0.3 }, low );
	tl.to( '#g-stripes, #n-low', { opacity: 1, duration: 0.4 }, low + 0.2 );
	tl.to( '#g-a', { opacity: 0, duration: 0.1 }, low + 0.6 );

	// the integer hash, step by step: only the bits that a step changes are touched
	tl.to( '#frame-l, #g-stripes, #n-low, #frame-r, #g-b, #n-b', { opacity: 0, duration: 0.3 }, fix - 0.3 );
	tl.to( '#bits', { opacity: 1, duration: 0.3 }, fix );

	const times = [ d.cue( 'multiplies,' ), d.cue( 'shifts' ), d.cue( 'XORs' ), exactly - 0.35, exactly - 0.1 ], lit = [[ 0 ], [ 1 ], [ 2 ], [ 0 ], [ 1, 2 ]];

	times.forEach( ( at, s ) => {

		tl.to( '#k0, #k1, #k2', { opacity: 0.4, duration: 0.15 }, at - 0.05 );
		tl.to( lit[ s ].map( ( i ) => `#k${ i }` ).join( ', ' ), { opacity: 1, duration: 0.15 }, at );

		for ( let k = 0; k < 32; k ++ ) if ( bit( steps[ s + 1 ], k ) !== bit( steps[ s ], k ) ) tl.to( `#b${ k }`, { attr: { fill: fills[ bit( steps[ s + 1 ], k ) ] }, duration: 0.2 }, at );

	} );

	// back to the first picture
	tl.to( '#bits', { opacity: 0, duration: 0.3 }, exactly + 0.3 );
	tl.to( `${ duo }, #first, #g-stripes, #g-int`, { opacity: 1, duration: 0.3 }, exactly + 0.6 );

}
