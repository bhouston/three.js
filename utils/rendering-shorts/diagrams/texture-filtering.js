// Four by four texels magnified into twelve by twelve pixels, by the nearest texel and by the bilinear blend of four, with
// the texel or the four texels that one pixel reads. Then a checkered plane receding from the camera, each pixel reading
// the mip level of its footprint: with one level per pixel the checks stop at a line, with a blend of two levels they
// fade. Every pixel is computed: the level of detail is the base-two logarithm of the longer side of the footprint.
// A render (scenes/texture-filtering.js) comes first when the narration goes far away: a real checkered ground through the same filters.

import { C, AREA, group, line, rect, text } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( encode( Math.min( 1, Math.max( 0, v ) ) ) * 255 ) ).join( ',' ) })`;
const mix = ( a, b, t ) => a.map( ( v, i ) => v + ( b[ i ] - v ) * t );
const luma = ( c ) => 0.2126 * c[ 0 ] + 0.7152 * c[ 1 ] + 0.0722 * c[ 2 ];

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// the texture that is magnified: a few colours, in light
const T = 4, M = 12, TEXEL = 105, PIXEL = 35, TOP = 668, LEFT = AREA.x, RIGHT = 570;
const INKS = [[ 0.9, 0.25, 0.1 ], [ 0.95, 0.75, 0.15 ], [ 0.05, 0.3, 0.75 ], [ 0.03, 0.05, 0.12 ], [ 0.85, 0.9, 1 ], [ 0.1, 0.55, 0.35 ]];
const PICK = [ 6, 5 ]; // the pixel that is followed

// the plane: a checkerboard and its mip levels
const SIZE = 32, CHECK = 4, DARK = [ 0.03, 0.05, 0.12 ], LIGHT = [ 0.85, 0.9, 1 ];
const COLS = 30, ROWS = 14, CELL = 30, PY = 440; // the pixels of the plane
const NEAR = 3, FOCAL = 30, SCALE = 9.2; // rows from the horizon to the top row, the focal length in pixels, and texels per pixel at one row from the horizon

export default function ( d ) {

	const { tl } = d, random = mulberry32( 7 );

	// magnification
	const texels = Array.from( { length: T }, () => Array.from( { length: T }, () => INKS[ Math.floor( random() * INKS.length ) ] ) );
	const at = ( i, j ) => texels[ Math.min( T - 1, Math.max( 0, j ) ) ][ Math.min( T - 1, Math.max( 0, i ) ) ]; // clamped at the edge
	const where = ( i, j ) => [ ( i + 0.5 ) * T / M, ( j + 0.5 ) * T / M ]; // the middle of a pixel, in texels
	const nearest = ( u, v ) => at( Math.floor( u ), Math.floor( v ) );
	const corner = ( u, v ) => [ Math.floor( u - 0.5 ), Math.floor( v - 0.5 ), u - 0.5 - Math.floor( u - 0.5 ), v - 0.5 - Math.floor( v - 0.5 ) ];
	const bilinear = ( u, v ) => {

		const [ i, j, fu, fv ] = corner( u, v );
		return mix( mix( at( i, j ), at( i + 1, j ), fu ), mix( at( i, j + 1 ), at( i + 1, j + 1 ), fu ), fv );

	};

	const out = ( filter ) => Array.from( { length: M }, ( _, j ) => Array.from( { length: M }, ( _, i ) => filter( ...where( i, j ) ) ) );
	const blocky = out( nearest ), smooth = out( bilinear );

	// the largest step between two pixels side by side
	const step = ( image ) => Math.max( ...image.flatMap( ( row ) => row.slice( 1 ).map( ( c, i ) => Math.abs( luma( c ) - luma( row[ i ] ) ) ) ) );

	if ( new Set( blocky.flat().map( css ) ).size > T * T || step( smooth ) > step( blocky ) * 0.6 ) throw new Error( 'texture-filtering: bilinear is not smoother than nearest.' );

	const grid = ( image, left, size ) => image.map( ( row, j ) => row.map( ( c, i ) => rect( left + i * size, TOP + j * size, size + 0.5, size + 0.5, { fill: css( c ) } ) ) );
	const board = ( left, name, fill = C.ink ) => [ rect( left - 5, TOP - 5, 430, 430, { fill: C.edge, stroke: C.ink, sw: 4, rx: 4 } ), text( left + 210, TOP - 30, name, { size: 44, weight: 700, anchor: 'middle', fill } ) ];

	const [ u, v ] = where( ...PICK ), [ ci, cj, fu, fv ] = corner( u, v ), px = LEFT + u * TEXEL, py = TOP + v * TEXEL;
	const four = [[ 0, 0, ( 1 - fu ) * ( 1 - fv ) ], [ 1, 0, fu * ( 1 - fv ) ], [ 0, 1, ( 1 - fu ) * fv ], [ 1, 1, fu * fv ]];
	const ring = ( left ) => rect( left + PICK[ 0 ] * PIXEL - 6, TOP + PICK[ 1 ] * PIXEL - 6, PIXEL + 12, PIXEL + 12, { stroke: C.ink, sw: 6 } );

	if ( ci < 0 || cj < 0 || ci + 1 >= T || cj + 1 >= T || Math.abs( four.reduce( ( sum, w ) => sum + w[ 2 ], 0 ) - 1 ) > 1e-9 ) throw new Error( 'texture-filtering: the pixel is not between four texels.' );

	const dot = ( x, y, fill ) => `<circle cx="${ x.toFixed( 1 ) }" cy="${ y.toFixed( 1 ) }" r="13" fill="${ fill }" stroke="${ C.ground }" stroke-width="5" />`;

	d.add(
		group( 'hero', [ board( LEFT, 'NEAREST' ), grid( blocky, LEFT, PIXEL ) ] ),
		group( 'tex', [
			board( LEFT, 'TEXTURE' ), grid( texels, LEFT, TEXEL ),
			texels.map( ( row, j ) => row.map( ( _, i ) => `<circle cx="${ LEFT + ( i + 0.5 ) * TEXEL }" cy="${ TOP + ( j + 0.5 ) * TEXEL }" r="8" fill="${ C.ground }" stroke="${ C.ink }" stroke-width="4" />` ) ),
		] ),
		rect( LEFT + Math.floor( u ) * TEXEL, TOP + Math.floor( v ) * TEXEL, TEXEL, TEXEL, { id: 'one', stroke: C.sun, sw: 10 } ),
		group( 'four', [
			rect( LEFT + ci * TEXEL, TOP + cj * TEXEL, 2 * TEXEL, 2 * TEXEL, { stroke: C.sun, sw: 10 } ),
			four.map( ( [ i, j, w ] ) => line( px, py, LEFT + ( ci + i + 0.5 ) * TEXEL, TOP + ( cj + j + 0.5 ) * TEXEL, { stroke: C.sun, sw: 4 + 26 * w } ) ), // a nearer texel weighs more
		] ),
		group( 'point', [ dot( px, py, C.ink ) ] ),
		group( 'near', [ board( RIGHT, 'NEAREST' ), grid( blocky, RIGHT, PIXEL ), ring( RIGHT ) ] ),
		group( 'bi', [ board( RIGHT, 'BILINEAR' ), grid( smooth, RIGHT, PIXEL ) ] ),
		group( 'biring', [ ring( RIGHT ) ] ),
		text( RIGHT + 210, 1168, 'blocky', { id: 'blocky', size: 52, weight: 700, anchor: 'middle', fill: C.warn } ),
		text( RIGHT + 210, 1168, 'smooth', { id: 'smooth', size: 52, weight: 700, anchor: 'middle', fill: C.good } ),
		text( LEFT + 210, 1168, '1 texel', { id: 'n1', size: 52, weight: 700, anchor: 'middle', fill: C.sun } ),
		text( LEFT + 210, 1168, '4 texels', { id: 'n4', size: 52, weight: 700, anchor: 'middle', fill: C.sun } ),
	);

	// the mip levels of the checkerboard: each texel the average of four
	const levels = [ Array.from( { length: SIZE }, ( _, j ) => Array.from( { length: SIZE }, ( _, i ) => ( Math.floor( i / CHECK ) + Math.floor( j / CHECK ) ) % 2 ) ) ];

	while ( levels.at( - 1 ).length > 1 ) {

		const last = levels.at( - 1 ), n = last.length / 2;
		levels.push( Array.from( { length: n }, ( _, j ) => Array.from( { length: n }, ( _, i ) => ( last[ 2 * j ][ 2 * i ] + last[ 2 * j ][ 2 * i + 1 ] + last[ 2 * j + 1 ][ 2 * i ] + last[ 2 * j + 1 ][ 2 * i + 1 ] ) / 4 ) ) );

	}

	// a bilinear read of one level, at ( s, t ) in texels of the base level; the texture repeats
	const read = ( k, s, t ) => {

		const level = levels[ k ], n = level.length, x = s / 2 ** k - 0.5, y = t / 2 ** k - 0.5, i = Math.floor( x ), j = Math.floor( y ), fx = x - i, fy = y - j;
		const get = ( a, b ) => level[ ( ( b % n ) + n ) % n ][ ( ( a % n ) + n ) % n ];

		return ( get( i, j ) * ( 1 - fx ) + get( i + 1, j ) * fx ) * ( 1 - fy ) + ( get( i, j + 1 ) * ( 1 - fx ) + get( i + 1, j + 1 ) * fx ) * fy;

	};

	// a pixel of the plane: where it lands on the texture, and the level of detail of its footprint
	const land = ( col, row ) => {

		const sx = col + 0.5 - COLS / 2, sy = row + 0.5 + NEAR;
		const s = SCALE * sx / sy, t = SCALE * FOCAL / sy;
		const along = Math.hypot( SCALE / sy, 0 ), down = Math.hypot( SCALE * sx / sy ** 2, SCALE * FOCAL / sy ** 2 ); // a step of one pixel across and down, in texels

		return { s, t, lod: Math.min( levels.length - 1, Math.max( 0, Math.log2( Math.max( along, down ) ) ) ) };

	};

	const single = ( { s, t, lod } ) => read( Math.round( lod ), s, t );
	const trilinear = ( { s, t, lod } ) => {

		const k = Math.min( levels.length - 2, Math.floor( lod ) );
		return read( k, s, t ) + ( read( k + 1, s, t ) - read( k, s, t ) ) * ( lod - k );

	};

	const plane = ( filter ) => Array.from( { length: ROWS }, ( _, row ) => Array.from( { length: COLS }, ( _, col ) => filter( land( col, row ) ) ) );
	const stepped = plane( single ), blended = plane( trilinear );

	// the row where the level that is read changes to the first one without checks
	const flat = levels.findIndex( ( level ) => level.flat().every( ( value ) => value === 0.5 ) ), mid = Math.floor( COLS / 2 );
	const cut = Array.from( { length: ROWS }, ( _, row ) => Math.round( land( mid, row ).lod ) ).findLastIndex( ( k ) => k >= flat ); // rows 0 to cut read it
	const contrast = ( row ) => Math.max( ...row ) - Math.min( ...row );

	if ( flat !== Math.log2( CHECK ) + 1 || cut < 2 || cut > ROWS - 4 ) throw new Error( 'texture-filtering: the level switches outside the plane.' );
	if ( contrast( stepped[ cut ] ) > 1e-9 || contrast( stepped[ cut + 1 ] ) < 0.3 || contrast( blended[ cut ] ) < 0.05 || contrast( blended[ cut ] ) > contrast( blended[ cut + 1 ] ) ) throw new Error( 'texture-filtering: the line of the switch is not there, or trilinear does not remove it.' );

	const shade = ( value ) => css( mix( DARK, LIGHT, value ) );
	const pixels = ( image, id ) => group( id, image.map( ( row, j ) => row.map( ( value, i ) => rect( AREA.x + i * CELL, PY + j * CELL, CELL + 0.5, CELL + 0.5, { fill: shade( value ) } ) ) ) );
	const lineY = PY + ( cut + 1 ) * CELL;

	// the two levels around the switch, drawn over the same piece of the texture: eight by eight and four by four texels
	const MY = 930, MIP = 264, A = flat - 1;
	const piece = ( k, left ) => {

		const n = 2 * CHECK * 2 / 2 ** ( k - A + 1 ), size = MIP / n; // texels of the level across the piece
		return [
			rect( left - 5, MY - 5, MIP + 10, MIP + 10, { fill: C.edge, stroke: C.ink, sw: 4, rx: 4 } ),
			Array.from( { length: n * n }, ( _, q ) => rect( left + q % n * size + 2, MY + Math.floor( q / n ) * size + 2, size - 4, size - 4, { fill: shade( levels[ k ][ Math.floor( q / n ) ][ q % n ] ) } ) ),
		];

	};

	const reads = ( k, left, id ) => rect( left + MIP / 2 - 2 ** ( k - A ) * MIP / 8, MY + MIP / 2 - 2 ** ( k - A ) * MIP / 8, 2 ** ( k - A ) * MIP / 4, 2 ** ( k - A ) * MIP / 4, { id, stroke: C.sun, sw: 10 } );
	const MX = [ AREA.x + 5, AREA.x + 325 ];

	d.add( group( 'far', [
		rect( AREA.x - 5, PY - 5, COLS * CELL + 10, ROWS * CELL + 10, { fill: C.edge, stroke: C.ink, sw: 4, rx: 4 } ),
		pixels( blended, 'tri' ), pixels( stepped, 'step' ),
		group( 'switch', [
			line( AREA.x, lineY, AREA.right, lineY, { stroke: C.warn, sw: 8, dash: '22 16' } ),
			rect( AREA.right - 300, lineY - 84, 300, 68, { fill: C.ground, rx: 10 } ),
			text( AREA.right - 150, lineY - 36, 'mip switch', { size: 42, weight: 700, anchor: 'middle', fill: C.warn } ),
		] ),
		group( 'mips', [
			piece( A, MX[ 0 ] ), piece( flat, MX[ 1 ] ),
			text( MX[ 0 ] + MIP / 2, MY - 22, `MIP ${ A }`, { size: 40, weight: 700, anchor: 'middle' } ),
			text( MX[ 1 ] + MIP / 2, MY - 22, `MIP ${ flat }`, { size: 40, weight: 700, anchor: 'middle' } ),
		] ),
		reads( A, MX[ 0 ], 'reads0' ), reads( flat, MX[ 1 ], 'reads1' ),
		group( 'eight', [
			text( 825, MY + 120, '4 + 4', { size: 64, weight: 700, anchor: 'middle', fill: C.sun } ),
			text( 825, MY + 200, 'texels', { size: 52, weight: 700, anchor: 'middle', fill: C.sun } ),
		] ),
	] ) );

	const lands = Math.max( 1.9, d.cue( 'exactly on a texel' ) ), near = d.cue( 'Nearest filtering' ), bi = d.cue( 'Bilinear filtering' ), far = d.cue( 'But far away' ), tri = d.cue( 'Trilinear filtering' );

	tl.set( '#tex, #one, #four, #point, #near, #biring, #blocky, #smooth, #n1, #n4, #far, #switch, #mips, #reads0, #reads1, #eight, #tri', { opacity: 0 }, 0 );

	// a pixel lands between the texels
	tl.to( '#hero, #bi', { opacity: 0, duration: 0.3 }, lands - 0.3 );
	tl.to( '#tex, #point', { opacity: 1, duration: 0.3 }, lands );

	// nearest: one texel
	tl.to( '#one, #near, #n1', { opacity: 1, duration: 0.3 }, near );
	tl.to( '#blocky', { opacity: 1, duration: 0.3 }, d.cue( 'blocky' ) );

	// bilinear: four, weighted
	tl.to( '#one, #near, #blocky, #n1', { opacity: 0, duration: 0.3 }, bi - 0.3 );
	tl.to( '#four, #n4', { opacity: 1, duration: 0.3 }, d.cue( 'blends the four' ) );
	tl.to( '#bi, #biring', { opacity: 1, duration: 0.3 }, bi );
	tl.to( '#smooth', { opacity: 1, duration: 0.3 }, d.cue( 'smooth.' ) );

	// far away: one mip level per pixel, and the line where it changes
	tl.to( '#tex, #four, #point, #bi, #biring, #smooth, #n4', { opacity: 0, duration: 0.3 }, far - 0.3 );
	tl.to( '#far', { opacity: 1, duration: 0.3 }, far );
	tl.to( '#mips, #reads1', { opacity: 1, duration: 0.3 }, d.cue( 'switches to a smaller' ) );
	tl.to( '#switch', { opacity: 1, duration: 0.3 }, d.cue( 'you can see the line' ) );

	// trilinear: two levels, blended
	tl.to( '#switch', { opacity: 0, duration: 0.3 }, tri );
	tl.set( '#tri', { opacity: 1 }, tri - 0.1 );
	tl.to( '#step', { opacity: 0, duration: 0.6 }, d.cue( 'removes the line' ) );
	tl.to( '#reads0', { opacity: 1, duration: 0.3 }, d.cue( 'the two nearest mip' ) );
	tl.to( '#eight', { opacity: 1, duration: 0.3 }, d.cue( 'Eight texels' ) );

	// the render, on a plate over the diagram: the scene is bilinear from 1 s and reads a mip level from 4.2 s, at "switches to a smaller mipmap"
	const STAGE = [ 90, 430, 900, 560 ], LENGTH = d.cue( 'and you can see' ) - far;
	const label = ( id, name, fill ) => text( AREA.x + 10, 500, name, { id, size: 48, weight: 700, fill } );

	d.add(
		rect( AREA.x - 10, AREA.y - 4, AREA.w + 20, AREA.h + 12, { id: 'stage', fill: C.ground } ),
		label( 'render-nearest', 'nearest', C.ink ), label( 'render-bilinear', 'bilinear: it shimmers', C.warn ), label( 'render-mips', 'with mipmaps', C.good ),
		text( AREA.cx, 1070, 'a real texture, far away', { id: 'render-name', size: 44, weight: 700, anchor: 'middle', fill: C.dim } ),
	);

	d.video( 'texture-filtering', { at: far, duration: LENGTH, rect: STAGE } );

	tl.set( '#stage, #render-nearest, #render-bilinear, #render-mips, #render-name', { opacity: 0 }, 0 );
	tl.to( '#stage, #render-nearest, #render-name', { opacity: 1, duration: 0.25 }, far );
	tl.to( '#render-nearest', { opacity: 0, duration: 0.2 }, far + 0.9 );
	tl.to( '#render-bilinear', { opacity: 1, duration: 0.2 }, far + 1.1 );
	tl.to( '#render-bilinear', { opacity: 0, duration: 0.2 }, far + 4.1 );
	tl.to( '#render-mips', { opacity: 1, duration: 0.2 }, far + 4.3 );
	tl.to( '#stage, #render-mips, #render-name', { opacity: 0, duration: 0.25 }, far + LENGTH - 0.25 );

	// back to the first picture
	tl.to( '#far', { opacity: 0, duration: 0.3 }, d.end - 0.2 );
	tl.to( '#hero, #bi', { opacity: 1, duration: 0.4 }, d.end + 0.1 );

}
