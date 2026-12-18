// The velocity buffer: an offset per pixel, and where it comes from, a vertex transformed for this frame and the last.

import { C, arrow, circle, group, rect, text } from '../shared/draw.js';
import { render, view } from '../shared/taa2d.js';
import { STEP, at, head, onShape } from './_motion.js';

export default function ( d ) {

	const { tl } = d;
	const W = 16, H = 10, K = 2, v = view( 120, 270, 60 ), cell = v.cell;

	d.add( head( 'head', 'The velocity buffer' ), text( 650, 230, 'or motion vectors', { id: 'alias', size: 40, fill: C.dim } ) );
	d.add( v.image( render( at( K ), W, H ), { id: 'image' } ), v.grid( W, H, { stroke: C.edge } ) );

	// an arrow in every pixel of the shape, and a dot where nothing moved
	const vector = ( x, y, size, opts ) => group( null, arrow( x - size * 0.34, y, x + size * 0.34, y, { stroke: C.violet, sw: size / 12, head: size / 4.5 } ), opts );
	const still = ( x, y, size, opts ) => circle( x, y, size / 14, { fill: C.faint, ...opts } );
	const moving = [], zero = [];

	for ( let j = 0; j < H; j ++ ) for ( let i = 0; i < W; i ++ ) {

		const x = v.X( i + 0.5 ), y = v.Y( j + 0.5 );

		if ( onShape( K, i, j ) ) moving.push( vector( x, y, cell, { cls: 'v' } ) );
		else zero.push( still( x, y, cell ) );

	}

	d.add( group( 'zero', zero ), group( 'moving', moving ) );

	// what one pixel holds
	const x0 = 1150, key = ( id, y, mark, value, label ) => group( id, [
		rect( x0, y, 96, 96, { fill: C.panel, stroke: C.edge, sw: 2 } ), mark( x0 + 48, y + 48, 96 ),
		text( x0 + 130, y + 46, value, { size: 44, weight: 700, mono: true } ),
		text( x0 + 130, y + 86, label, { size: 26, fill: C.dim } ),
	] );

	d.add( group( 'key', [
		text( x0, 330, 'One 2D offset per pixel', { id: 'key-title', size: 40, weight: 700 } ),
		key( 'key-moving', 390, vector, `( ${ STEP }, 0 )`, 'on the shape, in pixels' ),
		key( 'key-zero', 530, still, '( 0, 0 )', 'nothing moved' ),
	] ) );

	// the top corner of the shape, last frame and this one
	const [ px, py ] = at( K ).shapes[ 0 ].points[ 1 ], nx = v.X( px ), ny = v.Y( py ), ox = v.X( px - STEP );

	d.add( v.shapes( at( K - 1 ), { id: 'then', stroke: C.bounce, 'stroke-dasharray': '10 8' } ), v.shapes( at( K ), { id: 'now' } ) );
	d.add( circle( ox, ny, 12, { id: 'then-dot', fill: C.bounce, stroke: C.ground, sw: 3 } ), circle( nx, ny, 12, { id: 'now-dot', fill: C.sun, stroke: C.ground, sw: 3 } ) );
	d.add( arrow( ox + 14, ny, nx - 14, ny, { id: 'delta', stroke: C.violet, sw: 6, head: 20 } ) );

	const row = ( id, y, name, fill, value ) => group( id, [
		text( x0, y, name, { size: 36, weight: 700, mono: true, fill } ),
		text( x0 + 200, y, value, { size: 36, mono: true } ),
	] );

	d.add( group( 'twice', [
		text( x0, 330, 'Each vertex, twice', { size: 40, weight: 700 } ),
		row( 'row-now', 420, 'now', C.sun, '= project current vertex' ),
		row( 'row-then', 490, 'then', C.bounce, '= project previous vertex' ),
		row( 'row-delta', 590, 'velocity', C.violet, '= now − then' ),
	] ) );

	// the timeline

	tl.show( '#head', d.cue( 'velocity buffer' ), { x: - 24 } ).show( '#alias', d.cue( 'motion vectors' ) );
	tl.show( '#moving .v', d.cue( 'velocity buffer', 0.3 ), { duration: 0.3, stagger: 0.02 } );
	tl.show( '#key-title', d.cue( 'For each pixel' ) ).show( '#zero', d.cue( 'For each pixel' ) );
	tl.show( '#key-moving', d.cue( 'screen-space offset' ) ).show( '#key-zero', d.cue( 'since the last frame' ) );

	const shader = d.cue( 'The vertex shader' );

	tl.hide( '#key', shader - 0.3 ).to( '#moving, #zero', { opacity: 0.25, duration: 0.3 }, shader - 0.3 ).to( '#image', { opacity: 0.35, duration: 0.3 }, shader - 0.3 );
	tl.show( '#twice', shader );
	tl.show( '#row-now, #now, #now-dot', d.cue( 'once with this frame' ) );
	tl.show( '#row-then, #then, #then-dot', d.cue( 'once with the last' ) );
	tl.show( '#row-delta, #delta', d.cue( 'takes the difference' ) );

}
