import { C, circle, group, range, rect, text } from './_flat.js';
import { random } from '../shared/flat.js';

// The directions of one probe as the unit square of the equal-area map of the sphere, 16 by 8, and 256 rays in it.
const U = 16, V = 8, RAYS = 256, CELL = 50;
const next = random( 21 ), chance = range( RAYS, () => [ next(), next() ] );
const r2 = range( RAYS, ( i ) => [ ( i * 0.7548776662466927 + 0.2 ) % 1, ( i * 0.5698402909980532 + 0.4 ) % 1 ] );

export default function ( d ) {

	const t = d.tl;

	const map = ( id, x, title, points, fill ) => {

		const y = 290, counts = new Array( U * V ).fill( 0 );
		for ( const [ u, v ] of points ) counts[ Math.floor( v * V ) * U + Math.floor( u * U ) ] ++;
		const holes = counts.flatMap( ( n, k ) => n === 0 ? [ k ] : [] ), at = ( k ) => [ x + k % U * CELL, y + Math.floor( k / U ) * CELL ];

		return group( id, [
			text( x + U * CELL / 2, 240, title, { size: 44, weight: 900, anchor: 'middle' } ),
			range( U * V, ( k ) => rect( ...at( k ), CELL, CELL, { fill: C.panel, stroke: C.edge, sw: 2 } ) ),
			group( `${ id }-holes`, holes.map( ( k ) => rect( at( k )[ 0 ] + 3, at( k )[ 1 ] + 3, CELL - 6, CELL - 6, { fill: C.warn, 'fill-opacity': 0.75 } ) ) ),
			range( 4, ( part ) => group( null, points.slice( part * 64, part * 64 + 64 ).map( ( [ u, v ] ) => circle( x + u * U * CELL, y + v * V * CELL, 6.5, { fill: C.ink, cls: `dot dot${ part }` } ) ) ) ),
			group( `${ id }-count`, text( x + U * CELL / 2, 760, `${ holes.length } ${ holes.length === 1 ? 'hole' : 'holes' }`, { size: 52, weight: 900, anchor: 'middle', fill } ) ),
		] );

	};

	d.add( map( 'chance', 110, 'Random', chance, C.warn ), map( 'even', 1010, 'Low discrepancy', r2, C.good ) );
	d.add( group( 'share', [ '#ffb84d', '#5ad1e6', '#b388ff', '#7adc6c' ].map( ( fill, i ) => group( null, [ rect( 1010 + i * 200, 806, 190, 56, { fill, 'fill-opacity': 0.25, stroke: fill, sw: 3, rx: 8 } ), text( 1105 + i * 200, 844, `Probe ${ i + 1 }`, { size: 28, weight: 700, anchor: 'middle' } ) ] ) ) ) );

	t.show( '#chance', 0.2 );
	t.show( '#chance .dot', d.cue( '256 random rays' ), { stagger: 0.004, duration: 0.1 } );
	t.show( '#chance-holes, #chance-count', d.cue( 'about one direction' ) );
	t.show( '#even', d.cue( 'So the rays follow' ) );
	t.show( '#even .dot', d.cue( 'low discrepancy sequence' ), { stagger: 0.004, duration: 0.1 } );
	t.show( '#even-holes, #even-count', d.cue( 'the holes are all but gone' ) );
	t.show( '#share', d.cue( 'Neighboring probes' ) );
	[ C.sun, C.bounce, C.violet, C.good ].forEach( ( fill, i ) => t.to( `#even .dot${ i }`, { fill, duration: 0.3 }, d.cue( 'consecutive parts', i * 0.3 ) ) );

}
