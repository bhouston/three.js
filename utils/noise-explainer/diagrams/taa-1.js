// The anchor of the video: temporal anti-aliasing averages frames, so one frame may be noisy. Frames of the small
// ambient occlusion scene, two rays per pixel, and their running average: computed, as in why-1 and why-2.

import { C, arrow, group, text } from '../shared/draw.js';
import { AO, aoImage, average, different, render } from './_intro.js';

const SMALL = 8, BIG = 20, COUNTS = [ 1, 2, 4, 8, 16, 32 ];
const FX = 96, FY = 250, GAP = 24, HX = 984, HY = 224;

export default function ( d ) {

	const { tl } = d;

	const frames = Array.from( { length: COUNTS.at( - 1 ) }, ( _, f ) => render( different( f ) ) );
	const w = AO.W * SMALL, h = AO.H * SMALL;

	d.add(
		text( FX, FY - 28, 'each frame', { id: 'l-frames', size: 36, weight: 900 } ),
		[ 0, 1, 2, 3 ].map( ( k ) => aoImage( `f${ k }`, FX + ( k % 2 ) * ( w + GAP ), FY + Math.floor( k / 2 ) * ( h + GAP ), SMALL, frames[ k ], { cls: 'frame' } ) ),
		text( FX, FY + 2 * h + GAP + 52, [ 'noisy: ', [ 'a few random samples', C.sun ] ], { id: 'noisy', size: 34, weight: 700 } ),
		arrow( FX + 2 * w + GAP + 30, HY + AO.H * BIG / 2, HX - 30, HY + AO.H * BIG / 2, { id: 'into', stroke: C.bounce, sw: 6, head: 22 } ),
		text( HX, HY - 28, 'the history', { id: 'l-history', size: 36, weight: 900, fill: C.bounce } ),
		COUNTS.map( ( n, k ) => aoImage( `h${ k }`, HX, HY, BIG, average( frames.slice( 0, n ) ), { cls: 'history' } ) ),
		text( HX + AO.W * BIG, HY + AO.H * BIG + 52, [ 'frames averaged: ', [ 'the right picture', C.good ] ], { id: 'clean', size: 34, weight: 700, anchor: 'end' } ),
		group( 'stochastic', text( FX, 850, [ [ 'Stochastic effects', C.sun ], ' lean on the average' ], { size: 52, weight: 900 } ) ),
	);

	const blend = d.cue( 'blends each new frame' ), settle = d.cue( 'What matters here' );

	tl.show( '#l-frames', 0.3 );
	tl.show( '.frame', blend, { stagger: 0.5, y: 12 } );
	tl.show( '#into, #l-history', blend + 0.4 );
	tl.show( '.history', blend + 0.6, { stagger: ( settle - blend - 1 ) / COUNTS.length } );
	tl.show( '#noisy', d.cue( 'It can be noisy' ), { y: 16 } );
	tl.show( '#clean', d.cue( 'average out' ), { y: 16 } );
	tl.show( '#stochastic', d.cue( 'stochastic effects' ), { y: 16 } );
	tl.pulse( '#l-history', d.cue( 'the average over time' ) );

}
