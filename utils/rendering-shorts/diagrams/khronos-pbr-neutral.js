// Six base colours as picked and as rendered (a surface of that colour under white light), through ACES Filmic and through Khronos PBR Neutral (the swatches are the outputs of the
// two tone mappers, ported from src/nodes/display/ToneMappingFunctions.js of three.js, encoded to sRGB); the curve of
// each for a grey, against the line where the output is the input; and three of the colours through Neutral as the
// exposure rises by a stop per swatch, fading to white at a constant hue.

import { C, AREA, group, line, path, rect, text } from '../shared/draw.js';

const mul = ( m, v ) => m.map( ( row ) => row[ 0 ] * v[ 0 ] + row[ 1 ] * v[ 1 ] + row[ 2 ] * v[ 2 ] );
const saturate = ( v ) => Math.min( 1, Math.max( 0, v ) );

// ACES Filmic: sRGB to AP1 and the RRT saturation, the fit of the RRT and ODT, and back
const ACES_IN = [[ 0.59719, 0.35458, 0.04823 ], [ 0.07600, 0.90834, 0.01566 ], [ 0.02840, 0.13383, 0.83777 ]];
const ACES_OUT = [[ 1.60475, - 0.53108, - 0.07367 ], [ - 0.10208, 1.10813, - 0.00605 ], [ - 0.00327, - 0.07276, 1.07602 ]];
const fit = ( x ) => ( x * ( x + 0.0245786 ) - 0.000090537 ) / ( x * ( 0.983729 * x + 0.4329510 ) + 0.238081 );

const aces = ( color, exposure = 1 ) => mul( ACES_OUT, mul( ACES_IN, color.map( ( v ) => v * exposure / 0.6 ) ).map( fit ) ).map( saturate );

// Khronos PBR Neutral: a small offset in the darks, the identity up to START, then the peak is compressed toward 1
// and the colour is mixed toward a grey of that peak
const START = 0.8 - 0.04, DESATURATION = 0.15;

function neutral( color, exposure = 1 ) {

	let c = color.map( ( v ) => v * exposure );

	const x = Math.min( ...c ), offset = x < 0.08 ? x - 6.25 * x * x : 0.04;

	c = c.map( ( v ) => v - offset );

	const peak = Math.max( ...c );

	if ( peak < START ) return c;

	const k = 1 - START, newPeak = 1 - k * k / ( peak + k - START );
	const g = 1 - 1 / ( DESATURATION * ( peak - newPeak ) + 1 );

	return c.map( ( v ) => v * newPeak / peak ).map( ( v ) => v + ( newPeak - v ) * g );

}

function hueOf( [ r, g, b ] ) {

	const max = Math.max( r, g, b ), delta = max - Math.min( r, g, b );
	return delta === 0 ? 0 : 60 * ( max === r ? ( ( g - b ) / delta + 6 ) % 6 : max === g ? ( b - r ) / delta + 2 : ( r - g ) / delta + 4 );

}

const saturationOf = ( rgb ) => Math.max( ...rgb ) === 0 ? 0 : 1 - Math.min( ...rgb ) / Math.max( ...rgb );
const turn = ( a, b ) => Math.abs( ( a - b + 540 ) % 360 - 180 ); // degrees between two hues
const far = ( a, b ) => Math.max( ...a.map( ( v, i ) => Math.abs( v - b[ i ] ) ) ); // the largest difference of a channel

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const decode = ( v ) => v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4;
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( encode( saturate( v ) ) * 255 ) ).join( ',' ) })`;

// the base colours, as sRGB bytes: none reaches the shoulder
const PICKED = [[ 214, 31, 48 ], [ 220, 110, 20 ], [ 215, 175, 30 ], [ 20, 150, 80 ], [ 20, 90, 200 ], [ 120, 50, 170 ]].map( ( rgb ) => rgb.map( ( v ) => decode( v / 255 ) ) );
const RAMP = [ 0, 3, 4 ], STOPS = 9; // the colours of the ramp, and its swatches: a stop each

const CW = 150, RH = 140, ROWS = [ 620, 830, 1040 ]; // the swatches

export default function ( d ) {

	const { tl } = d;
	const RENDERED = PICKED.map( ( rgb ) => rgb.map( ( v ) => v + 0.04 ) ); // under white light: the base colour, plus the 4 % that a dielectric reflects
	const ACES = RENDERED.map( ( rgb ) => aces( rgb ) ), NEUTRAL = RENDERED.map( ( rgb ) => neutral( rgb ) );

	// what the narration says, on what is drawn
	const kept = Math.max( ...PICKED.map( ( rgb, i ) => far( rgb, NEUTRAL[ i ] ) ) ), shifted = Math.min( ...PICKED.map( ( rgb, i ) => far( rgb, ACES[ i ] ) ) );

	if ( kept > 0.01 ) throw new Error( `khronos-pbr-neutral: Neutral moves a base colour by ${ kept.toFixed( 3 ) }.` );
	if ( shifted < 3 * kept ) throw new Error( `khronos-pbr-neutral: ACES moves a base colour by only ${ shifted.toFixed( 3 ) }, Neutral by ${ kept.toFixed( 3 ) }.` );

	const ramps = RAMP.map( ( i ) => Array.from( { length: STOPS }, ( _, stop ) => neutral( RENDERED[ i ], 2 ** stop ) ) );

	ramps.forEach( ( ramp, r ) => {

		const hue = hueOf( PICKED[ RAMP[ r ] ] ), saturation = ramp.map( saturationOf );

		if ( ramp.some( ( rgb ) => turn( hueOf( rgb ), hue ) > 0.01 ) ) throw new Error( 'khronos-pbr-neutral: Neutral shifts a hue.' );
		if ( saturation.some( ( s, j ) => j > 1 && s > saturation[ j - 1 ] ) || saturation.at( - 1 ) > 0.1 ) throw new Error( `khronos-pbr-neutral: Neutral does not fade to white (${ saturation.at( - 1 ).toFixed( 2 ) }).` );

	} );

	const row = ( id, y, colours, label, fill ) => group( id, [
		text( AREA.x, y - 18, label, { size: 42, weight: 700, fill } ),
		colours.map( ( rgb, i ) => rect( AREA.x + i * CW, y, CW + 0.6, RH, { fill: css( rgb ) } ) ),
	] );

	const mark = ( id, y, label, stroke ) => group( id, [
		rect( AREA.x - 6, y - 6, AREA.w + 12, RH + 12, { stroke, sw: 9, rx: 8 } ),
		text( AREA.right, y - 18, label, { size: 42, weight: 900, anchor: 'end', fill: stroke } ),
	] );

	d.add( group( 'rows', [
		row( 'row-picked', ROWS[ 0 ], PICKED, 'picked', C.ink ),
		row( 'row-aces', ROWS[ 1 ], ACES, 'ACES Filmic', C.warn ),
		row( 'row-neutral', ROWS[ 2 ], NEUTRAL, 'Khronos PBR Neutral', C.good ),
		mark( 'mark-aces', ROWS[ 1 ], 'shifted', C.warn ), mark( 'mark-neutral', ROWS[ 2 ], 'kept', C.good ),
	] ) );

	// the curves of a grey: the light of the scene across, of the screen up
	const X = 130, Y = 1130, SX = 400, SY = 500, MAX = 2.1, px = ( v ) => X + v * SX, py = ( v ) => Y - v * SY;
	const curve = ( map ) => 'M ' + Array.from( { length: 127 }, ( _, i ) => `${ px( i * MAX / 126 ).toFixed( 1 ) } ${ py( map( [ i * MAX / 126, i * MAX / 126, i * MAX / 126 ] )[ 0 ] ).toFixed( 1 ) }` ).join( ' L ' );
	const knee = START + 0.04; // the grey at which the shoulder starts

	d.add( group( 'plot', [
		rect( px( 0 ), py( 1 ), knee * SX, SY, { id: 'same', fill: C.good, 'fill-opacity': 0.22 } ),
		rect( px( knee ), py( 1 ), ( MAX - knee ) * SX, SY, { id: 'shoulder', fill: C.sun, 'fill-opacity': 0.22 } ),
		path( `M ${ X } ${ py( 1 ) - 30 } V ${ Y } H ${ px( MAX ) }`, { stroke: C.ink, sw: 5 } ),
		line( px( 0 ), py( 1 ), px( MAX ), py( 1 ), { stroke: C.dim, sw: 4, dash: '6 12' } ),
		line( px( 0 ), py( 0 ), px( 1 ), py( 1 ), { stroke: C.ink, sw: 5, dash: '14 12' } ),
		path( curve( aces ), { id: 'curve-aces', stroke: C.warn, sw: 8 } ),
		path( curve( neutral ), { id: 'curve-neutral', stroke: C.good, sw: 10, draw: true } ),
		text( px( MAX ), Y + 52, 'scene', { size: 40, anchor: 'end', fill: C.dim } ),
		text( X + 16, py( 1 ) - 44, 'screen', { size: 40, fill: C.dim } ),
		text( px( MAX ), py( 1 ) - 18, 'white', { size: 40, anchor: 'end', fill: C.dim } ),
		text( px( 1.25 ), py( 0.6 ), 'filmic', { id: 'name-aces', size: 44, weight: 700, fill: C.warn } ),
		text( px( 0.4 ), py( 0.84 ), 'in = out', { id: 'name-same', size: 48, weight: 900, anchor: 'middle', fill: C.good } ),
		text( px( 1.45 ), py( 0.3 ), 'rolls off', { id: 'name-shoulder', size: 48, weight: 900, anchor: 'middle', fill: C.sun } ),
	] ) );

	// brighter and brighter, through Neutral
	const SW = AREA.w / STOPS;

	d.add( group( 'ramp', [
		ramps.map( ( ramp, r ) => ramp.map( ( rgb, i ) => rect( AREA.x + i * SW, 600 + r * 170, SW + 0.6, 150, { fill: css( rgb ) } ) ) ),
		text( AREA.cx, 1170, 'brighter →', { size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
	] ) );

	const changed = d.cue( 'The tone mapper changed it' ), opposite = d.cue( 'Khronos PBR Neutral does' ), across = d.cue( 'Across most of the range' );
	const only = d.cue( 'Only the brightest highlights' ), fading = d.cue( 'fading toward white' ), designed = d.cue( 'It was designed' );

	// the colour picked and what ACES makes of it, then Neutral
	tl.to( '#row-neutral', { opacity: 0.12, duration: 0.3 }, 0.5 );
	tl.show( '#mark-aces', changed );
	tl.to( '#row-neutral', { opacity: 1, duration: 0.3 }, opposite );
	tl.to( '#row-aces, #mark-aces', { opacity: 0.25, duration: 0.3 }, opposite );
	tl.show( '#mark-neutral', opposite + 0.5 );

	// the curve: the identity, then the shoulder
	tl.to( '#rows', { opacity: 0, duration: 0.3 }, across - 0.3 );
	tl.show( '#plot', across );
	tl.set( '#same, #shoulder, #name-same, #name-shoulder', { opacity: 0 }, 0 );
	tl.draw( '#curve-neutral', across + 0.2, { duration: 1.4 } );
	tl.to( '#same, #name-same', { opacity: 1, duration: 0.3 }, d.cue( 'base colour in' ) );
	tl.to( '#same, #name-same', { opacity: 0, duration: 0.3 }, only - 0.2 );
	tl.to( '#shoulder, #name-shoulder', { opacity: 1, duration: 0.3 }, only );

	// to white, at the same hue
	tl.hide( '#plot', fading - 0.3 );
	tl.show( '#ramp', fading );

	// back to the first picture
	tl.hide( '#ramp', designed - 0.3 );
	tl.to( '#mark-aces, #mark-neutral', { opacity: 0, duration: 0.2 }, designed - 0.3 );
	tl.to( '#row-aces', { opacity: 1, duration: 0.2 }, designed - 0.3 );
	tl.to( '#rows', { opacity: 1, duration: 0.3 }, designed );

}
