// The weight a filter gives a pixel against how far the pixel is from the spot that is read: the tent of bilinear
// interpolation and the Catmull-Rom spline, with its negative lobes, and the weights of the pixels around one spot.
// Below, a row of pixels with a hard edge that moves a fraction of a pixel every frame and is read back through
// each filter: bilinear smears the edge, Catmull-Rom keeps it. The curves, the weights and the rows are computed.

import { C, AREA, circle, group, line, path, rect, text } from '../shared/draw.js';

const tent = ( x ) => Math.max( 0, 1 - Math.abs( x ) );

function catmullRom( x ) {

	const a = Math.abs( x );
	return a < 1 ? 1.5 * a ** 3 - 2.5 * a ** 2 + 1 : a < 2 ? - 0.5 * a ** 3 + 2.5 * a ** 2 - 4 * a + 2 : 0;

}

const W = 18, CELL = 50, EDGE = 5; // the row, and the first bright pixel
const SPEED = 0.4, FRAMES = 10; // pixels a frame: the edge ends 4 pixels on
const DARK = [ 28, 16, 58 ], BRIGHT = [ 255, 255, 255 ];

const clamp = ( v, low, high ) => Math.min( high, Math.max( low, v ) );

// One frame of motion: every pixel reads the row where it was, through `kernel`, which is `reach` pixels wide on each side.
function advance( row, kernel, reach ) {

	return row.map( ( _, i ) => {

		const spot = i - SPEED, base = Math.floor( spot );
		let sum = 0;
		for ( let k = 1 - reach; k <= reach; k ++ ) sum += row[ clamp( base + k, 0, W - 1 ) ] * kernel( base + k - spot );
		return sum;

	} );

}

const history = ( kernel, reach ) => Array.from( { length: FRAMES }, () => 0 ).reduce( ( rows ) => [ ...rows, advance( rows.at( - 1 ), kernel, reach ) ], [ Array.from( { length: W }, ( _, i ) => i >= EDGE ? 1 : 0 ) ] );

const soft = history( tent, 1 ), crisp = history( catmullRom, 2 );
const steepest = ( row ) => Math.max( ...row.slice( 1 ).map( ( v, i ) => v - row[ i ] ) ); // the contrast of the edge: its largest step between two pixels

// the pixels around the spot that is read, from the spot, and their weights
const OFFSETS = [ - 2, - 1, 0, 1 ].map( ( k ) => k + 1 - SPEED ), outer = [ OFFSETS[ 0 ], OFFSETS[ 3 ] ];

if ( Math.abs( OFFSETS.reduce( ( sum, x ) => sum + catmullRom( x ), 0 ) - 1 ) > 1e-9 ) throw new Error( 'catmull-rom: the weights do not sum to one.' );
if ( outer.some( ( x ) => catmullRom( x ) >= 0 || catmullRom( x ) < - 0.1 ) ) throw new Error( 'catmull-rom: the outer weights are not small and negative.' );
if ( outer.some( ( x ) => tent( x ) !== 0 ) ) throw new Error( 'catmull-rom: bilinear reads the outer pixels.' );
if ( steepest( crisp.at( - 1 ) ) < 1.5 * steepest( soft.at( - 1 ) ) ) throw new Error( 'catmull-rom: the edge is not clearly sharper.' );
for ( let n = 0; n < FRAMES; n ++ ) if ( steepest( soft[ n + 1 ] ) >= steepest( soft[ n ] ) ) throw new Error( 'catmull-rom: bilinear does not blur more every frame.' );

const css = ( v ) => `rgb(${ DARK.map( ( a, k ) => Math.round( a + ( BRIGHT[ k ] - a ) * clamp( v, 0, 1 ) ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d, UNIT = 225, BASE = 880, TALL = 290, ROWS = [ 985, 1118 ];
	const px = ( x ) => AREA.cx + x * UNIT, py = ( v ) => BASE - v * TALL;
	const curve = ( kernel ) => 'M ' + Array.from( { length: 161 }, ( _, i ) => `${ px( i / 40 - 2 ).toFixed( 1 ) } ${ py( kernel( i / 40 - 2 ) ).toFixed( 1 ) }` ).join( ' L ' );
	const lobe = ( side ) => 'M ' + Array.from( { length: 41 }, ( _, i ) => `${ px( side * ( 1 + i / 40 ) ).toFixed( 1 ) } ${ py( catmullRom( 1 + i / 40 ) ).toFixed( 1 ) }` ).join( ' L ' ) + ' Z';
	const weights = ( id, kernel, fill ) => group( id, OFFSETS.filter( ( x ) => kernel( x ) !== 0 ).map( ( x ) => [ line( px( x ), py( 0 ), px( x ), py( kernel( x ) ), { stroke: fill, sw: 8 } ), circle( px( x ), py( kernel( x ) ), 13, { fill, stroke: C.ground, sw: 4 } ) ] ) );
	const strip = ( name, rows, top ) => rows.map( ( row, n ) => group( `${ name }${ n }`, row.map( ( v, i ) => rect( AREA.x + i * CELL + 1.5, top + 1.5, CELL - 3, 72, { fill: css( v ) } ) ), { cls: name } ) );

	d.add(
		// the two filters
		line( AREA.x, BASE, AREA.right, BASE, { stroke: C.dim, sw: 4 } ),
		group( 'lobes', [ - 1, 1 ].map( ( side ) => path( lobe( side ), { fill: C.warn, stroke: 'none' } ) ) ),
		path( curve( tent ), { id: 'tent', stroke: C.bounce, sw: 8 } ),
		path( curve( catmullRom ), { id: 'spline', stroke: C.sun, sw: 9 } ),
		text( AREA.x, 640, 'bilinear', { id: 'name1', size: 46, weight: 700, fill: C.bounce } ),
		text( AREA.right, 640, 'Catmull-Rom', { id: 'name2', size: 46, weight: 700, fill: C.sun, anchor: 'end' } ),
		group( 'negative', [ text( AREA.right, 800, 'below zero', { size: 40, weight: 700, fill: C.warn, anchor: 'end' } ), line( px( 1.42 ), 812, px( 1.36 ), BASE - 6, { stroke: C.warn, sw: 4 } ) ] ),

		// the spot that is read, and the pixels around it
		group( 'spot', [ line( px( 0 ), BASE + 16, px( 0 ), 590, { stroke: C.ink, sw: 4, dash: '12 12' } ) ] ),
		group( 'pixels', OFFSETS.map( ( x ) => rect( px( x ) - 22, BASE - 22, 44, 44, { fill: C.panel, stroke: C.ink, sw: 5, rx: 6 } ) ) ),
		weights( 'two', tent, C.bounce ), weights( 'four', catmullRom, C.sun ),
		text( AREA.x, 700, '2 × 2 pixels', { id: 'reads1', size: 40, fill: C.ink } ),
		text( AREA.right, 700, '4 × 4 pixels', { id: 'reads2', size: 40, fill: C.ink, anchor: 'end' } ),

		// the edge after the motion, through each
		ROWS.map( ( top ) => rect( AREA.x - 5, top - 5, W * CELL + 10, 85, { fill: C.ground, stroke: C.edge, sw: 4, rx: 6 } ) ),
		strip( 'soft', soft, ROWS[ 0 ] ), strip( 'crisp', crisp, ROWS[ 1 ] ),
		text( AREA.x, ROWS[ 0 ] - 20, 'bilinear', { id: 'row1', size: 38, weight: 700, fill: C.bounce } ),
		text( AREA.x, ROWS[ 1 ] - 16, 'Catmull-Rom', { id: 'row2', size: 38, weight: 700, fill: C.sun } ),
	);

	const on = ( selector, time, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, time ), off = ( selector, time ) => tl.to( selector, { opacity: 0, duration: 0.3 }, time );

	// Plays the frames of a row from `from` to `to`, and leaves it on the last.
	const play = ( name, from, to ) => {

		for ( let n = 0; n <= FRAMES; n ++ ) {

			tl.set( `.${ name }`, { opacity: 0 }, from + ( to - from ) * n / FRAMES );
			tl.set( `#${ name }${ n }`, { opacity: 1 }, from + ( to - from ) * n / FRAMES );

		}

	};

	const reads = d.cue( 'Temporal anti-aliasing reads' ), plain = d.cue( 'Plain bilinear' ), sharper = d.cue( 'Catmull-Rom is' );

	// the first picture: both filters, and the edge after the motion
	tl.set( '.soft, .crisp, #negative, #spot, #pixels, #two, #four, #reads1, #reads2', { opacity: 0 }, 0 );
	tl.set( `#soft${ FRAMES }, #crisp${ FRAMES }`, { opacity: 1 }, 0 );

	// the spot between the pixels
	off( '#tent, #spline, #lobes, #name1, #name2, #row2', reads - 0.3 );
	tl.set( '.soft, .crisp', { opacity: 0 }, reads );
	tl.set( '#soft0', { opacity: 1 }, reads );
	on( '#spot', d.cue( 'where each pixel used' ) );
	on( '#pixels', d.cue( 'almost never falls' ) );

	// bilinear
	on( '#tent, #name1', plain );
	on( '#two, #reads1', d.cue( 'averages four' ) );
	play( 'soft', d.cue( 'every frame of motion' ), sharper - 0.5 );

	// Catmull-Rom
	on( '#tent, #name1, #reads1, #two', sharper, 0.3 );
	on( '#spline, #name2', sharper );
	tl.set( '#crisp0', { opacity: 1 }, sharper );
	on( '#row2', sharper );
	on( '#four, #reads2', d.cue( 'a wider neighbourhood' ) );
	on( '#lobes, #negative', d.cue( 'small negative weights' ) );
	play( 'crisp', d.cue( 'which puts back' ), d.cue( 'Motion stays crisp' ) );
	tl.pulse( '#row2', d.cue( 'Motion stays crisp' ), { amount: 1.15 } );

	// back to the first picture
	off( '#negative, #spot, #pixels, #two, #four, #reads1, #reads2', d.end );
	on( '#tent, #name1', d.end );

}
