// The sampler of the ray traced global illumination: the three numbers of a ray, as one point of the R3 sequence
// shifted by three hashed offsets of the pixel.

import { C, arrow, circle, group, panel, text } from '../shared/draw.js';
import { hash, rSequence } from '../shared/noise.js';
import { ARC, P, chip, dome, placed, surface } from './_intro.js';

const FRAME = 7, PIXEL = [ 12, 7 ];
const fract = ( v ) => v - Math.floor( v );

export default function ( d ) {

	const { tl } = d;

	// a ray over the hemisphere, from the side, and the steps of its march
	const X = 96, Y = 205, W = 600, H = 660, S = 1.4, MARCH = 5;
	const point = rSequence( FRAME, 3 ), shift = hash( ...PIXEL ).slice( 0, 3 ), sample = point.map( ( v, k ) => fract( v + shift[ k ] ) );
	const a = Math.PI * ( 0.15 + 0.7 * sample[ 1 ] ), end = [ P[ 0 ] + ARC * Math.cos( a ), P[ 1 ] - ARC * Math.sin( a ) ];
	const on = ( t ) => [ P[ 0 ] + ( end[ 0 ] - P[ 0 ] ) * t, P[ 1 ] + ( end[ 1 ] - P[ 1 ] ) * t ];

	const need = ( id, y, numbers, label, color ) => group( id, [
		numbers.map( ( n, k ) => chip( X + 40 + k * 66, y, 56, 56, String( n ), color, { size: 30 } ) ),
		text( X + 40 + numbers.length * 66 + 10, y + 39, label, { size: 30, weight: 700 } ),
	] );

	d.add( group( 'ray', [
		panel( X, Y, W, H ),
		text( X + 40, Y + 62, 'One ray', { size: 38, weight: 900 } ),
		placed( null, X + 20, Y + 80, S, [ dome(), surface() ] ),
		placed( 'direction', X + 20, Y + 80, S, arrow( P[ 0 ], P[ 1 ], end[ 0 ], end[ 1 ], { stroke: C.sun, sw: 5, head: 16 } ) ),
		placed( 'steps', X + 20, Y + 80, S, Array.from( { length: MARCH }, ( _, k ) => circle( ...on( ( k + sample[ 2 ] ) / ( MARCH + 0.5 ) ), 8, { fill: C.ink, stroke: C.ground, sw: 2.5 } ) ) ),
		need( 'a', Y + 480, [ 1, 2 ], 'ray direction', C.sun ),
		need( 'b', Y + 560, [ 3 ], 'march offset', C.ink ),
	] ) );

	// the three dimensions as columns: the point of the sequence, the shift of the pixel, and their sum
	const LX = 780, COL = [ 1190, 1410, 1630 ], CW = 190, ROW = [ 250, 440, 680 ];

	const row = ( id, y, title, note, values, color ) => group( id, [
		text( LX, y + 40, title, { size: 40, weight: 900, fill: color } ),
		text( LX, y + 84, note, { size: 28, fill: C.dim, cls: 'note' } ),
		values.map( ( v, k ) => chip( COL[ k ], y, CW, 76, v.toFixed( 2 ), color, { size: 34 } ) ),
	] );

	d.add(
		row( 'point', ROW[ 0 ], 'R3 point', 'index = frame × rays + ray', point, C.sun ),
		row( 'shift', ROW[ 1 ], 'Pixel shift', 'hashed, fixed', shift, C.bounce ),
		group( 'plus', COL.map( ( x ) => text( x + CW / 2, ROW[ 1 ] - 48, '+', { size: 48, weight: 900, anchor: 'middle', fill: C.dim } ) ) ),
		group( 'sum', [
			COL.map( ( x ) => arrow( x + CW / 2, ROW[ 1 ] + 100, x + CW / 2, ROW[ 2 ] - 16, { stroke: C.dim, sw: 4, head: 16 } ) ),
			row( null, ROW[ 2 ], 'Sample', 'wrapped to 0…1', sample, C.ink ),
			[ 'radius', 'azimuth', 'march offset' ].map( ( label, k ) => text( COL[ k ] + CW / 2, ROW[ 2 ] + 120, label, { size: 30, weight: 700, anchor: 'middle', fill: k < 2 ? C.sun : C.ink } ) ),
		] ),
	);

	tl.show( '#ray', d.cue( 'Count the dimensions' ), { y: 20 } );
	tl.show( '#direction, #a', d.cue( 'two numbers' ) );
	tl.show( '#steps, #b', d.cue( 'an offset for its march' ) );
	tl.show( '#point', d.cue( 'one point of the R3' ), { y: 16 } );
	tl.show( '#point .note', d.cue( 'And the index' ) );
	tl.show( '#shift, #plus', d.cue( 'three hashed offsets' ), { y: 16 } );
	tl.show( '#sum', d.cue( 'one per dimension' ), { y: 16 } );

}
