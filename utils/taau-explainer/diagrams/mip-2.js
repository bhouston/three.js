// The fix: a bias of log2 of the resolution scale, minus one at half resolution, set on the context of the scene pass.

import { C, arrow, code, group, rect, text } from '../shared/draw.js';
import { chain } from './_mip.js';

const SIZE = 310, GAP = 120, X = 1824 - 3 * SIZE - 2 * GAP - 9, Y = 250;

export default function ( d ) {

	const mips = chain( X, Y, SIZE, GAP, { selected: 1, stroke: C.warn } );
	const ax = mips.x( 1 ) - 14, bx = mips.x( 0 ) + SIZE + 14, ay = Y + SIZE / 2;

	const source = code( 96, 700, [
		'const textureBias = uniform( Math.log2( 0.5 ) );',
		'scenePass.contextNode = context( { textureBias } );',
	], { id: 'code' } );

	const px = 96 + source.w + 40;

	d.add(
		mips.svg,
		group( 'back', [
						arrow( ax, ay + 30, bx, ay + 30, { stroke: C.good, sw: 6, head: 22 } ),
			text( ( ax + bx ) / 2 + 4, ay + 2, '−1', { size: 40, weight: 900, mono: true, anchor: 'middle', fill: C.good } ),
		] ),
		text( 96, 262, 'DLSS and FSR 2 guides', { id: 'guides', size: 30, weight: 700, fill: C.dim } ),
		text( 96, 330, 'bias = log2( scale )', { id: 'rule', size: 40, weight: 700, mono: true } ),
		text( 96, 430, [ 'log2( 0.5 ) = ', [ '−1', C.good ] ], { id: 'value', size: 40, weight: 700, mono: true } ),
		text( 96, 492, 'one mip level sharper', { id: 'sharper', size: 32, weight: 700, fill: C.good } ),
		source.svg,
		group( 'pr', [
			rect( px, 728, 1824 - px, 68, { fill: C.panel, stroke: C.edge, sw: 2, rx: 12 } ),
			text( px + 24, 774, '#35987', { size: 32, weight: 900, mono: true, fill: C.sun } ),
			text( px + 160, 773, 'TextureNode: Add a textureBias context', { size: 28 } ),
		] ),
	);

	const { tl } = d, minus = d.cue( 'that is minus one' );

	tl.show( '#guides', d.cue( 'DLSS' ) );
	tl.show( '#rule', d.cue( 'bias every texture lookup' ), { y: 16 } );
	tl.show( '#value', d.cue( 'At half resolution' ), { y: 16 } );
	tl.show( '#back', minus );
	tl.to( '#sel', { x: - mips.step, stroke: C.good, duration: 0.7, ease: 'power2.inOut' }, minus + 0.2 );
	tl.show( '#sharper', d.cue( 'a mip level sharper' ) );
	tl.show( '#pr', d.cue( 'Pull request' ), { y: 16 } );
	tl.show( '#code', d.cue( 'adds a texture bias' ), { y: 16 } );
	tl.highlight( source, 0, d.cue( 'adds a texture bias', 0.3 ) );
	tl.highlight( source, 1, d.cue( 'the context of a pass' ) );

}
