// The budget of a frame: what is not spent on shading pixels is spent on everything else.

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

	d.add( text( SAFE.x, 230, 'One frame, one budget', { id: 'head', size: 52, weight: 900 } ) );
	d.add( bar( 'native', y[ 0 ], 'Every pixel, every frame', 0.72, 'the rest' ) );
	d.add( bar( 'temporal', y[ 1 ], 'Fewer pixels, reused over time', 0.32, 'lighting · shadows · geometry' ) );
	d.add( text( SAFE.x, 820, 'far more in each frame', { id: 'more', size: 40, weight: 900, fill: C.good } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#native', d.cue( 'not just anti-aliasing' ), { y: 16 } );
	tl.show( '#temporal', d.cue( 'budget machine' ), { y: 16 } );
	tl.show( '#more', d.cue( 'far more' ), { x: - 24 } );

}
