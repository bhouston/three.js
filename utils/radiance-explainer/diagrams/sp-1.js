import { C, HUES, Z, circle, dark, group, line, range, rect, text } from './_flat.js';
import { COLS, ROWS, S, solid } from './_cells.js';

export default function ( d ) {

	const t = d.tl, base = 760, unit = 58;

	const bars = ( id, x, title, heights ) => group( id, [
		text( x + 330, 240, title, { size: 64, head: true, anchor: 'middle' } ),
		line( x, base, x + 660, base, { stroke: C.faint, sw: 3 } ),
		heights.map( ( h, n ) => group( `${ id }${ n }`, [ rect( x + 30 + n * 160, base - h * unit, 120, h * unit, { fill: HUES[ n ], stroke: C.ink, sw: 4 } ), text( x + 90 + n * 160, base - h * unit - 20, `${ h }×`, { size: 34, weight: 700, anchor: 'middle' } ), text( x + 90 + n * 160, base + 44, String( n ), { size: 30, weight: 700, anchor: 'middle', fill: C.dim } ) ], { cls: 'bar' } ) ),
		text( x + 330, base + 92, 'Cascade', { size: 28, anchor: 'middle', fill: C.dim } ),
	] );

	// the finest probes of the scene: near a surface, or in empty air
	const near = ( [ i, j ] ) => range( 9, ( k ) => solid( i + k % 3 - 1, j + Math.floor( k / 3 ) - 1 ) ).some( Boolean );
	const all = range( ROWS, ( j ) => range( COLS, ( i ) => [ i, j ] ) ).flat().filter( ( [ i, j ] ) => ! solid( i, j ) );
	const dot = ( [ i, j ], opts ) => circle( ( i + 0.5 ) * S * Z, ( j + 0.5 ) * S * Z, 9, opts );

	d.add(
		bars( 'flat', 190, 'On a screen', [ 1, 1, 1, 1 ] ), bars( 'deep', 1070, 'In a volume', [ 8, 4, 2, 1 ] ),
		group( 'air', [ dark( 'dark' ), group( 'useless', all.filter( ( at ) => ! near( at ) ).map( ( at ) => dot( at, { fill: C.sun } ) ) ), group( 'useful', all.filter( near ).map( ( at ) => dot( at, { fill: C.sun } ) ) ) ] ),
	);

	t.show( '#flat', 0.2 );
	t.show( '#deep', d.cue( 'In a volume' ) );
	t.pulse( '#deep0', d.cue( 'The finest one dominates' ), { amount: 1.06 } );
	t.show( '#air', d.cue( 'And most of its probes' ), { duration: 0.6 } );
	t.to( '#useless circle', { attr: { r: 6 }, fill: C.warn, duration: 0.6 }, d.cue( 'float in empty air' ) );
	t.to( '#useful circle', { fill: C.good, duration: 0.6 }, d.cue( 'float in empty air' ) );

}
