// Noise averages away, over neighbouring pixels and over frames, as long as the samples differ. Where they repeat,
// the average is the picture it started from. The scene and the two setups are those of why-1.

import { C, group, rect, text } from '../shared/draw.js';
import { AO, aoImage, average, different, filtered, icon, render, rmse, same } from './_intro.js';

const FRAMES = 16, CELL = 11, W = AO.W * CELL, H = AO.H * CELL;
const X = ( c ) => 430 + c * 462, Y = ( r ) => 232 + r * 336;

export default function ( d ) {

	const { tl } = d;

	// one frame, the frame filtered, and the frames averaged, for samples that differ and for samples that repeat
	const noisy = render( different() ), bands = render( same );

	const rows = [
		[ noisy, filtered( noisy ), average( Array.from( { length: FRAMES }, ( _, f ) => render( different( f ) ) ) ) ],
		[ bands, filtered( bands ), average( Array.from( { length: FRAMES }, () => render( same ) ) ) ],
	];

	const worst = rmse( noisy );

	rows.forEach( ( row, r ) => row.forEach( ( img, c ) => d.add( group( `i${ r }${ c }`, [
		aoImage( null, X( c ), Y( r ), CELL, img ),
		rect( X( c ), Y( r ) + H + 10, W, 14, { fill: C.edge, rx: 7 } ),
		rect( X( c ), Y( r ) + H + 10, Math.max( 14, W * rmse( img ) / worst ), 14, { fill: C.warn, rx: 7, cls: 'err' } ),
	], { cls: `row${ r }` } ) ) ) );

	const head = ( c, key, label ) => group( `h${ c }`, [
		key ? icon( key, X( c ), 178, 36 ) : '',
		text( X( c ) + ( key ? 52 : 0 ), 208, label, { size: 32, weight: 700 } ),
	] );

	d.add(
		head( 0, null, 'One frame' ),
		head( 1, 'pixels', 'Neighbors averaged' ),
		head( 2, 'frames', 'Frames averaged' ),
		text( 96, Y( 0 ) + H / 2, 'Samples differ', { id: 'differ', size: 38, weight: 900, fill: C.good } ),
		text( 96, Y( 1 ) + H / 2, 'Samples repeat', { id: 'repeat', size: 38, weight: 900, fill: C.warn } ),
		text( X( 0 ) - 24, Y( 0 ) + H + 26, 'error', { id: 'e0', size: 28, weight: 700, fill: C.warn, anchor: 'end' } ),
		text( X( 0 ) - 24, Y( 1 ) + H + 26, 'error', { id: 'e1', size: 28, weight: 700, fill: C.warn, anchor: 'end' } ),
	);

	tl.show( '#h0, #i00, #e0', 0.2 );
	tl.show( '#h1, #i01', d.cue( 'A filter averages' ), { y: 16 } );
	tl.show( '#h2, #i02', d.cue( 'Temporal anti-aliasing' ), { y: 16 } );
	tl.show( '#differ', d.cue( 'when the samples differ' ) );

	const repeat = d.cue( 'Wherever they repeat' );

	tl.show( '#repeat, #e1', repeat );
	tl.show( '.row1', repeat, { y: 16, stagger: 0.3 } );
	tl.pulse( '.row1 .err', d.cue( 'stops improving' ), { amount: 1.5 } );

}
