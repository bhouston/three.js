import { C, HUES, circle, group, line, path, range, rect, text } from './_flat.js';

const FLOOR = 640, P = [ 960, 690 ], CELL = 420;

export default function ( d ) {

	const t = d.tl;
	const out = range( 12, ( i ) => {

		const a = ( i + 0.5 ) / 12 * Math.PI * 2, r = 52; return line( ...P, P[ 0 ] + Math.cos( a ) * r, P[ 1 ] + Math.sin( a ) * r, { stroke: C.warn, sw: 6 } );

	} );
	const spots = [ 800, 880, 960, 1040, 1120 ], angles = [ - 2.5, - 1.95, - 1.45, - 1.0, - 0.55 ];

	d.add(
		rect( 0, FLOOR, 1920, 440, { fill: '#3a414b' } ), line( 0, FLOOR, 1920, FLOOR, { stroke: C.ink, sw: 5 } ),
		rect( P[ 0 ] - CELL / 2, P[ 1 ] - CELL / 2, CELL, CELL, { id: 'cell', stroke: HUES[ 0 ], sw: 4, dash: '14 12', rx: 8 } ),
		group( 'probe', [ circle( ...P, 26, { fill: HUES[ 0 ], stroke: C.ground, sw: 5 } ) ] ),
		group( 'blocked', out ), text( 1200, 730, 'Blocked right away', { id: 'dark', size: 36, weight: 700, fill: C.warn } ),
		group( 'rays', spots.map( ( x, i ) => line( x, FLOOR - 4, x + Math.cos( angles[ i ] ) * 430, FLOOR + Math.sin( angles[ i ] ) * 430, { cls: 'ray', draw: true, stroke: C.good, sw: 7 } ) ) ),
		group( 'spots', spots.map( ( x ) => circle( x, FLOOR, 12, { fill: C.good, stroke: C.ground, sw: 3 } ) ) ),
		group( 'collect', spots.map( ( x ) => path( `M ${ x } ${ FLOOR + 14 } Q ${ x } ${ P[ 1 ] } ${ P[ 0 ] + Math.sign( x - P[ 0 ] ) * 30 } ${ P[ 1 ] }`, { stroke: HUES[ 0 ], sw: 4, cls: 'in', draw: true } ) ) ),
		text( 1200, 730, 'Collects what they find', { id: 'collects', size: 36, weight: 700, fill: HUES[ 0 ] } ),
	);

	t.show( '#probe, #cell', d.cue( 'end up inside' ) );
	t.show( '#blocked', d.cue( 'A ray that starts' ) );
	t.show( '#dark', d.cue( 'blocked right away' ) );
	t.hide( '#blocked, #dark', d.cue( 'The fix is' ) );
	t.show( '#spots', d.cue( 'the surfaces we can see' ) );
	t.draw( '#rays .ray', d.cue( 'facing outward' ), { stagger: 0.1 } );
	t.draw( '#collect .in', d.cue( 'The nearest probe' ), { stagger: 0.08 } );
	t.show( '#collects', d.cue( 'just collects' ) );

}
