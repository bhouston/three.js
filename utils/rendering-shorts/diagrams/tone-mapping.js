// A ramp of scene light, each step twice the one before it, from a sixteenth of what the display can show to sixteen
// times it, shown twice: clipped at 1, and tone mapped with the Reinhard curve x / ( 1 + x ). Then the two curves, scene
// light across and the display value up, and where tone mapping sits in a frame. Every swatch is the curve's value,
// encoded to sRGB.

import { C, AREA, arrow, group, line, path, rect, text } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const clip = ( x ) => Math.min( x, 1 ), reinhard = ( x ) => x / ( 1 + x );

const STOPS = [ - 4, - 3, - 2, - 1, 0, 1, 2, 3, 4 ], LIGHT = STOPS.map( ( stop ) => 2 ** stop ); // the ramp
const CELL = AREA.w / LIGHT.length, H = 150;

const grey = ( v ) => `rgb(${ Array( 3 ).fill( Math.round( encode( v ) * 255 ) ).join( ',' ) })`;
const name = ( stop ) => stop < 0 ? `1/${ 2 ** - stop }` : String( 2 ** stop );

export default function ( d ) {

	const { tl } = d, Y1 = 590, Y2 = 850;

	// what the narration says of the two curves
	const over = LIGHT.filter( ( x ) => x >= 1 );
	if ( new Set( over.map( ( x ) => grey( clip( x ) ) ) ).size !== 1 || over.length < 3 ) throw new Error( 'tone-mapping: clipping does not flatten the bright steps.' );
	if ( new Set( LIGHT.map( ( x ) => grey( reinhard( x ) ) ) ).size !== LIGHT.length || reinhard( LIGHT.at( - 1 ) ) >= 1 ) throw new Error( 'tone-mapping: the curve does not keep the bright steps apart.' );
	if ( reinhard( 0.01 ) / 0.01 < 0.99 ) throw new Error( 'tone-mapping: the curve does not keep the darks.' );

	const row = ( id, y, map ) => group( id, [
		LIGHT.map( ( x, i ) => rect( AREA.x + i * CELL, y, CELL + 0.5, H, { fill: grey( map( x ) ) } ) ),
		rect( AREA.x, y, AREA.w, H, { stroke: C.ink, sw: 5 } ),
	] );

	const first = LIGHT.findIndex( ( x ) => x >= 1 ), edge = AREA.x + first * CELL;

	d.add(
		rect( AREA.x - 20, Y1 - 80, AREA.w + 40, Y2 + H + 90 - Y1 + 80, { fill: C.ground, opacity: 0.88, rx: 16 } ), // the grid of the theme is kept away from the text
		group( 'clipped', [ row( 'row1', Y1, clip ), text( AREA.x, Y1 - 22, 'clipped', { size: 44, weight: 700 } ) ] ),
		group( 'mapped', [ row( 'row2', Y2, reinhard ), text( AREA.x, Y2 - 22, 'tone mapped', { size: 44, weight: 700, fill: C.sun } ) ] ),
		group( 'scale', [
			...[ 0, first, LIGHT.length - 1 ].map( ( i ) => text( AREA.x + ( i + 0.5 ) * CELL, Y2 + H + 50, name( STOPS[ i ] ), { size: 40, weight: 700, anchor: 'middle' } ) ),
			text( AREA.x + ( first + LIGHT.length ) / 2 * CELL, Y2 + H + 50, 'scene light', { size: 36, anchor: 'middle' } ),
		] ),
		group( 'flat', [
			rect( edge, Y1 - 7, AREA.right - edge, H + 14, { stroke: C.warn, sw: 9, rx: 6 } ),
			text( AREA.right, Y1 - 22, 'all the same', { size: 44, weight: 700, anchor: 'end', fill: C.warn } ),
		] ),
		group( 'max', [
			line( edge + CELL / 2, Y1 - 60, edge + CELL / 2, Y2 + H + 8, { stroke: C.bounce, sw: 6, dash: '14 10' } ),
			text( edge + CELL / 2 + 18, Y1 + H + 62, 'display maximum', { size: 40, weight: 700, fill: C.bounce } ),
		] ),
	);

	// the two curves: scene light across, the display value up
	const X = 150, Y = 1090, SX = 100, SY = 500, END = 8, px = ( v ) => X + v * SX, py = ( v ) => Y - v * SY;
	const plot = ( map ) => 'M ' + Array.from( { length: 81 }, ( _, i ) => `${ px( i / 80 * END ).toFixed( 1 ) } ${ py( map( i / 80 * END ) ).toFixed( 1 ) }` ).join( ' L ' );

	d.add( group( 'plot', [
		rect( AREA.x - 20, 510, AREA.w + 40, 690, { fill: C.ground, opacity: 0.88, rx: 16 } ),
		path( `M ${ X } ${ py( 1 ) - 60 } V ${ Y } H ${ px( END ) }`, { stroke: C.ink, sw: 5 } ),
		text( px( END ), Y + 50, 'scene light', { size: 40, anchor: 'end' } ),
		text( X + 16, py( 1 ) - 66, 'display', { size: 40 } ),
		text( X - 16, py( 1 ) + 14, '1', { size: 40, weight: 700, anchor: 'end' } ),
		text( px( 1 ), Y + 50, '1', { size: 40, weight: 700, anchor: 'middle' } ),
		path( plot( clip ), { stroke: C.warn, sw: 8 } ),
		text( px( 4.6 ), py( 1 ) - 22, 'clipped', { size: 44, weight: 700, fill: C.warn } ),
		path( plot( reinhard ), { id: 'curve', stroke: C.sun, sw: 10, draw: true } ),
		text( px( 4.6 ), py( reinhard( 4.6 ) ) + 64, 'Reinhard', { id: 'reinhard', size: 44, weight: 700, fill: C.sun } ),
		group( 'darks', [ `<circle cx="${ px( 0.12 ) }" cy="${ py( 0.11 ) }" r="52" fill="none" stroke="${ C.good }" stroke-width="7" />`, text( px( 0.12 ) + 70, py( 0.11 ) + 4, 'kept', { size: 44, weight: 700, fill: C.good } ) ] ),
		group( 'roll', [ arrow( px( 2.6 ), py( 0.44 ), px( 2.6 ), py( reinhard( 2.6 ) ) + 16, { stroke: C.bounce, sw: 7, head: 26 } ), text( px( 2.6 ), py( 0.44 ) + 52, 'rolled off', { size: 44, weight: 700, anchor: 'middle', fill: C.bounce } ) ] ),
	] ) );

	// where it runs
	const CHIPS = [[ 'lighting', C.ink ], [ 'tone mapping', C.sun ], [ 'sRGB', C.ink ]], W = 270, GAP = 45, TOP = 1090;

	d.add( CHIPS.map( ( [ label, fill ], i ) => group( `chip${ i }`, [
		rect( AREA.x + i * ( W + GAP ), TOP, W, 100, { fill, rx: 14 } ),
		text( AREA.x + i * ( W + GAP ) + W / 2, TOP + 64, label, { size: 32, weight: 700, anchor: 'middle', fill: C.ground } ),
		i > 0 ? arrow( AREA.x + i * ( W + GAP ) - GAP + 4, TOP + 50, AREA.x + i * ( W + GAP ) - 4, TOP + 50, { stroke: C.ink, sw: 7, head: 20 } ) : '',
	] ) ) );

	const far = d.cue( 'with values far above' ), clipThem = d.cue( 'Clip them' ), mapping = d.cue( 'Tone mapping is' ), curve = d.cue( 'a curve that' ), runs = d.cue( 'It runs' );

	tl.set( '#flat, #max', { opacity: 0 }, 0 );
	tl.to( '#max', { opacity: 1, duration: 0.4 }, far );

	// clipping, then tone mapping
	tl.to( '#mapped', { opacity: 0.2, duration: 0.3 }, clipThem );
	tl.to( '#max', { opacity: 0, duration: 0.3 }, clipThem );
	tl.to( '#flat', { opacity: 1, duration: 0.3 }, d.cue( 'the same flat white' ) );
	tl.to( '#mapped', { opacity: 1, duration: 0.3 }, mapping );
	tl.to( '#clipped, #flat', { opacity: 0.2, duration: 0.3 }, mapping );
	tl.pulse( '#row2', d.cue( 'squeezes' ), { amount: 1.03 } );

	// the curves take the place of the rows
	tl.to( '#clipped, #flat, #mapped, #scale', { opacity: 0, duration: 0.3 }, curve - 0.3 );
	tl.show( '#plot', curve );
	tl.draw( '#curve', curve + 0.1, { duration: 1 } );
	tl.show( '#reinhard', curve + 1 );
	tl.show( '#darks', d.cue( 'nearly as they are' ), { scale: 1.3 } );
	tl.show( '#roll', d.cue( 'rolls the highlights' ) );

	// the order of a frame, under the rows
	tl.hide( '#plot', runs - 0.3 );
	tl.to( '#clipped, #mapped', { opacity: 1, duration: 0.3 }, runs - 0.1 );
	tl.show( '#chip1', runs, { y: 20 } );
	tl.show( '#chip0', d.cue( 'after lighting' ), { y: 20 } );
	tl.show( '#chip2', d.cue( 'before the sRGB' ), { y: 20 } );

	// back to the first picture
	tl.hide( '#chip0, #chip1, #chip2', d.end - 0.2 );
	tl.to( '#scale', { opacity: 1, duration: 0.3 }, d.end );

}
