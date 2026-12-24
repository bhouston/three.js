// What a reservoir stores: not a direction, but the point that the ray hit.

import { C, arrow, circle, group, line, panel, polygon, text } from '../shared/draw.js';
import { ROOM, trace } from '../shared/flat.js';
import { ray, room } from './_room.js';

export default function ( d ) {

	const me = 1180, neighbor = 1390, y = ROOM.floor, eye = [ 860, 250 ];
	const point = { x: ROOM.right, y: 375 }, angle = Math.atan2( point.x - me, y - point.y ), wrong = trace( neighbor, angle );
	const others = [ 1090, 1285, 1390, 1490, 1600 ];

	d.add(
		room(),
		group( 'camera', [ polygon( [[ eye[ 0 ] - 74, eye[ 1 ] - 34 ], [ eye[ 0 ], eye[ 1 ] - 34 ], [ eye[ 0 ], eye[ 1 ] + 34 ], [ eye[ 0 ] - 74, eye[ 1 ] + 34 ]], { fill: C.dim } ), polygon( [[ eye[ 0 ], eye[ 1 ] ], [ eye[ 0 ] + 38, eye[ 1 ] - 28 ], [ eye[ 0 ] + 38, eye[ 1 ] + 28 ]], { fill: C.dim } ) ] ),
		group( 'sight', line( eye[ 0 ] + 40, eye[ 1 ] + 10, me, y, { stroke: C.dim, sw: 3, dash: '12 10' } ) ),
		group( 'path', ray( me, point, { sw: 6 } ) ),
		group( 'wrong', [ line( neighbor, y, wrong.x, wrong.y, { stroke: C.warn, sw: 5, dash: '14 10' } ), circle( wrong.x, wrong.y, 12, { fill: C.warn } ), text( neighbor - 10, y + 60, 'same direction, wrong place', { size: 32, weight: 700, anchor: 'middle', fill: C.warn } ) ] ),
		group( 'links', others.map( ( x ) => ray( x, point, { sw: 3 } ) ) ),
		group( 'dots', others.map( ( x ) => circle( x, y, 10, { fill: C.bounce } ) ) ),
		circle( neighbor, y, 13, { id: 'neighbor', fill: C.bounce } ),
		group( 'visible', [ circle( me, y, 14 ), text( me, y + 60, 'visible point', { size: 34, weight: 700, anchor: 'middle' } ) ] ),
		group( 'sample', [ circle( point.x - 2, point.y, 16, { fill: C.ink } ), text( point.x - 34, point.y - 66, 'sample point', { size: 34, weight: 700, anchor: 'end', fill: C.sun } ) ] ),
		group( 'normal', arrow( point.x - 18, point.y, point.x - 130, point.y, { stroke: C.ink, sw: 5, head: 20 } ) ),
		group( 'card', [ panel( 180, 742, 760, 148, { accent: C.sun } ), text( 220, 828, 'keeps:', { size: 34, fill: C.dim } ) ] ),
		text( 345, 828, 'position', { id: 'k0', size: 36, weight: 900 } ), text( 530, 828, 'facing', { id: 'k1', size: 36, weight: 900 } ), text( 680, 828, 'light', { id: 'k2', size: 36, weight: 900, fill: C.sun } ),
	);

	const camera = d.cue( 'The camera sees' ), store = d.cue( 'The reservoir keeps' ), link = d.cue( 'Any other pixel' );

	d.tl.show( '#path', 0.3 ).show( '#neighbor', d.cue( 'would lead its neighbor' ) - 0.5 ).show( '#wrong', d.cue( 'would lead its neighbor' ) ).hide( '#wrong, #neighbor', d.cue( 'So we store the place' ) );
	d.tl.show( '#camera, #sight', camera ).show( '#visible', d.cue( 'the visible point' ) ).show( '#sample', d.cue( 'the sample point' ) );
	d.tl.show( '#card', store ).show( '#k0', d.cue( 'the position of' ) ).show( '#k1, #normal', d.cue( 'the way it faces' ) ).show( '#k2', d.cue( 'how much light leaves' ) );
	d.tl.show( '#dots', link ).show( '#links', d.cue( 'connect to the same point' ) );

}
