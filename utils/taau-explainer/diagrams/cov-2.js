// The pull request: a filter sized in output pixels, and its summed weight as the share of the new frame.

import { C, group, rect, text } from '../shared/draw.js';
import { COL, EQUAL, HIT, MISS, base, clipped, coverage, kernel, labels, outline, row, samples, shares } from './_cov.js';

export default function ( d ) {

	const { ground, output, input, dots } = base();

	d.add( ground, shares( 'equal', () => EQUAL ), shares( 'weighted', coverage ), output, input );
	d.add( clipped( samples.map( ( sample ) => kernel( sample, 0.9, C.sun, { cls: 'narrow', steps: 4 } ) ) ) );
	d.add( dots, outline( 'hit', HIT, C.sun ), outline( 'miss', MISS, C.bounce ), labels() );

	d.add(
		text( COL, 235, 'Filter sized in output pixels', { id: 'head', size: 52, weight: 900 } ),
		text( COL, 292, [ 'its total weight = ', [ 'confidence', C.sun ] ], { id: 'sub', size: 36, weight: 700 } ),
		row( 'row-hit', 340, { hit: true, share: coverage( ...HIT ), label: 'a sample landed here', note: 'new frame', fill: C.sun } ),
		row( 'row-miss', 480, { hit: false, share: coverage( ...MISS ), label: 'none came close', note: 'history', fill: C.bounce } ),
		group( 'pr', [
			rect( COL, 640, 944, 116, { fill: C.panel, stroke: C.edge, sw: 2, rx: 12 } ),
			text( COL + 28, 688, '#35986', { size: 32, weight: 900, mono: true, fill: C.sun } ),
			text( COL + 28, 732, 'TAAUNode: Weight the current frame by sample coverage', { size: 28 } ),
		] ),
		text( COL, 800, 'after FSR 2: ComputeUpsampledColorAndWeight, Accumulate', { id: 'source', size: 24, fill: C.dim } ),
	);

	const { tl } = d;

	tl.show( '.narrow', d.cue( 'It sizes the filter' ), { scale: 0.2, stagger: 0.04 } );
	tl.show( '#head', d.cue( 'It sizes the filter' ), { y: 16 } );
	tl.show( '#weighted', d.cue( "the filter's total weight" ), { duration: 0.8 } );
	tl.hide( '#equal', d.cue( "the filter's total weight" ), { duration: 0.8 } );
	tl.show( '#sub', d.cue( "the filter's total weight" ) );
	tl.show( '#hit, #row-hit', d.cue( 'Where a sample landed' ) );
	tl.show( '#miss, #row-miss', d.cue( 'Where none came close' ) );
	tl.show( '#pr', d.cue( 'Pull request' ), { y: 16 } );
	tl.show( '#source', d.cue( 'Pull request', 0.5 ) );

}
