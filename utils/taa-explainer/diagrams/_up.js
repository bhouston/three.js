// What the diagrams of "When nothing moves" and "From anti-aliasing to upscaling" share: the still scene and its
// jittered frames, the chart of the weights of past frames, and a few labels. Run `node diagrams/_up.js` to check it.

import { C, SAFE, group, line, path, rect, text, textWidth } from '../shared/draw.js';
import { DARK, INK, average, blend, coverage, haltonPoints, render } from '../shared/taa2d.js';

export const head = ( label, id = 'head' ) => text( SAFE.x, 230, label, { id, size: 52, weight: 900 } );

// A label in a pill. `anchor` is start, middle or end of the pill at `x`.
export function chip( x, y, label, { id, color = C.ink, size = 30, anchor = 'start', h = 60 } = {} ) {

	const w = textWidth( label, size ) + 56, left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;

	return group( id, [
		rect( left, y, w, h, { fill: color, 'fill-opacity': 0.14, stroke: color, sw: 2.5, rx: h / 2 } ),
		text( left + w / 2, y + h / 2 + size * 0.36, label, { size, weight: 700, anchor: 'middle', fill: color } ),
	] );

}

// A bracket between two x of the frame, with ticks of `tick` pixels (negative: upwards).
export const bracket = ( x0, x1, y, { tick = - 12, ...opts } = {} ) => path( `M ${ x0 } ${ y + tick } L ${ x0 } ${ y } L ${ x1 } ${ y } L ${ x1 } ${ y + tick }`, { stroke: C.sun, sw: 3, ...opts } );

// The still scene: one edge-on triangle over an 8 by 8 pixel grid, and its 64 jittered frames, one Halton point each.

export const GRID = 8, FRAMES = 64;
export const STILL = { background: DARK, shapes: [ { points: [[ 0.7, 7.4 ], [ 3.1, 0.6 ], [ 7.5, 5.2 ]], color: INK } ] };
export const jitter = haltonPoints( FRAMES );
export const frames = jitter.map( ( offset ) => render( STILL, GRID, GRID, [ offset ] ) );

// the true image: every pixel shaded by the fraction of it the triangle covers
export const truth = Array.from( { length: GRID }, ( _, j ) => Array.from( { length: GRID }, ( _, i ) => {

	const c = coverage( STILL, i, j );
	return DARK.map( ( v, k ) => v * ( 1 - c ) + INK[ k ] * c );

} ) );

// How far an image is from the true one: the mean difference of its pixels, as a fraction of white on black.
export const error = ( image ) => image.flat().reduce( ( sum, color, i ) => sum + Math.abs( color[ 0 ] - truth.flat()[ i ][ 0 ] ), 0 ) / ( GRID * GRID * ( INK[ 0 ] - DARK[ 0 ] ) );

// the running average after 1, 2, ... 64 frames
export const accumulated = frames.map( ( _, n ) => average( frames.slice( 0, n + 1 ) ) );

// The share of a new frame in the fixed blend of these diagrams. It is a setting, so it is never written on screen.
export const ALPHA = 0.1;

// the history of the fixed blend after `n` still frames
export function fixed( n ) {

	let history = frames[ 0 ];

	for ( let i = 1; i <= n; i ++ ) history = blend( history, frames[ i % FRAMES ], ALPHA );

	return history;

}

// the weight of the frame `k` frames ago: in a blend with share `alpha` of the new frame, and in a running average of n frames
export const decay = ( k, alpha = ALPHA ) => alpha * ( 1 - alpha ) ** k;
export const equal = () => 1 / FRAMES;

/**
 * The weights of the last 64 frames as bars, to scale: the newest at the left in amber, the history in cyan.
 * Bar k is <rect id="<id>-b<k>" class="wb">. `bar( weight )` is the { y, height } of a bar, to tween one to.
 *
 * @param {number} x - Left of the chart.
 * @param {number} y - Top of the tallest bar.
 * @param {number} w - Width of the chart.
 * @param {number} h - Height of the weight ALPHA.
 * @param {Object} [opts] - id, weight (of the frame k frames ago), title.
 * @return {{svg: string, bar: function(number): Object, slot: number, x: function(number): number, bottom: number}}
 */
export function weights( x, y, w, h, { id = 'w', weight = decay, title = 'weight of each frame' } = {} ) {

	const slot = w / FRAMES, bottom = y + h, left = ( k ) => x + k * slot;
	const bar = ( value ) => ( { y: + ( bottom - value / ALPHA * h ).toFixed( 2 ), height: + ( value / ALPHA * h ).toFixed( 2 ) } );

	const svg = group( id, [
		text( x, y - 30, title, { size: 30, fill: C.dim } ),
		Array.from( { length: FRAMES }, ( _, k ) => rect( left( k ) + 2, bar( weight( k ) ).y, slot - 4, bar( weight( k ) ).height, { id: `${ id }-b${ k }`, cls: 'wb', fill: k === 0 ? C.sun : C.bounce } ) ),
		line( x, bottom + 2, x + w, bottom + 2, { stroke: C.faint, sw: 3 } ),
		text( x, bottom + 40, 'newest', { size: 26, fill: C.sun } ),
		text( x + w, bottom + 40, '64 frames ago', { size: 26, fill: C.dim, anchor: 'end' } ),
	] );

	return { svg, bar, slot, x: left, bottom };

}

// Tweens the bars of a chart to other weights.
export function reweigh( tl, chart, weight, at, { id = 'w', duration = 1 } = {} ) {

	for ( let k = 0; k < FRAMES; k ++ ) tl.to( `#${ id }-b${ k }`, { attr: chart.bar( weight( k ) ), duration, ease: 'power2.inOut' }, at );

}

// The check: the weights of either blend sum to one, and the running average comes closer to the truth than the fixed blend.
if ( import.meta.url === `file://${ process.argv[ 1 ] }` ) {

	const sum = ( f ) => Array.from( { length: FRAMES }, ( _, k ) => f( k ) ).reduce( ( a, b ) => a + b );

	if ( Math.abs( sum( equal ) - 1 ) > 1e-9 || sum( decay ) > 1 || sum( decay ) < 0.99 ) throw new Error( 'weights' );
	if ( ! ( error( accumulated[ 63 ] ) < error( fixed( 300 ) ) && error( accumulated[ 63 ] ) < error( accumulated[ 0 ] ) / 4 ) ) throw new Error( 'convergence' );

	console.log( `_up: ok, error after 1 frame ${ error( accumulated[ 0 ] ).toFixed( 3 ) }, 16 ${ error( accumulated[ 15 ] ).toFixed( 3 ) }, 64 ${ error( accumulated[ 63 ] ).toFixed( 3 ) }, fixed blend ${ error( fixed( 300 ) ).toFixed( 3 ) }` );

}
