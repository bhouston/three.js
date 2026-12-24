import { C, dark, full, group, label, range, tag } from './_flat.js';
import { COLS, ROWS, camera, cell, kept } from './_cells.js';
import { pictures } from '../shared/flat.js';

export default function ( d ) {

	const t = d.tl, all = range( ROWS, ( j ) => range( COLS, ( i ) => [ i, j ] ) ).flat(), used = kept( 0 );

	d.add(
		full( 'lit', pictures.sweep( 8 ) ), dark( 'dark' ),
		range( 8, ( k ) => group( `part${ k }`, all.filter( ( [ i ] ) => i % 8 === k ).map( ( at ) => cell( at, 0, { fill: C.sun, 'fill-opacity': 0.16, stroke: C.sun, sw: 1.5, 'stroke-opacity': 0.5 } ) ), { cls: 'part' } ) ),
		camera( 'camera' ),
		group( 'used', used.map( ( at ) => cell( at, 0, { fill: C.good, 'fill-opacity': 0.85 } ) ) ),
		label( `Swept: ${ all.length } cells`, 'swept' ),
		tag( 96, 248, `Seen: ${ used.length } cells`, { id: 'seen', fill: C.good } ),
	);

	t.show( '#dark', d.cue( 'The price is' ), { duration: 0.8 } );
	t.show( '.part', d.cue( 'Every cell is swept' ), { stagger: 0.12 } );
	t.show( '#swept', d.cue( 'Every cell is swept' ) );
	t.show( '#camera', d.cue( 'everything behind' ) );
	t.show( '#used, #seen', d.cue( 'most of that work' ) );

}
