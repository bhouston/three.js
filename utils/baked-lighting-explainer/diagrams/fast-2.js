// The cost of pixels: one screen at 1, 2 and 3 times the pixels per side, 4 and 9 times as many to shade, and a hot phone.

import { C, circle, group, line, rect, text } from '../shared/draw.js';
import { phone } from './_parts.js';

const SIZE = 420, TOP = 300, BASE = 4, PX = 1670;

export default function ( d ) {

	const screens = [[ 1, 'Standard screen', '1×', C.dim ], [ 2, '2× per side', '4× the pixels', C.sun ], [ 3, '3× per side', '9× the pixels', C.sun ]];

	screens.forEach( ( [ factor, title, count, color ], i ) => {

		const x = 96 + i * ( SIZE + 60 ), n = BASE * factor, cell = SIZE / n, lines = [];

		for ( let j = 1; j < n; j ++ ) lines.push( line( x + j * cell, TOP, x + j * cell, TOP + SIZE, { stroke: color, sw: 2, opacity: 0.7 } ), line( x, TOP + j * cell, x + SIZE, TOP + j * cell, { stroke: color, sw: 2, opacity: 0.7 } ) );

		d.add(
			group( `screen${ i }`, [
				text( x + SIZE / 2, TOP - 30, title, { size: 36, weight: 700, anchor: 'middle' } ),
				rect( x, TOP, SIZE, SIZE, { fill: C.panel, stroke: color, sw: 4, rx: 6 } ),
				lines,
			] ),
			text( x + SIZE / 2, TOP + SIZE + 76, count, { id: `count${ i }`, size: i === 0 ? 40 : 52, weight: 900, fill: color, anchor: 'middle' } ),
		);

	} );

	d.tl.show( '#screen1', d.cue( 'two or three times' ), { x: - 40 } ).show( '#screen2', d.cue( 'three times the pixels' ), { x: - 40 } );
	d.tl.show( '#count1', d.cue( 'four to nine' ), { scale: 0.7 } ).show( '#count2', d.cue( 'nine times' ), { scale: 0.7 } );

	// the phone that shades them all: a thermometer on a red glow
	const bottom = TOP + SIZE, h = 440, ty = bottom - h / 2;

	d.add(
		rect( PX - 110, bottom - h, 220, h, { id: 'glow', fill: C.warn, 'fill-opacity': 0.25, rx: 35 } ),
		group( 'device', phone( PX, bottom, h ) ),
		group( 'hot', [
			phone( PX, bottom, h, C.warn ),
			rect( PX - 16, ty - 110, 32, 170, { stroke: C.warn, sw: 5, rx: 16 } ),
			circle( PX, ty + 78, 36, { fill: C.warn } ),
			line( PX, ty + 60, PX, ty - 60, { id: 'mercury', stroke: C.warn, sw: 14, draw: true } ),
			text( PX, bottom + 76, 'Hot, throttles', { size: 40, weight: 900, fill: C.warn, anchor: 'middle' } ),
		] ),
	);

	const hot = d.cue( 'runs hot' );

	d.tl.show( '#device', d.cue( 'Shade them all' ) ).show( '#hot', hot ).show( '#glow', hot, { duration: 1 } ).draw( '#mercury', hot, { duration: 1.2 } );

}
