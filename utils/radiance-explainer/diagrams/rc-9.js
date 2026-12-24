import { C, group, line, rect, text } from './_flat.js';

const BASE = 780, UNIT = 34;

export default function ( d ) {

	const t = d.tl;
	const bar = ( id, x, times, name, fill ) => d.add( group( id, [
		rect( x, BASE - times * UNIT, 230, times * UNIT, { fill, rx: 6 } ),
		text( x + 115, BASE - times * UNIT - 22, `${ times }×`, { size: 52, weight: 900, anchor: 'middle', fill } ),
		text( x + 115, BASE + 50, name, { size: 32, weight: 700, anchor: 'middle' } ),
	] ) );

	d.add( text( 96, 230, 'Memory in 3D', { size: 46, weight: 900 } ), line( 420, BASE, 1560, BASE, { stroke: C.faint, sw: 3 } ) );
	bar( 'room', 480, 1, 'A room', C.dim );
	bar( 'grid', 875, 8, 'Twice as large, grid', C.sun );
	bar( 'holo', 1270, 16, 'Twice as large, holographic', C.warn );

	t.show( '#room', 0.2 );
	t.show( '#grid', d.cue( 'a plain grid of cells' ) );
	t.show( '#holo', d.cue( 'Holographic cascades need' ) );

}
