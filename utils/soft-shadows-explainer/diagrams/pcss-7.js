// The cost of PCSS: two loops of shadow map reads where PCF has one, and what that takes.

import { C, SAFE, group, text } from '../shared/draw.js';
import { pcf, pcss } from '../shared/shadow2d.js';
import { NEAR, P1, flatRow, head, map, scene, taps } from './_pcss.js';
import { speedChart, speedDelta } from './_speed.js';

export default function ( d ) {

	const { tl } = d;
	const fixed = pcf( scene, map, P1 ), soft = pcss( scene, map, P1, { near: NEAR } );

	d.add( head( 'head', 'The cost' ) );

	// the reads of one pixel, in the shadow map of the scene of the blocker search

	const loop = ( id, y, label, list, color ) => {

		const row = flatRow( SAFE.x + 310, y + 44, 620, { h: 44 } );

		return group( id, [ text( SAFE.x, y, label, { size: 26, fill: color } ), row.svg, taps( row, list, () => color ) ] );

	};

	d.add(
		group( 'pcf', [ text( SAFE.x, 330, [ 'PCF', [ '   one loop', C.dim ]], { size: 40, weight: 700 } ), loop( 'pcf-loop', 376, 'compare', fixed.taps, C.sun ) ] ),
		group( 'pcss', [ text( SAFE.x, 540, [ 'PCSS', [ '   two loops', C.dim ]], { size: 40, weight: 700 } ), loop( 'search-loop', 586, 'blocker search', soft.search, C.bounce ), loop( 'filter-loop', 706, 'compare', soft.filter.taps, C.sun ) ] ),
	);

	const two = d.cue( 'two loops' ), one = d.cue( 'where PCF has one' );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#pcss', two ).show( '#search-loop .tap', two + 0.2, { stagger: 0.1 } ).show( '#filter-loop', two + 0.9 ).show( '#filter-loop .tap', two + 1, { stagger: 0.1 } );
	tl.show( '#pcf', one ).show( '#pcf-loop .tap', one + 0.2, { stagger: 0.1 } );

	// what it takes

	const rows = [ { label: 'PCF', ms: 0.49, color: C.dim }, { label: 'PCSS', ms: 0.73, color: C.sun, at: d.cue( 'with PCSS' ) } ];
	const chart = speedChart( d, rows, { at: d.cue( 'At 1080p' ), note: 'Apple M3 · WebGPU · 1920 × 1080 · 1024² shadow map' } );

	speedDelta( d, chart, 1, 0.49, 0.73, '+0.24 ms', { at: d.cue( 'about a quarter of a millisecond' ) } );

}
