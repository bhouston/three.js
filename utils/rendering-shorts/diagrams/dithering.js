// A slow gradient of a sky, 30 pixels wide, stored with five levels: rounded to the nearest level (bands), and with
// white noise of less than a step added before the rounding (grain). Under it, one row as a plot: the true value, the
// stored level of each pixel, and the average of the dithered pixels around each column, which follows the true value.

import { C, AREA, circle, group, line, path, rect, text } from '../shared/draw.js';

const COLS = 30, ROWS = 8, PX = AREA.w / COLS, LEVELS = 5;
const DARK = [ 28, 70, 160 ], LIGHT = [ 150, 200, 245 ]; // the sky, at the lowest and the highest level

// a seeded generator (mulberry32)
function random( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const next = random( 7 );
const TRUE = Array.from( { length: COLS }, ( _, i ) => ( i + 0.5 ) / COLS * ( LEVELS - 1 ) ); // in steps
const NOISE = Array.from( { length: ROWS }, () => TRUE.map( () => next() - 0.5 ) ); // less than a step wide
const BANDED = TRUE.map( ( v ) => Math.round( v ) );
const DITHERED = NOISE.map( ( row ) => row.map( ( n, i ) => Math.min( LEVELS - 1, Math.max( 0, Math.round( TRUE[ i ] + n ) ) ) ) );

// the average of the dithered pixels of a column and of the two on each side of it
const AVERAGE = TRUE.map( ( _, i ) => {

	const near = DITHERED.flatMap( ( row ) => row.slice( Math.max( 0, i - 2 ), i + 3 ) );
	return near.reduce( ( a, b ) => a + b ) / near.length;

} );

const css = ( level ) => `rgb(${ DARK.map( ( v, c ) => Math.round( v + ( LIGHT[ c ] - v ) * level / ( LEVELS - 1 ) ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d;

	// what the narration says, on the pixels drawn: wide bands, and an average that is the true value
	const widths = BANDED.reduce( ( runs, level, i ) => ( level === BANDED[ i - 1 ] ? runs[ runs.length - 1 ] ++ : runs.push( 1 ), runs ), [] );

	if ( Math.max( ...widths ) < 6 ) throw new Error( 'dithering: the bands are not wide.' );

	// the average of five columns of a straight ramp is its value at the middle one, but for the ends
	const off = Math.max( ...AVERAGE.slice( 2, - 2 ).map( ( v, i ) => Math.abs( v - TRUE[ i + 2 ] ) ) );

	if ( off > 0.25 ) throw new Error( `dithering: the average of the dithered pixels is ${ off.toFixed( 2 ) } of a step from the true value.` );

	const image = ( id, y, level ) => group( id, Array.from( { length: ROWS }, ( _, r ) => Array.from( { length: COLS }, ( _, i ) => rect( AREA.x + i * PX, y + r * PX, PX + 0.6, PX + 0.6, { fill: css( level( r, i ) ) } ) ) ) );
	const Y1 = 610, Y2 = 930, H = ROWS * PX;

	// one band, to point at
	const band = BANDED.indexOf( 2 ), wide = widths[ 2 ];

	d.add(
		image( 'banded', Y1, ( r, i ) => BANDED[ i ] ), image( 'top-dithered', Y1, ( r, i ) => DITHERED[ r ][ i ] ),
		text( AREA.x, Y1 - 18, 'rounded', { id: 'name-banded', size: 44, weight: 700, fill: C.warn } ),
		text( AREA.x, Y1 - 18, 'noise, then rounded', { id: 'name-top', size: 44, weight: 700, fill: C.good } ),
		group( 'one-level', [
			rect( AREA.x + band * PX, Y1, wide * PX, H, { stroke: C.warn, sw: 9 } ),
			rect( AREA.x + ( band + wide / 2 ) * PX - 130, Y1 + H / 2 - 40, 260, 80, { fill: C.ground, rx: 10 } ),
			text( AREA.x + ( band + wide / 2 ) * PX, Y1 + H / 2 + 16, 'one level', { size: 46, weight: 900, anchor: 'middle', fill: C.warn } ),
		] ),
		group( 'second', [ image( null, Y2, ( r, i ) => DITHERED[ r ][ i ] ), text( AREA.x, Y2 - 18, 'noise, then rounded', { size: 44, weight: 700, fill: C.good } ) ] ),
	);

	// a row as a plot: the columns of the picture across, the levels up
	const STEP = 58, BASE = 1176, px = ( i ) => AREA.x + ( i + 0.5 ) * PX, py = ( v ) => BASE - v * STEP;
	const stairs = 'M ' + BANDED.map( ( level, i ) => `${ AREA.x + i * PX } ${ py( level ) } H ${ AREA.x + ( i + 1 ) * PX }` ).join( ' L ' );
	const mean = 'M ' + AVERAGE.map( ( v, i ) => `${ px( i ) } ${ py( v ).toFixed( 1 ) }` ).join( ' L ' );

	d.add( group( 'plot', [
		Array.from( { length: LEVELS }, ( _, k ) => line( AREA.x, py( k ), AREA.right, py( k ), { stroke: C.faint, sw: 4 } ) ),
		text( AREA.x, py( LEVELS - 1 ) - 22, 'levels', { size: 40, fill: C.dim } ),
		line( AREA.x, py( 0 ), AREA.right, py( LEVELS - 1 ), { stroke: C.ink, sw: 5, dash: '12 10' } ),
		path( stairs, { id: 'stairs', stroke: C.warn, sw: 8, draw: true } ),
		group( 'dots', TRUE.map( ( v, i ) => circle( px( i ), py( v + NOISE[ 0 ][ i ] ), 10, { id: `dot${ i }`, fill: C.sun } ) ) ),
		path( mean, { id: 'mean', stroke: C.good, sw: 9, draw: true } ),
		text( AREA.right, py( 0 ) - 20, 'average', { id: 'name-mean', size: 46, weight: 900, anchor: 'end', fill: C.good } ),
	] ) );

	const banding = d.cue( 'That is banding' ), fix = d.cue( 'The cheap fix' ), noise = d.cue( 'add a tiny amount of noise' ), round = d.cue( 'Now neighbouring pixels' );
	const average = d.cue( 'the average is the true value' ), dissolve = d.cue( 'The bands dissolve' );

	tl.set( '#top-dithered, #name-top, #dots, #name-mean', { opacity: 0 }, 0 );

	// the bands, and the staircase they are
	tl.to( '#second', { opacity: 0, duration: 0.3 }, banding - 0.3 );
	tl.show( '#plot', banding );
	tl.draw( '#stairs', banding + 0.2, { duration: 1.2 } );
	tl.show( '#one-level', d.cue( 'each level becomes a wide stripe' ) );
	tl.hide( '#one-level', fix - 0.2 );

	// noise before the rounding: each pixel of the first row, moved off the true value and then rounded
	tl.to( '#stairs', { opacity: 0.3, duration: 0.3 }, noise );
	tl.to( '#dots', { opacity: 1, duration: 0.3 }, noise );
	DITHERED[ 0 ].forEach( ( level, i ) => tl.to( `#dot${ i }`, { attr: { cy: py( level ) }, duration: 0.5, ease: 'power2.inOut' }, round + i * 0.02 ) );
	tl.to( '#top-dithered, #name-top', { opacity: 1, duration: 0.4 }, round + 0.4 );
	tl.to( '#name-banded', { opacity: 0, duration: 0.3 }, round + 0.4 );

	tl.draw( '#mean', average, { duration: 1 } );
	tl.to( '#name-mean', { opacity: 1, duration: 0.3 }, average );

	// back to the first picture: the bands over the grain
	tl.hide( '#plot', dissolve - 0.3 );
	tl.to( '#top-dithered, #name-top', { opacity: 0, duration: 0.3 }, dissolve );
	tl.to( '#name-banded, #second', { opacity: 1, duration: 0.3 }, dissolve );

}
