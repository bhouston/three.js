import { C, HUES, arrow, circle, full, group, label, range, rect, text } from './_flat.js';
import { POSTS, pictures } from '../shared/flat.js';

const N = 16, S = 19, SIZE = N * S, COLUMNS = [ 560, 980, 1400 ], ROWS = [ 170, 540 ], EDGE = 7; // the row of probes that the edge runs along

// The probes of cascade n that are left, thinned out along x and, for plain cascades, along y too.
const probes = ( x, y, n, both ) => range( N, ( j ) => range( N, ( i ) => {

	const s = 2 ** n, there = i % s === 0 && ( ! both || j % s === 0 );
	return there ? circle( x + ( i + 0.5 ) * S, y + ( j + 0.5 ) * S, j === EDGE ? 7 : 4.5, { fill: j === EDGE ? C.ink : HUES[ n ] } ) : '';

} ) );

export default function ( d ) {

	const t = d.tl, plain = d.cue( 'A plain cascade' ), kept = d.cue( 'So thin them out' );

	ROWS.forEach( ( y, k ) => {

		d.add( group( `row${ k }`, [
			text( 96, y + SIZE / 2 - 8, k ? 'Holographic' : 'Plain', { size: 68, head: true, fill: k ? C.good : C.ink } ),
			text( 96, y + SIZE / 2 + 38, k ? 'Thinned one way' : 'Thinned both ways', { size: 30, fill: C.dim } ),
		] ) );

		COLUMNS.forEach( ( x, n ) => d.add( group( `grid${ k }${ n }`, [
			rect( x, y, SIZE, SIZE, { fill: C.panel, stroke: C.edge, sw: 3 } ),
			rect( x, y + EDGE * S - 1, SIZE, S + 2, { fill: C.warn, 'fill-opacity': 0.55, cls: 'edge' } ),
			probes( x, y, n, k === 0 ),
			k === 0 ? text( x + SIZE / 2, y - 16, `Cascade ${ n }`, { size: 28, weight: 700, anchor: 'middle', fill: HUES[ n ] } ) : '',
		] ) ) );

	} );

	// first the shadows of the previous segment, then the light from one side alone, large

	d.add( group( 'before', [ full( 'posts', pictures.postsCascades(), { scene: POSTS } ), label( 'Radiance cascades' ) ] ) );
	t.hide( '#before', d.cue( 'Take only the light' ) - 0.3, { duration: 0.3 } );

	d.add( group( 'one', [
		range( 5, ( i ) => arrow( 1500, 260 + i * 120, 1180, 260 + i * 120, { stroke: C.sun, sw: 6, head: 24 } ) ),
		text( 1340, 200, 'Light from one side', { size: 34, weight: 700, anchor: 'middle' } ),
	] ) );
	d.add( group( 'shadow', [ rect( 420, 260, 700, 240, { fill: '#857c50' } ), rect( 420, 500, 700, 240, { fill: '#051830' } ), rect( 420, 494, 700, 12, { fill: C.warn } ) ] ) );
	d.add( group( 'along', [ arrow( 1040, 380, 500, 380, { stroke: C.ink, sw: 6, head: 24 } ), text( 770, 350, 'Along: hardly changes', { size: 32, weight: 700, anchor: 'middle' } ) ] ) );
	d.add( group( 'across', [ arrow( 620, 420, 620, 640, { stroke: C.warn, sw: 6, head: 24 } ), text( 660, 620, 'Across: a sharp edge', { size: 32, weight: 700, fill: C.warn } ) ] ) );
	d.add( group( 'sides', text( 960, 890, 'Four sides, added up', { size: 36, weight: 700, anchor: 'middle', fill: C.good } ) ) );
	d.add( group( 'name', [ text( 960, 480, 'Holographic Radiance Cascades', { size: 128, head: true, anchor: 'middle' } ), text( 960, 566, 'Freeman, Sannikov and Margel, 2025', { size: 38, anchor: 'middle', fill: C.dim } ) ] ) );

	const end = d.cue( 'These are holographic' );

	t.show( '#one', d.cue( 'Take only the light' ) );
	t.show( '#shadow', d.cue( 'Take only the light' ) + 0.4 );
	t.show( '#along', d.cue( 'Along its path' ) );
	t.show( '#across', d.cue( 'The sharp edge' ) );
	t.hide( '#one, #shadow, #along, #across', plain - 0.1, { duration: 0.3 } );
	t.show( '#row0', plain + 0.2 );
	t.show( '#grid00, #grid01, #grid02', plain + 0.2, { stagger: 0.5 } );
	t.show( '#row1', kept );
	t.show( '#grid10, #grid11, #grid12', kept, { stagger: 0.5 } );
	t.show( '#sides', d.cue( 'Do the same' ) );
	t.hide( '#row0, #row1, #sides, #grid00, #grid01, #grid02, #grid10, #grid11, #grid12', end - 0.1, { duration: 0.3 } );
	t.show( '#name', end + 0.2 );

}
