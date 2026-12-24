// The penumbra widens as the occluder leaves the floor, and as the light grows.

import { C, SAFE, group, path, text } from '../shared/draw.js';
import { lightPoint, truth, view } from '../shared/shadow2d.js';
import { band } from './_band.js';
import { shadowEdges } from './soft-1.js';

export default function ( d ) {

	const { tl } = d;
	const v = view( 960, 760, 96 ), floor = [ - 8.5, 8.5 ];
	const make = ( top, r ) => ( { light: { x: 0, y: 5.6, r }, boxes: [ { x0: - 1.3, y0: top - 0.3, x1: 1.3, y1: top } ], floor } );
	const mirror = ( p ) => ( { x: - p.x, y: p.y } );

	// a frame is a seek of the timeline, so the occluder does not move: these states cross-fade
	const states = [
		[ 'mid', make( 2.2, 0.6 ), 'Penumbra width' ],
		[ 'low', make( 0.7, 0.6 ), 'Occluder close' ],
		[ 'high', make( 3.5, 0.6 ), 'Occluder far' ],
		[ 'big', make( 3.5, 1.2 ), 'Bigger light' ],
	];

	d.add( v.scene( { ...states[ 0 ][ 1 ], boxes: [] }, { light: false } ) );

	for ( const [ id, scene, heading ] of states ) {

		const [ umbra, penumbra ] = shadowEdges( scene ), a = { x: umbra, y: 0 }, b = { x: penumbra, y: 0 };
		const corner = { x: 1.3, y: scene.boxes[ 0 ].y1 }, left = lightPoint( scene, - 1 ), right = lightPoint( scene, 1 );
		const y = 760 + 78;

		const bracket = ( from, to ) => {

			const x0 = v.pt( from )[ 0 ], x1 = v.pt( to )[ 0 ];
			return path( `M ${ x0 } ${ y - 9 } V ${ y + 9 } M ${ x0 } ${ y } H ${ x1 } M ${ x1 } ${ y - 9 } V ${ y + 9 }`, { stroke: C.sun, sw: 4 } );

		};

		d.add( group( id, [
			v.region( [ corner, a, b ], { fill: C.sun, 'fill-opacity': 0.22 } ), v.region( [ mirror( corner ), mirror( a ), mirror( b ) ], { fill: C.sun, 'fill-opacity': 0.22 } ),
			[[ right, a ], [ left, b ], [ left, mirror( a ) ], [ right, mirror( b ) ]].map( ( [ from, to ] ) => v.ray( from, to, { sw: 2.5, opacity: 0.8 } ) ),
			v.scene( scene ),
			band( v, scene, ( p ) => truth( scene, p, 200 ), { count: 204 } ),
			bracket( a, b ), bracket( mirror( b ), mirror( a ) ),
			text( v.pt( { x: ( umbra + penumbra ) / 2, y: 0 } )[ 0 ], y + 44, 'penumbra', { size: 30, weight: 700, anchor: 'middle', fill: C.sun } ),
			text( SAFE.x, 230, heading, { size: 52, weight: 900 } ),
		] ) );

	}

	const cues = [ d.cue( 'Close to the occluder' ), d.cue( 'Move the occluder away' ), d.cue( 'A bigger light' ) ];

	cues.forEach( ( at, i ) => {

		tl.hide( `#${ states[ i ][ 0 ] }`, at, { duration: 0.4 } );
		tl.show( `#${ states[ i + 1 ][ 0 ] }`, at, { duration: 0.5 } );

	} );

}
