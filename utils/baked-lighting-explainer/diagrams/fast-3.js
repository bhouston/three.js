// The finished kitchen under a small picture of TAAU: about half the pixels are rendered and the full grid is rebuilt from the frames before.

import { C, arrow, group, panel, rect, text, tag } from '../shared/draw.js';
import { frame, room } from './_measured.js';

// a disc sampled on a grid of n by n pixels, `size` across
function pixels( x, y, size, n, color ) {

	const cell = size / n, cells = [];

	for ( let i = 0; i < n * n; i ++ ) {

		const u = ( i % n + 0.5 ) / n - 0.5, v = ( Math.floor( i / n ) + 0.5 ) / n - 0.5;

		cells.push( rect( x + ( i % n ) * cell, y + Math.floor( i / n ) * cell, cell, cell, { fill: color, 'fill-opacity': Math.hypot( u, v ) < 0.36 ? 0.9 : 0.18, stroke: C.panel, sw: 2 } ) );

	}

	return cells;

}

export default function ( d ) {

	d.video( 'k-full-slow' );

	const X = 96, Y = 190, S = 240, low = X + 60, high = X + 470, top = Y + 50;

	d.add( group( 'taau', [
		panel( X, Y, 770, 400 ),
		group( 'low', [
			pixels( low, top, S, 6, C.sun ),
			text( low + S / 2, top + S + 50, 'Rendered: about half', { size: 26, anchor: 'middle', weight: 700 } ),
		] ),
		group( 'history', [
			arrow( low + S + 30, top + S / 2, high - 30, top + S / 2, { stroke: C.bounce, sw: 5, head: 18 } ),
			text( ( low + S + high ) / 2, top + S / 2 - 24, 'TAAU', { size: 28, anchor: 'middle', weight: 900, fill: C.bounce } ),
			text( ( low + S + high ) / 2, top + S / 2 + 50, 'past frames', { size: 22, anchor: 'middle', fill: C.dim } ),
		] ),
		group( 'high', [
			pixels( high, top, S, 8, C.good ),
			text( high + S / 2, top + S + 50, 'Rebuilt: full image', { size: 26, anchor: 'middle', weight: 700 } ),
		] ),
	] ) );

	d.add(
		tag( 1824, 176, 'Mip bias: crisp textures', { id: 'mip', anchor: 'end' } ),
		tag( 1824, 244, 'At rest: a sharper still', { id: 'rest', anchor: 'end' } ),
		tag( 1824, 176, 'Full TAAU video below', { id: 'linked', anchor: 'end', fill: C.sun } )
	);

	const refine = d.cue( 'Two refinements' ), linked = d.cue( 'I have a whole video' );

	// what the kitchen measured at 1080p: every pixel shaded, and three quarters of the resolution through TAAU
	const { allNative, all } = room( 'Kitchen' ).fps;

	d.add( tag( X, Y + 420, `Kitchen, 1080p: ${ frame( allNative ) } → ${ frame( all ) } ms a frame`, { id: 'cost', fill: C.good } ) );
	d.tl.show( '#cost', d.cue( 'rebuilds the full image', 0.8 ) ).hide( '#cost', refine - 0.3 );

	d.tl.show( '#taau', d.cue( 'We render about half' ) ).show( '#history', d.cue( 'temporal anti-aliasing' ) ).show( '#high', d.cue( 'rebuilds the full image' ) );
	d.tl.hide( '#taau', refine - 0.3 );
	d.tl.show( '#mip', d.cue( 'A mip bias' ) ).show( '#rest', d.cue( 'And when the camera stops' ) );
	d.tl.hide( '#mip, #rest', linked - 0.3 ).show( '#linked', linked );

}
