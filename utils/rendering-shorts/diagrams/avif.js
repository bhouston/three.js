// AVIF. A dark ramp quantised to 8 and to 10 bits, its contrast stretched so that the steps can be seen: four times
// the codes, a quarter of the step. Then the PQ curve of SMPTE ST 2084, which turns a signal into the nits of a
// screen: half of the signal is spent below 100 nits, so the values are not proportional to light. The bars of the
// file sizes are the "often half" of the narration, not a measurement. Below, the spec card of the image-format shorts.

import { C, AREA, group, line, path, rect, text } from '../shared/draw.js';

// SMPTE ST 2084: nits to the signal, 0 to 1
const M1 = 2610 / 16384, M2 = 2523 / 4096 * 128, C1 = 3424 / 4096, C2 = 2413 / 4096 * 32, C3 = 2392 / 4096 * 32;
const pqInverse = ( nits ) => ( ( C1 + C2 * ( nits / 10000 ) ** M1 ) / ( 1 + C3 * ( nits / 10000 ) ** M1 ) ) ** M2;

const COLUMNS = 32, BASE = 40, SPAN = 8; // the ramp: its columns, and the 8-bit codes it starts at and runs over
const HALF = 0.5; // an AVIF against a JPEG, as the narration has it

// The spec card of the image-format shorts: four chips, each a label and its value.
function card( chips ) {

	const W = 213, Y = 1080, H = 120;

	return chips.map( ( [ key, label, value, ok ], i ) => {

		const x = AREA.x + i * ( W + 16 );

		return [
			rect( x, Y, W, H, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
			text( x + W / 2, Y + 46, label, { size: 34, weight: 700, anchor: 'middle', fill: C.dim } ),
			text( x + W / 2, Y + 98, value, { id: 'v-' + key, size: 38, weight: 700, anchor: 'middle', fill: ok ? C.good : C.warn } ),
		];

	} );

}

export default function ( d ) {

	const { tl } = d;

	// the ramp, stored at a number of bits, and shown with its range stretched over the screen
	const ramp = ( bits ) => Array.from( { length: COLUMNS }, ( _, i ) => {

		const value = ( BASE - 0.5 + SPAN * ( i + 0.5 ) / COLUMNS ) / 255, top = 2 ** bits - 1;
		return Math.round( value * top ) / top;

	} );
	const levels = ( values ) => new Set( values ).size;
	const r8 = ramp( 8 ), r10 = ramp( 10 );

	if ( levels( r8 ) !== SPAN || levels( r10 ) < 3.9 * levels( r8 ) ) throw new Error( 'avif: ten bits do not give four times the steps.' );

	const signal = pqInverse( 100 );
	if ( Math.abs( signal - 0.508 ) > 0.005 ) throw new Error( 'avif: PQ does not spend half of its signal below 100 nits.' );

	const W = AREA.w / COLUMNS, shown = ( v ) => {

		const t = ( v * 255 - BASE + 1 ) / ( SPAN + 1 );
		return `rgb(${ [ 20 + 70 * t, 40 + 130 * t, 90 + 160 * t ].map( Math.round ).join( ',' ) })`;

	};

	const band = ( id, y, values, name, fill ) => group( id, [
		text( AREA.x, y - 18, name, { size: 46, weight: 700, fill } ),
		values.map( ( v, i ) => rect( AREA.x + i * W, y, W + 0.6, 150, { fill: shown( v ) } ) ),
		rect( AREA.x, y, AREA.w, 150, { stroke: C.ink, sw: 4 } ),
	] );

	// the PQ curve, light on a log axis
	const PX = 130, PY = 1010, PW = 430, PH = 370, LOW = 0.1;
	const nx = ( nits ) => PX + ( Math.log10( nits ) - Math.log10( LOW ) ) / ( 4 - Math.log10( LOW ) ) * PW;
	const curve = Array.from( { length: 81 }, ( _, i ) => LOW * ( 10000 / LOW ) ** ( i / 80 ) ).map( ( nits ) => `${ nx( nits ).toFixed( 1 ) } ${ ( PY - pqInverse( nits ) * PH ).toFixed( 1 ) }` );
	const BX = AREA.x + 170, BW = AREA.w - 170;

	d.add(
		group( 'bands', [
			band( 'b8', 660, r8, '8 bits', C.warn ), band( 'b10', 890, r10, '10 bits', C.good ),
			text( AREA.right, 642, 'contrast stretched', { size: 36, anchor: 'end', fill: C.dim } ),
		] ),
		group( 'size', [
			text( AREA.x, 640, 'same quality', { size: 40, weight: 700, fill: C.dim } ),
			text( AREA.x, 740, 'JPEG', { size: 46, weight: 700 } ), rect( BX, 686, BW, 80, { fill: C.dim, rx: 8 } ),
			text( AREA.x, 880, 'AVIF', { size: 46, weight: 700, fill: C.sun } ), rect( BX, 826, BW * HALF, 80, { fill: C.sun, rx: 8 } ),
		] ),
		group( 'pq', [
			text( PX, 600, 'PQ curve', { size: 46, weight: 700, fill: C.sun } ),
			path( `M ${ PX } ${ PY - PH - 16 } V ${ PY } H ${ PX + PW + 10 }`, { stroke: C.ink, sw: 5 } ),
			path( `M ${ PX } ${ PY - signal * PH } H ${ nx( 100 ) } V ${ PY }`, { stroke: C.dim, sw: 4, dash: '12 9' } ),
			path( 'M ' + curve.join( ' L ' ), { stroke: C.sun, sw: 9 } ),
			text( PX + 16, PY - PH + 18, 'signal', { size: 36, fill: C.dim } ),
			text( nx( 100 ) + 30, PY + 44, '100 nits', { size: 36, anchor: 'end', fill: C.dim } ),
			text( PX + PW + 10, PY + 44, '10,000', { size: 36, anchor: 'end', fill: C.dim } ),
		] ),
		group( 'screen', [
			line( 590, 730, 672, 700, { stroke: C.good, sw: 7 } ), path( 'M 654 690 L 680 697 L 662 718', { stroke: C.good, sw: 7 } ),
			rect( 710, 610, 260, 160, { stroke: C.good, sw: 7, rx: 12 } ), line( 840, 770, 840, 800, { stroke: C.good, sw: 7 } ), line( 780, 800, 900, 800, { stroke: C.good, sw: 7 } ),
			text( 840, 706, 'screen', { size: 44, weight: 700, anchor: 'middle', fill: C.good } ),
		] ),
		group( 'light', [
			line( 590, 880, 672, 920, { stroke: C.warn, sw: 7 } ), path( 'M 664 898 L 680 924 L 652 926', { stroke: C.warn, sw: 7 } ),
			path( 'M 606 872 L 650 926 M 650 872 L 606 926', { stroke: C.warn, sw: 9 } ),
			text( 840, 936, 'lighting', { size: 44, weight: 700, anchor: 'middle', fill: C.warn } ),
			text( 840, 986, 'needs linear', { size: 36, anchor: 'middle', fill: C.dim } ),
		] ),
		card( [[ 'alpha', 'ALPHA', 'yes', true ], [ 'bits', 'BITS', '10 or 12', true ], [ 'hdr', 'HDR', 'screens', true ], [ 'use', 'USED FOR', 'colour', true ]] ),
	);

	const small = d.cue( 'it has the strongest' ), depth = d.cue( 'ten or twelve bits' ), kind = d.cue( 'HDR encoded for a screen' );
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );
	const chip = ( key, at ) => {

		fade( '#v-' + key, 1, at );
		tl.pulse( '#v-' + key, at, { amount: 1.3 } );

	};

	tl.set( '#size, #pq, #screen, #light', { opacity: 0 }, 0 );
	fade( '#v-alpha, #v-bits, #v-hdr, #v-use', 0, 1.8 );

	// the smallest files
	fade( '#bands', 0, small - 0.3 );
	fade( '#size', 1, small );
	chip( 'alpha', d.cue( 'It supports an alpha' ) + 0.6 );

	// more bits, finer steps
	fade( '#size', 0, depth - 0.3 );
	fade( '#bands', 1, depth );
	chip( 'bits', depth + 0.3 );
	tl.pulse( '#b10', d.cue( 'That extra depth' ), { amount: 1.04 } );

	// HDR, but encoded for a screen
	fade( '#bands', 0, kind - 0.3 );
	fade( '#pq', 1, kind );
	fade( '#screen', 1, d.cue( 'that televisions use' ) - 0.4 );
	chip( 'hdr', d.cue( 'that televisions use' ) );
	fade( '#light', 1, d.cue( 'not linear scene light' ) );
	chip( 'use', d.cue( 'Use it for colour' ) );

	// back to the first picture
	fade( '#pq, #screen, #light', 0, d.end - 0.2 );
	fade( '#bands', 1, d.end + 0.1 );

}
