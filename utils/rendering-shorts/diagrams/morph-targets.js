// A face of a few dozen vertices, and three morph targets of it: a smile, a blink and a raised brow, each stored as an
// offset for every vertex from the neutral face. The face that is drawn is the neutral one plus the offsets, each scaled
// by the weight of its slider. The four stored shapes are shown side by side, and the offsets as lines from the neutral face.

import { C, circle, group, line, path, text } from '../shared/draw.js';

const FACE = { x: 540, y: 745, s: 285 }; // the head: its center and its radius, in pixels
const HERO = [ 1, 0, 1 ]; // the weights of the smile, the blink and the brow on the first frame
const NAMES = [ 'smile', 'blink', 'brow' ];

// The mesh, with the head as a circle of radius one and y down. A vertex is its neutral position and one offset for each target.
const VERTS = [], LOOPS = [];

function strip( points, closed, offsets = () => [ null, null, null ] ) {

	LOOPS.push( { from: VERTS.length, count: points.length, closed } );
	points.forEach( ( p, i ) => VERTS.push( { p, offsets: offsets( p, i ).map( ( o ) => o ?? [ 0, 0 ] ) } ) );

}

const around = ( n, cx, cy, rx, ry ) => Array.from( { length: n }, ( _, i ) => [ cx + rx * Math.cos( i / n * 2 * Math.PI ), cy + ry * Math.sin( i / n * 2 * Math.PI ) ] );

strip( around( 16, 0, 0, 1, 1 ), true ); // the head
strip( [[ - 0.03, - 0.05 ], [ - 0.08, 0.16 ], [ 0.05, 0.18 ]], false ); // the nose

for ( const side of [ - 1, 1 ] ) {

	const EYE = [ side * 0.38, - 0.18 ];

	// an eye: in the blink its upper lid comes down onto its lower lid
	strip( around( 8, ...EYE, 0.2, 0.11 ), true, ( p ) => [ null, p[ 1 ] < EYE[ 1 ] - 1e-9 ? [ 0, 2 * ( EYE[ 1 ] - p[ 1 ] ) ] : null, null ] );

	// a brow
	strip( [[ - 0.22, - 0.4 ], [ - 0.08, - 0.455 ], [ 0.08, - 0.455 ], [ 0.22, - 0.4 ]].map( ( [ x, y ] ) => [ EYE[ 0 ] + x, y ] ), false, ( p, i ) => [ null, null, [ 0, i === 0 || i === 3 ? - 0.09 : - 0.15 ]] );

	// a cheek: the smile pushes it up and out
	strip( [[ 0.54, 0.1 ], [ 0.62, 0.21 ], [ 0.56, 0.33 ]].map( ( [ x, y ] ) => [ side * x, y ] ), false, ( p, i ) => [[ side * [ 0.03, 0.06, 0.07 ][ i ], [ - 0.07, - 0.1, - 0.1 ][ i ] ], null, null ] );

}

// the mouth: in the smile its corners go up and out, and it opens
strip( [[ - 0.34, 0.42 ], [ - 0.17, 0.4 ], [ 0, 0.41 ], [ 0.17, 0.4 ], [ 0.34, 0.42 ], [ 0.17, 0.47 ], [ 0, 0.49 ], [ - 0.17, 0.47 ]], true, ( p, i ) => [ [[ - 0.09, - 0.15 ], [ - 0.03, - 0.04 ], [ 0, 0 ], [ 0.03, - 0.04 ], [ 0.09, - 0.15 ], [ 0.04, 0.05 ], [ 0, 0.12 ], [ - 0.04, 0.05 ]][ i ], null, null ] );

// Morph targets: the neutral position plus the offsets, each scaled by its weight.
const shape = ( weights ) => VERTS.map( ( v ) => v.p.map( ( c, i ) => c + weights.reduce( ( sum, w, k ) => sum + w * v.offsets[ k ][ i ], 0 ) ) );

// The lines and the dots of a shape, in pixels.
function draw( weights, { x, y, s } ) {

	const points = shape( weights ).map( ( p ) => `${ ( x + p[ 0 ] * s ).toFixed( 1 ) } ${ ( y + p[ 1 ] * s ).toFixed( 1 ) }` );

	return {
		lines: LOOPS.map( ( l ) => 'M ' + points.slice( l.from, l.from + l.count ).join( ' L ' ) + ( l.closed ? ' Z' : '' ) ).join( ' ' ),
		dots: points.map( ( p ) => `M ${ p } l 0.01 0` ).join( ' ' ), // a stroke of no length with round ends is a dot
	};

}

export default function ( d ) {

	const { tl } = d, colors = [ C.sun, C.bounce, C.good ], neutral = shape( [ 0, 0, 0 ] );

	if ( VERTS.length < 24 || VERTS.length > 96 ) throw new Error( 'morph-targets: the face is not a few dozen vertices.' );

	// half a smile and a full blink: the lids meet, and the corners of the mouth are half way up
	const mixed = shape( [ 0.5, 1, 0 ] ), smiling = shape( [ 1, 0, 0 ] );

	VERTS.forEach( ( v, i ) => {

		if ( v.offsets[ 1 ][ 1 ] !== 0 && ! mixed.some( ( p, j ) => j !== i && Math.hypot( p[ 0 ] - mixed[ i ][ 0 ], p[ 1 ] - mixed[ i ][ 1 ] ) < 1e-9 ) ) throw new Error( 'morph-targets: a full blink does not close the eyes.' );
		if ( Math.abs( mixed[ i ][ 1 ] - neutral[ i ][ 1 ] - v.offsets[ 1 ][ 1 ] - ( smiling[ i ][ 1 ] - neutral[ i ][ 1 ] ) / 2 ) > 1e-12 ) throw new Error( 'morph-targets: the shape is not the sum of the weighted offsets.' );

	} );

	const hero = draw( HERO, FACE ), px = ( p ) => [ FACE.x + p[ 0 ] * FACE.s, FACE.y + p[ 1 ] * FACE.s ];

	// the offsets of the three targets, from the neutral face
	const offsets = NAMES.map( ( _, k ) => group( 'offsets' + k, VERTS.map( ( v, i ) => {

		if ( v.offsets[ k ][ 0 ] === 0 && v.offsets[ k ][ 1 ] === 0 ) return '';

		const from = px( neutral[ i ] ), to = px( [ neutral[ i ][ 0 ] + v.offsets[ k ][ 0 ], neutral[ i ][ 1 ] + v.offsets[ k ][ 1 ] ] );

		return [ line( ...from, ...to, { stroke: colors[ k ], sw: 7 } ), circle( ...to, 9, { fill: colors[ k ] } ) ];

	} ), { cls: 'offsets' } ) );

	d.add( group( 'face', [
		path( hero.lines, { id: 'lines', stroke: C.dim, sw: 6 } ),
		offsets,
		path( hero.dots, { id: 'dots', stroke: C.ink, sw: 20 } ),
	] ) );

	// the sliders
	const SLIDER = ( k ) => ( { x: 110 + k * 315, y: 1172, w: 220 } );

	d.add( group( 'sliders', NAMES.map( ( name, k ) => {

		const { x, y, w } = SLIDER( k );

		return [
			text( x, y - 42, name, { size: 42, weight: 700, fill: colors[ k ] } ),
			line( x, y, x + w, y, { stroke: C.edge, sw: 10 } ),
			`<line id="fill${ k }" x1="${ x }" y1="${ y }" x2="${ x + w * HERO[ k ] }" y2="${ y }" stroke="${ colors[ k ] }" stroke-width="10" stroke-linecap="round" />`,
			circle( x + w * HERO[ k ], y, 20, { id: 'knob' + k, fill: colors[ k ], stroke: C.ground, sw: 5 } ),
		];

	} ) ) );

	// the stored shapes, side by side
	const STORED = [[ 'neutral', [ 0, 0, 0 ], C.ink ], [ 'smile', [ 1, 0, 0 ], colors[ 0 ] ], [ 'blink', [ 0, 1, 0 ], colors[ 1 ] ], [ 'raised brow', [ 0, 0, 1 ], colors[ 2 ] ]];
	const cell = ( i ) => ( { x: 315 + ( i % 2 ) * 450, y: 610 + Math.floor( i / 2 ) * 385, s: 150 } );

	d.add( group( 'stored', STORED.map( ( [ name, , fill ], i ) => {

		const at = cell( i ), flat = draw( [ 0, 0, 0 ], at );

		return group( 'stored' + i, [
			path( flat.lines, { id: 'slines' + i, stroke: C.dim, sw: 5 } ),
			path( flat.dots, { id: 'sdots' + i, stroke: C.ink, sw: 14 } ),
			text( at.x, at.y + at.s + 48, name, { id: 'sname' + i, size: 42, weight: 700, anchor: 'middle', fill } ),
		], { cls: 'stored' } );

	} ) ) );

	// the weights move, and the face with them: it is linear in the weights, so one tween is exact
	let weights = HERO;

	function morph( to, at, duration = 0.5 ) {

		const now = draw( to, FACE ), go = { duration, ease: 'power1.inOut' };

		tl.to( '#lines', { attr: { d: now.lines }, ...go }, at );
		tl.to( '#dots', { attr: { d: now.dots }, ...go }, at );

		to.forEach( ( w, k ) => {

			if ( w === weights[ k ] ) return;

			tl.to( '#knob' + k, { attr: { cx: SLIDER( k ).x + SLIDER( k ).w * w }, ...go }, at );
			tl.to( '#fill' + k, { attr: { x2: SLIDER( k ).x + SLIDER( k ).w * w }, ...go }, at );

		} );

		weights = to;

	}

	const sliding = d.cue( 'Faces move' ), store = d.cue( 'Store the same' ), each = d.cue( 'Each one is saved' ), animate = d.cue( 'To animate' ), add = d.cue( 'add the offsets' );
	const scaled = d.cue( 'each scaled' ), half = d.cue( 'Half a smile' ), few = d.cue( 'A few dozen' ), also = d.cue( 'They are also' );

	tl.set( '.offsets', { opacity: 0 }, 0 );

	// a face, and its smile
	tl.to( '#sliders', { opacity: 0, duration: 0.3 }, 0.4 );
	morph( [ 0, 0, 0 ], 0.5 );
	morph( [ 1, 0, 0 ], d.cue( 'bad for a smile' ) + 0.3 );
	morph( [ 0, 0, 0 ], sliding );
	morph( [ 1, 0, 0 ], d.cue( 'sliding and' ) );
	morph( [ 0, 0, 0 ], d.cue( 'not by rotating' ) );

	// the same mesh, stored several times
	tl.to( '#face', { opacity: 0, duration: 0.3 }, store - 0.3 );
	tl.show( '.stored', store, { stagger: 0.15 } );
	tl.set( '#sname1, #sname2, #sname3', { opacity: 0 }, 0 );

	[ 'a smile, a blink', 'a blink, a raised', 'a raised brow' ].forEach( ( phrase, k ) => {

		const sculpted = draw( STORED[ k + 1 ][ 1 ], cell( k + 1 ) ), at = d.cue( phrase ), go = { duration: 0.4, ease: 'power1.inOut' };

		tl.to( '#slines' + ( k + 1 ), { attr: { d: sculpted.lines }, ...go }, at );
		tl.to( '#sdots' + ( k + 1 ), { attr: { d: sculpted.dots }, ...go }, at );
		tl.to( '#sname' + ( k + 1 ), { opacity: 1, duration: 0.3 }, at );

	} );

	// the offsets
	tl.hide( '.stored', each - 0.3 );
	tl.to( '#face', { opacity: 1, duration: 0.3 }, each );
	tl.to( '.offsets', { opacity: 1, duration: 0.3, stagger: 0.3 }, d.cue( 'offsets from' ) );

	// the sum, by the weights
	tl.to( '#sliders', { opacity: 1, duration: 0.3 }, animate );
	tl.to( '.offsets', { opacity: 0, duration: 0.3 }, add );
	morph( [ 1, 1, 1 ], add, 0.7 );
	morph( [ 0.3, 0.7, 0.5 ], scaled );
	morph( [ 0, 0, 0 ], d.cue( 'zero and one' ), 0.4 );
	morph( [ 0.5, 0, 0 ], half, 0.4 );
	morph( [ 0.5, 1, 0 ], d.cue( 'plus a full' ), 0.4 );

	// many expressions, and the first one again
	morph( [ 0, 0, 1 ], few );
	morph( [ 1, 1, 0.4 ], few + 0.7 );
	morph( [ 0.2, 0, 0 ], few + 1.4 );
	morph( [ 0.8, 1, 1 ], few + 2.1 );
	morph( HERO, also );

}
