// TAAU: a 1440p render over a 4K history. Two render pixels span three output pixels, and the jittered
// samples of several frames fill the finer grid.

import { C, group, rect, text } from '../shared/draw.js';
import { INK, css, haltonPoints, sample, view } from '../shared/taa2d.js';
import { bracket, chip, head } from './_up.js';

// the patch in output pixels, the size of an output pixel in the frame, and output pixels per render pixel: 2160 / 1440
const W = 9, H = 6, CELL = 96, X = 96, Y = 280, RATIO = 2160 / 1440, STEPS = 8;

export default function ( d ) {

	const { tl } = d;
	const scene = { background: [ 0.17, 0.21, 0.27 ], shapes: [ { points: [[ 0.8, 5.5 ], [ 3.6, 0.5 ], [ 8.4, 4.3 ]], color: INK } ] };
	const out = view( X, Y, CELL ), low = view( X, Y, CELL * RATIO ), jitter = haltonPoints( STEPS );
	const right = X + W * CELL, side = right + 70;

	d.add( head( 'Render small, keep a big history' ) );

	// every frame: one sample in each render pixel, and the output pixel it lands in takes the average of its samples so far

	const sums = new Map();

	const frames = jitter.map( ( [ jx, jy ], f ) => {

		const fills = [], dots = [];

		for ( let j = 0; j < H / RATIO; j ++ ) for ( let i = 0; i < W / RATIO; i ++ ) {

			const x = ( i + jx ) * RATIO, y = ( j + jy ) * RATIO, key = `${ Math.floor( x ) },${ Math.floor( y ) }`;
			const sum = sums.get( key ) ?? { color: [ 0, 0, 0 ], n: 0 };

			sample( scene, x, y ).color.forEach( ( value, k ) => sum.color[ k ] += value );
			sum.n ++;
			sums.set( key, sum );

			fills.push( rect( out.X( Math.floor( x ) ), out.Y( Math.floor( y ) ), CELL, CELL, { fill: css( sum.color.map( ( value ) => value / sum.n ) ) } ) );
			dots.push( out.dot( x, y, { r: 9, fill: C.sun, stroke: C.ground, sw: 2.5 } ) );

		}

		return { fills: group( `fill-${ f }`, fills, { cls: 'fill' } ), dots: group( `dots-${ f }`, dots, { cls: 'dots' } ) };

	} );

	if ( sums.size !== W * H ) throw new Error( 'up-2: the frames do not fill the output grid.' );

	d.add( group( 'fills', frames.map( ( frame ) => frame.fills ) ) );
	d.add( out.grid( W, H, { id: 'fine', stroke: C.bounce, sw: 1.5 } ) );
	d.add( low.grid( W / RATIO, H / RATIO, { id: 'coarse', stroke: C.sun, sw: 4 } ) );
	d.add( group( 'samples', frames.map( ( frame ) => frame.dots ) ) );

	// two render pixels are three output pixels
	d.add( group( 'ratio', [
		bracket( X + 3, X + 3 * CELL - 3, Y + H * CELL + 28, { tick: - 14, stroke: C.ink } ),
		text( side, 626, [[ '2 render pixels', C.sun ], ' = ', [ '3 output pixels', C.bounce ]], { size: 30, weight: 700 } ),
	] ) );

	d.add( group( 'history', [ text( side, 350, 'history', { size: 40, weight: 700, fill: C.bounce } ), text( side, 404, '4K · 3840 × 2160', { size: 34, mono: true, fill: C.bounce } ) ] ) );
	d.add( group( 'render', [ text( side, 494, 'render', { size: 40, weight: 700, fill: C.sun } ), text( side, 548, '1440p · 2560 × 1440', { size: 34, mono: true, fill: C.sun } ) ] ) );

	d.add( group( 'count', [
		text( side, 714, 'frame', { size: 30, fill: C.dim } ),
		text( side + 100, 716, '1', { id: 'n', size: 44, weight: 900, mono: true, fill: C.sun } ),
	] ) );

	d.add( group( 'same', [ chip( side, 672, 'reprojection', { color: C.good } ), chip( side + 262, 672, 'clamping', { color: C.good } ), text( side + 466, 712, 'as before', { size: 30, fill: C.dim } ) ] ) );

	d.add( group( 'name', [
		text( side, 806, 'temporal anti-aliasing upsampling', { size: 40, weight: 700 } ),
	] ) );
	d.add( text( side, 884, 'TAAU', { id: 'taau', size: 76, weight: 900, fill: C.sun } ) );

	// the timeline

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#fine, #history', d.cue( 'Make the history 4K' ) );
	tl.show( '#coarse, #render', d.cue( 'render each frame at 1440p' ) );
	tl.show( '#ratio', d.cue( 'render each frame at 1440p', 1.1 ), { y: - 10 } );

	const start = d.cue( 'the jitter lands' ), step = ( d.cue( 'Reprojection and clamping' ) - 0.5 - start ) / ( STEPS - 1 );

	tl.show( '#count', start ).count( '#n', start, 1, STEPS, { duration: step * ( STEPS - 1 ), ease: 'none' } );
	tl.show( '#samples .dots', start, { duration: 0.15, stagger: step } );
	tl.show( '#fills .fill', start + 0.1, { duration: 0.2, stagger: step } );

	// the samples of earlier frames stay, dimmer
	for ( let f = 0; f < STEPS - 1; f ++ ) tl.to( `#dots-${ f }`, { opacity: 0.3, duration: 0.15 }, start + ( f + 1 ) * step );

	const same = d.cue( 'Reprojection and clamping' );

	tl.hide( '#count', same - 0.3 ).show( '#same', same, { y: 12 } );
	tl.to( '#samples', { opacity: 0.25, duration: 0.3 }, same );
	tl.show( '#name', d.cue( 'temporal anti-aliasing upsampling' ), { x: 24 } );
	tl.show( '#taau', d.cue( 'TAAU' ), { scale: 0.6 } );

}
