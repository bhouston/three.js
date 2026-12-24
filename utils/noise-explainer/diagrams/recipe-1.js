// The proper setup: the hash gives every pixel a start in every dimension, the sequence moves all of them
// by the same steps each frame (a Cranley-Patterson rotation), and every effect has a seed of its own.

import { C, circle, group, line, rect, text } from '../shared/draw.js';
import { hash, rSteps, rotated } from '../shared/noise.js';
import { at, range, square } from './_gold.js';

const N = 6, CELL = 96, TOP = 250, FRAMES = 8;
const PIXELS = [[ 1, 1, 'A' ], [ 4, 2, 'B' ], [ 2, 4, 'C' ]];
const SIZE = 350, X = [ 740, 1107, 1474 ];

// The step of a frame in the first two dimensions, as the shorter way around.
const STEP = rSteps( 4 ).slice( 0, 2 ).map( ( s ) => s / 2 ** 32 - 1 );

// A grid of pixels with the start of each inside it: its hash in two dimensions.
function grid( id, x, seed, marks = [] ) {

	const cells = [];

	for ( let j = 0; j < N; j ++ ) for ( let i = 0; i < N; i ++ ) {

		const [ u, v ] = hash( i, j, seed );
		cells.push( circle( x + ( i + 0.12 + u * 0.76 ) * CELL, TOP + ( j + 0.88 - v * 0.76 ) * CELL, 9, { fill: C.bounce, cls: 'start' } ) );

	}

	return group( id, [
		rect( x, TOP, N * CELL, N * CELL, { fill: C.panel } ),
		range( N + 1, ( i ) => [
			line( x + i * CELL, TOP, x + i * CELL, TOP + N * CELL, { stroke: C.faint, sw: 2 } ),
			line( x, TOP + i * CELL, x + N * CELL, TOP + i * CELL, { stroke: C.faint, sw: 2 } ),
		] ),
		cells,
		marks.map( ( [ i, j, name ] ) => group( null, [
			rect( x + i * CELL, TOP + j * CELL, CELL, CELL, { stroke: C.ink, sw: 5 } ),
			text( x + i * CELL + 8, TOP + j * CELL - 10, name, { size: 30, weight: 900, stroke: C.panel, 'stroke-width': 10, 'paint-order': 'stroke' } ),
		], { cls: 'mark' } ) ),
	] );

}

export default function ( d ) {

	const { tl } = d, seed = 1;

	d.add( grid( 'pixels', 96, seed, PIXELS ) );
	d.add( text( 96, TOP - 24, 'pixels', { id: 'head-pixels', size: 34, weight: 700, fill: C.dim } ) );

	// the samples of three pixels over the frames, in the unit square
	d.add( group( 'squares', PIXELS.map( ( [ i, j, name ], k ) => {

		const points = range( FRAMES, ( frame ) => rotated( i, j, frame, seed ).slice( 0, 2 ) );

		return [
			square( X[ k ], TOP, SIZE ),
			text( X[ k ], TOP - 24, `pixel ${ name }`, { size: 34, weight: 700 } ),
			points.map( ( p, f ) => {

				if ( f === 0 ) return circle( ...at( X[ k ], TOP, SIZE, p ), 15, { fill: C.bounce, stroke: C.ground, sw: 4, cls: 'origin' } );

				// a step that leaves the square comes back in on the other side: it is drawn as a dot alone
				const q = points[ f - 1 ], whole = Math.abs( p[ 0 ] - q[ 0 ] - STEP[ 0 ] ) < 1e-6 && Math.abs( p[ 1 ] - q[ 1 ] - STEP[ 1 ] ) < 1e-6;

				return group( null, [
					whole ? line( ...at( X[ k ], TOP, SIZE, q ), ...at( X[ k ], TOP, SIZE, p ), { stroke: C.sun, sw: 3, opacity: 0.5 } ) : '',
					circle( ...at( X[ k ], TOP, SIZE, p ), 11, { fill: C.sun, stroke: C.ground, sw: 3 } ),
				], { cls: `f${ f }` } );

			} ),
		];

	} ) ) );

	d.add( group( 'words', [
		text( X[ 0 ], 690, [[ 'offset', C.bounce ], ': where it starts' ], { id: 'starts', size: 44, weight: 700 } ),
		text( X[ 0 ], 760, [[ 'sequence', C.sun ], ': how it moves' ], { id: 'moves', size: 44, weight: 700 } ),
		text( X[ 0 ], 862, 'Cranley–Patterson rotation', { id: 'rotation', size: 60, weight: 900 } ),
	] ) );

	const starts = d.cue( 'The offset answers' ), moves = d.cue( 'The sequence answers' ), shifting = d.cue( 'Shifting a shared sequence' );

	tl.show( '#pixels .start', starts + 0.3, { stagger: 0.02, duration: 0.2, scale: 2 } );
	tl.show( '#starts', starts, { y: 16 } );
	tl.show( '#pixels .mark', d.cue( 'a random offset per pixel' ) );
	tl.show( '#squares', d.cue( 'a random offset per pixel' ) + 0.3 );
	tl.show( '#moves', moves, { y: 16 } );

	for ( let f = 1; f < FRAMES; f ++ ) tl.show( `.f${ f }`, moves + 1 + ( f - 1 ) * ( shifting - moves - 1.4 ) / ( FRAMES - 1 ), { duration: 0.25 } );

	tl.show( '#rotation', d.cue( 'a Cranley-Patterson rotation' ), { y: 16 } );

	// two effects, two seeds
	const effect = d.cue( 'And give each effect' );

	d.add( grid( 'other', 760, seed + 1 ) );

	d.add( group( 'effects', [
		text( 96, TOP - 24, 'ambient occlusion', { id: 'head-ao', size: 34, weight: 700 } ),
		text( 760, TOP - 24, 'reflections', { id: 'head-reflections', size: 34, weight: 700 } ),
		text( 1410, 500, 'its own offsets', { id: 'seed', size: 52, weight: 900, fill: C.sun } ),
		text( 1410, 566, 'for each effect', { id: 'per', size: 52, weight: 900 } ),
	] ) );

	tl.hide( '#squares, #words, #head-pixels, #pixels .mark', effect - 0.3 );
	tl.show( '#seed, #per', effect, { y: 16 } );
	tl.show( '#head-ao', d.cue( 'ambient occlusion' ) );
	tl.show( '#other', effect + 0.3 );
	tl.show( '#head-reflections', d.cue( 'reflections' ) );

}
