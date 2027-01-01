// A log axis of luminance from moonlight to sunlight, with the window of it that a display shows, and a room with a
// window onto a sunlit street. Every surface of the scene has a luminance in candelas per square metre; a picture of
// it is those values times the exposure, clipped at white and encoded to sRGB. The window on the axis ends at the
// luminance that the exposure maps to white.

import { C, AREA, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const shade = ( rgb, luminance, white ) => rgb.map( ( v ) => encode( Math.min( 1, v * luminance / white ) ) );
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( v * 255 ) ).join( ',' ) })`;

// the scene, in a unit square: [ points, tint, luminance in cd/m², outside ]
const box = ( x0, y0, x1, y1 ) => [[ x0, y0 ], [ x1, y0 ], [ x1, y1 ], [ x0, y1 ]];
const SCENE = [
	[ box( 0, 0, 1, 1 ), [ 1, 0.85, 0.68 ], 20, false ], // the wall
	[ box( 0, 0.8, 1, 1 ), [ 0.8, 0.55, 0.35 ], 9, false ], // the floor
	[ box( 0.5, 0.1, 0.94, 0.68 ), [ 0.55, 0.78, 1 ], 8000, true ], // the sky, through the window
	[ box( 0.5, 0.52, 0.94, 0.68 ), [ 0.95, 0.9, 0.8 ], 6000, true ], // the street
	[ box( 0.54, 0.22, 0.68, 0.56 ), [ 1, 0.85, 0.7 ], 5000, true ], // a house in the sun
	[ box( 0.68, 0.3, 0.76, 0.56 ), [ 0.75, 0.7, 0.75 ], 900, true ], // its side in shade
	[[[ 0.8, 0.56 ], [ 0.84, 0.3 ], [ 0.9, 0.56 ]], [ 0.35, 0.75, 0.3 ], 1500, true ], // a tree
	[ box( 0.71, 0.1, 0.73, 0.68 ), [ 0.7, 0.5, 0.35 ], 6, false ], // the bars of the window
	[ box( 0.5, 0.38, 0.94, 0.41 ), [ 0.7, 0.5, 0.35 ], 6, false ],
	[ box( 0.08, 0.14, 0.3, 0.4 ), [ 0.5, 0.7, 0.9 ], 14, false ], // a picture on the wall
	[ box( 0.12, 0.19, 0.26, 0.35 ), [ 0.95, 0.6, 0.4 ], 24, false ],
	[ box( 0.06, 0.62, 0.42, 0.9 ), [ 0.85, 0.3, 0.3 ], 12, false ], // a sofa
	[ box( 0.06, 0.5, 0.42, 0.66 ), [ 0.85, 0.3, 0.3 ], 16, false ],
	[[[ 0.2, 0.5 ], [ 0.22, 0.42 ], [ 0.28, 0.42 ], [ 0.3, 0.5 ]], [ 1, 0.8, 0.5 ], 150, false ], // a lamp behind it
];

const ROOM = 40, STREET = ROOM * 2 ** 8; // the luminance that is white, with the exposure set for each
const VISIBLE = 0.004; // of white: below it a standard display shows next to nothing (sRGB encodes it under 5 %)

// the axis: luminance in cd/m², from 0.01 to 100,000
const DECADE = AREA.w / 7, px = ( luminance ) => AREA.x + ( Math.log10( luminance ) + 2 ) * DECADE, WIDTH = - Math.log10( VISIBLE ) * DECADE;
const MARKS = [[ 'moonlight', 0.1 ], [ 'lamp-lit room', 20 ], [ 'sunlight', 8000 ]];

export default function ( d ) {

	const { tl } = d;

	// what the narration says, of the scene as drawn
	const inside = SCENE.filter( ( shape ) => ! shape[ 3 ] ), outside = SCENE.filter( ( shape ) => shape[ 3 ] );

	if ( Math.max( ...inside.flatMap( ( [ , rgb, luminance ] ) => shade( rgb, luminance, STREET ) ) ) > 0.2 ) throw new Error( 'exposure: the interior does not go black when the exposure is set for the street.' );
	if ( Math.min( ...outside.flatMap( ( [ , rgb, luminance ] ) => shade( rgb, luminance, ROOM ) ) ) < 0.999 ) throw new Error( 'exposure: the window does not blow out to white when the exposure is set for the room.' );
	if ( Math.min( ...outside.flatMap( ( [ , rgb, luminance ] ) => shade( rgb, luminance, STREET ) ) ) < 0.2 || Math.max( ...outside.flatMap( ( [ , rgb, luminance ] ) => rgb.map( ( v ) => v * luminance / STREET ) ) ) > 1 ) throw new Error( 'exposure: the street is not well exposed.' );

	const picture = ( id, y, h, white, label ) => group( id, [
		SCENE.map( ( [ points, rgb, luminance ] ) => polygon( points.map( ( [ u, v ] ) => [ AREA.x + u * AREA.w, y + v * h ] ), { fill: css( shade( rgb, luminance, white ) ) } ) ),
		rect( AREA.x, y, AREA.w, h, { stroke: C.ink, sw: 5 } ),
		label ? [ rect( AREA.x + 16, y + h - 78, label.length * 23 + 40, 62, { fill: C.ground, rx: 10 } ), text( AREA.x + 36, y + h - 34, label, { size: 38, weight: 700 } ) ] : '',
	] );

	const Y1 = 660, Y2 = 940, SH = 240, LH = 380; // the two strips, and the height of the larger picture between them

	d.add(
		rect( AREA.x - 20, 425, AREA.w + 40, 215, { id: 'plate', fill: C.ground, opacity: 0.9, rx: 16 } ), // the grid of the theme is kept away from the text
		group( 'strips', [ picture( 'strip-street', Y1, SH, STREET, 'set for the street' ), picture( 'strip-room', Y2, SH, ROOM, 'set for the room' ) ] ),
	);

	// the larger picture, at each exposure it is shown at
	const LIVE = [ ROOM, ROOM * 2 ** 4, STREET, STREET / 2 ];

	d.add( LIVE.map( ( white, i ) => picture( `live${ i }`, Y1, LH, white ) ) );

	const plate = ( x, y, label ) => [ rect( x, y, label.length * 23 + 40, 62, { fill: C.ground, rx: 10 } ), text( x + 20, y + 44, label, { size: 38, weight: 700, fill: C.sun } ) ];

	d.add( group( 'values', [ plate( AREA.x + 40, Y1 + 170, '20 cd/m²' ), plate( AREA.x + 480, Y1 + 46, '8,000 cd/m²' ) ] ) );

	// the axis, and the window of it that is shown
	const AY = 560;

	d.add(
		group( 'axis', [
			line( AREA.x, AY, AREA.right, AY, { stroke: C.dim, sw: 5 } ),
			Array.from( { length: 8 }, ( _, i ) => line( AREA.x + i * DECADE, AY - 14, AREA.x + i * DECADE, AY + 14, { stroke: C.dim, sw: 5 } ) ),
			MARKS.map( ( [ label, luminance ] ) => [ circle( px( luminance ), AY, 13, { fill: C.sun } ), text( px( luminance ), AY - 62, label, { size: 36, weight: 700, anchor: 'middle' } ) ] ),
		] ),
		group( 'window', [
			rect( px( ROOM ) - WIDTH, AY - 40, WIDTH, 80, { id: 'window-box', fill: C.bounce, 'fill-opacity': 0.25, stroke: C.bounce, sw: 6, rx: 6 } ),
			text( px( ROOM ) - WIDTH / 2, AY + 74, 'display', { id: 'window-name', size: 38, weight: 700, anchor: 'middle', fill: C.bounce } ),
		] ),
	);

	// the three settings of a camera, and the one of a renderer
	const chip = ( id, i, label ) => group( id, [ rect( AREA.x + i * 310, 1080, 280, 100, { fill: C.bounce, rx: 14 } ), text( AREA.x + i * 310 + 140, 1144, label, { size: 38, weight: 700, anchor: 'middle', fill: C.ground } ) ] );
	const note = ( id, label ) => group( id, [ rect( AREA.x, 1080, AREA.w, 100, { fill: C.ground, stroke: C.sun, sw: 5, rx: 14 } ), text( AREA.cx, 1146, label, { size: 46, weight: 700, anchor: 'middle', fill: C.sun } ) ] );

	d.add( chip( 'chip0', 0, 'aperture' ), chip( 'chip1', 1, 'shutter' ), chip( 'chip2', 2, 'sensitivity' ), note( 'scales', 'image × exposure' ), note( 'stop', '1 stop = × 2' ) );

	const computes = d.cue( 'A physically based renderer' ), narrow = d.cue( 'a display can show only' ), chooses = d.cue( 'Exposure is the single multiplier' );
	const renderer = d.cue( 'A renderer just scales' ), stops = d.cue( 'Each stop doubles' ), halves = d.cue( 'or halves it' ), street = d.cue( 'Set it for the sunlit street' ), room = d.cue( 'Set it for the room' );

	// moves the window to end at the luminance that is white, and shows the larger picture at that exposure
	let shown = 0;

	const expose = ( white, at, duration, live = null ) => {

		tl.to( '#window-box', { attr: { x: px( white ) - WIDTH }, duration, ease: 'power2.inOut' }, at );
		tl.to( '#window-name', { attr: { x: px( white ) - WIDTH / 2 }, duration, ease: 'power2.inOut' }, at );

		if ( live === null ) return;

		tl.to( `#live${ live }`, { opacity: 1, duration: duration / 2 }, at + duration / 4 );
		tl.to( `#live${ shown }`, { opacity: 0, duration: 0.1 }, at + duration * 0.75 ); // it is under the newer one, or fades with it
		shown = live;

	};

	tl.set( '#live0, #live1, #live2, #live3, #window', { opacity: 0 }, 0 );
	tl.show( '#plate, #axis', 0.3 );

	// the real values, and the part of them that a display shows
	tl.to( '#strips', { opacity: 0, duration: 0.3 }, computes - 0.3 );
	tl.to( '#live0', { opacity: 1, duration: 0.3 }, computes );
	tl.show( '#values', computes + 0.5 );
	tl.hide( '#values', narrow - 0.2 );
	tl.to( '#window', { opacity: 1, duration: 0.3 }, narrow );

	// LIVE is drawn in order, so a picture is over those before it: going down the list, the older one is taken away first
	expose( LIVE[ 1 ], chooses + 0.3, 0.9, 1 );
	expose( LIVE[ 2 ], chooses + 1.8, 0.9, 2 );

	tl.show( '#chip0', d.cue( 'aperture' ), { y: 20 } );
	tl.show( '#chip1', d.cue( 'shutter time' ), { y: 20 } );
	tl.show( '#chip2', d.cue( 'sensitivity' ), { y: 20 } );
	tl.hide( '#chip0, #chip1, #chip2', renderer - 0.3 );
	tl.show( '#scales', renderer );
	tl.hide( '#scales', stops - 0.3 );
	tl.show( '#stop', stops );

	// a stop up, and a stop down
	expose( LIVE[ 3 ], stops + 0.3, 0.5, 3 );
	tl.to( '#live2', { opacity: 1, duration: 0.01 }, halves - 0.05 );
	tl.to( '#live3', { opacity: 0, duration: 0.4 }, halves );
	expose( LIVE[ 2 ], halves, 0.5 );

	// the two pictures of the first frame, one at a time
	tl.hide( '#stop', street - 0.3 );
	tl.set( '#strip-room', { opacity: 0 }, street - 0.3 );
	tl.to( '#live2', { opacity: 0, duration: 0.3 }, street - 0.3 );
	tl.to( '#strips', { opacity: 1, duration: 0.3 }, street );
	expose( ROOM, room, 0.8 );
	tl.to( '#strip-room', { opacity: 1, duration: 0.4 }, room + 0.4 );

	tl.to( '#plate, #axis, #window', { opacity: 0, duration: 0.3 }, d.end - 0.2 );

}
