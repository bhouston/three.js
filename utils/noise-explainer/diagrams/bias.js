import { C, circle, group, line, rect, text } from '../shared/draw.js';
import { random } from '../shared/noise.js';
import { dots, range, square } from './_gold.js';

export default function ( d ) {

	const next = random( 83 );
	const x = v => 850 + 940 * v;
	d.add( text( 96, 206, 'Light coverage', { size: 42, weight: 900 } ),
		square( 96, 265, 540 ), rect( 96, 535, 270, 270, { fill: C.sun, opacity: 0.4 } ),
		text( 96, 870, 'Target   25%', { size: 40, weight: 700, fill: C.sun } ),
		text( 850, 206, 'Estimate across 96 trials', { size: 42, weight: 900 } ) );
	for ( const p of [ 0, 0.25, 0.5, 0.75, 1 ] ) {

		d.add( line( x( p ), 255, x( p ), 805, { stroke: p === 0.25 ? C.sun : C.edge } ),
			text( x( p ), 860, p * 100 + '%', { size: 30, anchor: 'middle' } ) );

	}

	[ 'independent draws', 'More samples', 'same number twice' ].forEach( ( cue, i ) => {

		const n = i === 0 ? 16 : 256, locked = i === 2;
		const fill = locked ? C.warn : C.bounce;
		const y = 380 + i * 183;
		const points = range( 96, ( j ) => {

			const samples = range( n, () => {

				const u = next();
				return [ u, locked ? u : next() ];

			} );
			if ( j === 0 ) d.add( group( 'points' + i, dots( 96, 265, 540, samples, { fill, r: 5 } ) ) );
			const hits = samples.filter( ( [ u, v ] ) => u < 0.5 && v < 0.5 ).length;
			return circle( x( hits / n ), y + ( j % 13 - 6 ) * 6, 5, { fill, opacity: 0.7 } );

		} );
		d.add( group( 'row' + i, [
			text( 850, y - 63, locked ? '256 samples   /   phase locking' : n + ' independent samples', { size: 34, fill, weight: 700 } ),
			points,
		] ) );
		const at = d.cue( cue );
		if ( i ) d.tl.hide( '#points' + ( i - 1 ), at - 0.3 );
		d.tl.show( '#points' + i + ', #row' + i, at );

	} );
	d.add( text( 1450, 380, 'Variance', { size: 36, fill: C.bounce, id: 'variance', weight: 900 } ),
		text( 1450, 745, 'Bias   +0.25', { size: 36, fill: C.warn, id: 'bias', weight: 900 } ) );
	d.tl.show( '#variance', d.cue( 'Variance' ) );
	d.tl.show( '#bias', d.cue( 'is bias' ) );

}
