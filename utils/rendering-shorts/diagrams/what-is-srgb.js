// One dark-to-bright ramp stored with 16 levels in two ways: in even steps of light, where the darks break into bands,
// and in even steps of the sRGB number. Then the same step of light in the dark and in the bright, and the sRGB curve
// (light across, the stored number up) with the 16 levels carried through it. All of it is computed with the sRGB
// transfer functions; 16 levels stand in for the 256 of a real channel, to make the steps visible, and are labelled so.

import { C, AREA, group, path, rect, text } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055; // light to the stored number
const decode = ( v ) => v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4; // and back

const LEVELS = 16, TOP = LEVELS - 1, COLUMNS = 300;
const quantize = ( v ) => Math.round( v * TOP ) / TOP;
const grey = ( stored ) => `rgb(${ Array( 3 ).fill( Math.round( stored * 255 ) ).join( ',' ) })`;

// What is shown at `s` of the ramp, whose stored number rises evenly, when it is kept as one of 16 levels of light, or of the number.
const asLight = ( s ) => encode( quantize( decode( s ) ) );
const asNumber = ( s ) => quantize( s );

// The bands of a ramp: runs of columns that show the same grey.
function bands( shown ) {

	const runs = [];

	for ( let i = 0; i < COLUMNS; i ++ ) {

		const value = shown( ( i + 0.5 ) / COLUMNS );

		if ( runs.length > 0 && runs.at( - 1 ).value === value ) runs.at( - 1 ).to = i + 1;
		else runs.push( { value, from: i, to: i + 1 } );

	}

	return runs;

}

export default function ( d ) {

	const { tl } = d, light = bands( asLight ), number = bands( asNumber );

	// the dark half of the ramp: how many levels each way has for it, and its largest jump
	const dark = ( runs ) => runs.filter( ( run ) => run.from < COLUMNS / 2 );
	const jump = ( runs ) => Math.max( ...dark( runs ).slice( 1 ).map( ( run, i ) => run.value - dark( runs )[ i ].value ) );

	if ( dark( light ).length * 2 > dark( number ).length || jump( light ) < 3 * jump( number ) ) throw new Error( 'what-is-srgb: storing light does not band the darks.' );

	const Y1 = 660, Y2 = 920, H = 170;
	const ramp = ( id, runs, y, name ) => group( id, [
		text( AREA.x, y - 22, name, { size: 40, weight: 700 } ),
		runs.map( ( run ) => rect( AREA.x + run.from * AREA.w / COLUMNS, y, ( run.to - run.from ) * AREA.w / COLUMNS + 0.5, H, { fill: grey( run.value ) } ) ),
		rect( AREA.x, y, AREA.w, H, { stroke: C.edge, sw: 4 } ),
	] );

	d.add(
		ramp( 'as-light', light, Y1, 'stored as light' ), ramp( 'as-number', number, Y2, 'stored as sRGB' ),
		text( AREA.x, Y2 + H + 70, `${ LEVELS } levels each, to show it`, { id: 'note', size: 36, fill: C.dim } ),
		group( 'bands', [
			rect( AREA.x - 8, Y1 - 8, AREA.w / 2 + 8, H + 16, { stroke: C.warn, sw: 8, rx: 6 } ),
			text( AREA.right, Y1 - 22, `${ dark( light ).length } levels for the darks`, { size: 40, weight: 700, anchor: 'end', fill: C.warn } ),
		] ),
		group( 'called', [
			text( AREA.x, Y2 + H + 76, 'transfer function', { size: 52, weight: 700, fill: C.sun } ),
			text( AREA.right, Y2 + H + 76, '“gamma”', { id: 'gamma', size: 52, weight: 700, anchor: 'end', fill: C.dim } ),
		] ),
	);

	// the levels of a channel: an even ramp of the stored number
	d.add(
		'<defs><linearGradient id="even"><stop offset="0" stop-color="#000" /><stop offset="1" stop-color="#fff" /></linearGradient></defs>',
		group( 'channel', [
			text( AREA.cx, 800, '256', { size: 220, weight: 900, anchor: 'middle', fill: C.sun } ),
			text( AREA.cx, 880, 'levels per channel', { size: 48, weight: 700, anchor: 'middle' } ),
			rect( AREA.x, 960, AREA.w, 110, { fill: 'url(#even)', stroke: C.edge, sw: 4 } ),
			text( AREA.x, 1125, '0', { size: 44, weight: 700 } ), text( AREA.right, 1125, '255', { size: 44, weight: 700, anchor: 'end' } ),
		] ),
	);

	// the same step of light, in the dark and in the bright
	const STEP = 0.02, pairs = [[ 'dark', 0.02 ], [ 'bright', 0.9 ]].map( ( [ name, from ] ) => ( { name, from, seen: encode( from + STEP ) - encode( from ) } ) );

	if ( pairs[ 0 ].seen < 5 * pairs[ 1 ].seen ) throw new Error( 'what-is-srgb: the step in the dark is not the one that is seen.' );

	d.add( group( 'steps', [
		text( AREA.x, 590, 'the same step of light', { size: 44, weight: 700 } ),
		pairs.map( ( pair, k ) => [
			text( AREA.x, 760 + k * 280, pair.name, { size: 48, weight: 700, fill: k === 0 ? C.sun : C.dim } ),
			rect( 330, 640 + k * 280, 330, 220, { fill: grey( encode( pair.from ) ) } ),
			rect( 660, 640 + k * 280, 330, 220, { fill: grey( encode( pair.from + STEP ) ) } ),
			rect( 330, 640 + k * 280, 660, 220, { stroke: C.edge, sw: 4 } ),
		] ),
	] ) );

	// the curve: light across, the stored number up, and the levels of the number carried down to the light they hold
	const X = 130, Y = 1130, S = 540, px = ( v ) => X + v * S, py = ( v ) => Y - v * S;
	const curve = 'M ' + Array.from( { length: 121 }, ( _, i ) => `${ px( i / 120 ).toFixed( 1 ) } ${ py( encode( i / 120 ) ).toFixed( 1 ) }` ).join( ' L ' );
	const FIFTH = 0.2, inDark = Array.from( { length: LEVELS }, ( _, k ) => decode( k / TOP ) ).filter( ( v ) => v < FIFTH ).length;

	if ( inDark < LEVELS / 2 - 1 ) throw new Error( 'what-is-srgb: the curve does not give the darks many levels.' );

	d.add( group( 'plot', [
		rect( px( 0 ), py( 1 ), FIFTH * S, S, { id: 'darks', fill: C.sun, 'fill-opacity': 0.22 } ),
		Array.from( { length: LEVELS }, ( _, k ) => path( `M ${ X } ${ py( k / TOP ).toFixed( 1 ) } H ${ px( decode( k / TOP ) ).toFixed( 1 ) } V ${ Y }`, { stroke: decode( k / TOP ) < FIFTH ? C.sun : C.dim, sw: 4, cls: 'level' } ) ),
		path( `M ${ X } ${ Y - S } V ${ Y } H ${ X + S }`, { stroke: C.ink, sw: 5 } ),
		path( curve, { id: 'curve', stroke: C.ink, sw: 9, draw: true } ),
		text( X + S, Y + 50, 'light', { size: 36, anchor: 'end', fill: C.dim } ),
		text( X, Y - S - 24, 'stored number', { size: 36, fill: C.dim } ),
		group( 'many', [
			text( AREA.right, 900, `${ inDark } of ${ LEVELS }`, { size: 64, weight: 900, anchor: 'end', fill: C.sun } ),
			text( AREA.right, 956, 'levels for the', { size: 36, weight: 700, anchor: 'end' } ),
			text( AREA.right, 1002, 'darkest fifth', { size: 36, weight: 700, anchor: 'end' } ),
		] ),
	] ) );

	const levels = d.cue( 'With only 256' ), eye = d.cue( 'Your eye sees' ), bends = d.cue( 'So sRGB bends' ), direct = d.cue( 'Store light directly' ), called = d.cue( 'The curve is called' );
	const ramps = '#as-light, #as-number, #note';

	tl.set( '#bands, #called, #gamma, #channel, #steps, #plot, .level, #darks, #many', { opacity: 0 }, 0 );

	// the levels of a channel
	tl.to( ramps, { opacity: 0, duration: 0.3 }, levels - 0.3 );
	tl.to( '#channel', { opacity: 1, duration: 0.3 }, levels );

	// a step in the dark is seen, the same step in the bright is not
	tl.to( '#channel', { opacity: 0, duration: 0.3 }, eye - 0.3 );
	tl.to( '#steps', { opacity: 1, duration: 0.3 }, eye );

	// the curve, and where the levels land
	tl.to( '#steps', { opacity: 0, duration: 0.3 }, bends - 0.3 );
	tl.to( '#plot', { opacity: 1, duration: 0.3 }, bends );
	tl.draw( '#curve', d.cue( 'bends the scale' ), { duration: 1.2 } );
	tl.to( '.level', { opacity: 1, duration: 0.2, stagger: 0.06 }, d.cue( 'many levels' ) );
	tl.to( '#darks, #many', { opacity: 1, duration: 0.3 }, d.cue( 'many levels', 0.5 ) );

	// stored as light, the darks band
	tl.to( '#plot', { opacity: 0, duration: 0.3 }, direct - 0.3 );
	tl.to( ramps, { opacity: 1, duration: 0.3 }, direct );
	tl.to( '#bands', { opacity: 1, duration: 0.3 }, d.cue( 'the shadows break' ) );
	tl.to( '#note', { opacity: 0, duration: 0.3 }, called - 0.3 );
	tl.to( '#called', { opacity: 1, duration: 0.3 }, called );
	tl.to( '#gamma', { opacity: 1, duration: 0.3 }, d.cue( 'People used to' ) );

	// back to the first picture
	tl.to( '#bands, #called', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#note', { opacity: 1, duration: 0.3 }, d.end + 0.3 );

}
