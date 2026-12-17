// One four by four block of an image, compressed as BC1 does: two endpoint colours stored in 16 bits each, the two
// blends between them, and a 2-bit index per pixel that picks the nearest of the four; beside it the block decoded
// back. Around it, the image as a grid of blocks: a JPEG is unpacked whole to read one texel, while a block of a fixed
// size is found by its number. The endpoints, the indices, the decoded pixels and the sizes are computed.

import { C, AREA, group, rect, text } from '../shared/draw.js';

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const BX = 12, BY = 6, B = 4; // blocks of the image, and pixels of a block
const WANT = [ 6, 2 ]; // the block that is compressed, and read
const css = ( c ) => `rgb(${ c.map( Math.round ).join( ',' ) })`;
const mix = ( a, b, t ) => a.map( ( v, i ) => v + ( b[ i ] - v ) * t );

const G = 264, CELL = G / B, GX = [ 90, 408, 726 ], GY = 620; // the three grids of the block
const TILE = 75, TY = 600; // a block of the image

export default function ( d ) {

	const { tl } = d, random = mulberry32( 5 );

	// the image, as stored: a sun over the sea, with a grain
	const W = BX * B, H = BY * B, HORIZON = 15, SUN = [ 30, 11, 5.5 ];
	const image = Array.from( { length: H }, ( _, y ) => Array.from( { length: W }, ( _, x ) => {

		const grain = ( random() - 0.5 ) * 8;
		let c = y < HORIZON ? mix( [ 70, 50, 130 ], [ 250, 170, 90 ], ( y / HORIZON ) ** 1.5 ) : mix( [ 40, 90, 140 ], [ 15, 35, 80 ], ( y - HORIZON ) / ( H - HORIZON ) );

		// the sun, with a soft rim
		const rim = Math.min( 1, Math.max( 0, ( SUN[ 2 ] + 2.5 - Math.hypot( x + 0.5 - SUN[ 0 ], y + 0.5 - SUN[ 1 ] ) ) / 5 ) );

		if ( y < HORIZON ) c = mix( c, [ 255, 236, 170 ], rim * rim * ( 3 - 2 * rim ) );

		return c.map( ( v ) => Math.min( 255, Math.max( 0, Math.round( v + grain ) ) ) );

	} ) );

	const block = ( bx, by ) => Array.from( { length: B * B }, ( _, q ) => image[ by * B + Math.floor( q / B ) ][ bx * B + q % B ] );
	const mean = ( pixels ) => [ 0, 1, 2 ].map( ( k ) => pixels.reduce( ( sum, p ) => sum + p[ k ], 0 ) / pixels.length );

	// BC1: the endpoints are the ends of the block along its main axis of colour, each rounded to 5, 6 and 5 bits
	const pixels = block( ...WANT ), centre = mean( pixels ), off = pixels.map( ( p ) => p.map( ( v, k ) => v - centre[ k ] ) );
	let axis = [ 1, 1, 1 ];

	for ( let i = 0; i < 16; i ++ ) {

		const next = [ 0, 0, 0 ];

		for ( const p of off ) {

			const along = p[ 0 ] * axis[ 0 ] + p[ 1 ] * axis[ 1 ] + p[ 2 ] * axis[ 2 ];
			p.forEach( ( v, k ) => next[ k ] += v * along );

		}

		const length = Math.hypot( ...next );
		axis = next.map( ( v ) => v / length );

	}

	const along = off.map( ( p ) => p[ 0 ] * axis[ 0 ] + p[ 1 ] * axis[ 1 ] + p[ 2 ] * axis[ 2 ] );
	const BITS = [ 5, 6, 5 ];
	const pack = ( c ) => c.map( ( v, k ) => Math.round( Math.min( 255, Math.max( 0, v ) ) / 255 * ( 2 ** BITS[ k ] - 1 ) ) );
	const unpack = ( q ) => q.map( ( v, k ) => ( v << ( 8 - BITS[ k ] ) ) | ( v >> ( 2 * BITS[ k ] - 8 ) ) ); // the bits, repeated to fill a byte
	const word = ( q ) => ( q[ 0 ] << 11 ) | ( q[ 1 ] << 5 ) | q[ 2 ];

	let ends = [ Math.max( ...along ), Math.min( ...along ) ].map( ( t ) => pack( centre.map( ( v, k ) => v + axis[ k ] * t ) ) );

	if ( word( ends[ 0 ] ) === word( ends[ 1 ] ) ) throw new Error( 'texture-compression: the block has one colour.' );
	if ( word( ends[ 0 ] ) < word( ends[ 1 ] ) ) ends = [ ends[ 1 ], ends[ 0 ] ]; // the first is the larger number: the mode of four colours

	// the four colours a 2-bit index can name: the two endpoints, then the two blends
	const [ c0, c1 ] = ends.map( unpack ), palette = [ c0, c1, mix( c0, c1, 1 / 3 ).map( Math.round ), mix( c0, c1, 2 / 3 ).map( Math.round ) ];
	const distance = ( a, b ) => ( a[ 0 ] - b[ 0 ] ) ** 2 + ( a[ 1 ] - b[ 1 ] ) ** 2 + ( a[ 2 ] - b[ 2 ] ) ** 2;
	const indices = pixels.map( ( p ) => palette.reduce( ( best, c, k ) => distance( p, c ) < distance( p, palette[ best ] ) ? k : best, 0 ) );
	const decoded = indices.map( ( k ) => palette[ k ] );
	const error = Math.sqrt( pixels.reduce( ( sum, p, q ) => sum + distance( p, decoded[ q ] ), 0 ) / ( 3 * B * B ) ) / 255;

	if ( new Set( indices ).size < 3 || error > 0.05 ) throw new Error( 'texture-compression: the block does not survive two endpoints and their blends.' );

	// the sizes: a block is two 16-bit colours and sixteen 2-bit indices, whatever is in it
	const blockBits = 2 * BITS.reduce( ( a, b ) => a + b ) + B * B * 2, rawBits = B * B * 24, number = WANT[ 1 ] * BX + WANT[ 0 ];

	if ( blockBits !== 64 || rawBits / blockBits !== 6 ) throw new Error( 'texture-compression: a block is not 64 bits.' );

	const code = ( k ) => k.toString( 2 ).padStart( 2, '0' );
	const grid = ( x, cell ) => Array.from( { length: B * B }, ( _, q ) => cell( x + q % B * CELL, GY + Math.floor( q / B ) * CELL, q ) );
	const frame = ( x ) => rect( x - 5, GY - 5, G + 10, G + 10, { fill: C.edge, stroke: C.ink, sw: 4, rx: 4 } );
	const name = ( x, label ) => text( x + G / 2, GY + G + 52, label, { size: 40, weight: 700, anchor: 'middle' } );

	// the palette, in the order of the blend
	const ORDER = [ 0, 2, 3, 1 ], PW = 150, PH = 84, PX = 540 - ( 4 * PW + 3 * 24 ) / 2, PY = 986;
	const chip = ( k ) => {

		const x = PX + ORDER.indexOf( k ) * ( PW + 24 ), end = k < 2;

		return [
			rect( x, PY, PW, PH, { fill: css( palette[ k ] ), stroke: end ? C.sun : C.ink, sw: end ? 9 : 4, rx: 6 } ),
			text( x + PW / 2, PY + PH + 46, code( k ), { size: 42, weight: 700, mono: true, anchor: 'middle', fill: end ? C.sun : C.ink } ),
		];

	};

	d.add(
		group( 'orig', [ frame( GX[ 0 ] ), grid( GX[ 0 ], ( x, y, q ) => rect( x, y, CELL + 0.5, CELL + 0.5, { fill: css( pixels[ q ] ) } ) ), name( GX[ 0 ], 'ORIGINAL' ) ] ),
		group( 'idx', [ frame( GX[ 1 ] ), grid( GX[ 1 ], ( x, y, q ) => [
			rect( x + 2, y + 2, CELL - 4, CELL - 4, { fill: C.panel } ),
			text( x + CELL / 2, y + CELL / 2 + 13, code( indices[ q ] ), { size: 36, weight: 700, mono: true, anchor: 'middle', fill: indices[ q ] < 2 ? C.sun : C.ink } ),
		] ), name( GX[ 1 ], '2-BIT INDEX' ) ] ),
		group( 'dec', [ frame( GX[ 2 ] ), grid( GX[ 2 ], ( x, y, q ) => rect( x, y, CELL + 0.5, CELL + 0.5, { fill: css( decoded[ q ] ) } ) ), name( GX[ 2 ], 'DECODED' ) ] ),
		group( 'ends', [ chip( 0 ), chip( 1 ) ] ), group( 'mids', [ chip( 2 ), chip( 3 ) ] ),
		text( 181, 1190, `16 + 16 + ${ B * B } × 2 = `, { id: 'sum', size: 46, weight: 700, mono: true } ),
		text( 181 + 19 * 46 * 0.6, 1190, `${ blockBits } bits`, { id: 'bits', size: 46, weight: 700, mono: true, fill: C.sun } ),
	);

	// the image as blocks, each drawn in its mean colour
	const tile = ( bx, by ) => rect( AREA.x + bx * TILE + 2, TY + by * TILE + 2, TILE - 4, TILE - 4, { fill: css( mean( block( bx, by ) ) ), cls: bx === WANT[ 0 ] && by === WANT[ 1 ] ? 'want' : 'tile' } );
	const title = ( id, label, fill ) => text( AREA.cx, 540, label, { id, size: 50, weight: 700, anchor: 'middle', fill } );
	const BAR = { y: 1080, h: 54, w: AREA.w };

	d.add(
		group( 'image', [
			rect( AREA.x - 5, TY - 5, BX * TILE + 10, BY * TILE + 10, { fill: C.panel, stroke: C.ink, sw: 4, rx: 4 } ),
			Array.from( { length: BX * BY }, ( _, q ) => tile( q % BX, Math.floor( q / BX ) ) ),
			rect( AREA.x + WANT[ 0 ] * TILE - 5, TY + WANT[ 1 ] * TILE - 5, TILE + 10, TILE + 10, { stroke: C.ink, sw: 8 } ),
		] ),
		title( 'any', 'read one texel', C.ink ), title( 'jpeg', 'JPEG: unpack it all', C.warn ), title( 'jump', `block ${ number } → byte ${ number * blockBits / 8 }`, C.good ),
		group( 'memory', [
			rect( AREA.x, BAR.y, BAR.w, BAR.h, { fill: C.dim } ),
			text( AREA.x + 20, BAR.y + 41, 'unpacked: 24 bits a pixel', { size: 38, weight: 700, fill: C.ground } ),
			rect( AREA.x, BAR.y + BAR.h + 12, BAR.w * blockBits / rawBits, BAR.h, { fill: C.good } ),
			text( AREA.x + BAR.w * blockBits / rawBits + 20, BAR.y + 2 * BAR.h + 12 - 13, `blocks: ${ blockBits / ( B * B ) } bits a pixel`, { size: 38, weight: 700, fill: C.good } ),
		] ),
	);

	const gpu = Math.max( 1.9, d.cue( 'Because the GPU' ) ), unpacked = d.cue( 'a JPEG has to be' ), blocks = d.cue( 'GPU formats work' ), fixed = d.cue( 'Fixed size means' );

	tl.set( '#image, #any, #jpeg, #jump, #memory', { opacity: 0 }, 0 );
	tl.set( '.tile', { opacity: 0.25 }, 0 );

	// one texel is wanted, and a JPEG is unpacked whole for it
	tl.to( '#orig, #idx, #dec, #ends, #mids, #sum, #bits', { opacity: 0, duration: 0.3 }, gpu - 0.3 );
	tl.to( '#image, #any', { opacity: 1, duration: 0.3 }, gpu );
	tl.to( '#any', { opacity: 0, duration: 0.3 }, unpacked - 0.3 );
	tl.to( '#jpeg', { opacity: 1, duration: 0.3 }, unpacked );
	tl.to( '.tile', { opacity: 1, duration: 0.2, stagger: 0.025 }, unpacked + 0.2 );

	// a block: two endpoints, the blends between them, an index per pixel
	tl.to( '#jpeg', { opacity: 0, duration: 0.3 }, blocks - 0.3 );
	tl.to( '#image', { opacity: 0, duration: 0.3 }, d.cue( 'Each four by four' ) - 0.3 );
	tl.set( '.tile', { opacity: 0.25 }, d.cue( 'Each four by four' ) );
	tl.to( '#orig', { opacity: 1, duration: 0.3 }, d.cue( 'Each four by four' ) );
	tl.to( '#bits', { opacity: 1, duration: 0.3 }, d.cue( 'the same fixed number' ) );
	tl.to( '#ends', { opacity: 1, duration: 0.3 }, d.cue( 'two endpoint colours' ) );
	tl.to( '#idx', { opacity: 1, duration: 0.3 }, d.cue( 'a tiny index' ) );
	tl.to( '#mids, #dec, #sum', { opacity: 1, duration: 0.3 }, d.cue( 'choosing a blend' ) );

	// a fixed size: the block is found by its number
	tl.to( '#orig, #idx, #dec, #ends, #mids, #sum, #bits', { opacity: 0, duration: 0.3 }, fixed - 0.3 );
	tl.to( '#image', { opacity: 1, duration: 0.3 }, fixed );
	tl.to( '#jump', { opacity: 1, duration: 0.3 }, d.cue( 'jump straight' ) );
	tl.to( '#memory', { opacity: 1, duration: 0.3 }, d.cue( 'The texture stays' ) );

	// back to the first picture
	tl.to( '#image, #jump, #memory', { opacity: 0, duration: 0.3 }, d.end - 0.2 );
	tl.to( '#orig, #idx, #dec, #ends, #mids, #sum, #bits', { opacity: 1, duration: 0.4 }, d.end + 0.1 );

}
