// Variance clipping: the box is the mean of the neighbours and a multiple of their deviation around it, so one odd neighbour no longer sets its size.

import { C, group, line, tag, text } from '../shared/draw.js';
import { css } from '../shared/taa2d.js';
import { head, stage } from './_ghost.js';

export default function ( d ) {

	const { tl } = d;

	d.add( head( 'head', '2 · Neighbourhood clamping' ), head( 'name', 'Variance clipping' ) );
	d.add( text( 600, 230, 'Salvi, 2016 · NVIDIA', { id: 'credit', size: 40, weight: 700, fill: C.sun } ) );

	const { s, p, hx, hy, move } = stage( d );

	d.add( tag( 940, 290, 'this frame', { anchor: 'end', fill: C.sun } ) );

	// the box of the variance: the mean, and the deviation to each side

	const mx = p.X( s.box.mean[ 0 ] ), my = p.Y( s.box.mean[ 1 ] );

	d.add( group( 'mean', [
		line( mx - 14, my, mx + 14, my, { stroke: C.good, sw: 5 } ), line( mx, my - 14, mx, my + 14, { stroke: C.good, sw: 5 } ),
		text( mx + 18, my - 14, 'μ', { size: 34, weight: 700, fill: C.good, mono: true } ),
	] ) );
	d.add( group( 'variance', [
		p.box( s.lo, s.hi, { stroke: C.good, sw: 5, fill: C.good, 'fill-opacity': 0.12 } ),
		text( p.X( s.lo[ 0 ] ), p.Y( s.lo[ 1 ] ) + 46, 'μ ± γσ', { size: 40, weight: 700, fill: C.good, mono: true } ),
	] ) );
	d.add( line( hx, hy, p.X( s.variance[ 0 ] ), p.Y( s.variance[ 1 ] ), { id: 'pull2', stroke: C.bounce, sw: 3, dash: '4 10' } ) );
	d.add( text( p.X( s.box.max[ 0 ] ) - 24, p.Y( s.box.max[ 1 ] ) - 20, 'outlier, left out', { id: 'odd', size: 28, weight: 700, anchor: 'end' } ) );

	// the timeline: it starts where clamp-2 ended, the history on the box of the minimum and maximum

	tl.set( '#ring', move.minmax, 0 ).set( '#pixel', { fill: css( s.blended.minmax ) }, 0 );

	const named = d.cue( 'variance clipping' );

	tl.show( '#credit', d.cue( 'Marco Salvi' ) );
	tl.hide( '#head', named - 0.3 ).show( '#name', named, { x: - 24 } );

	// the old box steps back
	const instead = d.cue( 'Instead of the minimum' );

	tl.to( '#minmax-box', { stroke: C.dim, strokeDasharray: '10 8', fillOpacity: 0, duration: 0.4 }, instead ).hide( '#ends', instead );
	tl.to( '#pull', { opacity: 0.35, duration: 0.4 }, instead );

	tl.show( '#mean', d.cue( 'the mean of the neighbours' ), { scale: 0.4 } );
	tl.show( '#variance', d.cue( 'plus or minus' ) );

	// the history is pulled further in, and the clamped colour and the output follow
	const tighter = d.cue( 'It is tighter' );

	tl.hide( '#pull', tighter ).show( '#pull2', tighter ).to( '#ring', { ...move.variance, duration: 0.9, ease: 'power2.inOut' }, tighter );
	tl.to( '#kept-s rect', { fill: css( s.variance ), duration: 0.5 }, tighter + 0.5 );
	tl.show( '#odd', d.cue( 'it ignores outliers' ) ).pulse( '#far', d.cue( 'it ignores outliers' ), { amount: 1.6 } );

	const less = d.cue( 'cuts more ghosting' );

	tl.to( '#out-s rect', { fill: css( s.blended.variance ), duration: 0.5 }, less ).set( '#pixel', { fill: css( s.blended.variance ) }, less + 0.3 );

}
