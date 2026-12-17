import { C, circle, group, text } from '../shared/draw.js';
import { lattice } from '../shared/noise.js';
import { methods, patch, spectrum } from './_experiment.js';

const [ , HASH, IGN, BLOCK, BLUE ] = methods;

// The columns of each segment: the measure itself on white noise and a lattice (spec-1), white against blue noise (blue-1),
// and every sampler of the video (spectrum).
const COLUMNS = {
	'spec-1': [ [ 'White noise', HASH ], [ 'Lattice', { start: lattice, fill: C.warn } ] ],
	'blue-1': [ [ 'Random offsets', HASH ], [ 'Blue noise', BLUE ] ],
	'spectrum': [ [ 'Pixel hash', HASH ], [ 'Scrolled IGN', IGN ], [ 'Shifted 2×2', BLOCK ], [ 'FAST blue', BLUE ] ],
};

export default function ( d ) {

	const columns = COLUMNS[ d.id ], size = 320, pitch = columns.length === 4 ? 375 : 560, left = columns.length === 4 ? 370 : 560;
	const cue = ( phrase, fallback = 0.3 ) => d.text.includes( phrase ) ? d.cue( phrase ) : fallback;
	const key = cue( 'fast Fourier' );

	d.add( text( 96, 370, 'cos(2πu)', { size: 44, weight: 900 } ),
		group( 'key', [
			text( 96, 635, 'FFT power', { size: 42, weight: 900 } ),
			text( 96, 690, '16 frames', { size: 32, fill: C.dim } ),
			text( 96, 735, 'log scale', { size: 32, fill: C.dim } ),
		] ) );
	d.tl.show( '#key', key );

	columns.forEach( ( [ head, { start, fill } ], i ) => {

		const x = left + pitch * i;
		const { image, plot, dx, dy } = spectrum( start );
		d.add( text( x + 160, 195, head, { size: 35, weight: 900, fill, anchor: 'middle' } ),
			patch( x, 215, size, image ), group( 'fft' + i, patch( x, 563, size, plot ) ) );
		d.tl.show( '#fft' + i, key + i * 0.18 );

		// the peaks of a lattice: a pair of dots, mirrored through the center
		if ( start === IGN.start || start === lattice ) {

			if ( start === IGN.start && ( Math.abs( dx ) !== 57 || Math.abs( dy ) !== 40 ) ) throw new Error( 'IGN peak moved' );
			d.add( group( 'peaks', [ - 1, 1 ].map( sign => circle( x + ( 64.5 + sign * dx ) * 2.5, 563 + ( 64.5 + sign * dy ) * 2.5, 17, { stroke: fill, sw: 4, fill: 'none' } ) ) ) );
			d.tl.show( '#peaks', d.cue( 'bright dots' ) );

		}

		d.add( circle( x + 160, 723, 49, { cls: 'low', stroke: C.bounce, sw: 3, fill: 'none' } ) );

	} );

	// the low frequencies, at the center of every spectrum
	if ( d.id === 'spec-1' ) {

		d.tl.show( '.low', d.cue( 'The center' ) );
		d.tl.hide( '.low', d.cue( 'The edges' ) );

	} else {

		d.tl.show( '.low', d.cue( d.id === 'blue-1' ? 'the dark center' : 'less power' ) );

	}

}
