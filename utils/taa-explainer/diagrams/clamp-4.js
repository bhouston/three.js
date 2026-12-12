// The trade-off of the clamp as one dial: a box too tight rejects the jitter itself and the image flickers,
// a box too loose lets the stale history through and the trail of ghost-1 is back.

import { C, circle, group, line, rect, text } from '../shared/draw.js';
import { view } from '../shared/taa2d.js';
import { head, run } from './_ghost.js';

// the two ends of the dial, as sizes of the variance box, and the blend of both: not values to show
const TIGHT = 0.3, LOOSE = 12, ALPHA = 0.1;
const PERIOD = 0.2; // seconds a frame of the pictures is shown

const crop = ( image, w, h ) => image.slice( 0, h ).map( ( row ) => row.slice( 0, w ) );

export default function ( d ) {

	const { tl } = d;

	d.add( head( 'head', 'The central trade-off' ) );

	// too tight: the figure stands still, and its edges change with every jittered frame. Sixteen frames, one round of the jitter.
	const still = run( { frames: 63, step: 0, mode: 'variance', gamma: TIGHT, jitter: true, alpha: ALPHA } ).slice( 48 );

	// too loose: the figure walks, and the history it leaves behind is never clamped away
	const walk = run( { frames: 14, step: 1, mode: 'variance', gamma: LOOSE, jitter: true, alpha: ALPHA } );

	const panel = ( id, x, cell, w, h, frames, label ) => {

		const v = view( x, 290, cell );

		return group( id, [
			frames.map( ( frame, k ) => v.image( crop( frame.image, w, h ), { id: `${ id }${ k }`, cls: 'frame' } ) ),
			v.grid( w, h, { stroke: C.edge } ),
			rect( x, 290, w * cell, h * cell, { stroke: C.warn, sw: 4 } ),
			text( x + w * cell / 2, 290 + h * cell + 50, label, { id: `${ id }-name`, size: 40, weight: 900, anchor: 'middle', fill: C.warn } ),
		] );

	};

	d.add( panel( 'tight', 120, 40, 20, 9, still, 'standing still, and it flickers' ) );
	d.add( panel( 'loose', 1000, 40, 20, 9, walk, 'ghosts get through' ) );

	// the dial: the size of the box

	const Y = 800, ENDS = [ 380, 1500 ], MID = 940;

	d.add( group( 'dial', [
		rect( 150, Y - 9, 18, 18, { stroke: C.sun, sw: 4 } ), text( 190, Y + 11, 'tight box', { size: 30, weight: 700, fill: C.sun } ),
		rect( 1710, Y - 30, 60, 60, { stroke: C.sun, sw: 4 } ), text( 1690, Y + 11, 'loose box', { size: 30, weight: 700, fill: C.sun, anchor: 'end' } ),
		line( ENDS[ 0 ], Y, ENDS[ 1 ], Y, { stroke: C.faint, sw: 8 } ),
	] ) );

	const engines = [ 740, 885, 1110 ];

	d.add( group( 'engines', [
		engines.map( ( x ) => line( x, Y - 22, x, Y + 22, { stroke: C.ink, sw: 5, cls: 'engine' } ) ),
		text( MID, Y + 70, 'every engine, its own setting', { id: 'own', size: 30, fill: C.dim, anchor: 'middle' } ),
	] ) );
	d.add( circle( MID, Y, 20, { id: 'knob', fill: C.sun, stroke: C.ground, sw: 5 } ) );

	// the timeline

	const tight = d.cue( 'Clamp too tightly' ), loose = d.cue( 'Clamp too loosely' ), tunes = d.cue( 'Every engine tunes' );
	const turn = ( x, t ) => tl.to( '#knob', { x: x - MID, duration: 0.7, ease: 'power2.inOut' }, t );

	turn( ENDS[ 0 ], tight ).show( '#tight', tight + 0.4 ).show( '#tight-name', d.cue( 'the image flickers' ) );
	turn( ENDS[ 1 ], loose ).show( '#loose', loose + 0.4 ).show( '#loose-name', d.cue( 'ghosts get through' ) );

	turn( engines[ 1 ], tunes ).show( '#engines .engine', tunes, { stagger: 0.15 } ).show( '#own', tunes + 0.5 );
	turn( engines[ 2 ], d.cue( 'so different' ) );
	turn( engines[ 0 ], d.cue( 'from one game' ) );

	// the pictures run for as long as they are shown: a function of the time alone
	const play = ( id, count, from ) => {

		tl.set( `#${ id } .frame`, { opacity: 0 }, 0 ).set( `#${ id }0`, { opacity: 1 }, 0 );

		for ( let n = 1, t = from + PERIOD; t < d.duration; n ++, t += PERIOD ) tl.set( `#${ id }${ ( n - 1 ) % count }`, { opacity: 0 }, t ).set( `#${ id }${ n % count }`, { opacity: 1 }, t );

	};

	play( 'tight', still.length, tight + 0.4 );
	play( 'loose', walk.length, loose + 0.4 );

}
