// The cost of RTSS next to PCF and PCSS: one ray that stops when it is blocked.

import { C, SAFE, group, text } from '../shared/draw.js';
import { speedChart, speedDelta } from './_speed.js';

export default function ( d ) {

	const { tl } = d;

	d.add( text( SAFE.x, 230, 'One ray per pixel', { id: 'head', size: 52, weight: 900 } ) );

	d.add( group( 'notes', [
		text( SAFE.x, 360, 'a few steps', { size: 40, weight: 700, cls: 'note' } ),
		text( SAFE.x, 440, 'stops when blocked', { size: 40, weight: 700, cls: 'note' } ),
		text( SAFE.x, 600, [[ 'TRAA does the averaging', C.good ]], { size: 30, weight: 700, cls: 'more' } ),
		text( SAFE.x, 650, [[ 'already in the pipeline', C.dim ]], { size: 30, cls: 'more' } ),
	] ) );

	const rows = [
		{ label: 'PCF', ms: 0.49, color: C.dim },
		{ label: 'PCSS', ms: 0.73, color: C.faint },
		{ label: 'RTSS', ms: 0.68, color: C.sun, at: d.cue( 'about a fifth' ) },
	];

	const chart = speedChart( d, rows, { at: d.cue( 'One ray of a few steps' ), note: 'Apple M3 · WebGPU · 1920 × 1080 · 1024² shadow map' } );

	speedDelta( d, chart, 2, 0.49, 0.68, '+0.19 ms', { at: d.cue( 'about a fifth', 0.5 ) } );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#notes .note', d.cue( 'One ray of a few steps' ), { stagger: 1.2, x: - 24 } );
	tl.show( '#notes .more', d.cue( 'since TRAA' ), { stagger: 0.3, x: - 24 } );

}
