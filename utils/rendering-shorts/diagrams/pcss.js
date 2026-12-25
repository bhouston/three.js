// An area light, a blocker and the ground from the side. The lines from the two ends of the light past the edge of the
// blocker bound the penumbra; the ground below is shaded by the fraction of the light each point sees. The blocker is
// shown near the ground (a sharp edge) and high above it (a wide one), then the three steps of PCSS with the lengths
// of this picture. The shading, the lines and the width are computed.

import { C, AREA, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const UNIT = 65; // pixels in one unit of distance
const LIGHT = { y: 570, x0: 500, x1: 695 }, GROUND = 960, BAR = { x0: 120, x1: 560 }; // the blocker ends at x1
const HIGH = 700, LOW = 928; // the two heights of the blocker
const STRIP = 56, STEP = 10;
const LIT = [ 233, 226, 211 ], DARK = [ 38, 34, 30 ];

// The part of the light that the point x of the ground sees past the blocker at height y, and its fraction of the light.
function seen( x, y ) {

	const k = ( GROUND - y ) / ( GROUND - LIGHT.y ), hidden = [ x + ( BAR.x0 - x ) / k, x + ( BAR.x1 - x ) / k ]; // the light behind the blocker

	if ( hidden[ 0 ] > LIGHT.x0 ) throw new Error( 'pcss: light passes the far end of the blocker.' );

	const from = Math.min( LIGHT.x1, Math.max( LIGHT.x0, hidden[ 1 ] ) );

	return { from, fraction: ( LIGHT.x1 - from ) / ( LIGHT.x1 - LIGHT.x0 ) };

}

// Where the line from a point of the light past the edge of the blocker reaches the ground.
const reach = ( x, y ) => BAR.x1 + ( BAR.x1 - x ) * ( GROUND - y ) / ( y - LIGHT.y );

const shade = ( fraction ) => `rgb(${ DARK.map( ( v, k ) => Math.round( v + ( LIT[ k ] - v ) * fraction ) ).join( ',' ) })`;
const units = ( px ) => + ( px / UNIT ).toFixed( 2 );

export default function ( d ) {

	const { tl } = d;

	// the blocker at one height, the two lines past its edge and the ground it shades
	const scene = ( id, y ) => group( id, [
		...Array.from( { length: AREA.w / STEP }, ( _, i ) => rect( AREA.x + i * STEP, GROUND, STEP + 0.5, STRIP, { fill: shade( seen( AREA.x + ( i + 0.5 ) * STEP, y ).fraction ) } ) ),
		line( LIGHT.x1, LIGHT.y, reach( LIGHT.x1, y ), GROUND, { stroke: C.sun, sw: 4, dash: '14 10' } ),
		line( LIGHT.x0, LIGHT.y, reach( LIGHT.x0, y ), GROUND, { stroke: C.sun, sw: 4, dash: '14 10' } ),
		rect( BAR.x0, y - 12, BAR.x1 - BAR.x0, 24, { fill: C.ink, rx: 4 } ),
	] );

	const edges = [ reach( LIGHT.x1, HIGH ), reach( LIGHT.x0, HIGH ) ], sharp = reach( LIGHT.x0, LOW ) - reach( LIGHT.x1, LOW );
	const size = units( LIGHT.x1 - LIGHT.x0 ), blocker = units( HIGH - LIGHT.y ), receiver = units( GROUND - LIGHT.y ), width = ( receiver - blocker ) * size / blocker;

	if ( Math.abs( width - units( edges[ 1 ] - edges[ 0 ] ) ) > 1e-6 ) throw new Error( 'pcss: the estimate is not the width of the penumbra.' );
	if ( sharp * 10 > edges[ 1 ] - edges[ 0 ] ) throw new Error( 'pcss: the penumbra near contact is not sharp.' );

	d.add(
		scene( 'high', HIGH ), scene( 'low', LOW ),
		line( AREA.x, GROUND, AREA.right, GROUND, { stroke: C.ink, sw: 6 } ),
		group( 'light', [ rect( LIGHT.x0, LIGHT.y - 14, LIGHT.x1 - LIGHT.x0, 28, { fill: C.sun, rx: 8 } ), text( LIGHT.x1 + 24, LIGHT.y + 14, 'light', { size: 40, weight: 700, fill: C.sun } ) ] ),
	);

	// what a point of the ground sees of the light
	const fan = ( x, y ) => {

		const { from, fraction } = seen( x, y );

		if ( fraction === 0 ) {

			// its line to the middle of the light stops at the blocker
			const middle = ( LIGHT.x0 + LIGHT.x1 ) / 2, at = x + ( middle - x ) * ( GROUND - y - 12 ) / ( GROUND - LIGHT.y );
			return [ line( x, GROUND, at, y + 12, { stroke: C.warn, sw: 6 } ), circle( x, GROUND, 16, { fill: C.warn, stroke: C.ground, sw: 4 } ) ];

		}

		return [
			polygon( [[ x, GROUND ], [ from, LIGHT.y ], [ LIGHT.x1, LIGHT.y ]], { fill: C.good, 'fill-opacity': 0.4 } ),
			line( from, LIGHT.y, LIGHT.x1, LIGHT.y, { stroke: C.good, sw: 14 } ),
			circle( x, GROUND, 16, { fill: C.good, stroke: C.ground, sw: 4 } ),
		];

	};

	const part = ( edges[ 0 ] + edges[ 1 ] ) / 2, none = reach( LIGHT.x1, LOW ) - 90, all = reach( LIGHT.x0, LOW ) + 90;

	if ( seen( none, LOW ).fraction !== 0 || seen( all, LOW ).fraction !== 1 || Math.abs( seen( part, HIGH ).fraction - 0.5 ) > 0.01 ) throw new Error( 'pcss: the example points do not see none, all and half of the light.' );

	const bracket = ( x0, x1, y ) => path( `M ${ x0 } ${ y - 12 } v 12 H ${ x1 } v -12`, { stroke: C.sun, sw: 6 } );
	const span = ( x, y0, y1, stroke ) => path( `M ${ x - 16 } ${ y0 } h 32 M ${ x } ${ y0 } V ${ y1 } M ${ x - 16 } ${ y1 } h 32`, { stroke, sw: 6 } );

	d.add(
		group( 'seeLow', [ fan( none, LOW ), fan( all, LOW ), text( none, GROUND + STRIP + 50, 'none', { size: 40, weight: 700, anchor: 'middle', fill: C.warn } ), text( all, GROUND + STRIP + 50, 'all of it', { size: 40, weight: 700, anchor: 'middle', fill: C.good } ) ] ),
		group( 'seeHigh', fan( part, HIGH ) ),
		group( 'pen', bracket( edges[ 0 ], edges[ 1 ], GROUND + STRIP + 22 ) ),
		text( part, GROUND + STRIP + 66, 'penumbra', { id: 'penName', size: 40, weight: 700, anchor: 'middle', fill: C.sun } ),

		// the lengths of the estimate
		group( 'dimB', [ line( 230, LIGHT.y, LIGHT.x0 - 20, LIGHT.y, { stroke: C.faint, sw: 4, dash: '8 8' } ), span( 270, LIGHT.y, HIGH - 12, C.bounce ), text( 296, ( LIGHT.y + HIGH ) / 2 + 12, String( blocker ), { size: 48, weight: 700, fill: C.bounce } ) ] ),
		group( 'dimR', [
			span( 900, LIGHT.y, GROUND, C.ink ), text( 926, ( LIGHT.y + GROUND ) / 2 + 16, String( receiver ), { size: 48, weight: 700 } ),
			text( ( LIGHT.x0 + LIGHT.x1 ) / 2, LIGHT.y - 30, String( size ), { size: 48, weight: 700, anchor: 'middle', fill: C.sun } ),
		] ),
		text( part, GROUND + STRIP + 66, [ '( ', String( receiver ), ' − ', [ String( blocker ), C.bounce ], ' ) × ', [ String( size ), C.sun ], ' ÷ ', [ String( blocker ), C.bounce ], ' = ', [ String( + width.toFixed( 2 ) ), C.sun ]], { id: 'formula', size: 44, weight: 700, anchor: 'middle' } ),
	);

	// the three steps
	const chip = ( i, label, fill ) => group( `step${ i }`, [ rect( AREA.x + i * 306, 1122, 288, 76, { fill, rx: 12 } ), text( AREA.x + i * 306 + 144, 1173, label, { size: 36, weight: 700, anchor: 'middle', fill: C.ground } ) ] );

	d.add( chip( 0, 'find blockers', C.bounce ), chip( 1, 'estimate width', C.sun ), chip( 2, 'filter', C.good ) );

	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const low = ( at ) => [ off( '#high', at ), on( '#low', at ) ], high = ( at ) => [ off( '#low', at ), on( '#high', at ) ];
	const farther = d.cue( 'Farther away' ), steps = d.cue( 'Percentage closer soft shadows' ), wide = d.cue( 'estimate how wide' );

	tl.set( '#low, #seeLow, #seeHigh, #pen, #penName, #formula, #dimB, #dimR', { opacity: 0 }, 0 );

	// sharp near contact, blurry far from it
	low( d.cue( 'sharp where' ) );
	high( d.cue( 'blurry far' ) );
	tl.pulse( '#light', d.cue( 'the light has a size' ), { amount: 1.25 } );

	// what a point sees
	low( d.cue( 'Near contact' ) );
	on( '#seeLow', d.cue( 'a point sees' ) );
	off( '#seeLow', farther - 0.3 );
	high( farther );
	on( '#seeHigh', d.cue( 'it can see part' ) );
	on( '#pen, #penName', d.cue( 'that soft zone' ) );
	off( '#seeHigh', steps );

	// the three steps
	tl.show( '#step0', d.cue( 'Search the shadow map' ), { y: 20 } );
	on( '#dimB', d.cue( 'average their depth' ) );
	tl.show( '#step1', d.cue( 'From that distance' ), { y: 20 } );
	on( '#dimR', d.cue( 'From that distance', 0.3 ) );
	off( '#penName', wide - 0.3 );
	on( '#formula', wide );
	tl.show( '#step2', d.cue( 'Then filter' ), { y: 20 } );
	tl.pulse( '#pen', d.cue( 'by that width' ), { amount: 1.1 } );
	tl.hide( '#step0, #step1, #step2', d.end - 0.2 );
	off( '#pen, #formula, #dimB, #dimR', d.end - 0.2 );

}
