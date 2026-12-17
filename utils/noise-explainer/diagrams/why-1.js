// Ambient occlusion at one pixel: the hemisphere, what blocks it, every direction against the two that fit the budget.
// Then the same scene rendered twice: the same two directions for every pixel, and different ones.

import { C, circle, group, line, rect, text } from '../shared/draw.js';
import { AO, P, aoImage, block, cast, different, dome, placed, render, same, surface } from './_intro.js';
import { hash } from '../shared/noise.js';

const BOX = [ 290, 110, 370, 240 ], S = 2.5, X0 = 96, Y0 = 215, FAN = 45;

// a point of the side view in the frame
const at = ( [ x, y ] ) => [ X0 + x * S, Y0 + y * S ];

export default function ( d ) {

	const { tl } = d;

	// every direction, and which of them the block stops
	const fan = Array.from( { length: FAN }, ( _, k ) => cast( Math.PI * ( k + 0.5 ) / FAN, BOX ) );
	const blocked = fan.filter( ( ray ) => ray.hit ).length / FAN;

	// the two the budget allows, chosen by two numbers
	const two = [ hash( 5, 5 )[ 0 ], hash( 5, 5 )[ 1 ] ].map( ( u ) => cast( Math.PI * u, BOX ) );
	const guess = two.filter( ( ray ) => ray.hit ).length / 2;

	const ray = ( { hit, end }, opts ) => line( P[ 0 ], P[ 1 ], end[ 0 ], end[ 1 ], { stroke: hit ? C.warn : C.dim, sw: 1, ...opts } );
	const [ px, py ] = at( P ), [ bx, by ] = at( [ ( BOX[ 0 ] + BOX[ 2 ] ) / 2, BOX[ 1 ] ] );

	d.add( group( 'side', [
		placed( 'fan', X0, Y0, S, fan.map( ( r ) => ray( r ) ) ),
		placed( 'dome', X0, Y0, S, dome( { sw: 1.4, dash: '4 4' } ) ),
		placed( 'ground', X0, Y0, S, [ block( BOX, C.dim ), surface() ].flat().map( ( svg ) => svg.replace( /stroke-width="[\d.]+"/, 'stroke-width="1.6"' ) ) ),
		placed( 'two', X0, Y0, S, two.map( ( r ) => [ ray( r, { stroke: C.sun, sw: 2.4 } ), circle( r.end[ 0 ], r.end[ 1 ], 4.5, { fill: r.hit ? C.warn : C.ink, stroke: C.sun, sw: 1.4 } ) ] ) ),
		text( px, py + 52, 'pixel', { id: 'l-pixel', size: 30, weight: 700, fill: C.sun, anchor: 'middle' } ),
		text( at( [ 40, 0 ] )[ 0 ], at( [ 0, 70 ] )[ 1 ], 'hemisphere', { id: 'l-dome', size: 30, fill: C.dim } ),
		text( bx, by - 20, 'blocked', { id: 'l-block', size: 30, weight: 700, fill: C.warn, anchor: 'middle' } ),
	] ) );

	// what each answers: a bar, the blocked share in red
	const BX = 1180, BW = 644, bar = ( id, y, label, share, color ) => group( id, [
		text( BX, y - 18, label, { size: 34, weight: 700, fill: color } ),
		rect( BX, y, BW, 54, { fill: C.ink, 'fill-opacity': 0.85, rx: 8 } ),
		rect( BX, y, BW * share, 54, { fill: C.warn, rx: 8 } ),
	] );

	d.add( group( 'answers', [
		text( BX, 290, 'How much is blocked?', { id: 'ask', size: 46, weight: 900 } ),
		bar( 'exact', 430, 'Every direction', blocked, C.ink ),
		bar( 'budget', 600, 'What we can afford', guess, C.sun ),
		group( 'error', [
			line( BX + BW * blocked, 672, BX + BW * blocked, 700, { stroke: C.warn, sw: 4 } ),
			line( BX + BW * guess, 672, BX + BW * guess, 700, { stroke: C.warn, sw: 4 } ),
			line( BX + BW * blocked, 686, BX + BW * guess, 686, { stroke: C.warn, sw: 4 } ),
			text( BX + BW * ( blocked + guess ) / 2, 740, 'error', { size: 34, weight: 900, fill: C.warn, anchor: 'middle' } ),
		] ),
	] ) );

	tl.show( '#ground, #l-pixel', d.cue( 'A pixel wants', - 0.4 ) );
	tl.show( '#dome, #l-dome', d.cue( 'the hemisphere above' ) );
	tl.show( '#ask', d.cue( 'how much of' ), { y: 16 } );
	tl.show( '#l-block', d.cue( 'is blocked' ) );
	tl.show( '#fan path', d.cue( 'an integral over' ), { stagger: 0.03, duration: 0.3 } );
	tl.show( '#exact', d.cue( 'every direction' ), { y: 16 } );
	tl.to( '#fan', { opacity: 0.3, duration: 0.4 }, d.cue( 'a real-time renderer' ) );
	tl.show( '#two', d.cue( 'a real-time renderer' ) );
	tl.show( '#budget', d.cue( 'can afford' ), { y: 16 } );
	tl.show( '#error', d.cue( 'one or two' ) );

	// the scene from above, two rays per pixel
	const grids = d.cue( 'If every pixel' ), CELL = 19, W = AO.W * CELL, H = AO.H * CELL, TOP = 250;

	tl.hide( '#side, #answers', grids );

	// the directions of six pixels, seen from above
	const compass = ( x, y, rays ) => [ circle( x, y, 25, { fill: C.panel, stroke: C.faint, sw: 2 } ), rays.map( ( [ u ] ) => line( x, y, x + 23 * Math.cos( 2 * Math.PI * u ), y + 23 * Math.sin( 2 * Math.PI * u ), { stroke: C.sun, sw: 4 } ) ) ];

	const half = ( id, x, title, directions, word, color, right ) => group( id, [
		text( x, TOP - 22, title, { size: 36, weight: 700 } ),
		aoImage( null, x, TOP, CELL, render( directions ) ),
		Array.from( { length: 6 }, ( _, k ) => compass( ( right ? x + W - 347 : x + 27 ) + k * 64, TOP + H + 52, directions( 3 + k * 6, 22 ) ) ),
		text( x + W, TOP - 22, word, { id: `${ id }-word`, size: 44, weight: 900, fill: color, anchor: 'end' } ),
	] );

	d.add(
		half( 'shared', 110, 'Same two directions', same, 'sharp shadows', C.warn ),
		half( 'noise', 1050, 'Different pairs per pixel', different(), 'noise', C.sun, true ),
		text( 960, TOP + H + 70, 'Monte Carlo integration', { id: 'name', size: 52, weight: 900, anchor: 'middle' } ),
	);

	tl.show( '#shared', grids + 0.3, { y: 16 } );
	tl.show( '#shared-word', d.cue( 'a sharp outline' ) );
	tl.show( '#noise', d.cue( 'Now give each pixel' ), { y: 16 } );
	tl.show( '#noise-word', d.cue( 'break up into noise' ) );
	tl.show( '#name', d.cue( 'Monte Carlo' ), { y: 16 } );

}
