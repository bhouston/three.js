// The kitchen with direct light only, continued: what the sun does not reach is flat and dark, and the bounce that would fill it is missing.

import { C, arrow, tag } from '../shared/draw.js';
import { pin } from './_pin.js';
import { loadScript, timing } from '../tools/lib.js';

export default function ( d ) {

	// the clip goes on from where direct-1 left it
	const before = loadScript().segments.find( ( segment ) => segment.id === 'direct-1' );

	d.video( 'k-direct-slow', { in: + ( timing( before ).spoken + ( before.pad ?? 0.5 ) ).toFixed( 3 ) } );

	const bounce = d.cue( 'light bounces from the floor' );

	d.add(
		pin( 'dark', 96, 200, 'Flat and dark', 470, 430, { fill: C.warn } ),
		arrow( 1330, 880, 1180, 190, { id: 'ray', stroke: C.sun, sw: 6, head: 22, dash: '18 14' } ),
		tag( 1824, 300, 'Bounced light: missing', { id: 'missing', anchor: 'end', fill: C.sun } )
	);

	d.tl.show( '#dark', d.cue( 'It is flat and dark' ) );
	d.tl.show( '#ray', bounce ).show( '#missing', d.cue( 'Here, that light is missing' ) );

}
