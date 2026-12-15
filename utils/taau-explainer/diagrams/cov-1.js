// Today: every output pixel takes the same share of the new frame, and the filter that reaches the pixels
// no sample landed on is wide.

import { C, text } from '../shared/draw.js';
import { COL, EQUAL, HIT, MISS, base, clipped, kernel, labels, outline, row, samples, shares } from './_cov.js';

export default function ( d ) {

	const { ground, output, input, dots } = base();

	d.add( ground, shares( 'equal', () => EQUAL ), output, input );
	d.add( clipped( kernel( samples[ 4 ], 2.4, C.warn, { cls: 'wide' } ) ) );
	d.add( dots, outline( 'hit', HIT, C.sun ), outline( 'miss', MISS, C.bounce ), labels() );

	d.add(
		text( COL, 250, 'Same share for every pixel', { id: 'head', size: 52, weight: 900 } ),
		row( 'row-hit', 320, { hit: true, share: EQUAL, label: 'a sample landed here', note: 'same', fill: C.sun } ),
		row( 'row-miss', 470, { hit: false, share: EQUAL, label: 'nothing landed here', note: 'same', fill: C.bounce } ),
		text( COL, 690, 'to reach the empty pixels', { id: 'reach', size: 30, fill: C.dim } ),
		text( COL, 770, 'wide filter = blur', { id: 'blur', size: 64, weight: 900, fill: C.warn } ),
	);

	const { tl } = d;

	tl.show( '#input, #dots, #l-in', d.cue( 'the new frame' ) );
	tl.show( '#equal .cell', d.cue( 'every output pixel' ), { stagger: 0.02 } );
	tl.show( '#head', d.cue( 'every output pixel' ), { y: 16 } );
	tl.show( '#hit, #row-hit', d.cue( 'whether a sample landed' ) );
	tl.show( '#miss, #row-miss', d.cue( 'nowhere near' ) );
	tl.show( '.wide', d.cue( 'To reach' ), { scale: 0.2, duration: 0.8 } );
	tl.show( '#reach', d.cue( 'To reach' ) );
	tl.show( '#blur', d.cue( 'a wide filter is' ), { y: 16 } );

}
