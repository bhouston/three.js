// Direct and indirect light in the cross-section of a room, and the bounced light frozen into its surfaces: baking.

import { C, group, line, path, polygon, rect, text } from '../shared/draw.js';
import { sunIcon, textureIcon } from './_parts.js';

// the room: walls, a window in the left wall, a box on the floor
const L = 420, R = 1760, TOP = 230, FLOOR = 820, WIN = [ 290, 600 ], BOX = [ 700, 720, 100 ];

export default function ( d ) {

	const [ bx, by, bs ] = BOX;

	// sunlight falls at 45 degrees: where the edges of the window land on the floor
	const near = L + FLOOR - WIN[ 1 ], far = L + FLOOR - WIN[ 0 ], shadow = bx + bs + bs;

	d.add(
		rect( L, TOP, R - L, FLOOR - TOP, { id: 'soft', fill: C.bounce, 'fill-opacity': 0.07 } ),
		polygon( [[ L, WIN[ 0 ] ], [ far, FLOOR ], [ near, FLOOR ], [ L, WIN[ 1 ] ]], { id: 'beam', fill: C.sun, 'fill-opacity': 0.1 } ),
		polygon( [[ bx + bs, by ], [ shadow, FLOOR ], [ bx + bs, FLOOR ]], { id: 'shade', fill: C.ground } ),
		path( `M ${ L } ${ WIN[ 0 ] } L ${ L } ${ TOP } L ${ R } ${ TOP } L ${ R } ${ FLOOR } L ${ L } ${ FLOOR } L ${ L } ${ WIN[ 1 ] }`, { stroke: C.dim, sw: 10, 'stroke-linecap': 'butt' } ),
		rect( bx, by, bs, bs, { fill: C.panel, stroke: C.dim, sw: 6 } ),
		sunIcon( 175, 215, 96 ),
	);

	// direct light: rays through the window, the lit patch, the lit faces of the box
	const rays = [[ 295, 185, 926, 816 ], [ 250, 230, 736, 716 ], [ 205, 275, 696, 766 ], [ 160, 320, 656, 816 ]];

	d.add(
		group( 'rays', rays.map( ( ray ) => line( ...ray, { stroke: C.sun, sw: 4, draw: true, cls: 'ray' } ) ) ),
		group( 'lit', [
			line( near, FLOOR - 10, bx - 6, FLOOR - 10, { stroke: C.sun, sw: 10, 'stroke-linecap': 'butt' } ),
			line( shadow, FLOOR - 10, far, FLOOR - 10, { stroke: C.sun, sw: 10, 'stroke-linecap': 'butt' } ),
			path( `M ${ bx } ${ FLOOR - 5 } L ${ bx } ${ by } L ${ bx + bs } ${ by }`, { stroke: C.sun, sw: 8 } ),
		] ),
		group( 'direct', [
			text( 96, 690, 'Direct light', { size: 44, weight: 700, fill: C.sun } ),
			text( 96, 734, 'computed live', { size: 28, fill: C.dim } ),
		] ),
	);

	const direct = d.cue( 'Direct light travels' );

	d.tl.show( '#direct', direct ).draw( '#rays .ray', direct, { duration: 0.9, stagger: 0.12 } );
	d.tl.show( '#beam', direct + 0.6 ).show( '#lit', direct + 0.9 ).show( '#shade', d.cue( 'shadows' ) );

	// indirect light: it leaves the lit patch and lands softly on the ceiling and the far wall
	const bounces = [[ 670, 806, 560, 244 ], [ 670, 806, 880, 244 ], [ 925, 806, 1180, 244 ], [ 925, 806, 1746, 330 ], [ 925, 806, 1746, 570 ]];
	const band = `M ${ L + 12 } ${ TOP + 13 } L ${ R - 13 } ${ TOP + 13 } L ${ R - 13 } ${ FLOOR - 12 }`;

	d.add(
		path( band, { id: 'glow', stroke: C.bounce, sw: 16, opacity: 0.75, 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter' } ),
		path( band, { id: 'texels', stroke: C.ground, sw: 18, dash: '4 28', 'stroke-dashoffset': 16, 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter' } ),
		group( 'bounces', bounces.map( ( ray ) => line( ...ray, { stroke: C.bounce, sw: 4, draw: true, cls: 'ray' } ) ) ),
		group( 'indirect', [
			text( 1270, 340, 'Indirect light', { size: 44, weight: 700, fill: C.bounce } ),
			text( 1270, 384, 'bounced', { size: 28, fill: C.dim } ),
		] ),
		group( 'baked', [
			textureIcon( 1312, 610, 84, C.bounce ),
			text( 1380, 608, 'Baked', { size: 44, weight: 700, fill: C.bounce } ),
			text( 1380, 650, 'computed once, stored', { size: 28, fill: C.dim } ),
		] ),
	);

	const indirect = d.cue( 'Indirect light has' ), soft = d.cue( 'It is soft' ), once = d.cue( 'So we compute it once' );

	d.tl.show( '#indirect', indirect ).draw( '#bounces .ray', indirect, { duration: 0.9, stagger: 0.12 } ).to( '#rays', { opacity: 0.45, duration: 0.4 }, indirect );
	d.tl.show( '#glow', soft, { duration: 0.8 } ).show( '#soft', soft, { duration: 0.8 } );

	// baking: the rays are gone, the light they left stays in the surfaces as texels
	d.tl.hide( '#bounces', once, { duration: 0.8 } ).show( '#texels', d.cue( 'and store it' ) ).show( '#baked', d.cue( 'and store it' ) );
	d.tl.pulse( '#baked', d.cue( 'That is baking' ), { amount: 1.06 } );

}
