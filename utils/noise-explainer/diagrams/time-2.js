// The convergence of the tables, measured: every pixel of a small image estimates the same soft occlusion, an integral
// over a direction and an offset, by averaging one sample a frame. The samples are the twelve pairs of the tables, or
// a sequence that never repeats, both shifted by a hash of the pixel. The error is the root mean square over the pixels.

import { C, SAFE, circle, group, line, rect, text } from '../shared/draw.js';
import { hash, rSequence, tables } from '../shared/noise.js';
import { fract, pixels } from './_pix.js';

const SIZE = 32, FRAMES = 64;

// What a pixel sees along a direction, up to a horizon that varies with it: 1 is open, 0 is blocked.
function visible( u, v ) {

	const horizon = 0.45 + 0.3 * Math.sin( 2 * Math.PI * u ) + 0.15 * Math.sin( 6 * Math.PI * u + 1 );
	return 1 / ( 1 + Math.exp( ( v - horizon ) * 12 ) );

}

function experiment( sample ) {

	let truth = 0;
	for ( let i = 0; i < 512; i ++ ) for ( let j = 0; j < 512; j ++ ) truth += visible( ( i + 0.5 ) / 512, ( j + 0.5 ) / 512 ) / 512 ** 2;

	const error = new Array( FRAMES ).fill( 0 ), left = [];

	for ( let y = 0; y < SIZE; y ++ ) for ( let x = 0; x < SIZE; x ++ ) {

		const [ ox, oy ] = hash( x, y );
		let sum = 0;

		for ( let f = 0; f < FRAMES; f ++ ) {

			const [ u, v ] = sample( f );
			sum += visible( fract( u + ox ), fract( v + oy ) );
			error[ f ] += ( sum / ( f + 1 ) - truth ) ** 2 / SIZE ** 2;

		}

		left.push( sum / FRAMES - truth );

	}

	return { error: error.map( Math.sqrt ), left };

}

const table = experiment( tables ), never = experiment( ( f ) => rSequence( f, 2 ) );

export default function ( d ) {

	const { tl } = d;
	const X0 = 190, X1 = 1180, Y0 = 790, Y1 = 250, LOW = 0.01, HIGH = 0.5; // the plot, log on both axes
	const fx = ( frames ) => X0 + ( X1 - X0 ) * Math.log( frames ) / Math.log( FRAMES );
	const fy = ( error ) => Y0 + ( Y1 - Y0 ) * Math.log( error / LOW ) / Math.log( HIGH / LOW );
	const curve = ( values, cls, stroke ) => values.slice( 1 ).map( ( value, i ) => line( fx( i + 1 ), fy( values[ i ] ), fx( i + 2 ), fy( value ), { stroke, sw: 6, cls: i < 11 ? cls : cls + '-rest' } ) );

	const RX = 1290, IMG = 252, IY = 560, GAIN = 2.5;
	const image = ( x, values ) => pixels( x, IY, SIZE, SIZE, IMG / SIZE, ( i, j ) => 0.5 + values[ j * SIZE + i ] * GAIN );

	d.add(
		text( SAFE.x, 212, 'Error, frame by frame', { id: 'head', size: 44, weight: 900 } ),
		group( 'axes', [
			line( X0, Y1 - 20, X0, Y0 + 12, { stroke: C.edge } ),
			line( X0, Y0 + 12, X1, Y0 + 12, { stroke: C.edge } ),
			[ 1, 2, 4, 8, 16, 32, 64 ].map( ( frames ) => text( fx( frames ), Y0 + 50, String( frames ), { size: 26, fill: C.dim, anchor: 'middle', mono: true } ) ),
			text( X1, Y0 + 96, 'frames accumulated', { size: 28, fill: C.dim, anchor: 'end' } ),
			text( X0 - 22, Y1 + 4, 'error', { size: 28, fill: C.dim, anchor: 'end' } ),
			[ 0.02, 0.05, 0.1, 0.2 ].map( ( error ) => line( X0, fy( error ), X1, fy( error ), { stroke: C.edge, sw: 1.5, opacity: 0.6 } ) ),
		] ),
		curve( never.error, 'never', C.good ),
		curve( table.error, 'table', C.warn ),
		group( 'twelve', [
			line( fx( 12 ), Y1 - 20, fx( 12 ), Y0 + 12, { stroke: C.sun, sw: 3, dash: '10 9' } ),
			text( fx( 12 ) + 16, Y1 + 6, 'frame 12', { size: 34, weight: 700, fill: C.sun } ),
		] ),
		text( X1, fy( table.error[ FRAMES - 1 ] ) - 24, 'tables: flat', { id: 'flat', size: 34, weight: 700, fill: C.warn, anchor: 'end' } ),
		text( fx( 20 ), fy( never.error[ 19 ] ) + 64, 'never repeats', { id: 'neverword', size: 34, weight: 700, fill: C.good, anchor: 'end' } ),

		// the twelve samples of the tables
		group( 'seen', [
			rect( RX, 200, IMG, IMG, { fill: C.panel, stroke: C.edge, sw: 2 } ),
			Array.from( { length: 12 }, ( _, f ) => tables( f ) ).map( ( [ u, v ] ) => circle( RX + 21 + u * IMG, 200 + IMG - 31 - v * IMG, 10, { fill: C.sun, cls: 'pt' } ) ),
			text( RX + IMG + 30, 310, '12 samples', { size: 34, weight: 700, fill: C.sun } ),
			text( RX + IMG + 30, 352, 'and no more', { size: 28, fill: C.dim } ),
		] ),

		// what is left of the error in each pixel
		group( 'left', [
			text( RX, IY - 24, `error left, frame ${ FRAMES }`, { size: 28, fill: C.dim } ),
			image( RX, table.left ),
			text( RX, IY + IMG + 40, 'tables', { size: 30, weight: 700, fill: C.warn } ),
			text( RX, IY + IMG + 76, 'a fixed pattern', { id: 'fixed', size: 28, fill: C.warn } ),
		] ),
		group( 'clean', [
			image( RX + IMG + 30, never.left ),
			text( RX + IMG + 30, IY + IMG + 40, 'never repeats', { size: 30, weight: 700, fill: C.good } ),
		] ),
	);

	tl.show( '#head', 0.3, { y: 12 } );
	tl.show( '#seen', d.cue( 'twelve frames' ) );
	tl.show( '.pt', d.cue( 'twelve frames' ) + 0.2, { stagger: 0.1, scale: 0.3 } );

	// twelve frames while "falls for twelve frames" is said, the rest as it goes flat
	const falls = d.cue( 'The error falls' ), flat = d.cue( 'and then it goes flat' ), stays = d.cue( 'However long' );

	tl.show( '#axes', 0.3 );
	tl.show( '.table', falls, { duration: 0.05, stagger: ( flat - falls ) / 11 } );
	tl.show( '.table-rest', flat, { duration: 0.05, stagger: 1.2 / FRAMES } );
	tl.show( '#twelve', flat - 0.3 );
	tl.show( '#flat', flat + 0.6 );
	tl.show( '.never, .never-rest', stays, { duration: 0.05, stagger: 1.6 / FRAMES } );
	tl.show( '#neverword', stays + 1.4 );
	tl.show( '#left', d.cue( 'a fixed pattern' ) - 0.3, { duration: 0.6 } );
	tl.show( '#clean', d.cue( 'a fixed pattern' ) + 0.5, { duration: 0.6 } );

}
