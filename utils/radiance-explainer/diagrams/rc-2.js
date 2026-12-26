import { C, HUES, circle, group, line, lines, rect, ring, text } from './_flat.js';

const X = 960, Y = 505, S = 44;

export default function ( d ) {

	const t = d.tl, cues = [ d.cue( 'The first piece' ), d.cue( 'The next piece' ), d.cue( 'And the next one' ) ];
	const names = [[ '4 directions' ], [ '16 directions' ], [ '64 directions' ]];

	d.add( `<clipPath id="area">${ rect( 60, 150, 1800, 720 ) }</clipPath>` );

	for ( let n = 0; n < 3; n ++ ) {

		// the probe in the middle is one of this grid, and all three grids are around it
		const s = S * 2 ** n, cols = Math.floor( 900 / s ), rows = Math.floor( 360 / s ), spots = [];
		for ( let j = - rows; j <= rows; j ++ ) for ( let i = - cols; i <= cols; i ++ ) if ( i || j ) spots.push( [ X + i * s, Y + j * s ] );

		d.add( group( `grid${ n }`, [ lines( spots.flatMap( ( [ x, y ] ) => ring( x, y, n ) ), { stroke: HUES[ n ], sw: 2, opacity: [ 0.7, 0.45, 0.22 ][ n ] } ), spots.map( ( [ x, y ] ) => circle( x, y, 4 + 2 * n, { fill: HUES[ n ] } ) ) ], { 'clip-path': 'url(#area)' } ) );

	}

	for ( let n = 0; n < 3; n ++ ) {

		d.add( group( `one${ n }`, lines( ring( X, Y, n ), { stroke: HUES[ n ], sw: 5 } ) ) );
		d.add( group( `name${ n }`, [ rect( 96, 640 + n * 72, 470, 60, { fill: C.ground, 'fill-opacity': 0.92, rx: 10 } ), circle( 130, 670 + n * 72, 12, { fill: HUES[ n ] } ), text( 160, 681 + n * 72, [ `Cascade ${ n }   `, [ names[ n ][ 0 ], HUES[ n ] ]], { size: 30, weight: 700 } ) ] ) );
		t.show( `#grid${ n }`, cues[ n ], { duration: 0.6 } );
		t.show( `#one${ n }, #name${ n }`, cues[ n ] + 0.3 );
		if ( n > 0 ) t.hide( `#grid${ n - 1 }`, cues[ n ], { duration: 0.6 } );

	}

	d.add( circle( X, Y, 8, { fill: C.ink, id: 'middle' } ) );
	t.show( '#middle', cues[ 0 ] );

	const [ x0, y0, x1, y1 ] = ring( X, Y, 2 )[ 60 ], card = ( id, y, name, fill ) => group( id, [ rect( 1400, y, 420, 76, { fill: C.ground, stroke: fill, sw: 3, rx: 12 } ), text( 1610, y + 49, name, { size: 32, weight: 700, anchor: 'middle' } ) ] );
	d.add( line( x0, y0, x1, y1, { id: 'interval', stroke: C.ink, sw: 12 } ), card( 'light', 640, 'The light it found', C.sun ), card( 'way', 736, 'Was it blocked?', C.bounce ), group( 'term', text( 1400, 616, 'Radiance interval', { size: 36, weight: 900 } ) ) );

	const each = d.cue( 'Each of these grids' );
	t.hide( '#grid2', each, { duration: 0.6 } );
	t.show( '#interval, #term', d.cue( 'each piece of a ray' ) );
	t.show( '#light', d.cue( 'the light it found' ) );
	t.show( '#way', d.cue( 'whether anything' ) );

}
