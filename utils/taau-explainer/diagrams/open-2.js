// Why: games render a quarter of the pixels and rebuild the rest, three.js should do it as well, and the plan of the video.

import { C, arrow, group, panel, polygon, rect, text } from '../shared/draw.js';

const GAMES = [ [ 'DLSS', 'Nvidia' ], [ 'FSR', 'AMD' ], [ 'XeSS', 'Intel' ], [ 'TSR', 'Unreal' ] ];
const CHANGES = [ 'Weight samples by coverage', 'Bias the mip level', 'Accumulate per pixel' ];

const CELL = 64, TOP = 250;

export default function ( d ) {

	const { tl } = d;

	// rendered, 4 by 4, and displayed, 8 by 8: the same pixel size, so the areas compare
	const RX = 110, DX = 520, cells = [], rebuilt = [], lit = [];

	for ( let j = 0; j < 4; j ++ ) for ( let i = 0; i < 4; i ++ ) cells.push( rect( RX + i * CELL + 3, TOP + 2 * CELL + j * CELL + 3, CELL - 6, CELL - 6, { fill: C.sun, rx: 6 } ) );

	for ( let j = 0; j < 8; j ++ ) for ( let i = 0; i < 8; i ++ ) {

		const own = i % 2 === 0 && j % 2 === 0;
		( own ? lit : rebuilt ).push( rect( DX + i * CELL + 3, TOP + j * CELL + 3, CELL - 6, CELL - 6, own ? { fill: C.sun, rx: 6 } : { fill: C.bounce, 'fill-opacity': 0.55, rx: 6, cls: 'rebuilt' } ) );

	}

	d.add( group( 'pixels', [
		group( 'rendered', [ text( RX + 2 * CELL, TOP + 2 * CELL - 22, 'Rendered', { size: 30, weight: 700, anchor: 'middle' } ), cells ] ),
		group( 'displayed', [
			text( DX + 4 * CELL, TOP - 22, 'Displayed', { size: 30, weight: 700, anchor: 'middle' } ),
			rect( DX, TOP, 8 * CELL, 8 * CELL, { stroke: C.edge, sw: 2, rx: 8 } ),
			arrow( RX + 4 * CELL + 24, TOP + 4 * CELL, DX - 24, TOP + 4 * CELL, { stroke: C.dim } ),
			lit,
		] ),
		rebuilt,
		text( ( RX + DX + 8 * CELL ) / 2, TOP + 8 * CELL + 70, [ [ '1 in 4', C.sun ], ' pixels rendered' ], { id: 'quarter', size: 40, weight: 900, anchor: 'middle' } ),
	] ) );

	tl.show( '#displayed', d.cue( 'than the screen' ) );
	tl.show( '#quarter', d.cue( 'than the screen', 0.5 ) );
	tl.show( '.rebuilt', d.cue( 'rebuilds the rest' ), { stagger: 0.02, duration: 0.3 } );

	// who does it: the games, then the web
	const LX = 1180, LW = 620, plate = ( id, y, name, note, color = C.ink ) => group( id, [
		rect( LX, y, LW, 72, { fill: C.panel, stroke: color === C.ink ? C.edge : color, sw: color === C.ink ? 2 : 3, rx: 12 } ),
		text( LX + 28, y + 48, name, { size: 34, weight: 900, fill: color } ),
		text( LX + LW - 28, y + 46, note, { size: 26, fill: C.dim, anchor: 'end' } ),
	] );

	const phone = group( 'phone', [ rect( LX + 190, 652, 34, 58, { stroke: C.ink, sw: 3, rx: 6 } ), rect( LX + 201, 700, 12, 3, { fill: C.ink } ) ] );
	const laptop = group( 'laptop', [ rect( LX + 262, 658, 78, 46, { stroke: C.ink, sw: 3, rx: 5 } ), rect( LX + 248, 707, 106, 5, { fill: C.ink, rx: 2 } ) ] );

	d.add( group( 'who', [
		text( LX, 222, 'Games', { id: 'games', size: 26, weight: 700, fill: C.dim } ),
		GAMES.map( ( [ name, note ], i ) => plate( `game${ i }`, 244 + i * 88, name, note ) ),
		text( LX, 694, 'The web', { id: 'web', size: 26, weight: 700, fill: C.dim } ),
		phone, laptop,
		plate( 'three', 738, 'three.js TAAU', 'as good as games', C.sun ),
	] ) );

	tl.show( '#games', d.cue( 'DLSS', - 0.2 ) );
	[ 'DLSS', 'FSR', 'XeSS', 'TSR' ].forEach( ( name, i ) => tl.show( `#game${ i }`, d.cue( name ), { x: 24 } ) );
	tl.show( '#web', d.cue( 'The web should' ) );
	tl.show( '#phone', d.cue( 'phones' ), { y: 12 } );
	tl.show( '#laptop', d.cue( 'laptops' ), { y: 12 } );
	tl.show( '#three', d.cue( 'the upscaler in three.js' ), { x: 24 } );
	tl.pulse( '#three', d.cue( 'as good as' ), { amount: 1.05 } );

	// the plan: the other video explains why, this one makes three changes
	const other = d.cue( 'Why upscaling works' );

	tl.hide( '#pixels, #who', other - 0.3 );

	d.add( group( 'other', [
		panel( 180, 210, 1560, 190, { accent: C.bounce } ),
		polygon( [[ 236, 268 ], [ 236, 342 ], [ 298, 305 ]], { fill: C.bounce } ),
		text( 340, 286, 'My other video', { size: 26, weight: 700, fill: C.bounce } ),
		text( 340, 346, 'Understanding temporal anti-aliasing and upscaling in three.js', { size: 40, weight: 700 } ),
	] ) );

	tl.show( '#other', other + 0.1, { y: 20 } );

	d.add( text( 960, 500, 'This video: three changes to TAAU', { id: 'this', size: 40, weight: 900, anchor: 'middle' } ) );
	tl.show( '#this', d.cue( 'This one' ) );
	tl.to( '#other', { opacity: 0.45, duration: 0.4 }, d.cue( 'This one' ) );

	CHANGES.forEach( ( title, i ) => {

		const x = 96 + i * 588;

		d.add( group( `change${ i }`, [
			panel( x, 560, 552, 270, { accent: C.sun } ),
			text( x + 40, 692, String( i + 1 ), { size: 110, weight: 900, fill: C.sun, mono: true } ),
			text( x + 40, 780, title, { size: 31, weight: 700 } ),
		], { cls: 'change' } ) );

	} );

	tl.show( '.change', d.cue( 'three changes' ), { y: 24, stagger: 0.35 } );

}
