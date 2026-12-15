// The map has one depth per texel: a ray behind the box is not blocked, a crossing within a step is.

import { C, SAFE, group, rect, text } from '../shared/draw.js';
import { lightPoint } from '../shared/shadow2d.js';
import { heightfield, hiddenFloor, march, scene, stage, v } from './_rtss.js';

export default function ( d ) {

	const { tl } = d;
	const under = { x: 2.3, y: 0 }, box = scene.boxes[ 0 ];

	stage( d, { dim: true } );
	d.add( heightfield() );

	// the box as the map has it: a top, and no bottom

	const [ gx, gy ] = v.pt( { x: box.x0, y: box.y1 } ), gw = ( box.x1 - box.x0 ) * v.scale;

	d.add( group( 'ghost', [
		rect( gx, gy, gw, 190, { stroke: C.bounce, sw: 3, dash: '10 10', fill: C.bounce, 'fill-opacity': 0.08, rx: 4 } ),
		text( gx + gw / 2, gy + 122, '?', { size: 52, weight: 900, fill: C.bounce, anchor: 'middle' } ),
	] ) );

	// the surface that the filter assumes where the map cannot see

	d.add( v.ray( ...hiddenFloor, { id: 'assumed', stroke: C.violet, sw: 6, dash: '14 10' } ) );
	d.add( text( 960, 880, 'assumed surface', { id: 'assumed-note', size: 30, weight: 700, fill: C.violet, anchor: 'middle' } ) );

	const behind = march( 'behind', under, lightPoint( scene, 0.875 ) );
	const crossing = march( 'crossing', under, lightPoint( scene, - 0.625 ) );
	const [ before, hit ] = crossing.samples.slice( - 2 );

	if ( ! behind.samples.some( ( s ) => s.state === 'behind' ) || behind.blocked || ! crossing.blocked ) throw new Error( 'rtss-4: the rays do not show what the labels say.' );

	d.add( crossing.svg, v.ray( before, hit, { id: 'step', stroke: C.warn, sw: 7 } ), behind.svg );
	d.add( v.dot( under, 11, { id: 'receiver', stroke: C.ground, sw: 3 } ) );

	d.add( text( v.pt( under )[ 0 ] + 46, 760, 'behind, not inside', { id: 'behind-note', size: 30, weight: 700, fill: C.violet } ) );
	d.add( text( v.pt( before )[ 0 ] - 30, v.pt( before )[ 1 ] + 48, 'crossing within a step', { id: 'crossing-note', size: 30, weight: 700, fill: C.warn, anchor: 'end' } ) );

	d.add( text( SAFE.x, 230, 'One depth per texel', { id: 'head', size: 52, weight: 900 } ) );

	tl.set( '.look', { opacity: 0 }, 0 );
	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#ghost', d.cue( 'how thick' ), { duration: 0.6 } );

	const pass = d.cue( 'A ray that passes behind' );

	tl.show( '#receiver', pass, { scale: 0.2 } );
	tl.draw( '#behind-ray', pass, { duration: 0.8 } );
	tl.show( '#behind .sample', pass + 0.5, { stagger: 0.12, scale: 0.2, duration: 0.25 } );
	tl.show( '#behind-note', d.cue( 'not necessarily inside' ), { x: 16 } );

	const counts = d.cue( 'a crossing only counts' );

	tl.draw( '#crossing-ray', counts, { duration: 0.8 } );
	tl.show( '#crossing .sample', counts + 0.5, { stagger: 0.3, scale: 0.2, duration: 0.25 } );
	tl.show( '#step, #crossing-note', d.cue( 'within a step' ) );

	const follows = d.cue( 'behind a nearer occluder' );

	tl.to( '#crossing, #step, #crossing-note', { opacity: 0.3, duration: 0.4 }, follows );
	tl.show( '#assumed', d.cue( 'the filter follows' ), { duration: 0.6 } );
	tl.show( '#assumed-note', d.cue( 'the last surface' ) );

}
