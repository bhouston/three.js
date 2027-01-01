// Red blended to green twice, as sRGB numbers and as linear light, and the sRGB transfer curve that makes them differ.
// Every swatch and the curve are computed with the sRGB transfer functions.

import { C, AREA, group, line, path, rect, text } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055; // light to the stored number
const decode = ( v ) => v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4; // and back

const A = [ 1, 0, 0 ], B = [ 0, 1, 0 ]; // the two colours, as stored numbers
const STEPS = 15, BAR = { x: AREA.x, w: AREA.w, h: 150 };

const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( v * 255 ) ).join( ',' ) })`;
const mixStored = ( t ) => A.map( ( a, i ) => a + ( B[ i ] - a ) * t );
const mixLight = ( t ) => A.map( ( a, i ) => encode( decode( a ) + ( decode( B[ i ] ) - decode( a ) ) * t ) );

const bar = ( y, mix, id ) => group( id, Array.from( { length: STEPS }, ( _, i ) => rect( BAR.x + i * BAR.w / STEPS, y, BAR.w / STEPS + 0.5, BAR.h, { fill: css( mix( i / ( STEPS - 1 ) ) ) } ) ) );

export default function ( d ) {

	const { tl } = d, Y1 = 590, Y2 = 830, mid = BAR.x + BAR.w / 2;

	d.add(
		bar( Y1, mixStored, 'stored' ), bar( Y2, mixLight, 'light' ),
		text( BAR.x, Y1 - 22, 'mixed as sRGB numbers', { id: 'name1', size: 40, weight: 700 } ),
		text( BAR.x, Y2 - 22, 'mixed as linear light', { id: 'name2', size: 40, weight: 700 } ),
		group( 'dark', [
			rect( mid - 150, Y1 - 6, 300, BAR.h + 12, { stroke: C.warn, sw: 8, rx: 6 } ),
			text( AREA.right, Y1 - 22, 'too dark', { size: 40, weight: 700, anchor: 'end', fill: C.warn } ),
		] ),
	);

	// the curve: light across, the stored number up
	const X = 130, Y = 1180, S = 360, px = ( v ) => X + v * S, py = ( v ) => Y - v * S, half = decode( 0.5 );
	const curve = 'M ' + Array.from( { length: 61 }, ( _, i ) => `${ px( i / 60 ).toFixed( 1 ) } ${ py( encode( i / 60 ) ).toFixed( 1 ) }` ).join( ' L ' );

	d.add( group( 'plot', [
		rect( px( 0 ), py( 0.5 ), half * S, 0.5 * S, { id: 'darks', fill: C.sun, 'fill-opacity': 0.3 } ),
		path( `M ${ X } ${ Y - S } V ${ Y } H ${ X + S }`, { stroke: C.ink, sw: 5 } ),
		path( curve, { id: 'curve', stroke: C.sun, sw: 9, draw: true } ),
		text( X + S / 2, Y + 44, 'light', { size: 36, anchor: 'middle', fill: C.dim } ),
		text( X, Y - S - 22, 'stored number', { size: 36, fill: C.dim } ),
		group( 'half', [
			line( px( 0 ), py( 0.5 ), px( half ), py( 0.5 ), { stroke: C.ink, sw: 4, dash: '10 8' } ),
			line( px( half ), py( 0.5 ), px( half ), py( 0 ), { stroke: C.ink, sw: 4, dash: '10 8' } ),
			text( 560, 800, 'half of the', { size: 44, weight: 700 } ),
			text( 560, 856, 'numbers hold', { size: 44, weight: 700 } ),
			text( 560, 912, [ 'the darkest ', [ 'fifth', C.sun ]], { size: 44, weight: 700 } ),
			text( 560, 968, 'of the light', { size: 44, weight: 700 } ),
		] ),
		text( 560, 1100, 'numbers ≠ light', { id: 'not', size: 48, weight: 900, fill: C.warn } ),
	] ) );

	// the fix, in three steps, over the two bars
	const chip = ( i, label, fill ) => group( `step${ i }`, [ rect( AREA.x + i * 310, 1050, 280, 110, { fill, rx: 14 } ), ...label.map( ( part, j ) => text( AREA.x + i * 310 + 140, 1050 + ( label.length === 1 ? 70 : 50 + j * 42 ), part, { size: 36, weight: 700, anchor: 'middle', fill: C.ground } ) ) ] );

	d.add( chip( 0, [ 'sRGB', 'to linear' ], C.bounce ), chip( 1, [ 'do the math' ], C.good ), chip( 2, [ 'linear', 'to sRGB' ], C.bounce ) );

	const same = d.cue( 'Same two colours' ), stored = d.cue( 'The numbers stored' ), average = d.cue( 'Average two sRGB' ), convert = d.cue( 'So convert to linear' );

	tl.set( '#dark', { opacity: 0 }, 0 );
	tl.pulse( '#stored', d.cue( 'this blend' ), { amount: 1.04 } );
	tl.pulse( '#light', d.cue( 'this one clean' ), { amount: 1.04 } );
	tl.show( '#name1', same );
	tl.show( '#name2', d.cue( 'where the math happened' ) );

	// the curve takes the place of the bars
	tl.to( '#stored, #light, #name1, #name2', { opacity: 0, duration: 0.3 }, stored - 0.3 );
	tl.show( '#plot', stored );
	tl.draw( '#curve', d.cue( 'bent by a curve' ), { duration: 1.2 } );
	tl.show( '#darks, #half', d.cue( 'more of them go to the darks' ) );
	tl.show( '#not', d.cue( 'They are not amounts' ), { scale: 1.3 } );
	tl.hide( '#plot', average - 0.3 );
	tl.to( '#stored, #light, #name1, #name2', { opacity: 1, duration: 0.3 }, average - 0.1 );

	tl.to( '#dark', { opacity: 1, duration: 0.3 }, d.cue( 'the result is too dark' ) );
	tl.show( '#step0', convert, { y: 20 } );
	tl.show( '#step1', d.cue( 'do the math on real light' ), { y: 20 } );
	tl.show( '#step2', d.cue( 'then convert back' ), { y: 20 } );
	tl.pulse( '#light', d.cue( 'then convert back', 0.5 ), { amount: 1.04 } );
	tl.hide( '#step0, #step1, #step2', d.end - 0.2 );
	tl.to( '#dark', { opacity: 0, duration: 0.3 }, d.end - 0.2 );

}
