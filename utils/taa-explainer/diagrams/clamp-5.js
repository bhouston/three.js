// Locks: a wire thinner than a pixel slips between all nine samples, so clamping would erase the wire the history remembers.
// FSR 2's locks: a thin feature found in the 3 × 3 brightness locks the pixel, whose history is then not clamped, for about one pass
// through the jitter sequence, or until the shading changes.

import { C, arrow, circle, group, line, rect, tag, text } from '../shared/draw.js';
import { head } from './_ghost.js';

export default function ( d ) {

	const { tl } = d, cell = 130, gx = 150, gy = 340, wire = gx + 1.5 * cell + 24;
	const DARK = '#1d2a33';

	const cells = [];
	for ( let j = 0; j < 3; j ++ ) for ( let i = 0; i < 3; i ++ ) cells.push( rect( gx + i * cell, gy + j * cell, cell, cell, { fill: DARK, stroke: C.faint, sw: 2 } ) );

	// one sample in each pixel, at this frame's jitter
	const dots = ( id, dx ) => group( id, [ 0, 1, 2 ].map( ( j ) => [ 0, 1, 2 ].map( ( i ) => circle( gx + ( i + 0.5 ) * cell + dx, gy + ( j + 0.5 ) * cell, 11, { fill: C.ink, stroke: C.ground, sw: 3 } ) ) ) );

	d.add( head( 'head', 'Locks for thin features' ) );
	d.add( group( 'grid', [ cells, text( gx + 1.5 * cell, gy + 3 * cell + 70, 'a wire thinner than a pixel', { size: 30, anchor: 'middle', fill: C.dim } ) ] ) );
	d.add( rect( gx + cell, gy, cell, 3 * cell, { id: 'hit', fill: C.sun, opacity: 0 } ) );
	d.add( line( wire, gy - 24, wire, gy + 3 * cell + 24, { id: 'wire', stroke: C.sun, sw: 4 } ) );
	d.add( dots( 'on', 24 ), dots( 'off', - 34 ) );
	d.add( text( gx + 1.5 * cell, gy - 50, 'a sample on the wire', { id: 'said-on', size: 30, weight: 700, anchor: 'middle', fill: C.sun } ) );
	d.add( text( gx + 1.5 * cell, gy - 50, 'missed by all nine', { id: 'said-off', size: 30, weight: 700, anchor: 'middle', fill: C.warn } ) );

	// the history of the centre pixel, clamped away or kept by the lock
	const sw = 130, x0 = 760, x1 = 1120, y0 = 350, y1 = 610;
	const swatch = ( id, x, y, fill, label, color ) => group( id, [ rect( x, y, sw, sw, { fill, stroke: C.ink, sw: 3, rx: 10 } ), text( x + sw / 2, y + sw + 44, label, { size: 28, weight: 700, anchor: 'middle', fill: color } ) ] );

	d.add( swatch( 'history', x0, y0, C.sun, 'history: the wire', C.ink ) );
	d.add( group( 'clamped', [ arrow( x0 + sw + 20, y0 + sw / 2, x1 - 20, y0 + sw / 2, { sw: 5, head: 18 } ), swatch( undefined, x1, y0, DARK, 'clamped: erased', C.warn ) ] ) );
	d.add( group( 'locked', [ arrow( x0 + sw / 2, y0 + sw + 70, x1 - 20, y1 + sw / 2, { sw: 5, head: 18, stroke: C.good } ), swatch( undefined, x1, y1, C.sun, 'locked: kept', C.good ) ] ) );

	// the lock runs down over one pass through the jitter sequence
	const bx = 1440, base = y1 + sw, bars = [ 1, 0.8, 0.6, 0.4, 0.2 ];
	d.add( group( 'fade', [
		bars.map( ( v, k ) => rect( bx + k * 72, base - 180 * v, 48, 180 * v, { fill: C.good, rx: 6 } ) ),
		text( bx, base + 44, 'one jitter cycle', { size: 28, weight: 700, fill: C.good } ),
	] ) );

	d.add( tag( 1824, 176, 'AMD FidelityFX Super Resolution 2', { id: 'cite', anchor: 'end' } ) );

	const sampled = d.cue( 'puts a sample on it' ), missed = d.cue( 'slips between' );

	tl.show( '#grid, #wire', d.cue( 'a wire thinner' ) );
	tl.show( '#on, #said-on', sampled ).set( '#hit', { opacity: 0.35 }, sampled );
	tl.hide( '#on, #said-on', missed - 0.2, { duration: 0.2 } ).set( '#hit', { opacity: 0 }, missed ).show( '#off, #said-off', missed );
	tl.show( '#history', d.cue( 'clamping throws away' ) ).show( '#clamped', d.cue( 'clamping throws away', 0.8 ) );
	tl.show( '#cite', d.cue( 'AMD' ) );
	tl.show( '#locked', d.cue( 'The history of a locked' ) );
	tl.show( '#fade', d.cue( 'A lock lasts' ) );

}
