// Illustrative frame budgets at native and reduced resolution.

import { C, SAFE, group, rect, text } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d, y = [ 330, 590 ], h = 120;

	const bar = ( id, top, label, pixels, note ) => group( id, [
		text( SAFE.x, top - 28, label, { size: 34, weight: 700 } ),
		rect( SAFE.x, top, SAFE.w * pixels, h, { fill: C.warn, rx: 12, class: 'pixels' } ),
		rect( SAFE.x + SAFE.w * pixels + 8, top, SAFE.w * ( 1 - pixels ) - 8, h, { fill: C.good, rx: 12, class: 'rest' } ),
		text( SAFE.x + 28, top + 74, 'shading pixels', { size: 30, weight: 700, fill: C.ground } ),
		text( SAFE.right - 28, top + 74, note, { size: 30, weight: 700, fill: C.ground, anchor: 'end' } ),
	] );

	d.add( text( SAFE.x, 230, 'Example budget at 60 fps · 16.7 ms per frame', { id: 'head', size: 52, weight: 900 } ) );
	d.add( bar( 'native', y[ 0 ], 'Every pixel, every frame', 0.72, 'the rest' ) );
	d.add( bar( 'temporal', y[ 1 ], 'Fewer pixels, reused over time', 0.32, 'upscaling · lighting · shadows' ) );
	d.add( text( SAFE.x, 820, 'allow time for reconstruction', { id: 'more', size: 40, weight: 900, fill: C.good } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#native', d.cue( 'sixteen point seven' ), { y: 16 } );
	tl.show( '#temporal', d.cue( 'drawing fewer' ), { y: 16 } );
	tl.show( '#more', d.cue( 'The upscaler' ), { x: - 24 } );

}
