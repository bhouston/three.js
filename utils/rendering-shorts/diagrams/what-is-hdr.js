// A scale of brightness in nits, on a log axis, with the range of a standard display and of an HDR display as two
// bars. Both reach paper white with the same ramp (each step is the grey an sRGB screen shows for that light); the HDR
// bar goes on past it, and that part is the headroom. The paper, the lamp and the sun are where each display puts them.

import { C, AREA, group, line, rect, text } from '../shared/draw.js';

const WHITE = 100, PEAK = 1000; // nits: the reference white of standard video, and the peak of a common HDR display
const LAMP = 400; // where a lamp might be put in the headroom: it depends on the picture

const DECADE = 290, STEP = 0.25; // pixels for ten times the light, and the decades of one step of a ramp
const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const px = ( nits ) => AREA.x + Math.log10( nits ) * DECADE;

export default function ( d ) {

	const { tl } = d, Y1 = 660, Y2 = 920, H = 110, edge = px( WHITE );

	if ( PEAK / WHITE < 4 ) throw new Error( 'what-is-hdr: the HDR display is not many times brighter than paper white.' );

	// from 1 nit to paper white, as an sRGB screen shows it
	const ramp = ( y ) => Array.from( { length: Math.log10( WHITE ) / STEP }, ( _, i ) => {

		const grey = Math.round( encode( 10 ** ( ( i + 1 ) * STEP ) / WHITE ) * 255 );
		return rect( AREA.x + i * STEP * DECADE, y, STEP * DECADE + 0.6, H, { fill: `rgb(${ grey },${ grey },${ grey })` } );

	} );

	const pin = ( id, nits, y, label ) => group( id, [
		line( px( nits ), y + H + 6, px( nits ), y + H + 24, { stroke: C.ink, sw: 6 } ),
		text( Math.min( px( nits ), AREA.right - 34 ), y + H + 66, label, { size: 38, weight: 700, anchor: 'middle' } ),
	] );

	d.add(
		rect( AREA.x - 20, 530, AREA.w + 40, 670, { fill: C.ground, opacity: 0.9, rx: 16 } ), // the grid of the theme is kept away from the text
		group( 'sdr', [
			text( AREA.x, Y1 - 20, 'standard', { size: 44, weight: 700 } ),
			ramp( Y1 ), rect( AREA.x, Y1, edge - AREA.x, H, { stroke: C.ink, sw: 5 } ),
			group( 'sdr-pins', [ text( edge + 26, Y1 + 46, 'paper = lamp', { size: 38, weight: 700 } ), text( edge + 26, Y1 + 94, '= sun', { size: 38, weight: 700 } ) ] ),
		] ),
		group( 'hdr', [
			text( AREA.x, Y2 - 20, 'HDR', { size: 44, weight: 700, fill: C.sun } ),
			ramp( Y2 ),
			group( 'headroom', [
				rect( edge, Y2, px( PEAK ) - edge, H, { fill: C.sun } ),
				text( ( edge + px( PEAK ) ) / 2, Y2 + H / 2 + 14, 'headroom', { size: 42, weight: 700, anchor: 'middle', fill: C.ground } ),
			] ),
			rect( AREA.x, Y2, px( PEAK ) - AREA.x, H, { stroke: C.ink, sw: 5 } ),
			pin( 'pin-paper', WHITE, Y2, 'paper' ), pin( 'pin-lamp', LAMP, Y2, 'lamp' ), pin( 'pin-sun', PEAK, Y2, 'sun' ),
		] ),
		group( 'white', [
			line( edge, 600, edge, Y2 + H, { stroke: C.bounce, sw: 6, dash: '14 10' } ),
			text( edge, 584, 'paper white', { size: 40, weight: 700, anchor: 'middle', fill: C.bounce } ),
		] ),
		group( 'axis', [
			line( AREA.x, 1120, AREA.right, 1120, { stroke: C.dim, sw: 5 } ),
			...[ 1, 10, 100, 1000 ].map( ( nits ) => line( px( nits ), 1120, px( nits ), 1136, { stroke: C.dim, sw: 5 } ) ),
			text( px( 1 ), 1180, '1', { size: 38, fill: C.dim } ),
			text( px( 10 ), 1180, '10', { size: 38, anchor: 'middle', fill: C.dim } ),
			text( px( 100 ), 1180, '100', { size: 38, anchor: 'middle', fill: C.dim } ),
			text( AREA.right, 1180, '1,000 nits', { size: 38, anchor: 'end', fill: C.dim } ),
		] ),
	);

	const standard = d.cue( 'A standard display' ), hdr = d.cue( 'An HDR display' );

	tl.pulse( '#headroom', d.cue( 'More light' ), { amount: 1.08 } );

	// the standard display: everything bright is the same white
	tl.to( '#hdr', { opacity: 0.15, duration: 0.3 }, standard );
	tl.to( '#sdr-pins, #pin-lamp, #pin-sun', { opacity: 0, duration: 0.3 }, standard );
	tl.pulse( '#white', d.cue( 'white on a page' ), { amount: 1.06 } );
	tl.to( '#sdr-pins', { opacity: 1, duration: 0.3 }, d.cue( 'So the sun' ) );

	// the HDR display: the range past paper white
	tl.to( '#hdr', { opacity: 1, duration: 0.3 }, hdr );
	tl.to( '#sdr', { opacity: 0.3, duration: 0.3 }, hdr );
	tl.pulse( '#headroom', d.cue( 'called headroom' ), { amount: 1.1 } );
	tl.to( '#pin-lamp', { opacity: 1, duration: 0.3 }, d.cue( 'sparks' ) );
	tl.to( '#pin-sun', { opacity: 1, duration: 0.3 }, d.cue( 'the sky' ) );

	// the same picture up to white
	tl.to( '#sdr', { opacity: 1, duration: 0.3 }, d.cue( 'The picture is not' ) );
	tl.pulse( '#white', d.cue( 'not brighter overall' ), { amount: 1.06 } );
	tl.pulse( '#pin-lamp, #pin-sun', d.cue( 'brighter than white things' ), { amount: 1.3 } );

}
