import { C, arrow, circle, css, group, range, rect, text } from './_flat.js';

// Four columns of cells with the light of one direction in them, and one cell looked at.
const S = 168, X0 = 420, Y0 = 170, SLOPE = 0.38;

export default function ( d ) {

	const t = d.tl, warm = [ 1.5, 0.8, 0.25 ], cool = [ 0.1, 0.5, 0.9 ];
	const cell = ( i, j, fill, opts ) => rect( X0 + i * S + 3, Y0 + j * S + 3, S - 6, S - 6, { fill, rx: 6, ...opts } );
	const mid = ( i, j ) => [ X0 + ( i + 0.5 ) * S, Y0 + ( j + 0.5 ) * S ];

	// column 1 is the previous one. The step back from row 2 lands SLOPE of a cell above it, between rows 1 and 2
	const front = [ warm, warm, cool, cool ], mix = cool.map( ( v, c ) => v * ( 1 - SLOPE ) + warm[ c ] * SLOPE );
	const [ x, y ] = mid( 2, 2 ), land = [ x - S, y - S * SLOPE ];

	d.add(
		range( 5, ( i ) => range( 4, ( j ) => cell( i, j, C.panel, { stroke: C.edge, sw: 2 } ) ) ),
		range( 4, ( j ) => [ cell( 0, j, css( front[ j ], 0.8 ), { opacity: 0.45 } ), cell( 1, j, css( front[ j ] ) ) ] ),
		cell( 2, 2, 'none', { id: 'this', stroke: C.ink, sw: 7 } ),
		group( 'pick', [ rect( X0 + S + 3, Y0 + S + 3, S - 6, S * 2 - 6, { stroke: C.ink, sw: 5, rx: 6, dash: '14 10' } ) ] ),
		cell( 2, 2, css( mix ), { id: 'mixed', stroke: C.ink, sw: 7 } ),
		arrow( x, y, ...land, { id: 'back', stroke: C.ink, sw: 8, head: 26 } ),
		circle( ...land, 14, { id: 'land', fill: C.ink, stroke: C.ground, sw: 4 } ),
		group( 'shares', [ text( X0 + S - 24, Y0 + 1.5 * S + 12, '38%', { size: 36, weight: 900, anchor: 'end' } ), text( X0 + S - 24, Y0 + 2.5 * S + 12, '62%', { size: 36, weight: 900, anchor: 'end' } ) ] ),
		group( 'names', [ text( X0 + 1.5 * S, Y0 + 4 * S + 40, 'Previous column', { size: 28, anchor: 'middle', fill: C.dim } ) ] ),
		arrow( x + 40, y + 15, x + S + 20, y + 15 + ( S - 20 ) * SLOPE, { id: 'on', stroke: C.good, sw: 9, head: 28 } ),
		group( 'solid', [ cell( 2, 2, '#5c6470', { stroke: C.ink, sw: 7 } ) ] ),
		arrow( x + 40, y + 15, x + S + 20, y + 15 + ( S - 20 ) * SLOPE, { id: 'own', stroke: C.warn, sw: 9, head: 28 } ),
		group( 'rule-0', [ circle( 1370, 392, 12, { fill: C.good } ), text( 1400, 404, 'Empty: pass it on', { size: 36, weight: 700 } ) ] ),
		group( 'rule-1', [ circle( 1370, 472, 12, { fill: C.warn } ), text( 1400, 484, 'Solid: send its own', { size: 36, weight: 700 } ) ] ),
	);

	t.show( '#this', d.cue( 'Look at a single' ), { scale: 1.5 } );
	t.show( '#back, #land', d.cue( 'one step back' ) );
	t.show( '#names', d.cue( 'the previous column' ) );
	t.show( '#pick', d.cue( 'We land between' ) );
	t.show( '#mixed, #shares', d.cue( 'so we mix' ) );
	t.hide( '#back, #land, #pick', d.cue( 'That mix already' ) );
	t.show( '#on, #rule-0', d.cue( 'the light moves on' ) );
	t.hide( '#on', d.cue( 'If it\'s solid' ) );
	t.show( '#solid', d.cue( 'If it\'s solid' ) );
	t.show( '#own, #rule-1', d.cue( 'the cell sends' ) );

}
