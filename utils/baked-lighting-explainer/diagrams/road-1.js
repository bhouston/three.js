// The roadmap: four layers of lighting and two extras, then the same layers in Unreal Engine and Unity since the 2010s.

import { C, circle, group, line, panel, path, rect, text } from '../shared/draw.js';
import { cubeIcon, dotsIcon, sunIcon, textureIcon } from './_parts.js';

const ROW = 160, STEP = 180, TOP = 170, LEFT = 96, W = 704, RX = 900, RW = 924;
const INK = 'currentColor';

export default function ( d ) {

	const rowY = ( i ) => TOP + i * STEP;

	// the stack: a layer is amber while it is named, then ink
	const layers = [
		[ 'Direct light', 'computed live', sunIcon, 'direct light' ],
		[ 'Light map', 'bounced light', textureIcon, 'a light map' ],
		[ 'Light probes', 'small objects', dotsIcon, 'light probes for' ],
		[ 'Reflection probes', 'shiny objects', cubeIcon, 'reflection probes for' ],
	];
	const extrasAt = d.cue( 'Then two things' );

	d.add( group( 'stack', layers.map( ( [ title, sub, icon ], i ) => group( `layer${ i }`, [
		rect( LEFT, rowY( i ), W, ROW, { fill: C.panel, stroke: INK, sw: 3, rx: 14 } ),
		icon( LEFT + 90, rowY( i ) + ROW / 2, 84, INK ),
		text( LEFT + 176, rowY( i ) + 76, title, { size: 44, weight: 700, fill: INK } ),
		text( LEFT + 176, rowY( i ) + 120, sub, { size: 28, fill: C.dim } ),
	], { style: `color: ${ C.sun }` } ) ) ) );

	layers.forEach( ( layer, i ) => {

		d.tl.show( `#layer${ i }`, d.cue( layer[ 3 ] ), { x: - 40 } );
		d.tl.to( `#layer${ i }`, { color: C.ink, duration: 0.4 }, i < 3 ? d.cue( layers[ i + 1 ][ 3 ] ) : extrasAt );

	} );

	// the two extras, set apart on the right
	const cardY = [ rowY( 1 ), rowY( 2 ) ], cx = RX + 90;
	const upscale = [ rect( cx - 44, cardY[ 0 ] + 86, 30, 30, { stroke: INK, sw: 4, rx: 3 } ), path( `M ${ cx - 8 } ${ cardY[ 0 ] + 80 } L ${ cx + 4 } ${ cardY[ 0 ] + 68 }`, { stroke: INK, sw: 4 } ), rect( cx - 4, cardY[ 0 ] + 38, 52, 52, { stroke: INK, sw: 4, rx: 4 } ), line( cx + 22, cardY[ 0 ] + 38, cx + 22, cardY[ 0 ] + 90, { stroke: INK, sw: 2 } ), line( cx - 4, cardY[ 0 ] + 64, cx + 48, cardY[ 0 ] + 64, { stroke: INK, sw: 2 } ) ];
	const eyeY = cardY[ 1 ] + ROW / 2;
	const eye = [ path( `M ${ cx - 46 } ${ eyeY } Q ${ cx } ${ eyeY - 50 } ${ cx + 46 } ${ eyeY } Q ${ cx } ${ eyeY + 50 } ${ cx - 46 } ${ eyeY } Z`, { stroke: INK, sw: 4 } ), circle( cx, eyeY, 13, { fill: INK } ) ];

	d.add( group( 'extras', [
		text( RX, cardY[ 0 ] - 26, 'Pleasant to use', { id: 'plus', size: 30, fill: C.dim, weight: 700 } ),
		[[ 'Temporal upscaling', upscale ], [ 'First-person navigation', eye ]].map( ( [ title, icon ], i ) => group( `extra${ i }`, [
			rect( RX, cardY[ i ], RW, ROW, { fill: C.panel, stroke: INK, sw: 3, rx: 14 } ),
			icon,
			text( RX + 176, cardY[ i ] + 96, title, { size: 44, weight: 700, fill: INK } ),
		], { style: `color: ${ C.sun }` } ) ),
	] ) );

	const newAt = d.cue( 'None of this' );

	d.tl.show( '#plus', extrasAt );
	d.tl.show( '#extra0', d.cue( 'temporal upscaling' ), { x: 40 } ).to( '#extra0', { color: C.ink, duration: 0.4 }, d.cue( 'walking through' ) );
	d.tl.show( '#extra1', d.cue( 'walking through' ), { x: 40 } ).to( '#extra1', { color: C.ink, duration: 0.4 }, newAt - 0.4 );
	d.tl.hide( '#extras', newAt ).to( '#stack', { opacity: 0.55, duration: 0.4 }, newAt );

	// the same layers in the game engines, each cell beside its layer
	const colW = ( RW - 44 ) / 2, colX = [ RX, RX + colW + 44 ];
	const cell = ( id, col, row, lines ) => group( id, [
		panel( colX[ col ], rowY( row ), colW, ROW ),
		lines.map( ( content, j ) => text( colX[ col ] + colW / 2, rowY( row ) + ROW / 2 + 11 + ( j - ( lines.length - 1 ) / 2 ) * 44, content, { size: 34, weight: 700, anchor: 'middle' } ) ),
	] );

	d.add(
		group( 'era', [
			text( RX, 226, '2010s', { size: 44, weight: 900, fill: C.sun } ),
			line( RX + 170, 212, RX + RW - 150, 212, { id: 'years', stroke: C.sun, sw: 4, draw: true } ),
		] ),
		text( RX + RW, 226, 'today', { id: 'today', size: 44, weight: 900, fill: C.sun, anchor: 'end' } ),
		text( colX[ 0 ] + colW / 2, 318, 'Unreal Engine', { id: 'unreal', size: 40, weight: 700, anchor: 'middle' } ),
		text( colX[ 1 ] + colW / 2, 318, 'Unity', { id: 'unity', size: 40, weight: 700, anchor: 'middle' } ),
		cell( 'lightmass', 0, 1, [ 'Lightmass' ] ),
		cell( 'captures', 0, 3, [ 'Reflection captures' ] ),
		cell( 'ulm', 1, 1, [ 'Baked light maps' ] ),
		cell( 'ulp', 1, 2, [ 'Light probes' ] ),
		cell( 'urp', 1, 3, [ 'Box-projected', 'reflection probes' ] ),
	);

	const since = d.cue( 'since the 2010s' );

	d.tl.show( '#era', since ).draw( '#years', since + 0.2, { duration: 1.2 } );
	d.tl.show( '#unreal', d.cue( 'Unreal Engine' ) ).show( '#lightmass', d.cue( 'Lightmass' ), { x: 30 } ).show( '#captures', d.cue( 'reflection captures' ), { x: 30 } );
	d.tl.show( '#unity', d.cue( 'Unity has' ) ).show( '#ulm', d.cue( 'baked light maps' ), { x: 30 } ).show( '#ulp', d.cue( 'light probes and box' ), { x: 30 } ).show( '#urp', d.cue( 'box-projected' ), { x: 30 } );
	d.tl.show( '#today', d.cue( 'ship this way today' ) );

}
