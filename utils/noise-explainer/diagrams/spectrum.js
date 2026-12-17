import { C, circle, group, text } from '../shared/draw.js';
import { methods, patch, spectrum } from './_experiment.js';

export default function ( d ) {

	const heads = [ 'Pixel hash', 'Scrolled IGN', 'Shifted 2×2', 'FAST blue' ];
	const size = 320;

	d.add( text( 96, 370, 'cos(2πu)', { size: 44, weight: 900 } ),
		group( 'key', [
			text( 96, 635, 'FFT power', { size: 42, weight: 900 } ),
			text( 96, 690, '16 frames', { size: 32, fill: C.dim } ),
			text( 96, 735, 'log scale', { size: 32, fill: C.dim } ),
		] ) );
	d.tl.show( '#key', d.cue( 'fast Fourier' ) );

	methods.slice( 1 ).forEach( ( { start, fill }, i ) => {

		const x = 370 + 375 * i;
		const { image, plot, dx, dy } = spectrum( start );
		d.add( text( x + 160, 195, heads[ i ], { size: 35, weight: 900, fill, anchor: 'middle' } ),
			patch( x, 215, size, image ), group( 'fft' + i, patch( x, 563, size, plot ) ) );
		d.tl.show( '#fft' + i, d.cue( 'fast Fourier' ) + i * 0.18 );

		if ( i === 1 ) {

			if ( Math.abs( dx ) !== 57 || Math.abs( dy ) !== 40 ) throw new Error( 'IGN peak moved' );
			d.add( group( 'peaks', [ - 1, 1 ].map( sign => circle( x + ( 64.5 + sign * dx ) * 2.5, 563 + ( 64.5 + sign * dy ) * 2.5, 17, { stroke: fill, sw: 4, fill: 'none' } ) ) ) );
			d.tl.show( '#peaks', d.cue( 'bright dots' ) );

		}

		const cue = d.cue( 'The center' );
		d.add( circle( x + 160, 723, 49, { cls: 'low', stroke: C.bounce, sw: 3, fill: 'none' } ) );
		if ( i === 0 ) {

			d.tl.show( '.low', cue );
			d.tl.hide( '.low', d.cue( 'The edges' ) );
			d.tl.show( '.low', d.cue( 'less power' ) );

		}

	} );

}
