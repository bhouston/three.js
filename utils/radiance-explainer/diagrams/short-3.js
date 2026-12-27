import { splitRay } from './sp-4.js';

export default function ( d ) {

	const parts = [ 0, 1, 2, 3 ].map( ( n ) => d.cue( 'One ray', n * 0.3 ) );

	splitRay( d, { ray: 0.1, parts, results: parts.map( ( at ) => at + 0.15 ), pulse: d.cue( 'teaches every cascade' ) } );

}
