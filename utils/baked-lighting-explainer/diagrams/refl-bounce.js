// Why the reflection probes are captured twice: a mirror is black in the first capture and reflects the room in the second.

import { C, group, rect, tag, text } from '../shared/draw.js';

const X = 460, Y = 250, W = 1000, H = 520; // the wall a probe sees
const MX = X + 560, MY = Y + 70, MW = 340, MH = 300; // its mirror

export default function ( d ) {

	// the wall, its floor and a cabinet under the mirror
	d.add(
		text( 96, 232, 'Captured twice', { size: 52, weight: 900 } ),
		rect( X, Y, W, H, { fill: '#c9b99a', rx: 8 } ),
		rect( X, Y + H - 70, W, 70, { fill: '#8a5a33' } ),
		rect( MX - 30, MY + MH + 30, MW + 60, H - MH - 170, { fill: '#2a3550', rx: 6 } ),
		rect( X + 110, Y + 90, 240, 300, { fill: '#dfeaf2', stroke: C.ink, sw: 6 } )
	);

	// the mirror: black, then the room behind the probe
	d.add(
		rect( MX, MY, MW, MH, { fill: '#000', stroke: C.ink, sw: 6 } ),
		group( 'seen', [
			rect( MX + 3, MY + 3, MW - 6, MH - 6, { fill: '#b8a98c' } ),
			rect( MX + 3, MY + MH - 63, MW - 6, 60, { fill: '#7c5230' } ),
			rect( MX + 190, MY + 50, 110, 187, { fill: '#5c4630' } ),
			rect( MX + 40, MY + 150, 110, 87, { fill: '#2a3550', rx: 4 } )
		] ),
		tag( 96, 420, '1 · First capture', { id: 'first', fill: C.warn } ),
		tag( 96, 500, 'The mirror is black', { id: 'black', fill: C.warn } ),
		tag( 96, 600, 'Apply the probes', { id: 'apply' } ),
		tag( 96, 700, '2 · Second capture', { id: 'second', fill: C.good } ),
		tag( 96, 780, 'It reflects the room', { id: 'filled', fill: C.good } )
	);

	d.tl.show( '#first', d.cue( 'In the first capture' ) ).show( '#black', d.cue( 'comes out black' ) );
	d.tl.show( '#apply', d.cue( 'apply them to the room' ) );
	d.tl.show( '#second, #seen, #filled', d.cue( 'capture them all again' ) );

}
