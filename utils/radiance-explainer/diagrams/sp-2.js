import { C, HUES, Z, circle, dark, group, label, rect } from './_flat.js';
import { camera, cell, kept, S } from './_cells.js';

export default function ( d ) {

	const t = d.tl, show = d.cue( 'This is what that looks' ), from = d.text.indexOf( 'And the next' );
	const starts = [ show, d.cue( 'The next cascade has' ), d.words.find( ( [ i ] ) => i >= from )[ 1 ], d.words.find( ( [ i ] ) => i >= d.text.indexOf( 'And the next', from + 5 ) )[ 1 ] ];
	const grow = d.cue( 'Further from the camera' );

	// the finest patches again for the last sentence, where the growth is easiest to see
	const shown = [ ...starts, grow ];
	shown.forEach( ( at, i ) => d.video( `sponza-cells-${ i % 4 }`, { at, duration: ( shown[ i + 1 ] ?? d.duration ) - at, rect: [ 0, 0, 1920, 1080 ] } ) );

	d.add( group( 'stage', [
		rect( 0, 0, 1920, 1080, { fill: C.ground } ), dark( 'dark' ), camera( 'camera' ),
		[ 2, 1, 0 ].map( ( n ) => group( `keep${ n }`, kept( n ).map( ( at ) => [ cell( at, n, { fill: HUES[ n ], 'fill-opacity': 0.2, stroke: HUES[ n ], sw: 3 } ), circle( ( at[ 0 ] + 0.5 ) * S * 2 ** n * Z, ( at[ 1 ] + 0.5 ) * S * 2 ** n * Z, 6 + n * 4, { fill: HUES[ n ] } ) ] ) ) ),
	] ) );

	shown.forEach( ( at, i ) => {

		d.add( label( `Cascade ${ i % 4 }`, `name${ i }`, { fill: HUES[ i % 4 ] } ) );
		t.show( `#name${ i }`, at, { duration: 0.1 } );
		if ( i > 0 ) t.hide( `#name${ i - 1 }`, at, { duration: 0.1 } );

	} );

	t.show( '#camera', d.cue( 'Take every point' ) );
	t.show( '#keep0', d.cue( 'create the probe nearest' ) );
	t.show( '#keep1', d.cue( 'create the probe nearest', 0.6 ) );
	t.show( '#keep2', d.cue( 'create the probe nearest', 1.2 ) );
	t.hide( '#stage', show, { duration: 0.3 } );

}
