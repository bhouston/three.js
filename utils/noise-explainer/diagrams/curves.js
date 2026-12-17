import { C, group, line, path, text } from '../shared/draw.js';
import { experiment, patch } from './_experiment.js';

export default function ( d ) {

	const x = n => 235 + 100 * Math.log2( n );
	const y = e => 790 - 180 * Math.log10( e / 0.0001 );

	d.add( text( 235, 194, 'Sphere RMSE after a 3×3 blur', { size: 40, weight: 900 } ) );
	for ( const e of [ 0.1, 0.01, 0.001, 0.0001 ] ) {

		d.add( line( 235, y( e ), 1235, y( e ), { stroke: C.faint, sw: 2 } ),
			text( 215, y( e ) + 10, String( e ), { anchor: 'end', size: 31, mono: true } ) );

	}

	for ( const n of [ 1, 4, 16, 64, 256, 1024 ] ) d.add( text( x( n ), 836, String( n ), { anchor: 'middle', size: 32 } ) );
	d.add( text( 735, 884, 'frames', { anchor: 'middle', size: 34, weight: 700 } ) );

	experiment().forEach( ( { name, frames, fill }, i ) => {

		const top = 175 + i * 145;
		d.add( path( frames.map( ( { n, error }, j ) => ( j ? 'L' : 'M' ) + x( n ) + ' ' + y( error ) ).join( ' ' ), { stroke: fill, sw: 6, draw: true, id: 'curve' + i } ),
			group( 'key' + i, [
				patch( 1310, top, 128, frames[ 4 ].image ),
				text( 1470, top + 58, name, { size: 34, fill, weight: 900 } ),
				text( 1470, top + 104, '16 frames', { size: 30, fill: C.dim } ),
			] ) );
		const at = i < 2 ? 0.3 + 1.5 * i : d.cue( 'Now compare' ) + ( i - 2 ) * 0.5;
		d.tl.show( '#key' + i, at );
		d.tl.draw( '#curve' + i, at, { duration: 2 } );

	} );

}
