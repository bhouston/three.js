// What TAA costs.

import { C, SAFE, group, panel, text } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d, w = ( SAFE.w - 72 ) / 3;

	const card = ( i, name, lines ) => group( `card${ i }`, [
		panel( SAFE.x + i * ( w + 36 ), 310, w, 330, { accent: C.warn } ),
		text( SAFE.x + i * ( w + 36 ) + 40, 400, name, { size: 44, weight: 900, fill: C.warn } ),
		lines.map( ( line, k ) => text( SAFE.x + i * ( w + 36 ) + 40, 480 + k * 48, line, { size: 30 } ) ),
	] );

	d.add( text( SAFE.x, 230, 'It is not free', { id: 'head', size: 52, weight: 900 } ) );
	d.add( card( 0, 'Ghosting', [ 'glass and particles', 'have no single', 'motion vector' ] ) );
	d.add( card( 1, 'Blur', [ 'aggressive settings', 'soften fine detail' ] ) );
	d.add( card( 2, 'Heuristics', [ 'tuned by hand,', 'engine by engine' ] ) );

	d.add( text( SAFE.x, 730, 'so most engines sharpen slightly afterwards', { id: 'sharpen', size: 34, weight: 700 } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#card0', d.cue( 'Glass and particles' ), { y: 16 } );
	tl.show( '#card1', d.cue( 'Aggressive settings' ), { y: 16 } );
	tl.show( '#sharpen', d.cue( 'sharpen the image' ), { x: - 24 } );
	tl.show( '#card2', d.cue( 'pile of heuristics' ), { y: 16 } );

}
