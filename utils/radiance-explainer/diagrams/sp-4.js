import { C, HUES, circle, group, line, rect, text } from './_flat.js';

// A ray along the frame. Interval ends grow by four, drawn to scale: the fourth starts outside of the hit.
const X = 170, T = [ 0, 86, 344, 1376 ], Y = 330, HIT = 1130;

// The seconds at which the ray is drawn, each of its four parts and their results appear, and the results pulse.
export function splitRay( d, { ray, parts, results, pulse } ) {

	const t = d.tl, name = [ 'Clear', 'Clear', 'Light', 'Unknown' ], fill = [ C.good, C.good, C.sun, C.faint ];

	d.add(
		rect( X - 40, 220, 40, 220, { fill: C.solid, stroke: C.ink, sw: 4 } ),
		group( 'wall', [ rect( X + HIT, 190, 60, 270, { fill: C.sun, stroke: C.ink, sw: 4 } ) ] ),
		line( X, Y, X + HIT, Y, { id: 'ray', draw: true, stroke: C.ink, sw: 9 } ), circle( X, Y, 15, { fill: C.ink } ),
	);

	for ( let n = 0; n < 4; n ++ ) {

		const x0 = X + T[ n ], x1 = n === 3 ? 1824 : X + T[ n + 1 ], y = 520 + n * 88;

		d.add( group( `part${ n }`, [
			line( x0, Y - 60, x0, y + 28, { stroke: HUES[ n ], sw: 2, dash: '8 10', opacity: 0.6 } ),
			rect( x0 + 3, y, x1 - x0 - 6, 56, { fill: HUES[ n ], 'fill-opacity': n === 3 ? 0.15 : 0.3, stroke: HUES[ n ], sw: 3, rx: 8 } ),
			n < 3 ? line( x0 + 5, Y, Math.min( x1, X + HIT ) - 5, Y, { stroke: HUES[ n ], sw: 15 } ) : '',
		] ) );

		// the result of a row stands beside its bar, where there is room
		const tx = n === 2 ? x0 + 40 : x1 + 30;
		if ( n < 3 ) d.add( group( `is${ n }`, [ circle( tx + 10, y + 28, 12, { fill: fill[ n ] } ), text( tx + 36, y + 40, [ `Cascade ${ n }:  `, [ name[ n ], fill[ n ] ]], { size: 34, weight: 700 } ) ] ) );
		else d.add( group( 'is3', text( x0 - 24, y + 40, [ 'Cascade 3:  ', [ name[ 3 ], C.dim ]], { size: 34, weight: 700, anchor: 'end' } ) ) );

		t.show( `#part${ n }`, parts[ n ] );
		t.show( `#is${ n }`, results[ n ] );

	}

	t.show( '#wall', 0 );
	t.draw( '#ray', ray, { duration: 1.6 } );
	for ( let n = 0; n < 3; n ++ ) t.pulse( `#is${ n }`, pulse + n * 0.25, { amount: 1.08 } );

}

export default ( d ) => splitRay( d, {
	ray: d.cue( 'Say a ray leaves' ),
	parts: [ d.cue( 'It crossed the interval' ), d.cue( 'It crossed the second' ), d.cue( 'Then it hit' ), d.cue( 'Beyond that' ) ],
	results: [ d.cue( 'found it clear' ), d.cue( 'that was clear too' ), d.cue( 'the third cascade gets' ), d.cue( 'the fourth gets nothing' ) ],
	pulse: d.cue( 'teaches every cascade' ),
} );
