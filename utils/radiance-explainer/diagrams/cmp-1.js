import { panel } from '../shared/draw.js';
import { C, HUES, group, text } from './_flat.js';

const CARDS = [
	{ name: 'Radiance cascades', cue: 'If your world is flat', fill: HUES[ 0 ], rows: [[ 'Best for', '2D and screen space' ], [ 'Detail goes to', 'each distance' ], [ 'Noise', 'none' ], [ 'Weak spot', 'what is off screen' ]] },
	{ name: 'Radiance sweeping', cue: 'If it\'s small', fill: HUES[ 1 ], rows: [[ 'Best for', 'small, blocky worlds' ], [ 'Detail goes to', 'every cell' ], [ 'Noise', 'none' ], [ 'Weak spot', 'big or fine scenes' ]] },
	{ name: 'Split cascades', cue: 'And if it\'s large', fill: HUES[ 2 ], rows: [[ 'Best for', 'large, detailed 3D' ], [ 'Detail goes to', 'what you can see' ], [ 'Noise', 'some shimmer, some lag' ], [ 'Weak spot', 'thin walls' ]] },
];

export default function ( d ) {

	CARDS.forEach( ( { name, cue, fill, rows }, i ) => {

		const x = 96 + i * 588;

		d.add( group( `card${ i }`, [
			panel( x, 210, 552, 610, { accent: fill } ),
			text( x + 40, 290, name, { size: 42, weight: 900, fill } ),
			rows.map( ( [ key, value ], j ) => [ text( x + 40, 370 + j * 118, key, { size: 26, fill: C.dim } ), text( x + 40, 414 + j * 118, value, { size: 36, weight: 700 } ) ] ),
		] ) );
		d.tl.show( `#card${ i }`, d.cue( cue ), { y: 30 } );

	} );

}
