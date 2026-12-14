// Shipping: a bake in the browser, or better one bake on a GPU server whose three results travel in the glTF to every device.

import { C, arrow, circle, group, line, panel, rect, text } from '../shared/draw.js';
import { room, size } from './_measured.js';
import { cubeIcon, desktop, dotsIcon, laptop, phone, textureIcon } from './_parts.js';

const GX = 700, GW = 640, DX = 1660;

export default function ( d ) {

	const seconds = [ 'Kitchen', 'Bathroom', 'Living Room' ].map( ( name ) => Math.round( room( name ).bake.firstSeconds ) );

	// the bake in the browser: a window with its time
	d.add( group( 'browser', [
		panel( 96, 180, 460, 250 ),
		line( 96, 236, 556, 236, { stroke: C.edge, sw: 2 } ),
		[ 0, 1, 2 ].map( ( i ) => circle( 130 + i * 30, 208, 8, { fill: C.faint } ) ),
		text( 326, 310, 'Bake in the browser', { size: 38, weight: 700, anchor: 'middle' } ),
		text( 326, 390, `${ Math.min( ...seconds ) } to ${ Math.max( ...seconds ) } s`, { id: 'time', size: 60, weight: 900, fill: C.dim, anchor: 'middle' } ),
	] ) );

	const better = d.cue( 'But the best' );

	d.tl.show( '#browser', d.cue( 'The baking can run' ) ).show( '#time', d.cue( 'twelve to thirty-six' ) ).to( '#browser', { opacity: 0.4, duration: 0.4 }, better );

	// the better path: one bake on a server
	d.add( group( 'server', [
		panel( 96, 530, 460, 290, { stroke: C.sun } ),
		[ 0, 1 ].map( ( i ) => [ rect( 136, 570 + i * 56, 380, 44, { stroke: C.sun, sw: 3, rx: 8 } ), circle( 164, 592 + i * 56, 7, { fill: C.sun } ), line( 380, 592 + i * 56, 490, 592 + i * 56, { stroke: C.sun, sw: 3 } ) ] ),
		text( 326, 734, 'Bake once', { size: 48, weight: 900, fill: C.sun, anchor: 'middle' } ),
		text( 326, 786, 'GPU server', { id: 'gpu', size: 34, anchor: 'middle' } ),
	] ) );

	d.tl.show( '#server', d.cue( 'bake once' ), { y: 30 } ).show( '#gpu', d.cue( 'on a server' ) );

	// the glTF and the three results it carries
	// with what the kitchen measured: tools/measure.js
	const { lightMapMB, gridKB, reflectionMB } = room( 'Kitchen' ).delivered;

	const rows = [
		[ 'Light maps', `Ultra HDR JPEG · ${ size( lightMapMB ) }`, textureIcon, 'The light maps', 'Ultra HDR JPEG' ],
		[ 'Light probes', `tiny · ${ size( gridKB / 1024 ) }`, dotsIcon, 'The light probes', 'tiny' ],
		[ 'Reflection probes', `cube maps + boxes · ${ size( reflectionMB ) }`, cubeIcon, 'And the reflection probes', 'cube maps' ],
	];

	d.add(
		arrow( 576, 675, GX - 16, 675, { id: 'in', stroke: C.sun, sw: 5, head: 20 } ),
		group( 'gltf', [ panel( GX, 180, GW, 670 ), text( GX + 40, 258, 'glTF', { size: 56, weight: 900 } ) ] ),
		rows.map( ( [ title, sub, icon ], i ) => group( `row${ i }`, [
			rect( GX + 28, 300 + i * 178, GW - 56, 160, { fill: C.ground, stroke: C.good, sw: 3, rx: 12 } ),
			icon( GX + 108, 380 + i * 178, 80, C.good ),
			text( GX + 184, 372 + i * 178, title, { size: 40, weight: 700 } ),
			text( GX + 184, 416 + i * 178, sub, { id: `sub${ i }`, size: 30, fill: C.good } ),
		] ) ),
	);

	const ship = d.cue( 'ship the result' );

	d.tl.show( '#in', ship, { x: - 30 } ).show( '#gltf', ship + 0.2 );
	rows.forEach( ( row, i ) => d.tl.show( `#row${ i }`, d.cue( row[ 3 ] ), { y: 20 } ).show( `#sub${ i }`, d.cue( row[ 4 ] ) ) );

	// out to every device
	d.add( group( 'devices', [
		arrow( GX + GW + 20, 515, DX - 190, 515, { stroke: C.ink, sw: 5, head: 20 } ),
		desktop( DX, 400, 230 ),
		laptop( DX, 590, 250 ),
		phone( DX, 790, 150 ),
		text( DX, 850, 'every device', { size: 34, weight: 700, anchor: 'middle' } ),
	] ) );

	d.tl.show( '#devices', d.cue( 'inside the glTF' ), { x: - 30 } );

	// the baked lighting of each room, in all
	const totals = [ 'Kitchen', 'Bathroom', 'Living Room' ].map( ( name ) => `${ name === 'Living Room' ? 'Living room' : name } ${ size( room( name ).delivered.totalMB ) }` ).join( '  ·  ' );

	d.add( text( GX + GW / 2, 886, totals, { id: 'totals', size: 28, weight: 700, fill: C.good, anchor: 'middle' } ) );
	d.tl.show( '#totals', d.cue( 'with their boxes' ), { y: 12 } );

}
