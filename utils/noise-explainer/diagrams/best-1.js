import { C, group, line, text } from '../shared/draw.js';

const rows = [
	[ 'Count the dimensions', 'Joint coverage', 'R1 rotation    ·    R2 slice    ·    R3 ray + march offset' ],
	[ 'Match the neighborhood', 'Local coverage', 'Hashed shift, stratified blocks or blue noise' ],
	[ 'Keep the shift', 'Fixed shift', 'index = frame × rays per pixel + ray' ],
	[ 'Test every pass', 'Raw and filtered', 'Pairs, error, convergence and spectrum' ],
];

export default function ( d ) {

	rows.forEach( ( [ cue, label, detail ], i ) => {

		const y = 227 + i * 135;
		d.add( group( 'row' + i, [
			text( 96, y, '0' + ( i + 1 ), { mono: true, size: 40, fill: C.dim } ),
			text( 210, y, label, { size: 46, weight: 900, fill: C.kids[ i ] } ),
			text( 745, y, detail, { size: 38, weight: 700 } ),
			line( 96, y + 47, 1824, y + 47, { stroke: C.edge } ),
		] ) );
		d.tl.show( '#row' + i, d.cue( cue ), { y: 15 } );

	} );
	d.add( text( 960, 790, 'Neighbors cover each other’s gaps.', { id: 'space', size: 54, weight: 900, anchor: 'middle', fill: C.sun } ),
		text( 960, 866, 'Over time, each pixel fills its own.', { id: 'time', size: 54, weight: 900, anchor: 'middle' } ) );
	d.tl.show( '#space', d.cue( 'Nearby pixels' ) );
	d.tl.show( '#time', d.cue( 'Over time' ) );

}
