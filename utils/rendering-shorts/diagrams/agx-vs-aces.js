// Seven saturated colours, each a column, at an exposure that rises by a stop and a quarter from one row to the one
// above it, over ten stops, through the
// two tone mappers as three.js implements them (ACES Filmic and AgX of src/nodes/display/ToneMappingFunctions.js,
// ported here). Every swatch is the output of the tone mapper, encoded to sRGB.

import { C, group, rect, text } from '../shared/draw.js';

const mul = ( m, v ) => m.map( ( row ) => row[ 0 ] * v[ 0 ] + row[ 1 ] * v[ 1 ] + row[ 2 ] * v[ 2 ] );
const columns = ( a, b, c ) => [ 0, 1, 2 ].map( ( i ) => [ a[ i ], b[ i ], c[ i ] ] ); // a matrix from its columns, as mat3() of three vec3
const saturate = ( v ) => Math.min( 1, Math.max( 0, v ) );

// ACES Filmic: sRGB to AP1 and the RRT saturation, the fit of the RRT and ODT, and back
const ACES_IN = [[ 0.59719, 0.35458, 0.04823 ], [ 0.07600, 0.90834, 0.01566 ], [ 0.02840, 0.13383, 0.83777 ]];
const ACES_OUT = [[ 1.60475, - 0.53108, - 0.07367 ], [ - 0.10208, 1.10813, - 0.00605 ], [ - 0.00327, - 0.07276, 1.07602 ]];
const fit = ( x ) => ( x * ( x + 0.0245786 ) - 0.000090537 ) / ( x * ( 0.983729 * x + 0.4329510 ) + 0.238081 );

const aces = ( color, exposure ) => mul( ACES_OUT, mul( ACES_IN, color.map( ( v ) => v * exposure / 0.6 ) ).map( fit ) ).map( saturate );

// AgX: to Rec. 2020, the inset, a log encoding, the contrast curve, the outset, and back
const SRGB_TO_REC2020 = columns( [ 0.6274, 0.0691, 0.0164 ], [ 0.3293, 0.9195, 0.0880 ], [ 0.0433, 0.0113, 0.8956 ] );
const REC2020_TO_SRGB = columns( [ 1.6605, - 0.1246, - 0.0182 ], [ - 0.5876, 1.1329, - 0.1006 ], [ - 0.0728, - 0.0083, 1.1187 ] );
const INSET = columns( [ 0.856627153315983, 0.137318972929847, 0.11189821299995 ], [ 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ], [ 0.0482516061458583, 0.101439036467562, 0.811302368396859 ] );
const OUTSET = columns( [ 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ], [ - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ], [ - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 ] );
const MIN_EV = - 12.47393, MAX_EV = 4.026069;

function contrast( x ) {

	const x2 = x * x, x4 = x2 * x2;
	return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;

}

function agx( color, exposure ) {

	const log = mul( INSET, mul( SRGB_TO_REC2020, color.map( ( v ) => v * exposure ) ) ).map( ( v ) => saturate( ( Math.log2( Math.max( v, 1e-10 ) ) - MIN_EV ) / ( MAX_EV - MIN_EV ) ) );
	return mul( REC2020_TO_SRGB, mul( OUTSET, log.map( contrast ) ).map( ( v ) => Math.max( 0, v ) ** 2.2 ) ).map( saturate );

}

// a saturated colour of a hue in degrees, in linear sRGB
function ofHue( hue ) {

	const k = ( n ) => 1 - saturate( Math.min( ( n + hue / 60 ) % 6, 4 - ( n + hue / 60 ) % 6 ) );
	return [ k( 5 ), k( 3 ), k( 1 ) ];

}

function hueOf( [ r, g, b ] ) {

	const max = Math.max( r, g, b ), delta = max - Math.min( r, g, b );
	return delta === 0 ? 0 : 60 * ( max === r ? ( ( g - b ) / delta + 6 ) % 6 : max === g ? ( b - r ) / delta + 2 : ( r - g ) / delta + 4 );

}

const saturationOf = ( rgb ) => Math.max( ...rgb ) === 0 ? 0 : 1 - Math.min( ...rgb ) / Math.max( ...rgb );
const turn = ( a, b ) => Math.abs( ( a - b + 540 ) % 360 - 180 ); // degrees between two hues

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( encode( v ) * 255 ) ).join( ',' ) })`;

const HUES = [ 0, 30, 60, 120, 180, 240, 300 ], RED = 0, BLUE = 5; // the columns
const STOPS = Array.from( { length: 9 }, ( _, i ) => 8 - i * 1.25 ); // the rows, from the top: the exposure is 2 to this power
const CW = 60, CH = 64, TOP = 520, LEFT = [ 90, 570 ];

export default function ( d ) {

	const { tl } = d;
	const table = ( map ) => STOPS.map( ( stop ) => HUES.map( ( hue ) => map( ofHue( hue ), 2 ** stop ) ) ), ACES = table( aces ), AGX = table( agx );

	// what the narration says of the two, on the swatches that are drawn
	const column = ( rows, i ) => rows.map( ( row ) => row[ i ] ).reverse(); // from the darkest up
	const coloured = ( swatches ) => swatches.filter( ( rgb ) => saturationOf( rgb ) > 0.2 ); // a hue means little once a colour is nearly white
	const drift = ( rows, i ) => Math.max( ...coloured( column( rows, i ) ).map( ( rgb ) => turn( hueOf( rgb ), HUES[ i ] ) ) );

	if ( ! coloured( column( ACES, BLUE ) ).some( ( rgb ) => hueOf( rgb ) >= 280 && hueOf( rgb ) <= 300 && saturationOf( rgb ) > 0.4 ) ) throw new Error( 'agx-vs-aces: the blue of ACES does not drift to purple.' );
	if ( ! coloured( column( ACES, RED ) ).some( ( rgb ) => hueOf( rgb ) >= 25 && hueOf( rgb ) <= 45 && saturationOf( rgb ) > 0.4 ) ) throw new Error( 'agx-vs-aces: the red of ACES does not turn orange.' );

	HUES.forEach( ( hue, i ) => {

		const saturation = column( AGX, i ).map( saturationOf );
		if ( saturation.some( ( s, j ) => j > 0 && s > saturation[ j - 1 ] + 1e-3 ) ) throw new Error( `agx-vs-aces: AgX does not lose saturation steadily at hue ${ hue }.` );
		if ( saturation.at( - 1 ) > 0.01 || Math.min( ...AGX[ 0 ][ i ] ) < 0.98 ) throw new Error( `agx-vs-aces: AgX does not end at white at hue ${ hue }.` );

	} );

	// AgX turns its hues too, by less: the narration's "keep their hue" holds only against ACES
	for ( const i of [ RED, BLUE ] ) if ( drift( AGX, i ) >= drift( ACES, i ) * 0.7 ) throw new Error( `agx-vs-aces: AgX turns hue ${ HUES[ i ] } by ${ drift( AGX, i ).toFixed( 0 ) } degrees, ACES by ${ drift( ACES, i ).toFixed( 0 ) }.` );

	const grid = ( id, x, rows, name, fill ) => group( id, [
		text( x, TOP - 22, name, { id: `${ id }-name`, size: 56, weight: 900, fill } ),
		rows.map( ( row, r ) => row.map( ( rgb, c ) => rect( x + c * CW, TOP + r * CH, CW + 0.6, CH + 0.6, { fill: css( rgb ) } ) ) ),
	] );

	const mark = ( id, x, i, stroke ) => rect( x + i * CW - 5, TOP - 5, CW + 10, STOPS.length * CH + 10, { id, stroke, sw: 9, rx: 8 } );
	const note = ( id, x, label, fill ) => text( x + HUES.length * CW / 2, 1172, label, { id, size: 42, weight: 700, anchor: 'middle', fill } );

	d.add(
		grid( 'aces', LEFT[ 0 ], ACES, 'ACES', C.sun ), grid( 'agx', LEFT[ 1 ], AGX, 'AgX', C.bounce ),
		text( 540, TOP + STOPS.length * CH / 2, 'brighter →', { id: 'axis', size: 38, weight: 700, anchor: 'middle', fill: C.dim, transform: `rotate(-90 540 ${ TOP + STOPS.length * CH / 2 }) translate(0 13)` } ),
		mark( 'aces-blue', LEFT[ 0 ], BLUE, C.warn ), mark( 'aces-red', LEFT[ 0 ], RED, C.warn ),
		note( 'to-purple', LEFT[ 0 ], 'blue turns purple', C.warn ), note( 'to-orange', LEFT[ 0 ], 'red turns orange', C.warn ),
		rect( LEFT[ 1 ] - 5, TOP - 5, HUES.length * CW + 10, CH + 10, { id: 'agx-white', stroke: C.good, sw: 9, rx: 8 } ),
		mark( 'agx-blue', LEFT[ 1 ], BLUE, C.good ), mark( 'agx-red', LEFT[ 1 ], RED, C.good ),
		note( 'to-white', LEFT[ 1 ], 'fades to white', C.good ), note( 'steady', LEFT[ 1 ], 'steadier hue', C.good ),
	);

	const first = d.cue( 'ACES, the film' ), blue = d.cue( 'a bright blue light' ), red = d.cue( 'and reds turn orange' ), second = d.cue( 'AgX, from' ), fades = d.cue( 'it loses saturation' ), neon = d.cue( 'Neon signs' ), bold = d.cue( 'ACES is bold' );

	// ACES: the hues that bend
	tl.to( '#agx', { opacity: 0.15, duration: 0.3 }, first );
	tl.show( '#aces-blue, #to-purple', blue );
	tl.hide( '#aces-blue, #to-purple', red - 0.3 );
	tl.show( '#aces-red, #to-orange', red );

	// AgX: every colour fades to white
	tl.hide( '#aces-red, #to-orange', second - 0.3 );
	tl.to( '#aces', { opacity: 0.15, duration: 0.3 }, second );
	tl.to( '#agx', { opacity: 1, duration: 0.3 }, second );
	tl.show( '#to-white', fades );
	tl.show( '#agx-white', d.cue( 'ends at white' ) );
	tl.hide( '#agx-white, #to-white', neon - 0.3 );
	tl.show( '#agx-blue, #agx-red, #steady', neon );

	// back to the first picture
	tl.hide( '#agx-blue, #agx-red, #steady', bold - 0.3 );
	tl.to( '#aces', { opacity: 1, duration: 0.3 }, bold );
	tl.pulse( '#aces-name', bold, { amount: 1.25 } );
	tl.pulse( '#agx-name', d.cue( 'AgX is graceful' ), { amount: 1.25 } );

}
