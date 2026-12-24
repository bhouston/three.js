// The three filters of the video on the same part of one shot.

import { C, path, tag } from '../shared/draw.js';

export default function ( d ) {

	const w = 560, h = 640, y = 200, xs = [ 96, 680, 1264 ];

	[ 'main-pcf', 'main-pcss', 'main-rtss' ].forEach( ( shot, i ) => d.video( shot, { rect: [ xs[ i ], y, w, h ] } ) );

	// the frame is dark around the three clips
	d.add( path( `M 0 0 H 1920 V 1080 H 0 Z ${ xs.map( ( x ) => `M ${ x } ${ y } h ${ w } v ${ h } h ${ - w } Z` ).join( ' ' ) }`, { fill: C.ground, stroke: 'none', 'fill-rule': 'evenodd' } ) );
	d.add( [ 'PCF', 'PCSS', 'Ray traced' ].map( ( label, i ) => tag( xs[ i ] + 24, y + 24, label ) ) );

}
