// Baseline JPEG, computed on a small generated photograph: RGB to brightness and two colour channels, the colour at
// half the resolution, an 8 by 8 DCT of each block, and the quantisation that zeroes the fine frequencies (the tables
// of Annex K of the standard). The same codec is then run on a generated normal map, and the original and the decoded
// normals are lit with Lambert: the blocks show as dents. Below, the spec card of the image-format shorts.

import { C, AREA, group, line, rect, text } from '../shared/draw.js';

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// Annex K: the quantisation tables of brightness and of colour
const LUMA = [ 16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99 ];
const CHROMA = [ 17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99, ...new Array( 32 ).fill( 99 ) ];
const BASIS = Array.from( { length: 8 }, ( _, u ) => Array.from( { length: 8 }, ( _, x ) => Math.cos( ( 2 * x + 1 ) * u * Math.PI / 16 ) * ( u === 0 ? Math.SQRT1_2 : 1 ) / 2 ) );

// One plane through the DCT, the quantisation and back. Its edges are repeated to fill whole blocks.
function codePlane( plane, w, h, table ) {

	const out = new Array( w * h ), blocks = [];
	const at = ( x, y ) => plane[ Math.min( y, h - 1 ) * w + Math.min( x, w - 1 ) ] - 128;

	for ( let by = 0; by < h; by += 8 ) for ( let bx = 0; bx < w; bx += 8 ) {

		const coef = [], kept = [];

		for ( let v = 0; v < 8; v ++ ) for ( let u = 0; u < 8; u ++ ) {

			let sum = 0;
			for ( let y = 0; y < 8; y ++ ) for ( let x = 0; x < 8; x ++ ) sum += BASIS[ v ][ y ] * BASIS[ u ][ x ] * at( bx + x, by + y );
			coef.push( sum );
			kept.push( Math.round( sum / table[ v * 8 + u ] ) );

		}

		blocks.push( { coef, kept } );

		for ( let y = 0; y < 8 && by + y < h; y ++ ) for ( let x = 0; x < 8 && bx + x < w; x ++ ) {

			let sum = 0;
			for ( let v = 0; v < 8; v ++ ) for ( let u = 0; u < 8; u ++ ) sum += BASIS[ v ][ y ] * BASIS[ u ][ x ] * kept[ v * 8 + u ] * table[ v * 8 + u ];
			out[ ( by + y ) * w + bx + x ] = sum + 128;

		}

	}

	return { out, blocks };

}

function jpeg( image, w, h ) {

	const Y = image.map( ( [ r, g, b ] ) => 0.299 * r + 0.587 * g + 0.114 * b );
	const Cb = image.map( ( [ r, g, b ] ) => 128 - 0.168736 * r - 0.331264 * g + 0.5 * b ), Cr = image.map( ( [ r, g, b ] ) => 128 + 0.5 * r - 0.418688 * g - 0.081312 * b );
	const hw = w / 2, hh = h / 2;
	const half = ( plane ) => Array.from( { length: hw * hh }, ( _, i ) => {

		const x = i % hw * 2, y = Math.floor( i / hw ) * 2;
		return ( plane[ y * w + x ] + plane[ y * w + x + 1 ] + plane[ ( y + 1 ) * w + x ] + plane[ ( y + 1 ) * w + x + 1 ] ) / 4;

	} );

	const cb = half( Cb ), cr = half( Cr );
	const luma = codePlane( Y, w, h, LUMA ), blue = codePlane( cb, hw, hh, CHROMA ), red = codePlane( cr, hw, hh, CHROMA );

	// the colour is brought back to full size by blending the four nearest samples, as decoders do
	const full = ( plane, x, y ) => {

		const fx = ( x - 0.5 ) / 2, fy = ( y - 0.5 ) / 2, x0 = Math.floor( fx ), y0 = Math.floor( fy ), tx = fx - x0, ty = fy - y0;
		const at = ( i, j ) => plane[ Math.min( hh - 1, Math.max( 0, j ) ) * hw + Math.min( hw - 1, Math.max( 0, i ) ) ];

		return ( at( x0, y0 ) * ( 1 - tx ) + at( x0 + 1, y0 ) * tx ) * ( 1 - ty ) + ( at( x0, y0 + 1 ) * ( 1 - tx ) + at( x0 + 1, y0 + 1 ) * tx ) * ty;

	};

	const decoded = image.map( ( _, i ) => {

		const x = i % w, y = Math.floor( i / w ), l = luma.out[ i ], b = full( blue.out, x, y ) - 128, r = full( red.out, x, y ) - 128;
		return [ l + 1.402 * r, l - 0.344136 * b - 0.714136 * r, l + 1.772 * b ].map( ( v ) => Math.min( 255, Math.max( 0, Math.round( v ) ) ) );

	} );

	return { Y, Cb, Cr, cb, cr, decoded, blocks: luma.blocks };

}

const css = ( c ) => `rgb(${ c.map( Math.round ).join( ',' ) })`;
const mix = ( a, b, t ) => a.map( ( v, i ) => v + ( b[ i ] - v ) * t );
const chroma = ( cb, cr ) => css( [ 128 + 1.402 * ( cr - 128 ), 128 - 0.344136 * ( cb - 128 ) - 0.714136 * ( cr - 128 ), 128 + 1.772 * ( cb - 128 ) ].map( ( v ) => Math.min( 255, Math.max( 0, v ) ) ) );

// an image as a group of squares
const pixels = ( id, fills, w, x, y, cell ) => group( id, fills.map( ( fill, i ) => rect( x + i % w * cell, y + Math.floor( i / w ) * cell, cell + 0.6, cell + 0.6, { fill } ) ) );

// The spec card of the image-format shorts: four chips, each a label and its value.
function card( chips ) {

	const W = 213, Y = 1080, H = 120;

	return chips.map( ( [ key, label, value, ok ], i ) => {

		const x = AREA.x + i * ( W + 16 );

		return [
			rect( x, Y, W, H, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
			text( x + W / 2, Y + 46, label, { size: 34, weight: 700, anchor: 'middle', fill: C.dim } ),
			text( x + W / 2, Y + 98, value, { id: 'v-' + key, size: 38, weight: 700, anchor: 'middle', fill: ok ? C.good : C.warn } ),
		];

	} );

}

const N = 16, CELL = 27, SIDE = N * CELL, LX = AREA.x, RX = AREA.right - SIDE, TOP = 600; // the photograph, twice
const SW = 32, SH = 8, SCELL = 28, SX = AREA.cx - SW * SCELL / 2, SY = [ 590, 822 ]; // the strips of the normal map
const BLOCK = [ 1, 0 ]; // the block whose frequencies are shown

export default function ( d ) {

	const { tl } = d, random = mulberry32( 7 );

	// a photograph: a sun low in a sky, over dark hills, with a grain
	const photo = Array.from( { length: N * N }, ( _, i ) => {

		const x = i % N, y = Math.floor( i / N ), grain = ( random() - 0.5 ) * 4;
		let c = mix( [ 70, 100, 180 ], [ 240, 180, 130 ], Math.min( 1, y / 12 ) ** 1.3 );
		const rim = Math.min( 1, Math.max( 0, ( 5.5 - Math.hypot( x + 0.5 - 10, y + 0.5 - 8.5 ) ) / 4.5 ) );

		c = mix( c, [ 255, 232, 180 ], rim * rim * ( 3 - 2 * rim ) );
		const hill = Math.min( 1, Math.max( 0, ( y + 0.5 - 10.5 - 1.6 * Math.sin( x * 0.55 ) ) / 4 ) ); // a soft edge, as a lens gives

		c = mix( c, [ c[ 0 ] * 0.45 + 28, c[ 1 ] * 0.45 + 32, c[ 2 ] * 0.45 + 38 ], hill * hill * ( 3 - 2 * hill ) ); // hills in the haze

		return c.map( ( v ) => Math.min( 255, Math.max( 0, Math.round( v + grain ) ) ) );

	} );

	const coded = jpeg( photo, N, N ), rms = ( a, b ) => Math.sqrt( a.reduce( ( sum, p, i ) => sum + p.reduce( ( s, v, k ) => s + ( v - b[ i ][ k ] ) ** 2, 0 ), 0 ) / ( 3 * a.length ) ) / 255;
	const block = coded.blocks[ BLOCK[ 1 ] * 2 + BLOCK[ 0 ] ], kept = block.kept.filter( ( v ) => v !== 0 ).length;
	const pitch = ( zero ) => { // the mean frequency of the coefficients that are zeroed, or kept

		const all = block.kept.map( ( v, i ) => [ v, i % 8 + Math.floor( i / 8 ) ] ).filter( ( [ v ] ) => ( v === 0 ) === zero );
		return all.reduce( ( sum, [ , f ] ) => sum + f, 0 ) / all.length;

	};

	if ( kept > 24 || pitch( true ) < pitch( false ) + 2 ) throw new Error( 'jpeg: the quantisation does not throw away the fine detail of the block.' );
	if ( rms( photo, coded.decoded ) > 0.04 ) throw new Error( 'jpeg: the photograph does not survive.' );

	// a normal map of smooth bumps, as stored in eight bits, and the same after the codec
	const height = ( x, y ) => 1.5 * Math.sin( x * 2 * Math.PI / 32 + 0.6 ) * Math.cos( y * 2 * Math.PI / 24 );
	const normals = Array.from( { length: SW * SH }, ( _, i ) => {

		const x = i % SW, y = Math.floor( i / SW ), n = [ ( height( x - 0.5, y ) - height( x + 0.5, y ) ) * 0.6, ( height( x, y - 0.5 ) - height( x, y + 0.5 ) ) * 0.6, 1 ], length = Math.hypot( ...n );
		return n.map( ( v ) => Math.round( ( v / length * 0.5 + 0.5 ) * 255 ) );

	} );

	const LIGHT = [ - 0.85, - 0.3, 0.42 ].map( ( v, _, l ) => v / Math.hypot( ...l ) ); // low, from the left
	const lambert = ( map ) => map.map( ( c ) => {

		const n = c.map( ( v ) => v / 255 * 2 - 1 ), length = Math.hypot( ...n );
		return Math.max( 0, ( n[ 0 ] * LIGHT[ 0 ] + n[ 1 ] * LIGHT[ 1 ] + n[ 2 ] * LIGHT[ 2 ] ) / length );

	} );

	const dented = jpeg( normals, SW, SH ).decoded, lit = lambert( normals ), litCoded = lambert( dented );

	// the dents: what the codec does to the lighting jumps at the edges of the blocks, more than inside them
	const step = ( edge ) => {

		let sum = 0, count = 0;

		for ( let y = 0; y < SH; y ++ ) for ( let x = 1; x < SW; x ++ ) if ( ( x % 8 === 0 ) === edge ) {

			sum += Math.abs( litCoded[ y * SW + x ] - lit[ y * SW + x ] - litCoded[ y * SW + x - 1 ] + lit[ y * SW + x - 1 ] );
			count ++;

		}

		return sum / count;

	};

	const worst = Math.max( ...lit.map( ( v, i ) => Math.abs( v - litCoded[ i ] ) ) );

	if ( worst < 0.06 || step( true ) < 2 * step( false ) ) throw new Error( 'jpeg: the blocks do not dent the lighting of the normal map.' );

	const grey = ( v ) => css( [ v, v, v ] ), shade = ( v ) => grey( 255 * v ** ( 1 / 2.2 ) );
	const label = ( id, x, content, opts = {} ) => text( x, 572, content, { id, size: 40, weight: 700, anchor: 'middle', ...opts } );
	const strip = ( fills, k, name ) => [
		pixels( null, fills, SW, SX, SY[ k ], SCELL ),
		rect( SX, SY[ k ], SW * SCELL, SH * SCELL, { stroke: C.ink, sw: 4 } ),
		rect( SX + 10, SY[ k ] + SH * SCELL - 66, name.length * 21 + 36, 56, { fill: C.ground, rx: 8 } ),
		text( SX + 28, SY[ k ] + SH * SCELL - 26, name, { size: 36, weight: 700 } ),
	];

	// the frequencies of one block: how much of each, and which are left after the quantisation
	const FCELL = SIDE / 8, most = Math.max( ...block.coef.slice( 1 ).map( Math.abs ) );
	const freq = block.coef.map( ( v, i ) => rect( RX + i % 8 * FCELL + 3, TOP + Math.floor( i / 8 ) * FCELL + 3, FCELL - 6, FCELL - 6, { fill: C.sun, 'fill-opacity': Math.min( 1, 0.25 + 0.75 * Math.log2( 1 + Math.abs( v ) ) / Math.log2( 1 + most ) ), cls: block.kept[ i ] === 0 ? 'zero' : 'kept' } ) );
	const frame = ( x, y, w, h ) => rect( x, y, w, h, { stroke: C.ink, sw: 4 } );

	d.add(
		pixels( 'orig', photo.map( css ), N, LX, TOP, CELL ),
		pixels( 'lum', coded.Y.map( grey ), N, LX, TOP, CELL ),
		pixels( 'jpg', coded.decoded.map( css ), N, RX, TOP, CELL ),
		group( 'frames', [ frame( LX, TOP, SIDE, SIDE ), frame( RX, TOP, SIDE, SIDE ) ] ),
		group( 'full', [
			pixels( null, coded.Cb.map( ( v ) => chroma( v, 128 ) ), N, RX, TOP, CELL / 2 ),
			pixels( null, coded.Cr.map( ( v ) => chroma( 128, v ) ), N, RX, TOP + SIDE / 2, CELL / 2 ),
		] ),
		group( 'half', [
			pixels( null, coded.cb.map( ( v ) => chroma( v, 128 ) ), N / 2, RX, TOP, CELL ),
			pixels( null, coded.cr.map( ( v ) => chroma( 128, v ) ), N / 2, RX, TOP + SIDE / 2, CELL ),
		] ),
		group( 'two', [
			frame( RX, TOP, SIDE / 2, SIDE / 2 ), frame( RX, TOP + SIDE / 2, SIDE / 2, SIDE / 2 ),
			text( RX + SIDE / 2 + 22, TOP + 124, 'colour', { size: 40, weight: 700 } ),
			text( RX + SIDE / 2 + 22, TOP + SIDE / 2 + 124, 'colour', { size: 40, weight: 700 } ),
		] ),
		group( 'cut', [
			line( LX + SIDE / 2, TOP, LX + SIDE / 2, TOP + SIDE, { stroke: C.ground, sw: 6 } ),
			line( LX, TOP + SIDE / 2, LX + SIDE, TOP + SIDE / 2, { stroke: C.ground, sw: 6 } ),
			rect( LX + BLOCK[ 0 ] * SIDE / 2, TOP + BLOCK[ 1 ] * SIDE / 2, SIDE / 2, SIDE / 2, { stroke: C.sun, sw: 9 } ),
		] ),
		group( 'freq', [ rect( RX, TOP, SIDE, SIDE, { fill: C.panel, stroke: C.sun, sw: 6 } ), freq ] ),
		label( 'l-orig', LX + SIDE / 2, 'original' ), label( 'l-jpg', RX + SIDE / 2, 'JPEG' ),
		label( 'l-lum', LX + SIDE / 2, 'brightness' ), label( 'l-half', RX + SIDE / 2, 'half the resolution' ),
		label( 'l-cut', LX + SIDE / 2, '8 × 8 blocks' ), label( 'l-all', RX + SIDE / 2, '64 frequencies' ),
		label( 'l-kept', RX + SIDE / 2, `${ kept } of 64 kept`, { fill: C.sun } ),
		group( 'map', [ strip( normals.map( css ), 0, 'original' ), strip( dented.map( css ), 1, 'JPEG' ) ] ),
		group( 'lit', [ strip( lit.map( shade ), 0, 'original' ), strip( litCoded.map( shade ), 1, 'JPEG' ) ] ),
		text( AREA.cx, 562, 'normal map', { id: 'l-map', size: 40, weight: 700, anchor: 'middle' } ),
		text( AREA.cx, 562, 'its lighting', { id: 'l-lit', size: 40, weight: 700, anchor: 'middle', fill: C.warn } ),
		card( [[ 'alpha', 'ALPHA', 'no', false ], [ 'bits', 'BITS', '8', false ], [ 'hdr', 'HDR', 'no', false ], [ 'use', 'USED FOR', 'colour', true ]] ),
	);

	const split = d.cue( 'It splits colour' ), low = d.cue( 'keeps the colour' ), cut = d.cue( 'cuts the image' ), toss = d.cue( 'throws away' ), base = d.cue( 'For base colour' ), data = d.cue( 'For data' ), dents = d.cue( 'those blocks turn' );
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );
	const chip = ( key, at ) => {

		fade( '#v-' + key, 1, at );
		tl.pulse( '#v-' + key, at, { amount: 1.3 } );

	};

	tl.set( '#lum, #full, #half, #two, #cut, #freq, #l-lum, #l-half, #l-cut, #l-all, #l-kept, #map, #lit, #l-map, #l-lit', { opacity: 0 }, 0 );
	fade( '#v-alpha, #v-bits, #v-hdr, #v-use', 0, 1.8 );

	// brightness and two colour channels, the colour at half the resolution
	fade( '#jpg, #orig, #l-orig, #l-jpg', 0, split - 0.3 );
	fade( '#lum, #l-lum', 1, split );
	fade( '#full, #two', 1, d.cue( 'two colour channels' ) );
	fade( '#full', 0, low );
	fade( '#half, #l-half', 1, low );

	// blocks, and the frequencies of one of them
	fade( '#lum, #l-lum, #half, #two, #l-half', 0, cut - 0.3 );
	fade( '#orig, #cut, #l-cut', 1, cut );
	fade( '#freq, #l-all', 1, toss - 0.4 );
	fade( '#l-all', 0, toss + 0.3 );
	tl.to( '.zero', { opacity: 0.06, duration: 0.2, stagger: 0.012 }, toss + 0.3 );
	fade( '#l-kept', 1, toss + 0.9 );
	tl.pulse( '#l-kept', d.cue( 'The files are tiny' ), { amount: 1.15 } );

	// a photograph survives it
	fade( '#freq, #cut, #l-cut, #l-kept', 0, base - 0.3 );
	fade( '#jpg, #l-orig, #l-jpg', 1, base );
	chip( 'use', base + 0.6 );

	// a normal map does not
	fade( '#orig, #jpg, #frames, #l-orig, #l-jpg', 0, data - 0.3 );
	fade( '#map, #l-map', 1, data );
	fade( '#l-map', 0, dents - 0.3 );
	fade( '#lit, #l-lit', 1, dents );

	chip( 'alpha', d.cue( 'It has no alpha' ) );
	chip( 'bits', d.cue( 'only eight bits' ) );
	chip( 'hdr', d.cue( 'so no HDR' ) );
	tl.pulse( '#v-use', d.cue( 'Use it for colour' ), { amount: 1.3 } );

	// back to the first picture
	fade( '#map, #lit, #l-lit', 0, d.end - 0.2 );
	fade( '#orig, #jpg, #frames, #l-orig, #l-jpg', 1, d.end + 0.1 );
	tl.set( '.zero', { opacity: 1 }, d.end + 0.1 );

}
