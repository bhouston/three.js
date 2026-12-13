// Neighbourhood clamping: the history of a pixel is held to the box of the colours around it in the new frame.

import { C, group, path, tag, text } from '../shared/draw.js';
import { css } from '../shared/taa2d.js';
import { head, stage } from './_ghost.js';

export default function ( d ) {

	const { tl } = d;

	d.add( head( 'head', '2 · Neighbourhood clamping' ) );

	const { s, p, hx, hy, move } = stage( d );

	d.add( tag( 940, 290, 'this frame', { id: 'this', anchor: 'end', fill: C.sun } ) );
	d.add( text( hx, hy + 64, 'possibly stale', { id: 'stale', size: 30, weight: 700, fill: C.warn, anchor: 'end' } ) );
	d.add( group( 'limit', [
		text( p.X( s.box.max[ 0 ] ) + 34, p.Y( s.box.max[ 1 ] ) + 60, 'red', { size: 30, weight: 700, fill: C.sun } ),
		text( p.X( s.box.max[ 0 ] ) + 34, p.Y( s.box.max[ 1 ] ) + 98, `${ s.stale[ 0 ].toFixed( 2 ) } → ${ s.minmax[ 0 ].toFixed( 2 ) }`, { size: 30, weight: 700, fill: C.sun } ),
	] ) );

	// Boundary of the nine plotted samples in red-green space, in winding order.
	const hull = [ 0, 1, 7, 2, 8, 4 ].map( ( i ) => s.box.colors[ i ] );
	d.add( path( 'M ' + hull.map( ( c ) => p.X( c[ 0 ] ) + ' ' + p.Y( c[ 1 ] ) ).join( ' L ' ) + ' Z', { id: 'hull', fill: C.good, 'fill-opacity': 0.15, stroke: C.good, sw: 4 } ) );
	d.add( text( 1330, 410, 'convex hull', { id: 'hull-label', size: 34, weight: 700, fill: C.good } ) );

	// the timeline

	tl.show( '#near', d.cue( 'three by three' ) );
	tl.show( '#axes', d.cue( 'in the current frame' ) ).show( '#dots .n', d.cue( 'in the current frame', 0.3 ), { stagger: 0.08, scale: 0.3 } );
	tl.show( '#hull', d.cue( 'Every possible average' ) ).show( '#hull-label', d.cue( 'convex hull' ) );
	tl.hide( '#hull-label', d.cue( 'If the history colour' ) ).hide( '#hull', d.cue( 'One way' ) );
	tl.pulse( '#dots .n', d.cue( 'some mix of those neighbours' ), { amount: 1.3 } );

	tl.show( '#was, #history', d.cue( 'If the history colour' ) );
	tl.show( '#stale', d.cue( 'it is stale' ) );

	tl.show( '#minmax-box', d.cue( 'into a box' ) ).show( '#ends', d.cue( 'minimum and maximum' ) );

	// the history is pulled onto the box: no channel of it may pass the largest of the neighbours
	const pull = d.cue( 'clamp each channel' );

	tl.show( '#ring', pull - 0.3 ).show( '#pull', pull ).to( '#ring', { ...move.minmax, duration: 0.9, ease: 'power2.inOut' }, pull );
	tl.hide( '#stale', pull ).show( '#kept', pull + 0.7 );

	tl.show( '#limit', d.cue( 'If the red' ) );
	tl.show( '#out', d.cue( 'Then we blend' ) );

	// the pixel of the frame takes the output
	tl.set( '#pixel', { fill: css( s.blended.minmax ) }, d.cue( 'Then we blend', 0.4 ) );

}
