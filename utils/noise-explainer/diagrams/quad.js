import { C, circle, group, line, rect, text } from '../shared/draw.js';
import { hash, rSequence } from '../shared/noise.js';
import { ranks } from './_experiment.js';
import { fract, range } from './_gold.js';

export default function ( d ) {

	const { tl } = d;
	const left = 1000, top = 230, cell = 145;
	const shift = hash( 0, 0 );
	d.add( text( 96, 195, 'Screen pixels', { size: 42, weight: 900 } ),
		text( left, 195, 'Angle × step offset', { size: 42, weight: 900 } ) );
	for ( let i = 0; i < 9; i ++ ) {

		const x = i % 3, y = Math.floor( i / 3 );
		const rank = y * 2 + x;
		const fill = x < 2 && y < 2 ? C.kids[ rank ] : C.edge;
		d.add( rect( 96 + x * 195, top + y * 195, 187, 187, { fill, rx: 10 } ) );

	}

	d.add( group( 'grid', range( 5, i => [
		line( left + cell * i, top, left + cell * i, top + 580, { stroke: C.faint } ),
		line( left, top + cell * i, left + 580, top + cell * i, { stroke: C.faint } ),
	] ) ) );
	tl.show( '#grid', d.cue( 'Divide' ) );
	ranks.forEach( ( [ u, v ], i ) => {

		const id = 'dot' + i;
		d.add( circle( left + cell / 2 + u * cell, top + 580 - cell / 2, 25, { fill: C.kids[ i ], id } ) );
		tl.show( '#' + id, d.cue( 'one sample' ) + i * 0.2, { x: 0 } );
		tl.to( '#' + id, { y: - v * cell, duration: 0.6 }, d.cue( 'distance' ) );

		for ( let f = 0; f <= 5; f ++ ) {

			const [ a, b ] = rSequence( f, 2 );
			const at = f === 0 ? d.cue( 'wrapping' ) : d.cue( 'Advance' ) + ( f - 1 ) * 0.6;
			tl.set( '#' + id, {
				x: 580 * fract( u / 4 + shift[ 0 ] + a ) - cell / 2 - u * cell,
				y: cell / 2 - 580 * fract( v / 4 + shift[ 1 ] + b ),
			}, at );

		}

	} );
	d.add( text( 96, 878, '3×3 window', { size: 36, fill: C.dim } ),
		text( left, 878, 'One point per row and column', { size: 36, id: 'label', fill: C.good } ) );
	tl.show( '#label', d.cue( 'Latin hypercube' ) );

}
