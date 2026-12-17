// Where the numbers come from, a tile of noise or a formula of the pixel and the frame, and how many each effect needs:
// the slice and its steps of ambient occlusion and global illumination, the direction and the march of a reflection.

import { C, arrow, circle, group, line, panel, rect, text } from '../shared/draw.js';
import { hash, rotated } from '../shared/noise.js';
import { AXES, ARC, P, blueNoise, chip, gray, image, inLobe, lobe, placed, surface } from './_intro.js';

const [ , PIXELS, FRAMES ] = AXES.map( ( axis ) => axis.color );

export default function ( d ) {

	if ( d.id === 'need-1' ) return effects( d );

	const { tl } = d;

	// a tile of blue noise, repeated, with its seams
	const TILE = 32, CELL = 8, SIDE = TILE * CELL, TX = 150, TY = 285, noise = blueNoise( TILE ), seams = [];

	seams.push( line( TX + SIDE, TY, TX + SIDE, TY + 2 * SIDE, { stroke: C.warn, sw: 3, dash: '10 8' } ) );
	seams.push( line( TX, TY + SIDE, TX + 2 * SIDE, TY + SIDE, { stroke: C.warn, sw: 3, dash: '10 8' } ) );

	d.add( group( 'texture', [
		text( TX, 245, 'A noise texture', { size: 46, weight: 900 } ),
		image( TX, TY, CELL, TILE * 2, TILE * 2, ( i, j ) => gray( noise[ ( j % TILE ) * TILE + i % TILE ] ) ),
		seams,
		rect( TX, TY, SIDE, SIDE, { stroke: C.sun, sw: 5 } ),
		text( TX, TY + 2 * SIDE + 50, [ [ 'one tile', C.sun ], ', repeated' ], { size: 32, weight: 700 } ),
	] ) );

	// a formula: the pixel and the frame in, as many numbers out as are asked for
	const FX = 980, values = rotated( 12, 7, 3 );

	d.add( group( 'formula', [
		text( FX, 250, 'A formula', { size: 46, weight: 900 } ),
		chip( FX, 370, 250, 84, 'pixel x, y', PIXELS, { size: 32 } ),
		chip( FX, 560, 250, 84, 'frame', FRAMES, { size: 32 } ),
		arrow( FX + 262, 412, FX + 340, 470, { stroke: C.dim, sw: 4, head: 16 } ),
		arrow( FX + 262, 602, FX + 340, 544, { stroke: C.dim, sw: 4, head: 16 } ),
		rect( FX + 350, 420, 200, 174, { fill: C.panel, stroke: C.ink, sw: 3, rx: 16 } ),
		text( FX + 450, 520, 'formula', { size: 36, weight: 900, anchor: 'middle' } ),
		values.map( ( v, k ) => group( null, [
			arrow( FX + 560, 507, FX + 640, 348 + k * 106, { stroke: C.dim, sw: 4, head: 16 } ),
			chip( FX + 650, 312 + k * 106, 190, 72, v.toFixed( 2 ), C.sun, { size: 34 } ),
		], { cls: 'value' } ) ),
		text( FX + 745, 312 + 4 * 106 + 30, '…', { size: 44, weight: 900, anchor: 'middle', cls: 'value' } ),
	] ) );

	tl.show( '#texture', d.cue( 'from a texture' ), { y: 16 } );
	tl.show( '#formula', d.cue( 'Or they can be computed' ), { y: 16 } );
	tl.to( '#texture', { opacity: 0.35, duration: 0.4 }, d.cue( 'nothing to load' ) );
	tl.show( '.value', d.cue( 'as many values' ), { stagger: 0.15, duration: 0.3 } );

}

// How many numbers one sample of each effect takes: the segment need-1.
function effects( d ) {

	const { tl } = d;

	// the three effects and the numbers each of them asks for
	const users = d.cue( 'Ground truth' ), Y = 205, W = 552, H = 660, card = ( i ) => 96 + i * 588;

	const count = ( id, x, y, numbers, label, color ) => group( id, [
		numbers.map( ( n, k ) => chip( x + k * 66, y, 56, 56, String( n ), color, { size: 30 } ) ),
		text( x + numbers.length * 66 + 10, y + 39, label, { size: 30, weight: 700 } ),
	] );

	// the slice of a pixel, seen from above: a line through it at an angle, and the steps along it, shifted by the offset
	const slice = ( e, title, seed ) => {

		const x = card( e ), cx = x + W / 2, cy = Y + 265, R = 165, [ u, offset ] = hash( 9, seed ), a = Math.PI * u, STEPS = 4;
		const cos = Math.cos( a ), sin = Math.sin( a ), dots = [];

		for ( const side of [ - 1, 1 ] ) for ( let k = 0; k < STEPS; k ++ ) { const r = side * R * ( k + offset ) / STEPS; dots.push( circle( cx + r * cos, cy + r * sin, 10, { fill: C.ink, stroke: C.ground, sw: 3 } ) ); }

		return group( `effect${ e }`, [
			panel( x, Y, W, H ),
			text( x + 40, Y + 62, title, { size: 38, weight: 900 } ),
			circle( cx, cy, R, { fill: C.ground, stroke: C.faint, sw: 3, dash: '8 8' } ),
			group( `slice${ e }`, line( cx - R * cos, cy - R * sin, cx + R * cos, cy + R * sin, { stroke: C.sun, sw: 6 } ) ),
			group( `steps${ e }`, dots ),
			rect( cx - 15, cy - 15, 30, 30, { fill: C.sun, stroke: C.ground, sw: 3, rx: 4 } ),
			count( `a${ e }`, x + 40, Y + 480, [ 1 ], 'slice direction', C.sun ),
			count( `b${ e }`, x + 40, Y + 560, [ 2 ], 'offset along it', C.ink ),
		] );

	};

	// a reflection from the side: a direction in the lobe, and the steps of the march along it
	const S = 1.3, [ u1, , u3 ] = hash( 9, 10 ), a = inLobe( u1 ), end = [ P[ 0 ] + ARC * Math.cos( a ), P[ 1 ] - ARC * Math.sin( a ) ], MARCH = 5;
	const on = ( t ) => [ P[ 0 ] + ( end[ 0 ] - P[ 0 ] ) * t, P[ 1 ] + ( end[ 1 ] - P[ 1 ] ) * t ];

	d.add(
		slice( 0, 'Ambient occlusion', 2 ),
		slice( 1, 'Global illumination', 0 ),
		group( 'effect2', [
			panel( card( 2 ), Y, W, H ),
			text( card( 2 ) + 40, Y + 62, 'Stochastic reflection', { size: 38, weight: 900 } ),
			placed( null, card( 2 ) + 16, Y + 96, S, [ lobe(), surface() ] ),
			placed( 'slice2', card( 2 ) + 16, Y + 96, S, arrow( P[ 0 ], P[ 1 ], end[ 0 ], end[ 1 ], { stroke: C.sun, sw: 5, head: 16 } ) ),
			placed( 'steps2', card( 2 ) + 16, Y + 96, S, Array.from( { length: MARCH }, ( _, k ) => circle( ...on( ( k + u3 ) / ( MARCH + 0.5 ) ), 8, { fill: C.ink, stroke: C.ground, sw: 2.5 } ) ) ),
			count( 'a2', card( 2 ) + 40, Y + 480, [ 1, 2 ], 'direction in the lobe', C.sun ),
			count( 'b2', card( 2 ) + 40, Y + 560, [ 3 ], 'ray march offset', C.ink ),
		] ),
	);

	tl.show( '#effect0', users, { y: 20 } );
	tl.show( '#slice0, #a0', d.cue( 'the direction of a slice' ) );
	tl.show( '#steps0, #b0', d.cue( 'an offset along it' ) );
	tl.show( '#effect1', d.cue( 'Screen space global' ), { y: 20 } );
	tl.show( '#slice1, #steps1, #a1, #b1', d.cue( 'the same two' ) );
	tl.show( '#effect2', d.cue( 'A stochastic reflection' ), { y: 20 } );
	tl.show( '#slice2, #a2', d.cue( 'two to choose' ) );
	tl.show( '#steps2, #b2', d.cue( 'one more' ) );

}
