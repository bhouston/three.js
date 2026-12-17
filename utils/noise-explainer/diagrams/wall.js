import { C, group, line, text } from '../shared/draw.js';

// Static Cornell scene, visibility bitmask and ray experiments reported in #346.
// The two pipelines have different lighting gains. Only compare rows within a test.
export default function ( d ) {

	const right = { anchor: 'end', size: 36, weight: 700 };
	d.add( text( 96, 195, 'SSGI  /  Visibility bitmask', { size: 46, weight: 900 } ),
		text( 1190, 195, 'Wall peak / median', right ), text( 1810, 195, 'Isolated red spikes', right ),
		line( 96, 225, 1810, 225, { stroke: C.faint } ) );

	const rows = [
		[ 'Scrolled IGN', '375×', '14', 'strongest peak', C.sun ],
		[ 'Per-pixel shift', '7×', '371', 'A separate shift', C.bounce ],
		[ 'Shifted 2×2', '18×', '10', 'The shifted blocks', C.good ],
	];
	rows.forEach( ( [ name, peak, spikes, cue, fill ], i ) => {

		const y = 315 + i * 98;
		d.add( group( 'row' + i, [
			text( 96, y, name, { size: 44, weight: 700, fill } ),
			text( 1190, y, peak, { ...right, size: 48, fill } ),
			text( 1810, y, spikes, { ...right, size: 48, fill } ),
		] ) );
		d.tl.show( '#row' + i, d.cue( cue ) );

	} );

	d.add( text( 96, 600, '128×128 wall residual  ·  512-frame mean  ·  32 spectra  ·  spikes counted over 16 frames', { size: 31, fill: C.dim } ),
		group( 'rays', [
			line( 96, 658, 1810, 658, { stroke: C.faint } ),
			text( 96, 733, 'Ray-traced SSGI  /  Wall peak relative to median', { size: 41, weight: 900 } ),
			text( 96, 838, 'Original   222×', { size: 43, fill: C.sun } ),
			text( 620, 838, 'R3 rays   157×', { size: 43, fill: C.bounce } ),
			text( 1120, 838, 'R3 rays + R1 filter   21×', { size: 43, fill: C.good, id: 'both' } ),
		] ) );
	d.tl.show( '#rays', d.cue( 'ray traced' ) );
	d.tl.show( '#both', d.cue( 'Changing both' ) );

}
