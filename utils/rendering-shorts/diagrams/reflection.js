// The reflection of a direction about a normal, as two subtractions: the part of d along n is taken away once,
// which leaves d on the surface, and once more, which mirrors it. Every arrow is computed from d and n.

import { C, arrow, circle, group, line, rect, text } from '../shared/draw.js';

const P = [ 540, 880 ], L = 400, N = [ 0, - 1 ]; // the point that is hit, a length in pixels per unit, the normal (y is down)
const ANGLE = 40 * Math.PI / 180, D = [ Math.sin( ANGLE ), Math.cos( ANGLE ) ]; // the incoming direction

const dot = D[ 0 ] * N[ 0 ] + D[ 1 ] * N[ 1 ];
const minus = ( k ) => [ P[ 0 ] + L * ( D[ 0 ] - k * dot * N[ 0 ] ), P[ 1 ] + L * ( D[ 1 ] - k * dot * N[ 1 ] ) ]; // the tip of d - k ( d . n ) n, drawn from P

export default function ( d ) {

	const { tl } = d, from = [ P[ 0 ] - L * D[ 0 ], P[ 1 ] - L * D[ 1 ] ], [ t0, t1, t2 ] = [ 0, 1, 2 ].map( minus );
	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 44, weight: 700, mono: true, ...opts } );

	d.add(
		'<defs><marker id="tip" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="' + C.sun + '" /></marker></defs>',
		rect( 90, P[ 1 ], 900, 330, { fill: C.panel, opacity: 0.75 } ),
		line( 90, P[ 1 ], 990, P[ 1 ], { stroke: C.ink, sw: 8 } ),
		group( 'in', [ arrow( ...from, ...P, { stroke: C.ink, sw: 8, head: 30 } ), label( from[ 0 ] + 80, from[ 1 ] + 170, 'd', { anchor: 'end' } ) ] ),
	);

	// the picture of the first and the last frame: the ray comes in and bounces
	d.add( group( 'hero', [
		line( P[ 0 ], P[ 1 ], P[ 0 ], P[ 1 ] - 250, { stroke: C.dim, sw: 4, dash: '14 12' } ),
		arrow( ...P, ...t2, { stroke: C.sun, sw: 8, head: 30 } ),
		label( t2[ 0 ] - 80, t2[ 1 ] + 170, 'r', { fill: C.sun } ),
	] ) );

	d.add( circle( ...from, 18, { id: 'photon', fill: C.sun, stroke: C.ground, sw: 5 } ) );

	// the build: the normal, d drawn from the point, the part of it along the normal, and that part taken away twice
	d.add(
		group( 'n', [ arrow( ...P, P[ 0 ], P[ 1 ] - 220, { stroke: C.bounce, sw: 8, head: 30 } ), label( P[ 0 ] - 28, P[ 1 ] - 150, 'n', { fill: C.bounce, anchor: 'end' } ) ] ),
		group( 'part', [
			line( t0[ 0 ], t0[ 1 ], P[ 0 ], t0[ 1 ], { stroke: C.dim, sw: 4, dash: '14 12' } ),
			arrow( ...P, P[ 0 ], t0[ 1 ], { stroke: C.warn, sw: 8, head: 30 } ),
			label( P[ 0 ] - 28, P[ 1 ] + 150, '(d·n) n', { fill: C.warn, anchor: 'end' } ),
		] ),
		`<line id="v" x1="${ P[ 0 ] }" y1="${ P[ 1 ] }" x2="${ t0[ 0 ].toFixed( 1 ) }" y2="${ t0[ 1 ].toFixed( 1 ) }" stroke="${ C.sun }" stroke-width="8" stroke-linecap="round" marker-end="url(#tip)" />`,
		group( 'once', [ arrow( t0[ 0 ] + 50, t0[ 1 ], t1[ 0 ] + 50, t1[ 1 ] + 12, { stroke: C.good, sw: 6, head: 24 } ), label( t0[ 0 ] + 76, ( t0[ 1 ] + t1[ 1 ] ) / 2 + 14, '−1×', { fill: C.good, size: 40 } ) ] ),
		group( 'twice', [ arrow( t1[ 0 ] + 50, t1[ 1 ] - 12, t2[ 0 ] + 50, t2[ 1 ], { stroke: C.good, sw: 6, head: 24 } ), label( t1[ 0 ] + 76, ( t1[ 1 ] + t2[ 1 ] ) / 2 + 14, '−2×', { fill: C.good, size: 40 } ) ] ),
		label( t2[ 0 ] - 80, t2[ 1 ] + 170, 'r', { id: 'r', fill: C.sun } ),
		group( 'formula', [
			rect( 90, 396, 900, 124, { fill: C.panel, stroke: C.sun, sw: 4, rx: 16 } ),
			text( 540, 480, [[ 'r', C.sun ], ' = d − 2 ', [ '(d·n) n', C.warn ]], { size: 64, weight: 700, mono: true, anchor: 'middle' } ),
		] ),
	);

	// the ray, as a point that travels in and out, on the first and on the last seconds
	for ( const at of [ 0.15, d.end + 0.15 ] ) {

		tl.fromTo( '#photon', { x: 0, y: 0, opacity: 1 }, { x: P[ 0 ] - from[ 0 ], y: P[ 1 ] - from[ 1 ], duration: 0.55, ease: 'none', immediateRender: at < 1 }, at );
		tl.to( '#photon', { x: t2[ 0 ] - from[ 0 ], y: t2[ 1 ] - from[ 1 ], duration: 0.55, ease: 'none' }, at + 0.55 );
		tl.to( '#photon', { opacity: 0, duration: 0.2 }, at + 1.1 );

	}

	const take = d.cue( 'Take the incoming' ), part = d.cue( 'The dot product' ), once = d.cue( 'Subtract that part once' ), twice = d.cue( 'Subtract it twice' ), vector = d.cue( 'That is the reflection vector' );

	tl.to( '#hero', { opacity: 0, duration: 0.3 }, take - 0.3 );
	tl.pulse( '#in', take + 0.3 );
	tl.show( '#n', d.cue( 'and the surface normal' ), { y: 20 } );
	tl.show( '#v', part );
	tl.show( '#part', d.cue( 'how much of the direction' ), { duration: 0.5 } );

	tl.show( '#once', once );
	tl.to( '#v', { attr: { x2: t1[ 0 ], y2: t1[ 1 ] }, duration: 0.9, ease: 'power2.inOut' }, once + 0.2 );
	tl.show( '#twice', twice );
	tl.to( '#v', { attr: { x2: t2[ 0 ], y2: t2[ 1 ] }, duration: 0.9, ease: 'power2.inOut' }, twice + 0.2 );
	tl.show( '#r', d.cue( 'bounces back out', 0.5 ) );

	tl.show( '#formula', vector, { y: - 20 } );

	// back to the first picture
	tl.hide( '#n, #part, #once, #twice', d.end - 0.3 );

}
