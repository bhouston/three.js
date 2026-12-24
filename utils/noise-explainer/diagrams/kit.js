// The four checks of the video, each as the small picture it was introduced with.

import { C, circle, group, panel, path, rect, text } from '../shared/draw.js';
import { lattice, oneSource, random } from '../shared/noise.js';
import { patch, spectrum } from './_experiment.js';
import { range } from './_gold.js';

const Y = 215, W = 408, H = 640, ART = 300, card = ( i ) => 96 + i * 440;

const CHECKS = [
	[ 'Plot the pairs', 'Pairs', 'independent dimensions?', C.sun ],
	[ 'Measure the error', 'Error', 'bias and variance', C.bounce ],
	[ 'Follow it over frames', 'Convergence', 'still improving?', C.good ],
	[ 'take a spectrum', 'Spectrum', 'structure', C.violet ],
];

export default function ( d ) {

	const next = random( 5 );

	const art = [
		// the pairs of one source: lines
		( x, y ) => [ rect( x, y, ART, ART, { fill: C.ground, stroke: C.faint, sw: 2 } ), range( 400, ( k ) => { const [ u, v ] = oneSource( k % 20, Math.floor( k / 20 ) ); return circle( x + u * ART, y + ( 1 - v ) * ART, 3, { fill: C.sun } ); } ) ],
		// estimates around the target, and a biased cluster
		( x, y ) => [
			rect( x, y, ART, ART, { fill: C.ground, stroke: C.faint, sw: 2 } ),
			path( `M ${ x + ART * 0.35 } ${ y } V ${ y + ART }`, { stroke: C.sun, sw: 3 } ),
			range( 60, () => circle( x + ART * ( 0.35 + ( next() + next() - 1 ) * 0.16 ), y + ART * ( 0.2 + next() * 0.22 ), 5, { fill: C.bounce, opacity: 0.8 } ) ),
			range( 60, () => circle( x + ART * ( 0.72 + ( next() + next() - 1 ) * 0.05 ), y + ART * ( 0.62 + next() * 0.22 ), 5, { fill: C.warn, opacity: 0.8 } ) ),
		],
		// an error that keeps falling, and one that goes flat
		( x, y ) => [
			rect( x, y, ART, ART, { fill: C.ground, stroke: C.faint, sw: 2 } ),
			path( `M ${ x + 20 } ${ y + 40 } L ${ x + ART - 20 } ${ y + ART - 30 }`, { stroke: C.good, sw: 6 } ),
			path( `M ${ x + 20 } ${ y + 40 } L ${ x + 110 } ${ y + 120 } L ${ x + ART - 20 } ${ y + 124 }`, { stroke: C.warn, sw: 6 } ),
		],
		// the spectrum of a lattice
		( x, y ) => patch( x, y, ART, spectrum( lattice ).plot ),
	];

	CHECKS.forEach( ( [ cue, title, note, fill ], i ) => {

		const x = card( i );

		d.add( group( 'check' + i, [
			panel( x, Y, W, H, { accent: fill } ),
			art[ i ]( x + ( W - ART ) / 2, Y + 50 ),
			text( x + W / 2, Y + 450, title, { size: 46, weight: 900, anchor: 'middle', fill } ),
			text( x + W / 2, Y + 510, note, { size: 30, weight: 700, anchor: 'middle', fill: C.dim } ),
		] ) );

		d.tl.show( '#check' + i, d.cue( cue ), { y: 24 } );

	} );

}
