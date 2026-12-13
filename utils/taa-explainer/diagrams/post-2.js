// Post-process anti-aliasing: find the staircases in the finished frame and blend along them. MLAA, FXAA, SMAA.

import { C, SAFE, group, line, text } from '../shared/draw.js';
import { AMBER, DARK, render, view } from '../shared/taa2d.js';

const W = 20, H = 8;
const scene = { background: DARK, shapes: [ { points: [[ - 1, 6.95 ], [ 21, 1.45 ], [ 21, 9 ], [ - 1, 9 ]], color: AMBER } ] };

const luma = ( c ) => 0.3 * c[ 0 ] + 0.6 * c[ 1 ] + 0.1 * c[ 2 ];
const differs = ( a, b ) => a !== undefined && b !== undefined && Math.abs( luma( a ) - luma( b ) ) > 0.1;

// the edges of an image: `above( i, j )` is between pixel ( i, j ) and the one above it, `beside( i, j )` between it and the one to its left
const edges = ( image ) => ( {
	above: ( i, j ) => differs( image[ j - 1 ]?.[ i ], image[ j ]?.[ i ] ),
	beside: ( i, j ) => differs( image[ j ]?.[ i - 1 ], image[ j ]?.[ i ] ),
} );

// the parts of a unit column above and below zero under a line from a to b
const part = ( a, b ) => a <= 0 && b <= 0 ? 0 : a >= 0 && b >= 0 ? ( a + b ) / 2 : Math.max( a, b ) ** 2 / ( 2 * ( Math.abs( a ) + Math.abs( b ) ) );
const mix = ( a, b, t ) => a.map( ( v, k ) => v + ( b[ k ] - v ) * t );

// Morphological anti-aliasing, for edges that are nearer to level than to upright: a run of edge between two steps is taken for a
// straight line through the middle of each step, and every pixel along it is blended with its neighbour by the area the line cuts off.
function mlaa( image ) {

	const { above, beside } = edges( image ), out = image.map( ( row ) => row.map( ( color ) => color ) );

	for ( let j = 1; j < H; j ++ ) {

		for ( let i = 0; i < W; ) {

			if ( ! above( i, j ) ) {

				i ++;
				continue;

			}

			const x0 = i;
			while ( i < W && above( i, j ) ) i ++;

			// where the line is at each end of the run, in pixels below the edge: half a step up, half a step down, or on it
			const end = ( x ) => beside( x, j - 1 ) ? - 0.5 : beside( x, j ) ? 0.5 : 0, a = end( x0 ), b = end( i ), at = ( x ) => a + ( b - a ) * ( x - x0 ) / ( i - x0 );

			for ( let x = x0; x < i; x ++ ) {

				out[ j ][ x ] = mix( image[ j ][ x ], image[ j - 1 ][ x ], part( at( x ), at( x + 1 ) ) );
				out[ j - 1 ][ x ] = mix( image[ j - 1 ][ x ], image[ j ][ x ], part( - at( x ), - at( x + 1 ) ) );

			}

		}

	}

	return out;

}

export default function ( d ) {

	const { tl } = d, cell = 40, top = 270;
	const frame = render( scene, W, H ), found = edges( frame );

	const picture = ( id, x, image, label ) => {

		const v = view( x, top, cell ), marks = [];

		// the staircase, from left to right
		for ( let i = 0; i <= W; i ++ ) for ( let j = 0; j < H; j ++ ) {

			if ( found.beside( i, j ) ) marks.push( line( v.X( i ), v.Y( j ), v.X( i ), v.Y( j + 1 ), { stroke: C.bounce, sw: 5, cls: 'mark' } ) );
			if ( found.above( i, j ) ) marks.push( line( v.X( i ), v.Y( j ), v.X( i + 1 ), v.Y( j ), { stroke: C.bounce, sw: 5, cls: 'mark' } ) );

		}

		return group( id, [
			v.image( frame ), image ? v.image( image, { id: `${ id }-after` } ) : '', v.grid( W, H, { stroke: C.edge } ),
			group( `${ id }-marks`, marks ),
			text( x, top + H * cell + 44, label, { size: 30, fill: C.dim } ),
		] );

	};

	d.add( text( SAFE.x, 230, 'Fix it in the image', { id: 'head', size: 52, weight: 900 } ) );
	d.add( picture( 'before', SAFE.x, null, 'the finished frame' ), picture( 'after', SAFE.right - W * cell, mlaa( frame ), 'blended along the edges' ) );

	// the three filters, in the order they came

	const lineY = 716, col = ( i ) => SAFE.x + i * 576;
	const entry = ( i, id, name, year, notes ) => group( id, [
		line( col( i ), lineY - 10, col( i ), lineY + 10, { stroke: C.sun, sw: 5 } ),
		text( col( i ), lineY + 68, [ name, [ year ? `  ${ year }` : '', C.ink ]], { size: 48, weight: 900, mono: true, fill: C.sun } ),
		notes.map( ( note, k ) => text( col( i ), lineY + 112 + k * 38, note, { id: `${ id }-${ k }`, size: 28, fill: k === 0 && id !== 'smaa' ? C.ink : C.dim } ) ),
	] );

	d.add( line( SAFE.x, lineY, SAFE.right, lineY, { id: 'years', stroke: C.faint, sw: 3 } ) );
	d.add( entry( 0, 'mlaa', 'MLAA', 2009, [ 'God of War 3' ] ), entry( 1, 'fxaa', 'FXAA', null, [ 'Timothy Lottes · NVIDIA', 'the cheap default' ] ), entry( 2, 'smaa', 'SMAA', 2012, [ 'high quality' ] ) );

	// the timeline

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#before', d.cue( 'Look at the finished frame' ) ).show( '#before-marks .mark', d.cue( 'find edges' ), { stagger: 0.04, duration: 0.2 } );

	const blend = d.cue( 'blend along them' );

	tl.show( '#after', blend - 0.4 ).set( '#after-after', { opacity: 0 }, 0 ).to( '#after-after', { opacity: 1, duration: 0.8 }, blend + 0.2 ).to( '#after-marks', { opacity: 0, duration: 0.6 }, blend + 0.6 );

	tl.show( '#years', d.cue( 'MLAA appeared', - 0.3 ) ).show( '#mlaa', d.cue( 'MLAA appeared' ), { y: 12 } ).show( '#mlaa-0', d.cue( 'God of War 3' ) );
	tl.show( '#fxaa', d.cue( 'FXAA' ), { y: 12 } ).show( '#fxaa-0', d.cue( 'Timothy Lottes' ) ).show( '#fxaa-1', d.cue( 'cheap default' ) );
	tl.show( '#smaa', d.cue( 'SMAA' ), { y: 12 } ).show( '#smaa-0', d.cue( 'high quality' ) );

}
