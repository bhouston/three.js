// The cells of a radiance cache along the walls, the cache in the renderer, and a ray that reads a cell.

import { C, arrow, circle, group, rect, tag, text } from '../shared/draw.js';
import { BLOCK, ROOM, isPatch, randomizer } from '../shared/flat.js';
import { glow, room } from './_room.js';

const { left, right, top, floor } = ROOM, S = 54;

// the cells along the walls, brighter toward the patch
function cells() {

	const random = randomizer( 4 ), list = [], add = ( x, y ) => {

		const lit = isPatch( { x: x > right - S - 1 ? right : 0, y: y + S / 2 } );
		list.push( rect( x + 2, y + 2, S - 4, S - 4, { cls: 'cell', rx: 6, fill: glow( lit ? 9 : 0.4 + 1.5 * ( x - left ) / ( right - left ) * ( 0.7 + 0.6 * random() ) ) } ) );

	};

	for ( let x = left; x <= right - S; x += S ) {

		add( x, top );
		if ( x + S < BLOCK.x0 || x > BLOCK.x1 ) add( x, floor - S );

	}

	for ( let y = top + S; y < floor - 2 * S; y += S ) {

		if ( y > 312 ) add( left, y );
		add( right - S, y );

	}

	return list;

}

export default function ( d ) {

	const show = d.cue( 'This is what\'s in' ), back = d.cue( 'When a ray hits' );

	d.video( 'l-cache', { at: show, duration: back - show + 0.4 } );
	d.add( tag( 96, 176, 'The radiance cache of these rooms', { id: 'clip-name', fill: C.sun } ) );

	const from = [ 520, floor - S ], hit = [ 700, top + S ], next = [ right - S, 370 ];

	d.add( group( 'board', [
		rect( 0, 0, 1920, 1080, { fill: C.ground } ), room(), group( 'cells', cells() ),
		group( 'ray', [ circle( from[ 0 ], from[ 1 ] + 10, 13 ), arrow( ...from, ...hit, { stroke: C.bounce, sw: 6, head: 22 } ), rect( hit[ 0 ] - 34, top, S, S, { stroke: C.ink, sw: 6, rx: 6 } ), text( hit[ 0 ] + 50, top + S + 56, 'reads this cell', { size: 36, weight: 700, fill: C.bounce } ) ] ),
		group( 'update', [ arrow( hit[ 0 ] + 24, top + S, next[ 0 ] - 4, next[ 1 ], { stroke: C.sun, sw: 6, head: 22 } ), rect( right - S, 352, S, S, { stroke: C.ink, sw: 6, rx: 6 } ), text( 1330, 460, 'the cell is updated from other cells', { size: 36, weight: 700, fill: C.sun, anchor: 'middle' } ) ] ),
		text( 960, 800, 'light travels further, frame by frame', { id: 'bounce', size: 46, weight: 900, anchor: 'middle' } ),
	] ) );

	d.tl.show( '.cell', 0.4, { stagger: 0.012 } );
	d.tl.hide( '#board', show ).show( '#clip-name', show ).hide( '#clip-name', back ).to( '#board', { opacity: 1, duration: 0.3 }, back );
	d.tl.show( '#ray', back + 0.3 ).show( '#update', d.cue( 'And when a cell is updated' ) ).show( '#bounce', d.cue( 'So frame by frame' ) );

}
