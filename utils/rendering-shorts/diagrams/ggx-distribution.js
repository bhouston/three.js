// Two highlights as pixels, side by side: the same sphere of metal shaded with the Beckmann distribution and with GGX,
// at the same roughness. A pixel is the distribution at the tilt of the half vector there, over its peak, encoded for
// the display (a power of 1 / 2.2). Then the middle row of each as a strip, and the brightness along it as a curve:
// Beckmann falls to nothing, GGX keeps a tail. The tail is checked, and the curve of GGX morphs with the roughness.

import { C, AREA, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const ALPHA = 0.3, ALPHAS = [ 0.12, 0.55, ALPHA ]; // the width of both distributions, and those the roughness slides through
const SIDE = 13, PIXEL = 33, TOP = 600, REACH = 0.68; // an image, and the sine of the tilt at the middle of its edge
const STRIP = 25, CELL = AREA.w / STRIP, FLOOR = 1140, FULL = 440; // the strips, and the plot under them

const f = ( v ) => v.toFixed( 1 );

// the distributions over their peak, at a tilt whose sine is `sin`
const tan2 = ( sin ) => sin * sin / ( 1 - sin * sin );
const ggx = ( sin, alpha ) => 1 / ( ( 1 - sin * sin ) ** 2 * ( 1 + tan2( sin ) / alpha ** 2 ) ** 2 );
const beckmann = ( sin, alpha ) => Math.exp( - tan2( sin ) / alpha ** 2 ) / ( 1 - sin * sin ) ** 2;

const display = ( value ) => Math.min( 1, value ) ** ( 1 / 2.2 );
const color = ( v ) => `rgb(${ [[ 13, 255 ], [ 15, 240 ], [ 18, 212 ]].map( ( [ a, b ] ) => Math.round( a + ( b - a ) * v ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d;

	// what the narration says of them
	const far = Math.SQRT1_2; // a tilt of 45 degrees
	if ( Math.abs( ggx( 0, ALPHA ) - beckmann( 0, ALPHA ) ) > 1e-12 ) throw new Error( 'ggx-distribution: the two peaks differ.' );
	if ( display( beckmann( far, ALPHA ) ) > 0.02 ) throw new Error( 'ggx-distribution: Beckmann does not fall off quickly.' );
	if ( display( ggx( far, ALPHA ) ) < 0.1 || ggx( far, ALPHA ) < 100 * beckmann( far, ALPHA ) ) throw new Error( 'ggx-distribution: GGX has no long tail.' );

	const image = ( x0, fn ) => Array.from( { length: SIDE * SIDE }, ( _, k ) => {

		const i = k % SIDE, j = Math.floor( k / SIDE ), half = ( SIDE - 1 ) / 2, sin = Math.min( 0.98, Math.hypot( i - half, j - half ) / half * REACH );

		return rect( x0 + i * PIXEL, TOP + j * PIXEL, PIXEL + 0.6, PIXEL + 0.6, { fill: color( display( fn( sin, ALPHA ) ) ) } );

	} );

	const W = SIDE * PIXEL, LEFT = AREA.x, RIGHT = AREA.right - W, middle = TOP + W / 2;
	const plate = ( x, y, label, fill ) => [ rect( x - label.length * 13 - 22, y - 46, label.length * 26 + 44, 64, { fill: C.ground, 'fill-opacity': 0.85, rx: 10 } ), text( x, y, label, { size: 44, weight: 700, anchor: 'middle', fill } ) ];

	// where Beckmann has fallen to a twentieth of its peak on the display: its edge
	let edge = 0;
	while ( display( beckmann( edge, ALPHA ) ) > 0.05 ) edge += 0.001;

	d.add(
		group( 'old', [
			image( LEFT, beckmann ), rect( LEFT, TOP, W, W, { stroke: C.bounce, sw: 5 } ),
			text( LEFT + W / 2, TOP + W + 66, 'Beckmann', { size: 52, weight: 700, anchor: 'middle', fill: C.bounce } ),
			group( 'hard', [ circle( LEFT + W / 2, middle, edge / REACH * W / 2, { fill: 'none', stroke: C.warn, sw: 5, dash: '14 12' } ), plate( LEFT + W / 2, TOP + 62, 'hard edge', C.warn ) ] ),
		] ),
		group( 'new', [
			image( RIGHT, ggx ), rect( RIGHT, TOP, W, W, { stroke: C.sun, sw: 5 } ),
			text( RIGHT + W / 2, TOP + W + 66, 'GGX', { size: 52, weight: 700, anchor: 'middle', fill: C.sun } ),
			group( 'core', [ circle( RIGHT + W / 2, middle, 46, { fill: 'none', stroke: C.ground, sw: 5 } ), plate( RIGHT + W / 2, middle + 116, 'core', C.ink ) ] ),
			group( 'glow', plate( RIGHT + W / 2, TOP + 62, 'glow', C.sun ) ),
		] ),
	);

	// the middle row of a highlight, as wide as the plot, and the brightness along it
	const sinAt = ( x ) => Math.min( 0.98, Math.abs( x - AREA.cx ) / ( AREA.w / 2 ) * REACH ), py = ( v ) => FLOOR - FULL * v;
	const strip = ( y, fn, alpha, stroke, id ) => group( id, [ Array.from( { length: STRIP }, ( _, i ) => rect( AREA.x + i * CELL, y, CELL + 0.6, 56, { fill: color( display( fn( sinAt( AREA.x + ( i + 0.5 ) * CELL ), alpha ) ) ) } ) ), rect( AREA.x, y, AREA.w, 56, { stroke, sw: 5 } ) ] );
	const xs = Array.from( { length: 181 }, ( _, i ) => AREA.x + i * AREA.w / 180 );
	const curve = ( fn, alpha ) => 'M ' + xs.map( ( x ) => f( x ) + ' ' + f( py( display( fn( sinAt( x ), alpha ) ) ) ) ).join( ' L ' );

	// the tail: what GGX has over Beckmann, to the right of where they cross
	const cross = xs.findIndex( ( x ) => x > AREA.cx + 20 && ggx( sinAt( x ), ALPHA ) > beckmann( sinAt( x ), ALPHA ) ), tails = xs.slice( cross );
	const tail = ( flip ) => polygon( [ ...tails.map( ( x ) => [ x, py( display( ggx( sinAt( x ), ALPHA ) ) ) ] ), ...tails.toReversed().map( ( x ) => [ x, py( display( beckmann( sinAt( x ), ALPHA ) ) ) ] ) ].map( ( [ x, y ] ) => [ flip ? 2 * AREA.cx - x : x, y ] ), { fill: C.good, 'fill-opacity': 0.4 } );

	const knob = ( alpha ) => 470 + 480 * Math.sqrt( alpha );

	d.add( group( 'plot', [
		strip( 560, beckmann, ALPHA, C.bounce ),
		ALPHAS.map( ( alpha, i ) => strip( 630, ggx, alpha, C.sun, 'strip' + i ) ),
		line( AREA.x, FLOOR, AREA.right, FLOOR, { stroke: C.dim, sw: 5 } ),
		group( 'tail', [ tail( false ), tail( true ), text( AREA.right, py( 0.42 ), 'tail', { size: 52, weight: 700, anchor: 'end', fill: C.good } ) ] ),
		path( curve( beckmann, ALPHA ), { id: 'beckmann', stroke: C.bounce, sw: 7 } ),
		`<path id="ggx" d="${ curve( ggx, ALPHA ) }" fill="none" stroke="${ C.sun }" stroke-width="8" stroke-linejoin="round" />`,
		text( AREA.cx, py( 0.2 ), 'Beckmann', { id: 'beckmann-name', size: 44, weight: 700, anchor: 'middle', fill: C.bounce } ),
		text( AREA.x, py( 0.86 ), 'GGX', { size: 56, weight: 700, fill: C.sun } ),
		text( AREA.cx, FLOOR + 54, '← tilt of the facets →', { id: 'tilt', size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
		group( 'slider', [ text( AREA.x, 500, 'roughness', { size: 48, weight: 700 } ), line( knob( 0 ), 484, knob( 1 ), 484, { stroke: C.edge, sw: 12 } ), circle( knob( ALPHA ), 484, 24, { id: 'knob', fill: C.sun, stroke: C.ground, sw: 5 } ) ] ),
	] ) );

	const metal = d.cue( 'Look at a highlight' ), older = d.cue( 'Older shading models' ), has = d.cue( 'The GGX distribution has' ), long = d.cue( 'a long tail' ), glow = d.cue( 'That tail is the glow' ), number = d.cue( 'one roughness number' ), why = d.cue( 'That is why' );

	tl.set( '#plot, #hard, #core, #glow, #tail, #tilt, #slider, #strip0, #strip1', { opacity: 0 }, 0 );

	// the highlight of GGX, then that of Beckmann
	tl.to( '#old', { opacity: 0.15, duration: 0.3 }, metal + 0.6 );
	tl.to( '#core', { opacity: 1, duration: 0.3 }, d.cue( 'a bright core' ) );
	tl.to( '#glow', { opacity: 1, duration: 0.3 }, d.cue( 'a soft glow' ) );
	tl.to( '#new', { opacity: 0.15, duration: 0.3 }, older );
	tl.to( '#old', { opacity: 1, duration: 0.3 }, older );
	tl.to( '#hard', { opacity: 1, duration: 0.3 }, d.cue( 'fell off quickly' ) );

	// the brightness across both
	tl.to( '#old, #new', { opacity: 0, duration: 0.3 }, has - 0.3 );
	tl.to( '#plot', { opacity: 1, duration: 0.4 }, has );
	tl.to( '#tail', { opacity: 1, duration: 0.4 }, long );
	tl.to( '#tilt', { opacity: 1, duration: 0.3 }, d.cue( 'a few tiny mirrors' ) );
	tl.pulse( '#tail', glow, { amount: 1.05 } );
	tl.pulse( '#strip2', glow, { amount: 1.03 } );

	// one number
	tl.to( '#tail, #tilt', { opacity: 0, duration: 0.3 }, number - 0.3 );
	tl.to( '#beckmann, #beckmann-name', { opacity: 0.25, duration: 0.3 }, number - 0.3 );
	tl.to( '#slider', { opacity: 1, duration: 0.3 }, number - 0.3 );

	let shown = 2;

	[ 0, 1, 2 ].forEach( ( i, step ) => {

		const at = number + step * ( why - number - 0.3 ) / 3, duration = 0.5, ease = 'power2.inOut';

		tl.to( '#ggx', { attr: { d: curve( ggx, ALPHAS[ i ] ) }, duration, ease }, at );
		tl.to( '#knob', { attr: { cx: knob( ALPHAS[ i ] ) }, duration, ease }, at );
		tl.to( '#strip' + i, { opacity: 1, duration }, at );
		tl.to( '#strip' + shown, { opacity: 0, duration }, at + duration );
		shown = i;

	} );

	// back to the first picture
	tl.to( '#plot', { opacity: 0, duration: 0.3 }, why );
	tl.to( '#old, #new', { opacity: 1, duration: 0.3 }, why + 0.2 );
	tl.to( '#hard, #core, #glow', { opacity: 0, duration: 0.2 }, why );

}
