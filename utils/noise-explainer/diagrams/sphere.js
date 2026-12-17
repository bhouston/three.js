import { group, text } from '../shared/draw.js';
import { experiment, patch } from './_experiment.js';

export default function ( d ) {

	const results = experiment();
	const center = { anchor: 'middle', weight: 900, size: 33 };

	results.forEach( ( { name, fill }, i ) => {

		d.add( text( 260 + i * 350, 330, name, { ...center, fill } ) );

	} );

	const residual = group( 'residual', [
		text( 960, 875, 'Error ×8    /    mid-gray = exact', { ...center } ),
		results.map( ( { frames, reference }, i ) => patch( 100 + i * 350, 396, 320,
			frames[ 4 ].image.map( ( v, j ) => 0.5 + 8 * ( v - reference[ j ] ) ) ) ),
	] );

	const cues = [ 'one frame', 'average four', 'At sixteen', 'By sixty four' ];
	cues.forEach( ( cue, k ) => {

		const n = 4 ** k;
		d.add( group( 'step' + k, [
			text( 960, 215, n === 1 ? '1 frame' : n + ' frames', { ...center, size: 54 } ),
			results.map( ( { frames, fill }, i ) => {

				const { image, error } = frames[ k * 2 ];
				const x = 260 + i * 350;
				return [
					patch( x - 160, 396, 320, image ),
					text( x, 792, 'RMSE ' + error.toFixed( 4 ), { ...center, mono: true, size: 29, fill } ),
				];

			} ),
		] ) );

		if ( k > 0 ) {

			const at = d.cue( cue );
			d.tl.hide( '#step' + ( k - 1 ), at, { duration: 0.01 } );
			d.tl.show( '#step' + k, at, { duration: 0.01 } );

		}

	} );

	d.add( residual );
	d.tl.show( '#residual', d.cue( 'subtract the reference' ), { duration: 0.12 } );
	d.tl.hide( '#residual', d.cue( 'By sixty four' ), { duration: 0.01 } );

}
