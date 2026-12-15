// The march: the samples of a ray, the shadow map lookup of each, a ray that is blocked and one that is lit.

import { C, SAFE, circle, group, line, text } from '../shared/draw.js';
import { lightPoint } from '../shared/shadow2d.js';
import { STEPS, bracket, heightfield, march, receiver, scene, stage, v } from './_rtss.js';

export default function ( d ) {

	const { tl } = d;

	stage( d, { dim: true } );
	d.add( heightfield() );

	const blocked = march( 'blocked', receiver, lightPoint( scene, - 0.875 ) );
	const lit = march( 'lit', receiver, lightPoint( scene, 0.125 ) );

	const [ hx, hy ] = v.pt( blocked.samples[ blocked.samples.length - 1 ] );

	d.add( group( 'first', [ blocked.svg, text( hx - 20, hy + 74, 'blocked', { id: 'blocked-note', size: 30, weight: 700, fill: C.warn, anchor: 'end' } ) ] ) );
	d.add( lit.svg, text( 1164, 280, 'lit', { id: 'lit-note', size: 30, weight: 700, fill: C.good } ) );
	d.add( v.dot( receiver, 11, { id: 'receiver', stroke: C.ground, sw: 3 } ) );

	// what the marks mean

	d.add( group( 'key-look', [ line( SAFE.x, 450, SAFE.x + 64, 450, { stroke: C.dim, sw: 2.5, dash: '7 8' } ), circle( SAFE.x + 64, 450, 6, { fill: C.ground, stroke: C.ink, sw: 2.5 } ), text( SAFE.x + 92, 460, 'stored depth', { size: 30 } ) ] ) );
	d.add( group( 'key-clear', [ circle( SAFE.x + 32, 510, 10, { fill: C.good } ), text( SAFE.x + 92, 520, 'in front', { size: 30 } ) ] ) );
	d.add( group( 'key-hit', [ circle( SAFE.x + 32, 570, 10, { fill: C.warn } ), text( SAFE.x + 92, 580, 'under the surface', { size: 30 } ) ] ) );

	// the steps of the lit ray near the receiver

	const side = bracket( v.pt( receiver ), v.pt( lit.samples[ STEPS - 4 ] ), 34, { id: 'dense', stroke: C.sun, sw: 3 } );

	d.add( side.svg, text( side.middle[ 0 ] + 22, side.middle[ 1 ] + 10, 'denser near the receiver', { id: 'dense-note', size: 30, weight: 700, fill: C.sun } ) );

	d.add( text( SAFE.x, 230, 'The march', { id: 'head', size: 52, weight: 900 } ) );

	tl.show( '#head', 0.3, { x: - 24 } );

	// the blocked ray, a sample at a time from the light, as the filter marches

	const take = d.cue( 'Take a ray' );

	tl.show( '#receiver', take, { scale: 0.2 } );
	tl.draw( '#blocked-ray', take + 0.2, { duration: 1 } );

	const times = [[ d.cue( 'Step along it' ), d.cue( 'look up the shadow map' ) ], [ d.cue( 'at that position', - 0.2 ), d.cue( 'at that position', 0.2 ) ], [ d.cue( 'If the ray is behind' ), d.cue( 'it has gone under' ) ]];

	blocked.samples.forEach( ( s, k ) => {

		const [ sample, look ] = times[ Math.min( k, times.length - 1 ) ];

		tl.show( `#blocked-s${ k }`, sample, { scale: 0.2 } );
		tl.show( `#blocked-l${ k }`, look );
		if ( k < blocked.samples.length - 1 ) tl.to( `#blocked-l${ k }`, { opacity: 0.25, duration: 0.3 }, look + 1.2 );

	} );

	tl.show( '#key-look, #key-clear', d.cue( 'look up the shadow map', 0.2 ), { x: - 24 } );
	tl.show( '#key-hit', d.cue( 'it has gone under', 0.2 ), { x: - 24 } );
	tl.show( '#blocked-note', d.cue( 'it\'s blocked' ) );
	tl.pulse( `#blocked-s${ blocked.samples.length - 1 }`, d.cue( 'it\'s blocked' ), { amount: 1.5 } );

	// the lit ray

	const reach = d.cue( 'If it reaches the light' );

	tl.to( '#first', { opacity: 0.3, duration: 0.4 }, reach - 0.2 );
	tl.draw( '#lit-ray', reach, { duration: 0.8 } );

	lit.samples.forEach( ( s, k ) => {

		const at = reach + 0.6 + k * 0.2;

		tl.show( `#lit-s${ k }`, at, { scale: 0.2, duration: 0.25 } );
		tl.show( `#lit-l${ k }`, at, { duration: 0.2 } );
		tl.to( `#lit-l${ k }`, { opacity: 0.12, duration: 0.3 }, at + 0.35 );

	} );

	tl.show( '#lit-note', d.cue( 'it\'s lit' ) );

	const packed = d.cue( 'The steps are packed' );

	tl.hide( '#lit .look', packed - 0.2 );
	tl.draw( '#dense', packed, { duration: 0.6 } );
	tl.show( '#dense-note', packed + 0.3 );
	tl.pulse( '#lit .sample', d.cue( 'near the receiver' ), { amount: 1.4, duration: 0.6 } );

}
