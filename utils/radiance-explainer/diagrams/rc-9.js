import { C, group, line, rect, text } from './_flat.js';

const BASE = 780, UNIT = 34;

export default function ( d ) {

	const t = d.tl;
	const bar = ( id, x, times, name, sub, fill ) => d.add( group( id, [
		rect( x, BASE - times * UNIT, 230, times * UNIT, { fill, stroke: C.ink, sw: 4 } ),
		text( x + 115, BASE - times * UNIT - 22, `${ times }×`, { size: 52, weight: 700, anchor: 'middle', fill } ),
		text( x + 115, BASE + 46, name, { size: 30, weight: 700, anchor: 'middle' } ),
		text( x + 115, BASE + 86, sub, { size: 28, anchor: 'middle', fill: C.dim } ),
	] ) );

	d.add( text( 96, 262, 'Memory in 3D', { size: 68, head: true } ), line( 420, BASE, 1560, BASE, { stroke: C.faint, sw: 3 } ) );
	bar( 'room', 480, 1, 'A room', '', C.dim );
	bar( 'grid', 875, 8, 'Twice as large', 'plain grid', C.sun );
	bar( 'holo', 1270, 16, 'Twice as large', 'holographic', C.warn );

	t.show( '#room', 0.2 );
	t.show( '#grid', d.cue( 'a plain grid of cells' ) );
	t.show( '#holo', d.cue( 'Holographic cascades need' ) );

}
