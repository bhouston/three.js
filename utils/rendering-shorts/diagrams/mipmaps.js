// A 16 by 16 checkerboard and its chain of mip levels, each the average of 2 by 2 texels of the level before, down to
// one texel. First the footprint of one screen pixel on the base level: it covers many texels, the few that are read
// turn from black to white as it shifts. Then the chain is built, the pixel reads the level whose texel is its size,
// and a bar adds up the memory of the levels. The texels, the reads and the sum are computed.

import { C, AREA, group, line, rect, text } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055; // light to the stored number

const BASE = 16, CHECK = 4, T = 30; // texels of the base level, texels of a check, and pixels of a texel
const FOOT = 8, READ = 2; // texels that the pixel covers, and that are read, across
const X0 = AREA.x, Y0 = 600;

// where each level is drawn
const AT = [[ X0, Y0 ], [ X0 + 540, Y0 ], [ X0 + 540, Y0 + 280 ], [ X0 + 700, Y0 + 280 ], [ X0 + 800, Y0 + 280 ]];

const grey = ( light ) => `rgb(${ Array( 3 ).fill( Math.round( encode( light ) * 255 ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d;

	// the chain: light, averaged
	const levels = [ Array.from( { length: BASE }, ( _, j ) => Array.from( { length: BASE }, ( _, i ) => ( Math.floor( i / CHECK ) + Math.floor( j / CHECK ) ) % 2 ) ) ];

	while ( levels.at( - 1 ).length > 1 ) {

		const last = levels.at( - 1 ), n = last.length / 2;
		levels.push( Array.from( { length: n }, ( _, j ) => Array.from( { length: n }, ( _, i ) => ( last[ 2 * j ][ 2 * i ] + last[ 2 * j ][ 2 * i + 1 ] + last[ 2 * j + 1 ][ 2 * i ] + last[ 2 * j + 1 ][ 2 * i + 1 ] ) / 4 ) ) );

	}

	const texels = levels.map( ( level ) => level.length ** 2 ), extra = texels.slice( 1 ).reduce( ( a, b ) => a + b ) / texels[ 0 ];

	if ( levels.length !== 5 || Math.abs( extra - 1 / 3 ) > 0.01 ) throw new Error( 'mipmaps: the levels are not a third of the base.' );

	// what the pixel reads from the base level: the texels at the middle of its footprint, which starts at ( i, j )
	const read = ( i, j ) => {

		const from = FOOT / 2 - READ / 2;
		let sum = 0;

		for ( let v = 0; v < READ; v ++ ) for ( let u = 0; u < READ; u ++ ) sum += levels[ 0 ][ j + from + v ][ i + from + u ];

		return sum / READ ** 2;

	};

	// the footprint in two places, half its width apart
	const SPOTS = [ 2, 6 ], ROW = 2, seen = SPOTS.map( ( i ) => read( i, ROW ) );

	if ( seen[ 0 ] !== 0 || seen[ 1 ] !== 1 ) throw new Error( 'mipmaps: the reads do not flicker.' );

	// the level whose texel is as wide as the footprint, and what it holds there: the average of all the footprint covers
	const pick = Math.log2( FOOT ), steady = levels[ pick ][ 0 ][ 0 ];

	if ( levels[ pick ].flat().some( ( v ) => v !== 0.5 ) ) throw new Error( 'mipmaps: the level that is read is not the average.' );

	const level = ( k ) => group( `level${ k }`, [
		rect( AT[ k ][ 0 ] - 5, AT[ k ][ 1 ] - 5, levels[ k ].length * T + 10, levels[ k ].length * T + 10, { fill: C.edge, stroke: C.ink, sw: 4, rx: 4 } ),
		levels[ k ].map( ( row, j ) => row.map( ( v, i ) => rect( AT[ k ][ 0 ] + i * T + 1, AT[ k ][ 1 ] + j * T + 1, T - 2, T - 2, { fill: grey( v ) } ) ) ),
	] );

	d.add( levels.map( ( _, k ) => level( k ) ) );

	// the footprint of the pixel on the base level, and the texels that are read
	const fx = X0 + SPOTS[ 0 ] * T, fy = Y0 + ROW * T, mid = ( FOOT / 2 - READ / 2 ) * T;

	d.add(
		group( 'foot', [
			rect( fx, fy, FOOT * T, FOOT * T, { fill: C.sun, 'fill-opacity': 0.25, stroke: C.sun, sw: 8 } ),
			rect( fx + mid, fy + mid, READ * T, READ * T, { id: 'reads', stroke: C.warn, sw: 8 } ),
		] ),
		group( 'pixel', [
			rect( X0, 440, 120, 120, { id: 'colour', fill: grey( seen[ 0 ] ), stroke: C.sun, sw: 8 } ),
			text( X0 + 150, 518, 'one pixel', { size: 48, weight: 700 } ),
			text( AREA.right, 518, 'flickers', { id: 'bad', size: 48, weight: 700, anchor: 'end', fill: C.warn } ),
			text( AREA.right, 518, 'steady', { id: 'ok', size: 48, weight: 700, anchor: 'end', fill: C.good } ),
		] ),
		text( X0 + 540, Y0 + 140, `covers ${ FOOT ** 2 }`, { id: 'many', size: 44, weight: 700, fill: C.sun } ),
		text( X0 + 540, Y0 + 210, `reads ${ READ ** 2 }`, { id: 'few', size: 44, weight: 700, fill: C.warn } ),
	);

	// one texel of a level is the average of four of the level before: the first that mixes black and white
	const from = levels.findIndex( ( rows, k ) => k > 0 && rows[ 0 ][ 0 ] === 0.5 ) - 1;

	d.add( group( 'average', [
		rect( AT[ from ][ 0 ], AT[ from ][ 1 ], 2 * T, 2 * T, { stroke: C.sun, sw: 8 } ),
		rect( AT[ from + 1 ][ 0 ], AT[ from + 1 ][ 1 ], T, T, { stroke: C.sun, sw: 8 } ),
		line( AT[ from ][ 0 ] + 2 * T, AT[ from ][ 1 ] - 4, AT[ from + 1 ][ 0 ], AT[ from + 1 ][ 1 ] - 4, { stroke: C.sun, sw: 6 } ),
		text( AT[ from ][ 0 ], AT[ from ][ 1 ] + levels[ from ].length * T + 56, '4 texels → 1', { size: 40, weight: 700, fill: C.sun } ),
	] ) );

	d.add( rect( AT[ pick ][ 0 ] - 12, AT[ pick ][ 1 ] - 12, levels[ pick ].length * T + 24, levels[ pick ].length * T + 24, { id: 'picked', stroke: C.good, sw: 8, rx: 6 } ) );

	// the memory: the base, and all the levels after it
	const BAR = { y: 1120, w: 480, h: 64 };

	d.add( group( 'memory', [
		rect( X0, BAR.y, BAR.w, BAR.h, { fill: C.dim } ),
		rect( X0 + BAR.w, BAR.y, BAR.w * extra, BAR.h, { fill: C.sun } ),
		text( X0 + 20, BAR.y + 46, 'base', { size: 40, weight: 700, fill: C.ground } ),
		text( X0 + BAR.w * ( 1 + extra ) + 24, BAR.y + 48, `+${ Math.round( extra * 100 ) }% mips`, { size: 44, weight: 700, fill: C.sun } ),
	] ) );

	const far = d.cue( 'Far away' ), reads = d.cue( 'But the GPU' ), moves = d.cue( 'and which few' ), fix = d.cue( 'Mipmaps fix it' ), then = d.cue( 'Then every pixel' );

	tl.set( '#foot, #reads, #pixel, #bad, #ok, #many, #few, #average, #picked', { opacity: 0 }, 0 );

	// one pixel covers many texels of the base level, and reads a few
	tl.to( '#level1, #level2, #level3, #level4, #memory', { opacity: 0, duration: 0.3 }, far - 0.3 );
	tl.to( '#foot, #pixel', { opacity: 1, duration: 0.3 }, d.cue( 'one pixel on screen' ) );
	tl.to( '#many', { opacity: 1, duration: 0.3 }, d.cue( 'covers many texels' ) );
	tl.to( '#reads, #few', { opacity: 1, duration: 0.3 }, reads + 0.5 );

	// the footprint shifts, and the pixel turns from black to white and back
	for ( let k = 1, at = moves; at < fix - 0.6; k ++, at += 0.5 ) {

		tl.to( '#foot', { x: k % 2 * ( SPOTS[ 1 ] - SPOTS[ 0 ] ) * T, duration: 0.3, ease: 'power1.inOut' }, at );
		tl.to( '#colour', { fill: grey( seen[ k % 2 ] ), duration: 0.1 }, at + 0.15 );

	}

	tl.to( '#bad', { opacity: 1, duration: 0.3 }, d.cue( 'So the pixel flickers' ) );

	// the chain, level by level
	tl.to( '#foot, #pixel, #many, #few', { opacity: 0, duration: 0.3 }, fix );
	tl.set( '#bad, #reads', { opacity: 0 }, fix + 0.3 );
	tl.set( '#foot', { x: ( 0 - SPOTS[ 0 ] ) * T, y: ( 0 - ROW ) * T }, fix + 0.3 ); // onto one texel of the level it will read
	[ 'Store the texture again', 'and again, and', 'and again, down', 'down to a single' ].forEach( ( phrase, k ) => tl.to( `#level${ k + 1 }`, { opacity: 1, duration: 0.3 }, d.cue( phrase ) ) );
	tl.to( '#average', { opacity: 1, duration: 0.3 }, d.cue( 'each one an average' ) );
	tl.to( '#average', { opacity: 0, duration: 0.3 }, then - 0.3 );

	// the pixel reads the level whose texel is its size
	tl.set( '#colour', { fill: grey( steady ) }, then - 0.3 );
	tl.to( '#foot, #pixel', { opacity: 1, duration: 0.3 }, then );
	tl.to( '#picked, #ok', { opacity: 1, duration: 0.3 }, d.cue( 'the level where' ) );
	tl.to( '#memory', { opacity: 1, duration: 0.3 }, d.cue( 'All of it costs' ) );

	// back to the first picture
	tl.to( '#foot, #pixel, #picked', { opacity: 0, duration: 0.4 }, d.end );

}
