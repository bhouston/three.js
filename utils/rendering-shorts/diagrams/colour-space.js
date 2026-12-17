// The CIE xy chromaticity plane with the gamuts of sRGB and Display P3, from their primaries and the D65 white point:
// the same numbers, 1 0 0, are a different corner of each. Then the three parts of a colour space in turn: the primaries
// (the corners), the white point (the dot) and the transfer function (the sRGB curve). The picture is drawn as if the
// screen were a Display P3 one: every colour is converted to P3 through XYZ, so the red of sRGB is the duller of the two.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const SRGB = [[ 0.64, 0.33 ], [ 0.30, 0.60 ], [ 0.15, 0.06 ]], P3 = [[ 0.680, 0.320 ], [ 0.265, 0.690 ], [ 0.150, 0.060 ]], D65 = [ 0.3127, 0.3290 ];

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055; // light to the stored number: sRGB and Display P3 share it
const decode = ( v ) => v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4;

const xyz = ( [ x, y ] ) => [ x / y, 1, ( 1 - x - y ) / y ]; // a chromaticity at luminance 1
const mul = ( m, v ) => m.map( ( row ) => row[ 0 ] * v[ 0 ] + row[ 1 ] * v[ 1 ] + row[ 2 ] * v[ 2 ] );

function inverse( [[ a, b, c ], [ d, e, f ], [ g, h, i ]] ) {

	const A = e * i - f * h, B = f * g - d * i, D = d * h - e * g, det = a * A + b * B + c * D;

	return [[ A, c * h - b * i, b * f - c * e ], [ B, a * i - c * g, c * d - a * f ], [ D, b * g - a * h, a * e - b * d ]].map( ( row ) => row.map( ( v ) => v / det ) );

}

// The matrix from the linear RGB of a colour space to XYZ: its primaries, scaled so that 1 1 1 is the white point.
function toXYZ( primaries, white ) {

	const columns = primaries.map( xyz ), m = [ 0, 1, 2 ].map( ( r ) => columns.map( ( column ) => column[ r ] ) ), scale = mul( inverse( m ), xyz( white ) );

	return m.map( ( row ) => row.map( ( v, c ) => v * scale[ c ] ) );

}

const M_SRGB = toXYZ( SRGB, D65 ), M_P3 = toXYZ( P3, D65 ), XYZ_TO_P3 = inverse( M_P3 );

const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( encode( Math.min( 1, Math.max( 0, v ) ) ) * 255 ) ).join( ',' ) })`;
const srgbOnP3 = ( rgb ) => mul( XYZ_TO_P3, mul( M_SRGB, rgb ) ); // linear sRGB, as the linear numbers of a P3 screen

// the brightest colour of a chromaticity that a P3 screen shows
function colourOf( xy ) {

	const rgb = mul( XYZ_TO_P3, xyz( xy ) ), max = Math.max( ...rgb );

	if ( Math.min( ...rgb ) < - 1e-9 ) throw new Error( 'colour-space: a chromaticity of the mosaic is outside the P3 gamut.' );

	return rgb.map( ( v ) => v / max );

}

const cross = ( a, b, p ) => ( b[ 0 ] - a[ 0 ] ) * ( p[ 1 ] - a[ 1 ] ) - ( b[ 1 ] - a[ 1 ] ) * ( p[ 0 ] - a[ 0 ] );
const inside = ( tri, p ) => [ 0, 1, 2 ].every( ( i ) => cross( tri[ i ], tri[ ( i + 1 ) % 3 ], p ) * cross( tri[ 0 ], tri[ 1 ], tri[ 2 ] ) > 0 );

const px = ( x ) => 130 + ( x - 0.1 ) * 1050, py = ( y ) => 1180 - y * 1050, at = ( [ x, y ] ) => [ px( x ), py( y ) ];
const N = 9; // the mosaic has N rows of triangles

export default function ( d ) {

	const { tl } = d;

	// what the narration says of these two spaces
	const white = mul( M_SRGB, [ 1, 1, 1 ] ), sum = white[ 0 ] + white[ 1 ] + white[ 2 ];
	if ( Math.hypot( white[ 0 ] / sum - D65[ 0 ], white[ 1 ] / sum - D65[ 1 ] ) > 1e-9 ) throw new Error( 'colour-space: equal numbers are not the white point.' );
	if ( ! SRGB.every( ( p, i ) => i === 2 || inside( P3, p ) ) || ! inside( SRGB, D65 ) ) throw new Error( 'colour-space: the gamuts are not nested around the white point.' );

	const reds = [ srgbOnP3( [ 1, 0, 0 ] ), [ 1, 0, 0 ]]; // 1 0 0 of sRGB and 1 0 0 of P3, on a P3 screen
	if ( css( reds[ 0 ] ) === css( reds[ 1 ] ) ) throw new Error( 'colour-space: the two reds are the same colour.' );

	// the P3 gamut as a mosaic, each tile in the colour of its centre
	const lerp3 = ( a, b, c ) => [ 0, 1 ].map( ( k ) => ( P3[ 0 ][ k ] * a + P3[ 1 ][ k ] * b + P3[ 2 ][ k ] * c ) / N ), tiles = [];

	for ( let i = 0; i < N; i ++ ) for ( let j = 0; j < N - i; j ++ ) {

		const k = N - i - j, cells = [[[ i, j, k ], [ i + 1, j, k - 1 ], [ i, j + 1, k - 1 ]]];
		if ( k > 1 ) cells.push( [[ i + 1, j, k - 1 ], [ i, j + 1, k - 1 ], [ i + 1, j + 1, k - 2 ]] );

		for ( const cell of cells ) {

			const points = cell.map( ( w ) => lerp3( ...w ) ), centre = [ 0, 1 ].map( ( c ) => ( points[ 0 ][ c ] + points[ 1 ][ c ] + points[ 2 ][ c ] ) / 3 ), fill = css( colourOf( centre ) );
			tiles.push( polygon( points.map( at ), { fill, stroke: fill, sw: 1.5 } ) );

		}

	}

	const corner = ( xy, rgb, stroke, cls ) => circle( ...at( xy ), 17, { fill: css( rgb ), stroke, sw: 6, cls } );
	const unit = ( i ) => [ 0, 1, 2 ].map( ( c ) => c === i ? 1 : 0 ), NAMES = [ 'red', 'green', 'blue' ];
	const R1 = at( SRGB[ 0 ] ), R2 = at( P3[ 0 ] );

	// the plane and the two gamuts: the ground of every picture
	d.add( group( 'space', [
		path( 'M 110 440 V 1190 H 590', { stroke: C.dim, sw: 5 } ),
		text( 130, 476, 'y', { size: 36, fill: C.dim } ), text( 566, 1172, 'x', { size: 36, fill: C.dim } ),
		tiles,
		polygon( P3.map( at ), { fill: 'none', stroke: C.ink, sw: 6, 'stroke-linejoin': 'round' } ),
		polygon( SRGB.map( at ), { fill: 'none', stroke: C.ground, sw: 6, 'stroke-linejoin': 'round' } ),
		P3.map( ( xy, i ) => corner( xy, unit( i ), C.ink, NAMES[ i ] ) ),
		SRGB.map( ( xy, i ) => corner( xy, srgbOnP3( unit( i ) ), C.ground, NAMES[ i ] ) ),
	] ) );

	// the hook: the same numbers, in each space
	const swatch = ( x, rgb, name, to ) => [
		line( x + 85, 996, to[ 0 ] + ( x + 85 - to[ 0 ] ) * 0.16, to[ 1 ] + ( 996 - to[ 1 ] ) * 0.16, { stroke: C.ink, sw: 5 } ),
		rect( x, 1000, 170, 150, { fill: css( rgb ), stroke: C.ink, sw: 5, rx: 12 } ),
		text( x + 85, 1090, '1, 0, 0', { size: 34, weight: 700, mono: true, anchor: 'middle', fill: '#fff' } ),
		text( x + 85, 1192, name, { size: 36, weight: 700, anchor: 'middle' } ),
	];

	d.add( group( 'same', [ group( 'in-srgb', swatch( 620, reds[ 0 ], 'sRGB', R1 ) ), group( 'in-p3', swatch( 820, reds[ 1 ], 'P3', R2 ) ) ] ) );

	// the three parts, named as they are said
	const part = ( i, name ) => text( 990, 1020 + i * 66, name, { id: `part${ i }`, size: 46, weight: 700, anchor: 'end', fill: C.sun } );

	d.add( part( 0, 'primaries' ), part( 1, 'white point' ), part( 2, 'transfer function' ) );
	d.add( circle( ...at( D65 ), 18, { id: 'white', fill: '#fff', stroke: C.ground, sw: 6 } ) );

	// the transfer function: the stored number across, the light up
	const X = 720, Y = 730, S = 250;
	const curve = 'M ' + Array.from( { length: 41 }, ( _, i ) => `${ ( X + i / 40 * S ).toFixed( 1 ) } ${ ( Y - decode( i / 40 ) * S ).toFixed( 1 ) }` ).join( ' L ' );

	d.add( group( 'transfer', [
		path( `M ${ X } ${ Y - S } V ${ Y } H ${ X + S }`, { stroke: C.ink, sw: 5 } ),
		path( curve, { id: 'curve', stroke: C.sun, sw: 9, draw: true } ),
		text( X + S / 2, Y + 44, 'number', { size: 36, anchor: 'middle', fill: C.dim } ),
		text( X + 18, Y - S + 20, 'light', { size: 36, fill: C.dim } ),
	] ) );

	const alone = d.cue( 'Numbers alone' ), meaning = d.cue( 'A colour space is' ), primaries = d.cue( 'The primaries' ), point = d.cue( 'The white point' ), transfer = d.cue( 'And the transfer function' ), change = d.cue( 'Change any one' );

	tl.pulse( '#in-srgb', d.cue( 'can be two' ), { amount: 1.08 } );
	tl.pulse( '#in-p3', d.cue( 'different reds' ), { amount: 1.08 } );

	// numbers without a space, then the space
	tl.to( '#space', { opacity: 0.12, duration: 0.4 }, alone );
	tl.to( '#space', { opacity: 1, duration: 0.4 }, meaning );
	tl.to( '#same', { opacity: 0, duration: 0.3 }, primaries - 0.4 );

	tl.show( '#part0', primaries );
	NAMES.forEach( ( name ) => tl.pulse( '.' + name, d.cue( 'which ' + name ), { amount: 1.7, duration: 0.5 } ) );

	tl.to( '#part0', { fill: C.dim, duration: 0.3 }, point );
	tl.show( '#part1', point );
	tl.show( '#white', point + 0.2, { scale: 2.5 } );
	tl.pulse( '#white', d.cue( 'all three are equal' ), { amount: 1.6 } );

	tl.to( '#part1', { fill: C.dim, duration: 0.3 }, transfer );
	tl.show( '#part2', transfer );
	tl.show( '#transfer', transfer );
	tl.draw( '#curve', d.cue( 'how a number maps' ), { duration: 1.2 } );

	// the same numbers again
	tl.hide( '#part0, #part1, #part2', change - 0.3 );
	tl.to( '#same', { opacity: 1, duration: 0.4 }, change );
	tl.pulse( '#same', d.cue( 'show a different colour' ), { amount: 1.06 } );

	// back to the first picture
	tl.hide( '#transfer, #white', d.end - 0.3 );

}
