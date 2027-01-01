// Where the pi of the Lambert term comes from. A dome over a point of a matte surface, with the light that leaves in a
// fan of directions: equal arrows, then each cut to the cosine of its angle from the normal, so that their tips lie on a
// circle. Rings of equal angle light up from the pole to the horizon while the sum over the hemisphere counts up to pi
// (the count follows pi sin² of the angle reached, which is the integral up to that ring). Then two bars: the light that
// arrives, and the light a white wall sends out with the colour divided by pi and without. The integral is done numerically.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const P = [ 540, 960 ], R = 360, FLAT = 0.16; // the point, the radius of the dome, and how flat its base is drawn
const FAN = Array.from( { length: 11 }, ( _, i ) => - 75 + i * 15 ), RINGS = 9;
const BAR = { x: 90, unit: 270, h: 120, y0: 620, y1: 850 };

const rad = ( deg ) => deg * Math.PI / 180;
const f = ( v ) => v.toFixed( 1 );

// The light a surface of albedo 1 sends out for one unit that arrives, with the diffuse term `brdf`: the integral of
// brdf × cos over the hemisphere, by the midpoint rule over the angle from the normal.
function leaving( brdf, upTo = 90, steps = 4000 ) {

	let sum = 0;

	for ( let i = 0; i < steps; i ++ ) {

		const angle = rad( ( i + 0.5 ) * upTo / steps );
		sum += brdf * Math.cos( angle ) * 2 * Math.PI * Math.sin( angle ) * rad( upTo / steps ); // a ring of solid angle 2 pi sin dθ

	}

	return sum;

}

export default function ( d ) {

	const { tl } = d, total = leaving( 1 );

	if ( Math.abs( total - Math.PI ) > 1e-6 ) throw new Error( 'lambert-pi: the cosine does not sum to pi over the hemisphere.' );
	if ( Math.abs( leaving( 1 / Math.PI ) - 1 ) > 1e-6 ) throw new Error( 'lambert-pi: with the pi, a white wall should send out what arrives.' );
	if ( total <= 3 ) throw new Error( 'lambert-pi: without the pi, a white wall should send out more than three times what arrives.' );

	// the count is eased with a sine, which is exact for rings that light at an even pace: the sum up to θ is pi sin² θ
	for ( const deg of [ 30, 45, 60 ] ) if ( Math.abs( leaving( 1, deg ) - Math.PI * ( 1 - Math.cos( rad( 2 * deg ) ) ) / 2 ) > 1e-6 ) throw new Error( 'lambert-pi: the partial sum is not pi sin².' );

	const tip = ( deg, length ) => [ P[ 0 ] + Math.sin( rad( deg ) ) * length, P[ 1 ] - Math.cos( rad( deg ) ) * length ];
	const LONG = R - 30, cut = FAN.map( ( deg ) => tip( deg, LONG * Math.cos( rad( deg ) ) ) ), full = FAN.map( ( deg ) => tip( deg, LONG ) );

	const rings = Array.from( { length: RINGS }, ( _, k ) => {

		const angle = rad( ( k + 1 ) * 90 / RINGS ), rx = R * Math.sin( angle );

		return `<ellipse class="ring" cx="${ P[ 0 ] }" cy="${ f( P[ 1 ] - R * Math.cos( angle ) ) }" rx="${ f( rx ) }" ry="${ f( rx * FLAT ) }" fill="none" stroke="${ C.sun }" stroke-width="4" opacity="0.5" />`;

	} );

	d.add( group( 'dome', [
		`<defs><marker id="head" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M 0 0 L 4 2 L 0 4 Z" fill="${ C.bounce }" /></marker></defs>`,
		`<ellipse cx="${ P[ 0 ] }" cy="${ P[ 1 ] }" rx="${ R + 70 }" ry="${ ( R + 70 ) * FLAT }" fill="${ C.panel }" stroke="${ C.edge }" stroke-width="4" />`,
		rings,
		path( `M ${ P[ 0 ] - R } ${ P[ 1 ] } A ${ R } ${ R } 0 0 1 ${ P[ 0 ] + R } ${ P[ 1 ] }`, { id: 'arc', stroke: C.dim, sw: 5 } ),
		circle( P[ 0 ], P[ 1 ] - LONG / 2, LONG / 2, { id: 'lobe', fill: 'none', stroke: C.bounce, sw: 4, dash: '10 12' } ),
		FAN.map( ( _, i ) => `<line class="out" id="out${ i }" x1="${ P[ 0 ] }" y1="${ P[ 1 ] }" x2="${ f( cut[ i ][ 0 ] ) }" y2="${ f( cut[ i ][ 1 ] ) }" stroke="${ C.bounce }" stroke-width="8" stroke-linecap="round" marker-end="url(#head)" />` ),
		circle( ...P, 14, { fill: C.ink, stroke: C.ground, sw: 5 } ),
		group( 'sum', [
			text( 548, 1128, '3.14', { id: 'num', size: 76, weight: 900, anchor: 'end', fill: C.sun } ),
			text( 572, 1128, '= π', { id: 'pi', size: 76, weight: 900 } ),
			text( 540, 1188, '× one direction', { size: 44, weight: 700, anchor: 'middle', fill: C.dim } ),
		] ),
		text( 985, 640, '× cosine', { id: 'cosine', size: 46, weight: 700, anchor: 'end', fill: C.bounce } ),
	] ) );

	// the light that arrives and the light that leaves a white wall
	const W = BAR.unit * total, ticks = [ 1, 2, 3 ].map( ( k ) => line( BAR.x + k * BAR.unit, BAR.y1 - 14, BAR.x + k * BAR.unit, BAR.y1 + BAR.h + 14, { stroke: C.ground, sw: 5 } ) );

	if ( BAR.x + W > 990 ) throw new Error( 'lambert-pi: the bar leaves the frame.' );

	d.add( group( 'bars', [
		text( BAR.x, BAR.y0 - 22, 'light in', { size: 44, weight: 700, fill: C.sun } ),
		rect( BAR.x, BAR.y0, BAR.unit, BAR.h, { fill: C.sun, rx: 8 } ),
		text( BAR.x, BAR.y1 - 22, 'light out', { id: 'out-name', size: 44, weight: 700 } ),
		rect( BAR.x, BAR.y1, BAR.unit, BAR.h, { id: 'kept', fill: C.good, rx: 8 } ),
		rect( BAR.x, BAR.y1, W, BAR.h, { id: 'over', fill: C.warn, rx: 8 } ),
		group( 'ticks', ticks ),
		line( BAR.x + BAR.unit, BAR.y0 - 20, BAR.x + BAR.unit, BAR.y1 + BAR.h + 40, { id: 'limit', stroke: C.ink, sw: 5, dash: '12 10' } ),
		text( 985, BAR.y1 - 22, [[ '1.00', C.warn ], [ '×', C.warn ]], { id: 'times', size: 64, weight: 900, anchor: 'end' } ).replace( '<tspan fill', '<tspan id="factor" fill' ),
		group( 'term', [
			rect( 90, 1040, 900, 140, { fill: C.panel, stroke: C.edge, sw: 4, rx: 16 } ),
			text( 540, 1136, 'colour ÷ π', { size: 76, weight: 700, mono: true, anchor: 'middle' } ),
			line( 636, 1110, 774, 1110, { id: 'strike', stroke: C.warn, sw: 10 } ),
		] ),
	] ) );

	const matte = d.cue( 'A matte surface' ), weight = d.cue( 'weighting each direction' ), add = weight + 1, send = d.cue( 'So to send out' ), leave = d.cue( 'Leave the pi out' );

	tl.set( '#bars, #kept, #over, #ticks, #times, #term, #strike, #out-name, #cosine', { opacity: 0 }, 0 );
	tl.set( '#over', { scaleX: 1 / total, svgOrigin: `${ BAR.x } ${ BAR.y1 }` }, 0 );

	// equal in every direction
	tl.to( '#sum, .ring, #lobe, #pi', { opacity: 0, duration: 0.3 }, matte - 0.3 );
	FAN.forEach( ( _, i ) => tl.to( `#out${ i }`, { attr: { x2: + f( full[ i ][ 0 ] ), y2: + f( full[ i ][ 1 ] ) }, duration: 0.6, ease: 'power2.inOut' }, d.cue( 'equally' ) - 0.4 ) );

	// each cut to its cosine
	FAN.forEach( ( _, i ) => tl.to( `#out${ i }`, { attr: { x2: + f( cut[ i ][ 0 ] ), y2: + f( cut[ i ][ 1 ] ) }, duration: 0.7, ease: 'power2.inOut' }, weight + 0.2 ) );
	tl.to( '#cosine', { opacity: 1, duration: 0.3 }, weight + 0.4 );
	tl.to( '#lobe', { opacity: 1, duration: 0.3 }, weight + 0.9 );

	// the sum over the hemisphere, ring by ring
	const span = d.cue( 'pi times' ) - add;

	tl.pulse( '#arc', d.cue( 'across the hemisphere' ), { amount: 1.06 } );

	tl.to( '#sum', { opacity: 1, duration: 0.3 }, add - 0.2 );
	tl.fromTo( '#num', { textContent: 0 }, { textContent: + total.toFixed( 2 ), duration: span, ease: 'sine.inOut', snap: { textContent: 0.01 }, immediateRender: false }, add );
	tl.fromTo( '.ring', { opacity: 0 }, { opacity: 0.5, duration: 0.2, stagger: span / RINGS, immediateRender: false }, add );

	tl.to( '#pi', { opacity: 1, duration: 0.3 }, add + span );

	// the two bars
	tl.to( '#dome', { opacity: 0, duration: 0.3 }, send - 0.2 );
	tl.to( '#bars', { opacity: 1, duration: 0.3 }, send );
	tl.to( '#out-name', { opacity: 1, duration: 0.3 }, d.cue( 'the diffuse term' ) - 0.6 );
	tl.to( '#term', { opacity: 1, duration: 0.3 }, d.cue( 'the diffuse term' ) );
	tl.to( '#kept', { opacity: 1, duration: 0.3 }, d.cue( 'divided by pi' ) );

	// without the pi
	tl.to( '#strike', { opacity: 1, duration: 0.2 }, leave + 0.3 );
	tl.to( '#over, #ticks, #times', { opacity: 1, duration: 0.2 }, d.cue( 'a white wall' ) );
	tl.to( '#over', { scaleX: 1, duration: 1.2, ease: 'power1.inOut' }, d.cue( 'a white wall' ) + 0.1 );
	tl.fromTo( '#factor', { textContent: 1 }, { textContent: + total.toFixed( 2 ), duration: 1.2, ease: 'power1.inOut', snap: { textContent: 0.01 }, immediateRender: false }, d.cue( 'a white wall' ) + 0.1 );

	// back to the first picture
	tl.to( '#bars', { opacity: 0, duration: 0.3 }, d.end - 0.1 );
	tl.to( '#cosine', { opacity: 0, duration: 0.1 }, d.end );
	tl.to( '#dome', { opacity: 1, duration: 0.3 }, d.end + 0.2 );

}
