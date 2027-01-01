// A phone with a room in it and a chair placed in the room: the chair is six boxes in an oblique view that is
// computed. Beside it the USDZ file as a block: a stack of layers, the strongest on top (model, materials, animation,
// and an override), which compose into the chair of the phone, and the textures, all in one zip. The chair is drawn
// once for each stage of the composition: the bare model, with its materials, and with the override.

import { C, arrow, circle, group, line, polygon, rect, text } from '../shared/draw.js';

// the chair, as boxes [ min, max ], in the order they are painted: the legs, the seat, the back
const LEG = 0.13, SEAT = 0.9, TOP = 2.1;
const BOXES = [
	...[[ 0, 1 - LEG ], [ 1 - LEG, 1 - LEG ], [ 0, 0 ], [ 1 - LEG, 0 ]].map( ( [ x, z ] ) => [[ x, 0, z ], [ x + LEG, SEAT, z + LEG ]] ),
	[[ 0, SEAT, 0 ], [ 1, SEAT + 0.16, 1 ]],
	[[ 0, SEAT + 0.16, 1 - LEG ], [ 1, TOP, 1 ]],
];

// an oblique view: z runs away, up and to the right. The faces toward the viewer are the front, the top and the right.
const KX = 0.5, KY = 0.3;
const FACES = [
	{ shade: 0.82, corners: ( [ a, b ] ) => [[ a[ 0 ], a[ 1 ], a[ 2 ] ], [ b[ 0 ], a[ 1 ], a[ 2 ] ], [ b[ 0 ], b[ 1 ], a[ 2 ] ], [ a[ 0 ], b[ 1 ], a[ 2 ] ]] },
	{ shade: 1, corners: ( [ a, b ] ) => [[ a[ 0 ], b[ 1 ], a[ 2 ] ], [ b[ 0 ], b[ 1 ], a[ 2 ] ], [ b[ 0 ], b[ 1 ], b[ 2 ] ], [ a[ 0 ], b[ 1 ], b[ 2 ] ]] },
	{ shade: 0.6, corners: ( [ a, b ] ) => [[ b[ 0 ], a[ 1 ], a[ 2 ] ], [ b[ 0 ], a[ 1 ], b[ 2 ] ], [ b[ 0 ], b[ 1 ], b[ 2 ] ], [ b[ 0 ], b[ 1 ], a[ 2 ] ]] },
];

// the layers, the weakest first, and the colour the chair has when the stack ends at each
const GREY = [ 150, 156, 168 ], WOOD = [ 214, 148, 84 ], BLUE = [ 84, 156, 236 ];
const LAYERS = [ { name: 'model', color: GREY }, { name: 'materials', color: WOOD }, { name: 'animation', color: null }, { name: 'override', color: BLUE } ];
const composed = ( count ) => LAYERS.slice( 0, count ).reduce( ( color, layer ) => layer.color ?? color, null ); // the strongest opinion wins

if ( composed( 4 ) !== BLUE || composed( 3 ) !== WOOD || LAYERS[ 1 ].color !== WOOD ) throw new Error( 'usdz: the override does not win, or it changes the layer beneath.' );

export default function ( d ) {

	const { tl } = d, rgb = ( color, shade = 1 ) => `rgb(${ color.map( ( v ) => Math.round( v * shade ) ).join( ',' ) })`;

	const chair = ( ox, oy, S, color ) => BOXES.map( ( box ) => FACES.map( ( { shade, corners } ) => polygon( corners( box ).map( ( [ x, y, z ] ) => [ ox + S * ( x + KX * z ), oy - S * ( y + KY * z ) ] ), { fill: rgb( color, shade ), stroke: rgb( color, 0.4 ), sw: 3, 'stroke-linejoin': 'round' } ) ) );

	// the phone, the room in it, and the chair on its floor
	const P = { x: 94, y: 596, w: 350, h: 596 }, OX = 170, OY = 1085, S = 122, floor = 930;

	d.add(
		group( 'phone', [
			rect( P.x, P.y, P.w, P.h, { fill: C.panel, stroke: C.ink, sw: 8, rx: 44 } ),
			polygon( [[ P.x + 8, floor ], [ P.x + P.w - 8, floor ], [ P.x + P.w - 8, P.y + P.h - 40 ], [ P.x + 8, P.y + P.h - 40 ]], { fill: C.edge } ),
			line( P.x + 8, floor, P.x + P.w - 8, floor, { stroke: C.faint, sw: 5 } ),
			rect( P.x + 200, 690, 100, 130, { stroke: C.faint, sw: 5, rx: 4 } ), // a picture on the wall
			rect( P.x + P.w / 2 - 50, P.y + 18, 100, 22, { fill: C.ink, rx: 11 } ),
			rect( P.x, P.y, P.w, P.h, { stroke: C.ink, sw: 8, rx: 44 } ),
		] ),
		`<ellipse id="shadow" cx="${ OX + S * 0.78 }" cy="${ OY - S * 0.13 }" rx="${ S * 0.95 }" ry="${ S * 0.3 }" fill="#000" opacity="0.4" />`,
		group( 'chairs', [ group( 'ch-grey', chair( OX, OY, S, GREY ) ), group( 'ch-wood', chair( OX, OY, S, composed( 3 ) ) ), group( 'ch-blue', chair( OX, OY, S, composed( 4 ) ) ) ] ),
		group( 'arrow', arrow( 536, 890, 456, 890, { stroke: C.sun, sw: 9, head: 28 } ) ),
	);

	// the file: a zip of the layers and the textures
	const B = { x: 548, y: 596, w: 442, h: 596 }, slabY = ( k ) => 1010 - k * 100;
	const tagged = ( id, x, label ) => group( id, [ rect( x, B.y - 6, 170, 62, { fill: C.sun, rx: 10 } ), text( x + 85, B.y + 40, label, { size: 42, weight: 700, anchor: 'middle', fill: C.ground } ) ] );

	d.add(
		group( 'zipbox', [ rect( B.x, B.y, B.w, B.h, { fill: C.ground, stroke: C.sun, sw: 6, rx: 20 } ), tagged( null, B.x + 24, 'USDZ' ) ] ),
		tagged( 'ziptag', B.x + B.w - 194, 'zip' ),
		LAYERS.map( ( { name, color }, k ) => group( 's' + k, [
			rect( B.x + 20, slabY( k ), B.w - 40, 86, { fill: C.panel, stroke: k === 3 ? C.bounce : C.edge, sw: 5, rx: 12 } ),
			group( 'sc' + k, [
				text( B.x + 42, slabY( k ) + 58, name, { size: 42, weight: 700 } ),
				color ? rect( B.x + B.w - 100, slabY( k ) + 15, 56, 56, { id: 'sw' + k, fill: rgb( color ), stroke: C.ink, sw: 4, rx: 8 } ) : [ 0, 1, 2 ].map( ( i ) => polygon( [[ 0, - 16 ], [ 16, 0 ], [ 0, 16 ], [ - 16, 0 ]].map( ( [ x, y ] ) => [ B.x + B.w - 150 + i * 42 + x, slabY( k ) + 43 + y ] ), { fill: C.ink } ) ), // keyframes
			] ),
		] ) ),
		group( 'tex', [
			rect( B.x + 20, 1110, B.w - 40, 66, { fill: C.panel, stroke: C.edge, sw: 5, rx: 12, dash: '14 10' } ),
			text( B.x + 42, 1157, 'textures', { size: 40, weight: 700, fill: C.dim } ),
			[ 0, 1, 2, 3 ].map( ( i ) => rect( B.x + B.w - 164 + i * 30, 1123, 30, 40, { fill: rgb( WOOD, 0.55 + 0.15 * ( i % 2 ) + 0.1 * i ) } ) ), // a strip of wood grain
		] ),
	);

	// what is in the block before its layers are: the scene description, a strip of film, and not one mesh
	const FY = 850;

	d.add(
		group( 'usd', [ rect( B.x + 90, 700, B.w - 180, 90, { fill: C.panel, stroke: C.ink, sw: 5, rx: 12 } ), text( B.x + B.w / 2, 762, 'USD', { size: 52, weight: 700, anchor: 'middle' } ) ] ),
		group( 'film', [
			rect( B.x + 30, FY, B.w - 60, 190, { fill: C.panel, stroke: C.ink, sw: 5, rx: 8 } ),
			Array.from( { length: 9 }, ( _, i ) => [ FY + 12, FY + 158 ].map( ( y ) => rect( B.x + 46 + i * 41, y, 22, 20, { fill: C.ink, rx: 3 } ) ) ),
			[ 0, 1, 2 ].map( ( i ) => [ rect( B.x + 44 + i * 122, FY + 42, 110, 106, { fill: C.ground, stroke: C.dim, sw: 4, rx: 4 } ), chair( B.x + 72 + i * 122, FY + 138, 36, composed( 4 ) ) ] ),
		] ),
		group( 'one', [
			rect( B.x + 70, 900, B.w - 140, 90, { fill: C.panel, stroke: C.edge, sw: 5, rx: 12 } ),
			text( B.x + B.w / 2, 960, 'one mesh', { size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
			line( B.x + 90, 945, B.x + B.w - 90, 945, { id: 'strike', stroke: C.warn, sw: 9 } ),
		] ),
	);

	// the product page the phone is pointed at
	d.add( group( 'page', [
		rect( B.x, 620, B.w, 540, { fill: C.panel, stroke: C.ink, sw: 5, rx: 16 } ),
		rect( B.x, 620, B.w, 50, { fill: C.edge, stroke: C.ink, sw: 5, rx: 16 } ),
		[ 0, 1, 2 ].map( ( i ) => circle( B.x + 34 + i * 32, 645, 8, { fill: C.dim } ) ),
		rect( B.x + 40, 700, B.w - 80, 250, { fill: C.ground, stroke: C.edge, sw: 4, rx: 10 } ),
		chair( B.x + 160, 925, 76, composed( 4 ) ),
		rect( B.x + 40, 975, B.w - 80, 22, { fill: C.edge, rx: 6 } ), rect( B.x + 40, 1012, B.w - 200, 22, { fill: C.edge, rx: 6 } ),
		rect( B.x + 40, 1060, 250, 74, { fill: C.sun, rx: 12 } ), text( B.x + 165, 1111, 'view in AR', { size: 40, weight: 700, anchor: 'middle', fill: C.ground } ),
	] ) );

	const on = ( selector, at, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const appears = d.cue( 'a 3D chair appears' ), file = d.cue( 'The file behind' ), inside = d.cue( 'Inside is' ), films = d.cue( 'the format Pixar' ), mesh = d.cue( 'not one mesh' ), layers = d.cue( 'but a whole scene' );
	const model = d.cue( 'One layer has' ), materials = d.cue( 'another the materials' ), animation = d.cue( 'another the animation' ), override = d.cue( 'and layers override' ), zip = d.cue( 'A USDZ puts' ), ar = d.cue( 'It is the standard' );

	tl.set( '#chairs', { svgOrigin: `${ OX + S * 0.78 } ${ OY - S * 0.13 }` }, 0 );
	tl.set( '#page, #usd, #film, #one', { opacity: 0 }, 0 );

	// a product page, and the chair in the room
	off( '#zipbox, #ziptag, #s0, #s1, #s2, #s3, #tex, #arrow, #chairs, #shadow', 0.4 );
	on( '#page', 0.6 );
	on( '#shadow', appears, 0.4 );
	tl.fromTo( '#chairs', { opacity: 0, y: - 40 }, { opacity: 1, y: 0, duration: 0.5, ease: 'back.out( 2 )', immediateRender: false }, appears );

	// the file, and what is in it
	off( '#page', file - 0.3 );
	on( '#zipbox', file );
	on( '#usd', inside );
	on( '#film', films );
	off( '#film', mesh - 0.3 );
	tl.set( '#strike', { opacity: 0 }, mesh - 0.3 );
	on( '#one', mesh );
	on( '#strike', mesh + 0.4 );

	// the layers, the weakest first, and what they compose into
	off( '#one, #usd, #chairs, #shadow', layers - 0.3 );
	tl.set( '#sc0, #sc1, #sc2, #ch-wood, #ch-blue', { opacity: 0 }, layers - 0.1 );
	tl.to( '#s0, #s1, #s2', { opacity: 1, duration: 0.3, stagger: 0.25 }, layers );
	on( '#sc0, #chairs, #arrow', model );
	on( '#shadow', model, 0.4 );
	on( '#sc1, #ch-wood', materials );
	on( '#sc2', animation );
	tl.to( '#chairs', { keyframes: [ { rotation: - 8 }, { rotation: 7 }, { rotation: 0 } ], duration: 1.1, ease: 'power1.inOut' }, animation + 0.1 );
	on( '#s3', override );
	on( '#ch-blue', override + 0.6 );
	tl.pulse( '#sw1', d.cue( 'without changing' ) + 0.3, { amount: 1.4 } );

	// one zip, and back to the first picture
	on( '#ziptag, #tex', zip + 0.4 );
	tl.pulse( '#phone', ar + 0.3, { amount: 1.03 } );

}
