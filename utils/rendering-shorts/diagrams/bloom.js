// A small HDR image of a dark wall with two pixels lit: one white (1) and one a lamp, two hundred times brighter. Bloom is
// computed on it: the image is halved three times (each pixel the average of four), then each smaller image is
// enlarged with linear filtering and added to the one above it, and a little of the sum is added to the original.
// Every pixel drawn is the computed value, clipped at white and encoded to sRGB.

import { C, AREA, group, line, polygon, rect, text } from '../shared/draw.js';

const W = 24, H = 8, PX = 36, X0 = AREA.cx - W * PX / 2;
const WALL = [ 0.012, 0.012, 0.016 ], WHITE = [ 1, 1, 1 ], LAMP = [ 200, 150, 70 ]; // linear light: 1 is the white of the screen
const AT_WHITE = [ 6, 4 ], AT_LAMP = [ 17, 4 ];
const STRENGTH = 0.015; // of the summed blurs that is added

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( encode( Math.min( 1, Math.max( 0, v ) ) ) * 255 ) ).join( ',' ) })`;

// an image is { w, h, at( x, y ) }, with the edge repeated outside it
const image = ( w, h, data ) => ( { w, h, data, at: ( x, y ) => data[ Math.min( h - 1, Math.max( 0, y ) ) ][ Math.min( w - 1, Math.max( 0, x ) ) ] } );
const make = ( w, h, pixel ) => image( w, h, Array.from( { length: h }, ( _, y ) => Array.from( { length: w }, ( _, x ) => pixel( x, y ) ) ) );
const sum = ( ...colours ) => [ 0, 1, 2 ].map( ( c ) => colours.reduce( ( a, rgb ) => a + rgb[ c ], 0 ) );
const scale = ( rgb, k ) => rgb.map( ( v ) => v * k );

// half the size: each pixel is the average of four
const shrink = ( src ) => make( src.w / 2, src.h / 2, ( x, y ) => scale( sum( src.at( 2 * x, 2 * y ), src.at( 2 * x + 1, 2 * y ), src.at( 2 * x, 2 * y + 1 ), src.at( 2 * x + 1, 2 * y + 1 ) ), 0.25 ) );

// twice the size, linearly filtered
const grow = ( src ) => make( src.w * 2, src.h * 2, ( x, y ) => {

	const u = ( x + 0.5 ) / 2 - 0.5, v = ( y + 0.5 ) / 2 - 0.5, x0 = Math.floor( u ), y0 = Math.floor( v ), s = u - x0, t = v - y0;
	return sum( scale( src.at( x0, y0 ), ( 1 - s ) * ( 1 - t ) ), scale( src.at( x0 + 1, y0 ), s * ( 1 - t ) ), scale( src.at( x0, y0 + 1 ), ( 1 - s ) * t ), scale( src.at( x0 + 1, y0 + 1 ), s * t ) );

} );

const add = ( a, b ) => make( a.w, a.h, ( x, y ) => sum( a.at( x, y ), b.at( x, y ) ) );

const is = ( [ px, py ], x, y ) => px === x && py === y;
const ORIGINAL = make( W, H, ( x, y ) => is( AT_WHITE, x, y ) ? WHITE : is( AT_LAMP, x, y ) ? LAMP : WALL );
const DOWN = [ shrink( ORIGINAL ) ];

DOWN.push( shrink( DOWN[ 0 ] ) );
DOWN.push( shrink( DOWN[ 1 ] ) );

const BLUR = grow( add( DOWN[ 0 ], grow( add( DOWN[ 1 ], grow( DOWN[ 2 ] ) ) ) ) ); // down the chain, and added back up
const GLOW = make( W, H, ( x, y ) => scale( BLUR.at( x, y ), STRENGTH ) );
const BLOOMED = add( ORIGINAL, GLOW );

export default function ( d ) {

	const { tl } = d;

	// what the narration says, on the pixels drawn: on a screen the two are the same white, and only the lamp spills
	const around = ( [ px, py ] ) => [[ - 1, 0 ], [ 1, 0 ], [ 0, - 1 ], [ 0, 1 ]].map( ( [ dx, dy ] ) => encode( Math.min( 1, BLOOMED.at( px + dx, py + dy )[ 0 ] ) ) - encode( WALL[ 0 ] ) );

	if ( css( ORIGINAL.at( ...AT_WHITE ) ) !== css( ORIGINAL.at( ...AT_LAMP ) ) ) throw new Error( 'bloom: the lamp and the white pixel are not the same on a screen.' );
	if ( Math.max( ...around( AT_WHITE ) ) > 0.04 ) throw new Error( `bloom: the white pixel spills (${ Math.max( ...around( AT_WHITE ) ).toFixed( 2 ) }).` );
	if ( Math.min( ...around( AT_LAMP ) ) < 0.3 ) throw new Error( `bloom: the lamp does not spill (${ Math.min( ...around( AT_LAMP ) ).toFixed( 2 ) }).` );

	const draw = ( id, img, x, y ) => group( id, [
		img.data.map( ( row, r ) => row.map( ( rgb, c ) => rect( x + c * PX, y + r * PX, PX + 0.6, PX + 0.6, { fill: css( rgb ) } ) ) ),
		rect( x, y, img.w * PX, img.h * PX, { stroke: C.ink, sw: 4 } ),
	] );

	const Y = 620, cx = ( [ px ] ) => X0 + ( px + 0.5 ) * PX, bottom = Y + H * PX;
	const name = ( id, at, label, fill ) => text( cx( at ), bottom + 58, label, { id, size: 44, weight: 700, anchor: 'middle', fill } );
	const ring = ( id, at, size, stroke ) => rect( cx( at ) - size * PX / 2, Y + ( at[ 1 ] + 0.5 - size / 2 ) * PX, size * PX, size * PX, { id, stroke, sw: 8, rx: 8 } );

	d.add(
		rect( AREA.x - 20, 585, AREA.w + 40, 615, { fill: C.ground, opacity: 0.9, rx: 16 } ), // the grid of the theme is kept away from the picture
		draw( 'plain', ORIGINAL, X0, Y ), draw( 'glow', GLOW, X0, Y ), draw( 'bloomed', BLOOMED, X0, Y ),
		ring( 'ring-white', AT_WHITE, 3, C.dim ), ring( 'ring-lamp', AT_LAMP, 5, C.good ),
		name( 'name-white', AT_WHITE, 'white wall', C.ink ), name( 'name-lamp', AT_LAMP, 'lamp', C.ink ),
		name( 'name-none', AT_WHITE, 'no glow', C.dim ), name( 'name-spill', AT_LAMP, 'glow', C.good ),
		text( AREA.cx, bottom + 58, 'the blur', { id: 'name-blur', size: 44, weight: 700, anchor: 'middle', fill: C.sun } ),
	);

	// the row of the two pixels, as values: white is a line, and the lamp is far off the chart
	const BASE = 1190, UNIT = 70, TOP = 1010, row = ORIGINAL.data[ AT_LAMP[ 1 ] ];

	d.add( group( 'values', [
		row.map( ( rgb, i ) => rect( X0 + i * PX + 3, Math.max( TOP, BASE - rgb[ 0 ] * UNIT ), PX - 6, Math.min( BASE - TOP, Math.max( 6, rgb[ 0 ] * UNIT ) ), { fill: is( AT_LAMP, i, AT_LAMP[ 1 ] ) ? C.sun : C.ink } ) ),
		polygon( [[ cx( AT_LAMP ) - 30, TOP ], [ cx( AT_LAMP ) + 30, TOP ], [ cx( AT_LAMP ), TOP - 34 ]], { fill: C.sun } ),
		line( X0, BASE - UNIT, X0 + W * PX, BASE - UNIT, { stroke: C.warn, sw: 5, dash: '14 10' } ),
		text( X0 + W * PX, BASE - UNIT - 18, 'white', { size: 40, weight: 700, anchor: 'end', fill: C.warn } ),
		text( cx( AT_LAMP ) - 50, TOP + 40, `${ LAMP[ 0 ] } × white`, { size: 44, weight: 900, anchor: 'end', fill: C.sun } ),
	] ) );

	// the chain of smaller images
	const CY = 1030, xs = [ X0, X0 + 12 * PX + 40, X0 + 18 * PX + 80 ];

	d.add( DOWN.map( ( img, i ) => draw( `down${ i }`, img, xs[ i ], CY ) ) );

	const brighter = d.cue( 'So how do you show' ), glow = d.cue( 'Make it glow' ), take = d.cue( 'Take the rendered image' ), blur = d.cue( 'Blur it at several sizes' );
	const up = d.cue( 'adding them back up' ), over = d.cue( 'Then add a little' ), only = d.cue( 'Only pixels that are truly bright' ), end = d.end - 0.2;

	tl.set( '#ring-white, #ring-lamp, #name-none, #name-spill, #name-blur', { opacity: 0 }, 0 );

	// on a screen, the lamp and the wall are the same white
	tl.to( '#bloomed', { opacity: 0, duration: 0.4 }, 0.6 );
	tl.set( '#glow', { opacity: 0 }, 0.6 );
	tl.pulse( '#name-white, #name-lamp', brighter + 0.6, { amount: 1.2 } );
	tl.to( '#bloomed', { opacity: 1, duration: 0.5 }, glow );
	tl.to( '#ring-lamp', { opacity: 1, duration: 0.3 }, d.cue( 'spills over its surroundings' ) );

	// the image before tone mapping, and its values
	tl.to( '#bloomed, #ring-lamp', { opacity: 0, duration: 0.3 }, take );
	tl.show( '#values', d.cue( 'while it still holds' ) );
	tl.hide( '#values', blur - 0.3 );

	// down the chain, and back up
	DOWN.forEach( ( _, i ) => tl.show( `#down${ i }`, d.cue( 'by shrinking it down' ) + i * 0.45, { y: - 20 } ) );
	tl.to( '#glow, #name-blur', { opacity: 1, duration: 0.4 }, up );
	tl.to( '#name-white, #name-lamp', { opacity: 0, duration: 0.3 }, up );

	// over the original
	tl.hide( '#down0, #down1, #down2', over - 0.3 );
	tl.to( '#bloomed', { opacity: 1, duration: 0.5 }, over + 0.3 );
	tl.to( '#name-blur', { opacity: 0, duration: 0.3 }, over + 0.3 );
	tl.to( '#name-white, #name-lamp', { opacity: 1, duration: 0.3 }, over + 0.6 );

	tl.to( '#name-white, #name-lamp', { opacity: 0, duration: 0.2 }, only - 0.2 );
	tl.to( '#ring-white, #ring-lamp, #name-none, #name-spill', { opacity: 1, duration: 0.3 }, only );

	// back to the first picture
	tl.to( '#ring-white, #ring-lamp, #name-none, #name-spill', { opacity: 0, duration: 0.2 }, end - 0.2 );
	tl.to( '#name-white, #name-lamp', { opacity: 1, duration: 0.3 }, end );

}
