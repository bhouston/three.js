// The Radiance HDR format, computed on a small generated scene in linear light (a sky with a sun, a ground with a deep
// shadow). Every pixel goes through Ward's RGBE: three 8-bit mantissas and one shared exponent, decoded as
// ( byte + 0.5 ) x 2^( E - 136 ); the round trip is checked. The bytes of the sun and of a shadow pixel are shown with
// what they decode to. Then one scanline through the run-length encoding of the format, channel by channel: the flat
// exponents collapse, the noisy mantissas grow by a count byte. The last bars, against Ultra HDR and JPEG XL, are
// illustrative, not measured. Below, the spec card of the image-format shorts.

import { C, AREA, group, line, rect, text } from '../shared/draw.js';

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const N = 10, CELL = 36, SIDE = N * CELL, GX = AREA.x, TOP = 600;
const SUN = [ 6, 2 ], SHADE = [ 2, 8 ]; // the pixels whose bytes are shown
const LINE = 0; // the scanline that is run-length encoded
const MINRUN = 4; // the shortest run the format encodes as a run
const SIZES = [[ 'Radiance HDR', 1 ], [ 'Ultra HDR', 0.16 ], [ 'JPEG XL', 0.12 ]]; // illustrative

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( encode( Math.min( 1, v ) ) * 255 ) ).join( ',' ) })`;

// RGBE: the largest channel is m x 2^e with m in [ 0.5, 1 ), and every channel is stored against that exponent
function toRGBE( c ) {

	const most = Math.max( ...c );

	if ( most < 1e-32 ) return [ 0, 0, 0, 0 ];

	const e = Math.floor( Math.log2( most ) ) + 1, scale = 256 / 2 ** e;

	return [ ...c.map( ( v ) => Math.min( 255, Math.floor( v * scale ) ) ), e + 128 ];

}

const fromRGBE = ( [ r, g, b, e ] ) => e === 0 ? [ 0, 0, 0 ] : [ r, g, b ].map( ( v ) => ( v + 0.5 ) * 2 ** ( e - 136 ) );

// the run-length encoding of a channel of a scanline: runs of at least MINRUN as ( count, value ), the rest as ( count, values )
function rle( bytes ) {

	const tokens = [];
	let i = 0;

	while ( i < bytes.length ) {

		let start = i, length = 0;

		while ( start < bytes.length ) {

			length = 1;
			while ( start + length < bytes.length && length < 127 && bytes[ start + length ] === bytes[ start ] ) length ++;
			if ( length >= MINRUN ) break;
			start += length;

		}

		while ( i < start ) {

			const count = Math.min( 128, start - i );
			tokens.push( { run: false, values: bytes.slice( i, i + count ) } );
			i += count;

		}

		if ( start < bytes.length ) {

			tokens.push( { run: true, count: length, value: bytes[ start ] } );
			i += length;

		}

	}

	return tokens;

}

const unrle = ( tokens ) => tokens.flatMap( ( token ) => token.run ? Array( token.count ).fill( token.value ) : token.values );
const size = ( tokens ) => tokens.reduce( ( sum, token ) => sum + ( token.run ? 2 : 1 + token.values.length ), 0 );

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

export default function ( d ) {

	const { tl } = d, random = mulberry32( 7 );

	// the scene, in linear light: a sky with the sun and its glow, and a ground with a deep shadow
	const scene = Array.from( { length: N * N }, ( _, i ) => {

		const x = i % N, y = Math.floor( i / N ), grain = 0.72 + 0.56 * random(), ring = Math.max( Math.abs( x - SUN[ 0 ] ), Math.abs( y - SUN[ 1 ] ) );

		if ( ring === 0 ) return [ 1600, 1450, 1100 ];
		if ( y < 6 ) return [ 0.2 + 0.06 * y, 0.4 + 0.05 * y, 0.72 ].map( ( v ) => v * grain * ( ring === 1 ? 1.4 : 1 ) );
		return ( x < 4 && y > 6 ? [ 0.0012, 0.001, 0.0009 ] : [ 0.3, 0.22, 0.14 ] ).map( ( v ) => v * grain );

	} );

	// the file, and what comes back from it
	const file = scene.map( toRGBE ), back = file.map( fromRGBE );
	const error = Math.max( ...back.map( ( c, i ) => Math.abs( Math.max( ...c ) - Math.max( ...scene[ i ] ) ) / Math.max( ...scene[ i ] ) ) );

	if ( error > 0.01 ) throw new Error( `radiance-hdr: the round trip is ${ error.toFixed( 4 ) } away.` );

	const at = ( [ x, y ] ) => y * N + x, sun = Math.max( ...back[ at( SUN ) ] ), shade = Math.max( ...back[ at( SHADE ) ] );

	if ( sun / shade < 1e5 || file.flat().some( ( v ) => v < 0 || v > 255 ) ) throw new Error( 'radiance-hdr: four bytes do not span a huge range.' );

	// the run-length encoding, a channel of a scanline at a time
	const channel = ( y, k ) => file.slice( y * N, y * N + N ).map( ( pixel ) => pixel[ k ] );
	const coded = Array.from( { length: N }, ( _, y ) => [ 0, 1, 2, 3 ].map( ( k ) => rle( channel( y, k ) ) ) );

	if ( coded.some( ( row, y ) => row.some( ( tokens, k ) => unrle( tokens ).join() !== channel( y, k ).join() ) ) ) throw new Error( 'radiance-hdr: the run-length encoding does not decode.' );

	const flat = coded[ LINE ][ 3 ], noisy = coded[ LINE ][ 2 ], share = coded.flat().reduce( ( sum, tokens ) => sum + size( tokens ), 0 ) / ( 4 * N * N ); // without the four bytes that head each scanline

	if ( size( flat ) !== 2 || size( noisy ) !== N + 1 ) throw new Error( 'radiance-hdr: the scanline is not a flat exponent and a noisy mantissa.' );
	if ( share < 0.6 ) throw new Error( `radiance-hdr: run-length encoding leaves only ${ share.toFixed( 2 ) } of the image.` );

	// the scene
	const mark = ( id, [ x, y ], stroke ) => rect( GX + x * CELL, TOP + y * CELL, CELL, CELL, { id, stroke, sw: 6 } );

	d.add(
		group( 'grid', [
			scene.map( ( c, i ) => rect( GX + i % N * CELL, TOP + Math.floor( i / N ) * CELL, CELL + 0.6, CELL + 0.6, { fill: css( c ) } ) ),
			rect( GX, TOP, SIDE, SIDE, { stroke: C.ink, sw: 4 } ),
			mark( null, SUN, C.sun ), mark( 'm-shade', SHADE, C.bounce ),
			text( GX + SIDE / 2, TOP + SIDE + 52, 'linear light', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
		] ),
	);

	// the four bytes of a pixel, and what they decode to
	const BX = 490, LETTERS = [ '#ff7a6b', '#7adc6c', '#6fa8ff' ];
	const bytes = ( id, y, values, stroke ) => group( id, values.map( ( v, k ) => group( `${ id }-${ k }`, [
		rect( BX + k * 130, y, 110, 110, { fill: C.panel, stroke: k === 3 ? stroke : C.edge, sw: 5, rx: 12 } ),
		text( BX + k * 130 + 55, y + 40, 'RGBE'[ k ], { size: 34, weight: 700, anchor: 'middle', fill: LETTERS[ k ] ?? stroke } ),
		text( BX + k * 130 + 55, y + 92, v, { size: 42, weight: 700, mono: true, anchor: 'middle' } ),
	] ) ) );
	const readout = ( id, y, content, fill ) => text( BX + 250, y, content, { id, size: 42, weight: 700, anchor: 'middle', fill } );

	d.add(
		bytes( 'row1', 600, file[ at( SUN ) ], C.sun ), readout( 'out1', 768, `= ${ Math.round( sun ).toLocaleString( 'en-US' ) } × white`, C.sun ),
		bytes( 'row2', 800, file[ at( SHADE ) ], C.bounce ), readout( 'out2', 968, `= 1/${ Math.round( 1 / shade ) } of white`, C.bounce ),
		group( 'floats', [
			scene[ at( SUN ) ].map( ( v, k ) => [
				rect( BX, 600 + k * 120, 500, 100, { fill: C.panel, stroke: C.edge, sw: 5, rx: 12 } ),
				text( BX + 34, 666 + k * 120, 'RGB'[ k ], { size: 42, weight: 700, fill: LETTERS[ k ] } ),
				text( BX + 466, 666 + k * 120, v.toFixed( 1 ), { size: 46, weight: 700, mono: true, anchor: 'end' } ),
			] ),
			text( BX + 250, 1012, 'three floats', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
		] ),
		group( 'ghost', [
			rect( BX, 800, 110, 110, { stroke: C.warn, sw: 5, rx: 12, dash: '14 10' } ),
			text( BX + 55, 872, 'A', { size: 46, weight: 700, anchor: 'middle', fill: C.warn } ),
			line( BX - 8, 918, BX + 118, 792, { stroke: C.warn, sw: 8 } ),
			text( BX + 150, 872, 'no alpha', { size: 46, weight: 700, fill: C.warn } ),
		] ),
	);

	// a scanline, and two of its channels before and after the run-length encoding
	const W = 56, grey = ( v ) => `rgb(${ v },${ v },${ v })`;
	const cell = ( k, y, v ) => rect( AREA.x + k * W + 2, y, W - 4, 52, { fill: grey( v ), stroke: C.faint, sw: 4 } );
	const count = ( k, y, n ) => [ rect( AREA.x + k * W + 2, y, W - 4, 52, { fill: C.ground, stroke: C.sun, sw: 4 } ), text( AREA.x + k * W + W / 2, y + 38, n, { size: 34, weight: 700, anchor: 'middle', fill: C.sun } ) ];
	const stream = ( tokens, y ) => {

		let k = 0;
		return tokens.map( ( token ) => token.run ? [ count( k ++, y, token.count ), cell( k ++, y, token.value ) ] : [ count( k ++, y, token.values.length ), token.values.map( ( v ) => cell( k ++, y, v ) ) ] );

	};

	const coding = ( id, y, name, k, tokens, fill ) => group( id, [
		text( AREA.x, y, name, { size: 38, weight: 700, fill: C.dim } ),
		channel( LINE, k ).map( ( v, i ) => cell( i, y + 18, v ) ), text( AREA.right, y + 56, `${ N } bytes`, { size: 38, weight: 700, anchor: 'end', fill: C.dim } ),
		stream( tokens, y + 84 ), text( AREA.right, y + 122, `${ size( tokens ) } bytes`, { size: 38, weight: 700, anchor: 'end', fill } ),
	] );

	d.add( group( 'rle', [
		text( AREA.x, 486, 'one scanline', { size: 42, weight: 700 } ),
		scene.slice( LINE * N, LINE * N + N ).map( ( c, i ) => rect( AREA.x + i * 60, 508, 60.6, 52, { fill: css( c ) } ) ), rect( AREA.x, 508, 600, 52, { stroke: C.ink, sw: 4 } ),
		coding( 'rle-e', 640, 'exponent', 3, flat, C.good ),
		coding( 'rle-b', 846, 'blue', 2, noisy, C.warn ),
		text( AREA.cx, 1050, `whole image: ${ Math.round( share * 100 ) } % of raw`, { id: 'rle-all', size: 40, weight: 700, anchor: 'middle', fill: C.warn } ),
	] ) );

	// the same light, in three files
	const BW = AREA.w - 40;

	d.add( group( 'sizes', SIZES.map( ( [ name, part ], k ) => group( 'sz' + k, [
		text( AREA.x + 20, 600 + k * 170, name, { size: 46, weight: 700 } ),
		rect( AREA.x + 20, 622 + k * 170, BW * part, 80, { fill: k === 0 ? C.warn : C.good, rx: 8 } ),
	] ) ) ) );

	d.add( card( [[ 'alpha', 'ALPHA', 'no', false ], [ 'bits', 'BITS', '8 + exp', true ], [ 'hdr', 'HDR', 'linear', true ], [ 'use', 'USED FOR', 'env maps', true ]] ) );

	const packs = d.cue( 'it packs each pixel' ), exponent = d.cue( 'That exponent lets' ), range = d.cue( 'span a huge range' ), age = d.cue( 'But it shows' ), alpha = d.cue( 'There is no alpha' );
	const runs = d.cue( 'And the only compression' ), large = d.cue( 'so files are large' ), today = d.cue( 'Today' );
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );
	const chip = ( key, at ) => {

		fade( '#v-' + key, 1, at );
		tl.pulse( '#v-' + key, at, { amount: 1.3 } );

	};

	tl.set( '#floats, #ghost, #rle, #sizes', { opacity: 0 }, 0 );
	fade( '#v-alpha, #v-bits, #v-hdr, #v-use', 0, 1.8 );

	// the sun, as the floats of the simulator
	fade( '#row1, #row2, #out1, #out2, #m-shade', 0, 0.5 );
	fade( '#floats', 1, 0.8 );

	// four bytes
	fade( '#floats', 0, packs - 0.3 );
	tl.set( '#row1-0, #row1-1, #row1-2, #row1-3', { opacity: 0 }, packs - 0.1 );
	fade( '#row1', 1, packs );
	[ 'red, green', 'green, blue', 'blue, and', 'one shared exponent' ].forEach( ( phrase, k ) => fade( `#row1-${ k }`, 1, d.cue( phrase ) ) );
	chip( 'bits', d.cue( 'one shared exponent' ) + 0.6 );

	// the exponent, and the range it gives
	tl.pulse( '#row1-3', exponent, { amount: 1.15 } );
	fade( '#out1', 1, exponent + 0.3 );
	fade( '#row2, #out2, #m-shade', 1, range );
	chip( 'hdr', range + 0.6 );
	chip( 'use', d.cue( 'environment maps' ) );

	// no alpha
	fade( '#row2, #out2, #m-shade', 0, age );
	fade( '#ghost', 1, alpha );
	chip( 'alpha', alpha + 0.4 );

	// run-length encoding: the flat channel, the noisy one, and the whole image
	fade( '#grid, #row1, #out1, #ghost', 0, runs - 0.3 );
	tl.set( '#rle-b, #rle-all', { opacity: 0 }, runs - 0.1 );
	fade( '#rle', 1, runs );
	fade( '#rle-b', 1, d.cue( 'run length encoding' ) );
	fade( '#rle-all', 1, large );

	// smaller files
	fade( '#rle', 0, today - 0.3 );
	tl.set( '#sz1, #sz2', { opacity: 0 }, today - 0.1 );
	fade( '#sizes', 1, today );
	fade( '#sz1', 1, d.cue( 'Ultra HDR' ) );
	fade( '#sz2', 1, d.cue( 'JPEG XL' ) );

	// back to the first picture
	fade( '#sizes', 0, d.end - 0.2 );
	fade( '#grid, #row1, #row2, #out1, #out2, #m-shade', 1, d.end + 0.1 );

}
