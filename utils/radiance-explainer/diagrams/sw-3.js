import { full, label } from './_flat.js';
import { SCENE, cached, solids, sweepDirections, swept, W, H } from '../shared/flat.js';

const STEPS = [ 1, 2, 4, 8, 16, 32, 64 ];

// The sum of the first n of 64 directions, taken from all around.
const sums = () => cached( 'sums', () => {

	const list = sweepDirections( 8 ), solid = solids( SCENE ), sum = new Float64Array( W * H * 3 ), out = [];

	for ( let i = 0; i < 64; i ++ ) {

		// side, half and slope in the order that spreads the first few
		const side = [ 0, 1, 2, 3 ][ i % 4 ], half = ( i >> 2 ) % 2, slope = [ 3, 6, 1, 5, 0, 7, 2, 4 ][ i >> 3 ];
		swept( SCENE, list[ side * 16 + half * 8 + slope ], solid ).forEach( ( v, k ) => {

			sum[ k ] += v / 64;

		} );
		if ( STEPS.includes( i + 1 ) ) out.push( sum.slice() );

	}

	return out;

} );

export default function ( d ) {

	const start = d.cue( 'So sweep from every side' ), end = d.cue( 'And look at the cost', - 0.6 );

	STEPS.forEach( ( n, i ) => {

		const at = start + ( end - start ) * i / ( STEPS.length - 1 );

		d.add( full( `sum${ i }`, sums()[ i ] ), label( n === 1 ? '1 direction' : `${ n } directions`, `count${ i }` ) );
		if ( i === 0 ) return;
		d.tl.show( `#sum${ i }`, at, { duration: 0.5 } );
		d.tl.show( `#count${ i }`, at, { duration: 0.1 } );
		d.tl.hide( `#count${ i - 1 }`, at, { duration: 0.1 } );

	} );

}
