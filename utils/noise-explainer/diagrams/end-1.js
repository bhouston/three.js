import { C, group, line, text } from '../shared/draw.js';
import { experiment, patch, spatial, temporal } from './_experiment.js';

export default function ( d ) {

	const rows = experiment( [
		{ name: 'Spatial', start: spatial, volume: true, fill: C.bounce },
		{ name: 'Spatiotemporal', start: temporal, volume: true, fill: '#f18bc4' },
		{ name: 'Spatial slice + R1', start: spatial, fill: C.good },
	] );
	const label = { size: 38, weight: 900 };
	d.add( text( 96, 203, 'FAST blue noise', { ...label, size: 46 } ),
		text( 760, 203, '32 frames', label ),
		text( 1300, 203, '1,024 frames', { ...label, id: 'long' } ) );
	rows.forEach( ( { name, frames, fill }, i ) => {

		const y = 240 + i * 164;
		d.add( group( 'row' + i, [
			text( 96, y + 88, name, { ...label, fill } ),
			[ 5, 10 ].map( ( k, j ) => {

				const x = 760 + 540 * j;
				const { image, error } = frames[ k ];
				return group( null, [
					patch( x, y, 144, image ),
					text( x + 165, y + 88, error.toFixed( 5 ), { size: 40, mono: true, fill } ),
				], { cls: j ? 'later' : 'early' } );

			} ),
		] ) );

	} );
	d.add( text( 96, 753, 'Sphere RMSE   ·   running mean and 3×3 blur', { size: 30, fill: C.dim } ),
		group( 'cost', [
			line( 96, 785, 1824, 785, { stroke: C.faint } ),
			text( 96, 865, 'Two full atlases', label ),
			text( 760, 865, '≈ 6 MB download', { ...label, fill: C.sun } ),
			text( 1300, 865, '> 30 s to generate', { ...label, fill: C.sun } ),
		] ) );
	d.tl.show( '#row1', d.cue( 'The other' ) );
	d.tl.show( '#row2', d.cue( 'just one slice' ) );
	d.tl.show( '#long, .later', d.cue( 'At a thousand' ) );
	d.tl.show( '#cost', d.cue( 'The catch' ) );

}
