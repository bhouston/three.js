// Two dimensions: the golden ratio for both steps is a diagonal, two arbitrary steps are stripes,
// and the steps of the plastic number fill the square with the same number of points (Roberts 2018).

import { C, group, text } from '../shared/draw.js';
import { additive, phi, rSequence } from '../shared/noise.js';
import { dots, range, square } from './_gold.js';

const N = 150, SIZE = 470, TOP = 370, X = [ 96, 725, 1354 ];

const SETS = [
	{ id: 'twice', head: 'golden ratio, twice', verdict: 'a diagonal', fill: C.warn, point: ( i ) => additive( i, [ 1 / phi( 1 ), 1 / phi( 1 ) ] ) },
	{ id: 'any', head: 'two arbitrary steps', verdict: 'stripes', fill: C.warn, point: ( i ) => additive( i, [ Math.sqrt( 11 ), Math.sqrt( 13 ) ] ) },
	{ id: 'r2', head: [[ 'R2 sequence', C.good ], ' · Roberts, 2018' ], verdict: 'even', fill: C.good, point: ( i ) => rSequence( i, 2 ) },
];

export default function ( d ) {

	const { tl } = d;

	SETS.forEach( ( { id, head, verdict, fill, point }, i ) => {

		d.add( square( X[ i ], TOP, SIZE, { id: `sq-${ id }` } ) );
		d.add( group( `pts-${ id }`, dots( X[ i ], TOP, SIZE, range( N, ( k ) => point( k + 1 ) ), { r: 6.5, fill, cls: `pt-${ id }` } ) ) );
		d.add( text( X[ i ], TOP - 20, head, { id: `head-${ id }`, size: 34, weight: 700 } ) );
		d.add( text( X[ i ] + SIZE, TOP + SIZE + 44, verdict, { id: `verdict-${ id }`, size: 34, weight: 900, fill, anchor: 'end' } ) );

	} );

	d.add( text( 96, 245, [ 'two dimensions, ', [ 'two steps', C.sun ]], { id: 'two', size: 64, weight: 900 } ) );

	d.add( group( 'roots', [
		text( 96, 205, [ 'x² = x + 1', [ '  →  ', C.faint ], [ 'ϕ ≈ 1.62', C.sun ], [ '   golden ratio', C.dim ]], { id: 'square', size: 44, weight: 700, mono: true } ),
		text( 96, 270, [ 'x³ = x + 1', [ '  →  ', C.faint ], [ 'g ≈ 1.32', C.good ], [ '   plastic number', C.dim ]], { id: 'cube', size: 44, weight: 700, mono: true } ),
		text( 1824, 270, [ 'steps ', [ '1/g', C.good ], ', ', [ '1/g²', C.good ]], { id: 'steps', size: 44, weight: 700, mono: true, anchor: 'end' } ),
	] ) );

	const twice = d.cue( 'Use the golden ratio for both' ), any = d.cue( 'Use two arbitrary numbers' ), roberts = d.cue( 'Martin Roberts' );
	const steps = d.cue( 'One over it' ), r2 = d.cue( 'the R2 sequence' );

	tl.show( '#two', 0.3 );
	tl.show( '#sq-twice, #sq-any', 0.3 );

	tl.show( '#head-twice', twice, { y: 16 } );
	tl.show( '.pt-twice', twice + 0.3, { stagger: 0.008, duration: 0.2 } );
	tl.show( '#verdict-twice', d.cue( 'fall on a diagonal' ) );

	tl.show( '#head-any', any, { y: 16 } );
	tl.show( '.pt-any', any + 0.3, { stagger: 0.012, duration: 0.2 } );
	tl.show( '#verdict-any', d.cue( 'line up in stripes' ) );

	tl.hide( '#two', roberts - 0.3 );
	tl.show( '#sq-r2', roberts );
	tl.show( '#square', d.cue( 'The golden ratio solves' ), { y: 16 } );
	tl.show( '#cube', d.cue( 'Raise the power' ), { y: 16 } );
	tl.show( '#steps', steps, { y: 16 } );
	tl.show( '.pt-r2', steps + 0.5, { stagger: Math.min( 0.02, ( r2 - steps - 0.8 ) / N ), duration: 0.2 } );
	tl.show( '#head-r2', r2, { y: 16 } );
	tl.show( '#verdict-r2', r2 + 0.4 );

}
