// Three effects, one recipe: a few random samples per pixel, averaged. Then the plan of the video.

import { C, arrow, circle, group, line, panel, rect, text } from '../shared/draw.js';
import { hash, kronecker, rSteps } from '../shared/noise.js';
import { AXES, P, block, cast, dome, gray, icon, image, inLobe, lobe, placed, surface } from './_intro.js';

const SKY = '#3a4450', DARK = '#15181d';

// What the rays of each effect can hit, what a hit and a miss return, and the direction a number chooses.
const EFFECTS = [
	{ title: 'Reflections', cue: 'Screen space reflections', box: [ 300, 120, 380, 190 ], hit: C.bounce, miss: SKY, angle: inLobe, seed: 2, extra: lobe() },
	{ title: 'Ambient occlusion', cue: 'ambient occlusion', box: [ 290, 110, 370, 240 ], hit: DARK, miss: C.ink, angle: ( u ) => Math.PI * ( 0.05 + 0.9 * u ), seed: 3, extra: dome() },
	{ title: 'Global illumination', cue: 'global illumination', box: [ 30, 70, 80, 240 ], hit: C.good, miss: SKY, angle: ( u ) => Math.PI * ( 0.05 + 0.9 * u ), seed: 4, extra: dome() },
];

const RAYS = 4;

const rgb = ( hex ) => [ 1, 3, 5 ].map( ( k ) => parseInt( hex.slice( k, k + 2 ), 16 ) );
const mean = ( colors ) => `rgb(${ [ 0, 1, 2 ].map( ( c ) => Math.round( colors.reduce( ( sum, hex ) => sum + rgb( hex )[ c ], 0 ) / colors.length ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d, Y = 205, W = 552, H = 540;

	EFFECTS.forEach( ( { title, cue, box, hit, miss, angle, seed, extra }, e ) => {

		const x = 96 + e * 588, S = 1.15;
		const rays = Array.from( { length: RAYS }, ( _, k ) => cast( angle( hash( k, seed )[ 0 ] ), box ) );
		const seen = rays.map( ( ray ) => ray.hit ? hit : miss );

		d.add( group( `effect${ e }`, [
			panel( x, Y, W, H ),
			text( x + 40, Y + 62, title, { size: 38, weight: 900 } ),
			placed( null, x + 46, Y + 84, S, [ extra, block( box, hit === DARK ? C.dim : hit ), surface() ] ),
			placed( null, x + 46, Y + 84, S, rays.map( ( { end }, k ) => group( null, [ line( P[ 0 ], P[ 1 ], end[ 0 ], end[ 1 ], { stroke: C.sun, sw: 3.5 } ), circle( end[ 0 ], end[ 1 ], 7, { fill: seen[ k ], stroke: C.sun, sw: 2.5 } ) ], { cls: 'ray' } ) ) ),
			group( null, [
				seen.map( ( fill, k ) => rect( x + 40 + k * 68, Y + 400, 56, 56, { fill, stroke: C.sun, sw: 3, rx: 8 } ) ),
				text( x + 40, Y + 498, 'samples', { size: 28, fill: C.sun } ),
			], { cls: 'samples' } ),
			group( null, [
				arrow( x + 326, Y + 428, x + 396, Y + 428, { stroke: C.dim, sw: 4, head: 16 } ),
				rect( x + 420, Y + 388, 80, 80, { fill: mean( seen ), stroke: C.ink, sw: 3, rx: 8 } ),
				text( x + 460, Y + 498, 'average', { size: 28, anchor: 'middle' } ),
			], { cls: 'mean' } ),
		], { cls: 'effect' } ) );

		tl.show( `#effect${ e }`, e === 0 ? 0.15 : d.cue( cue ), { y: 20 } );

	} );

	d.add( text( 960, 835, [ [ 'Random numbers', C.sun ], ' choose every sample' ], { id: 'numbers', size: 46, weight: 900, anchor: 'middle' } ) );

	tl.show( '.ray', d.cue( 'take a few random samples' ), { stagger: 0.06, duration: 0.3 } );
	tl.show( '.samples', d.cue( 'random samples', 0.5 ) );
	tl.show( '.mean', d.cue( 'and average' ) );
	tl.show( '#numbers', d.cue( 'only as good' ), { y: 16 } );

	// the plan: what good means, the ideal, and its cheap versions
	const plan = d.cue( 'This video' );

	tl.hide( '.effect, #numbers', plan - 0.3 );

	d.add( text( 96, 240, [ 'Choosing ', [ 'random numbers', C.sun ] ], { id: 'head', size: 52, weight: 900 } ) );
	tl.show( '#head', d.cue( 'choosing them well' ), { y: 16 } );

	const CY = 300, CH = 520, card = ( i ) => 96 + i * 588;
	const title = ( i, label ) => text( card( i ) + W / 2, CY + CH - 50, label, { size: 42, weight: 900, anchor: 'middle' } );

	const N = 22, CELL = 14, SIDE = N * CELL, R2 = rSteps( 2 );

	d.add(
		group( 'good', [
			panel( card( 0 ), CY, W, CH, { accent: C.warn } ),
			AXES.map( ( { key }, k ) => icon( key, card( 0 ) + 46 + k * 166, CY + 152, 128 ) ),
			title( 0, 'What good means' ),
		] ),
		// a low-discrepancy point set
		group( 'ideal', [
			panel( card( 1 ), CY, W, CH, { accent: C.sun } ),
			rect( card( 1 ) + ( W - SIDE ) / 2, CY + 50, SIDE, SIDE, { fill: C.ground, stroke: C.faint, sw: 2 } ),
			Array.from( { length: 96 }, ( _, k ) => circle( card( 1 ) + ( W - SIDE ) / 2 + kronecker( k + 1, R2[ 0 ] ) * SIDE, CY + 50 + kronecker( k + 1, R2[ 1 ] ) * SIDE, 6, { fill: C.sun } ) ),
			title( 1, 'The ideal, in theory' ),
		] ),
		// white noise from a hash
		group( 'web', [
			panel( card( 2 ), CY, W, CH, { accent: C.bounce } ),
			image( card( 2 ) + ( W - SIDE ) / 2, CY + 50, CELL, N, N, ( i, j ) => gray( hash( i, j )[ 0 ] ) ),
			title( 2, 'Real time, on the web' ),
		] ),
	);

	tl.show( '#good', d.cue( 'First,' ), { y: 24 } );
	tl.show( '#ideal', d.cue( 'Second,' ), { y: 24 } );
	tl.show( '#web', d.cue( 'Third,' ), { y: 24 } );

}
