// The same patch from two places, and the light along the floor with and without the correction for it.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';
import { PATCH, ROOM } from '../shared/flat.js';
import { axes, curve, curves, truth } from './_curve.js';
import { room } from './_room.js';


export default function ( d ) {

	const y = ROOM.floor, neighbor = 1290, me = 1590, R = 130;

	const wedge = ( x, id, color, name ) => {

		const arc = [ PATCH.y0, PATCH.y1 ].map( ( py ) => {

			const dx = PATCH.x - x, dy = py - y, l = Math.hypot( dx, dy ); return [ x + dx / l * R, y + dy / l * R ];

		} );

		return group( id, [
			polygon( [[ x, y ], [ PATCH.x, PATCH.y0 ], [ PATCH.x, PATCH.y1 ]], { fill: color, 'fill-opacity': 0.16 } ),
			line( x, y, PATCH.x, PATCH.y0, { stroke: color } ), line( x, y, PATCH.x, PATCH.y1, { stroke: color } ),
			path( `M ${ arc[ 0 ].join( ' ' ) } A ${ R } ${ R } 0 0 1 ${ arc[ 1 ].join( ' ' ) }`, { stroke: color, sw: 12, 'stroke-linecap': 'butt' } ),
			circle( x, y, 14, { fill: color } ), text( x, y + 60, name, { size: 36, weight: 700, anchor: 'middle', fill: color } ),
		] );

	};

	const chart = d.cue( 'Here is the light along' );

	d.add(
		group( 'scene', [
			room(), wedge( neighbor, 'neighbor', C.bounce, 'neighbor' ), wedge( me, 'me', C.sun, 'me' ),
			text( 960, 850, 'Jacobian = how much of the view the patch covers, me ÷ neighbor', { id: 'ratio', size: 38, weight: 700, anchor: 'middle' } ),
		] ),
		group( 'chart', [ rect( 0, 150, 1920, 760, { fill: C.ground } ), axes(), curve( truth, { stroke: '#aab2bb', sw: 16, opacity: 0.6 } ) ] ),
		group( 'good', [ curve( curves.right, { stroke: C.good } ), text( 170, 300, 'with the Jacobian', { size: 40, weight: 700, fill: C.good } ) ] ),
		group( 'bad', [ curve( curves.noJacobian, { stroke: C.warn } ), text( 170, 360, 'without it', { size: 40, weight: 700, fill: C.warn } ) ] ),
		text( 170, 240, 'the right answer', { id: 'truth', size: 40, weight: 700, fill: '#aab2bb' } ),
	);

	d.tl.show( '#neighbor', d.cue( 'My neighbor chose' ) ).show( '#me', d.cue( 'From where I stand' ) ).show( '#ratio', d.cue( 'the ratio between' ) );
	d.tl.hide( '#scene', chart - 0.2 ).show( '#chart', chart ).show( '#truth', d.cue( 'The gray line' ) ).show( '#good', d.cue( 'with the Jacobian' ) ).show( '#bad', d.cue( 'Leave it out' ) );

}
