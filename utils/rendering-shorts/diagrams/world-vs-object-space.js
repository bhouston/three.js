// A chair from the side, with its own axes, inside the grid of the world. One point of it, the top of its back, is
// read out twice: in the chair's own coordinates, which never change, and in the world's, which are the model matrix
// (rotate, scale, move) applied to them. Then a hundred chairs, the same outline through a hundred matrices, and a
// light in the world with the normal of the point brought there too. Every position is the matrix times a vertex.

import { C, AREA, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const U = 90, OX = 180, OY = 1060; // a unit of the world in pixels, and where its origin is drawn
const ZOOM = 2.4; // how close the chair alone is looked at

// The chair in its own space: the origin is on the floor under the seat, up is + y.
const CHAIR = [[ - 0.5, 0 ], [ - 0.35, 0 ], [ - 0.35, 0.9 ], [ 0.35, 0.9 ], [ 0.35, 0 ], [ 0.5, 0 ], [ 0.5, 1.05 ], [ - 0.35, 1.05 ], [ - 0.35, 2 ], [ - 0.5, 2 ]];
const POINT = [ - 0.5, 2 ]; // the vertex that is read out
const PLACED = { angle: - 25, scale: 1.5, x: 4.4, y: 1.5 }, HOME = { angle: 0, scale: 1, x: 0, y: 0 };
const LIGHT = [ 8, 6.2 ], AMBER = '#e8a100';

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// The model matrix of a placement, as [ a, b, c, d, tx, ty ]: move · rotate · scale.
function matrix( { angle, scale, x, y } ) {

	const r = angle * Math.PI / 180, cos = Math.cos( r ) * scale, sin = Math.sin( r ) * scale;
	return [ cos, sin, - sin, cos, x, y ];

}

const apply = ( [ a, b, c, e, tx, ty ], [ x, y ], w = 1 ) => [ a * x + c * y + tx * w, b * x + e * y + ty * w ]; // w = 0 for a direction
const screen = ( [ x, y ] ) => [ OX + x * U, OY - y * U ];
const mix = ( from, to, t ) => Object.fromEntries( Object.keys( from ).map( ( key ) => [ key, from[ key ] + ( to[ key ] - from[ key ] ) * t ] ) );
const coords = ( [ x, y ] ) => `${ x.toFixed( 1 ) }, ${ y.toFixed( 1 ) }`.replace( /-/g, '−' );

export default function ( d ) {

	const { tl } = d, placed = apply( matrix( PLACED ), POINT ), home = apply( matrix( HOME ), POINT );

	if ( coords( home ) !== coords( POINT ) || coords( placed ) === coords( POINT ) ) throw new Error( 'world-vs-object-space: the matrix does not change the world coordinates only.' );

	// a hundred placements, a jittered ten by ten
	const random = mulberry32( 11 );
	const crowd = Array.from( { length: 100 }, ( _, i ) => ( { angle: ( random() - 0.5 ) * 70, scale: 0.25 + random() * 0.06, x: 0.1 + ( i % 10 + 0.3 + random() * 0.4 ) * 0.86, y: 0.15 + ( Math.floor( i / 10 ) + 0.1 + random() * 0.3 ) * 0.66 } ) );

	if ( new Set( crowd.map( ( placement ) => matrix( placement ).join() ) ).size !== 100 ) throw new Error( 'world-vs-object-space: the hundred matrices are not a hundred.' );

	// the normal of the point, and the light, in the world
	const up = apply( matrix( PLACED ), [ 0, 1 ], 0 ), length = Math.hypot( ...up ), normal = [ up[ 0 ] / length, up[ 1 ] / length ];
	const toLight = [ LIGHT[ 0 ] - placed[ 0 ], LIGHT[ 1 ] - placed[ 1 ] ];

	if ( normal[ 0 ] * toLight[ 0 ] + normal[ 1 ] * toLight[ 1 ] <= 0 ) throw new Error( 'world-vs-object-space: the light is behind the point.' );

	// the world: its grid and its axes
	const grid = [];

	for ( let x = - 1; x <= 9; x ++ ) grid.push( line( OX + x * U, OY, OX + x * U, OY - 7 * U, { stroke: C.faint, sw: 4 } ) );
	for ( let y = 0; y <= 7; y ++ ) grid.push( line( OX - U, OY - y * U, OX + 9 * U, OY - y * U, { stroke: C.faint, sw: 4 } ) );

	const chair = group( 'chair', [
		polygon( CHAIR.map( screen ), { fill: C.panel, stroke: C.ink, sw: 5, 'stroke-linejoin': 'round' } ),
		arrow( OX, OY, ...screen( [ 1.2, 0 ] ), { stroke: C.sun, sw: 6, head: 18 } ),
		arrow( OX, OY, ...screen( [ 0, 1.6 ] ), { stroke: C.sun, sw: 6, head: 18 } ),
		circle( OX, OY, 9, { fill: C.sun } ),
		group( 'normal', arrow( ...screen( POINT ), ...screen( [ POINT[ 0 ], POINT[ 1 ] + 0.8 ] ), { stroke: C.warn, sw: 6, head: 16 } ) ),
		circle( ...screen( POINT ), 11, { fill: C.warn } ),
	] );

	const light = screen( LIGHT ), point = screen( placed ), tip = screen( [ placed[ 0 ] + normal[ 0 ] * 1.2, placed[ 1 ] + normal[ 1 ] * 1.2 ] );

	d.add( group( 'cam', [
		group( 'world', [
			grid,
			arrow( OX, OY, OX + 9 * U, OY, { stroke: C.ink, sw: 6, head: 20 } ),
			arrow( OX, OY, OX, OY - 7 * U, { stroke: C.ink, sw: 6, head: 20 } ),
			circle( OX, OY, 12, { fill: C.ink } ),
		] ),
		group( 'crowd', crowd.map( ( placement ) => polygon( CHAIR.map( ( vertex ) => screen( apply( matrix( placement ), vertex ) ) ), { fill: C.ink, stroke: C.ink, sw: 4, 'stroke-linejoin': 'round', cls: 'one' } ) ) ),
		group( 'lighting', [
			path( `M ${ point[ 0 ].toFixed( 1 ) } ${ point[ 1 ].toFixed( 1 ) } L ${ light[ 0 ] } ${ light[ 1 ] }`, { stroke: AMBER, sw: 6, dash: '6 16' } ),
			circle( ...light, 30, { fill: AMBER, stroke: C.ink, sw: 4 } ),
		] ),
		chair,
	] ) );

	// what is named while the chair is alone, in the zoomed picture
	const zx = AREA.cx, zy = 760 + U * ZOOM; // its origin on the screen then, with its middle at y = 760

	d.add(
		group( 'own', [
			text( zx + 56, zy - 1.6 * U * ZOOM + 30, 'its up', { size: 46, weight: 700, fill: C.sun } ),
			text( zx, zy + 78, 'its origin', { size: 46, weight: 700, fill: C.sun, anchor: 'middle' } ),
		] ),
		group( 'lit', [
			rect( light[ 0 ] - 75, light[ 1 ] + 44, 150, 64, { fill: C.ground, rx: 10 } ),
			text( light[ 0 ], light[ 1 ] + 90, 'light', { size: 42, weight: 700, anchor: 'middle' } ),
			rect( tip[ 0 ] - 215, tip[ 1 ] - 40, 190, 64, { fill: C.ground, rx: 10 } ),
			text( tip[ 0 ] - 120, tip[ 1 ] + 6, 'normal', { size: 42, weight: 700, anchor: 'middle', fill: C.warn } ),
		] ),
	);

	// the two readouts of the point, and the matrix between them
	const readout = ( id, x, name, value ) => group( id, [
		rect( x, 1086, 340, 110, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		circle( x + 34, 1114, 11, { fill: C.warn } ),
		text( x + 58, 1128, name, { size: 36, weight: 700, fill: C.dim } ),
		text( x + 170, 1180, value, { id: id + '-n', size: 46, weight: 700, mono: true, anchor: 'middle' } ),
	] );

	d.add(
		readout( 'object', AREA.x, 'OBJECT', coords( POINT ) ),
		readout( 'in-world', AREA.right - 340, 'WORLD', coords( placed ) ),
		group( 'by', [
			arrow( AREA.x + 356, 1158, AREA.right - 356, 1158, { stroke: C.sun, sw: 7, head: 22 } ),
			text( AREA.cx, 1132, 'MATRIX', { size: 40, weight: 700, anchor: 'middle', fill: C.sun } ),
		] ),
		group( 'stored', [
			rect( AREA.x, 1086, AREA.w, 110, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
			text( AREA.cx, 1158, '1 mesh, 100 matrices', { size: 52, weight: 700, anchor: 'middle' } ),
		] ),
	);

	// The chair goes from one placement to another, and the readout of the world follows it, a tenth of a second at a time.
	const pose = ( { angle, scale, x, y } ) => ( { rotation: - angle, scale, x: x * U, y: - y * U } );

	function place( from, to, at, duration ) {

		tl.to( '#chair', { ...pose( to ), duration, ease: 'none' }, at );

		for ( let k = 1, n = Math.round( duration / 0.1 ); k <= n; k ++ ) tl.set( '#in-world-n', { textContent: coords( apply( matrix( mix( from, to, k / n ) ), POINT ) ) }, at + duration * k / n );

	}

	const own = d.cue( 'around its own origin' ), shared = d.cue( 'The scene has' ), connects = d.cue( 'What connects' ), rotates = d.cue( 'It rotates' ), scales = d.cue( 'scales and moves' ), moves = d.cue( 'moves every vertex' ), hundred = d.cue( 'Place a hundred' ), lighting = d.cue( 'Lighting needs' );

	tl.set( '#chair', { ...pose( PLACED ), svgOrigin: `${ OX } ${ OY }` }, 0 ); // the origin is set once: set again, it would shift the chair
	tl.set( '#cam', { scale: 1, x: 0, y: 0, svgOrigin: `${ OX } ${ OY }` }, 0 );
	tl.set( '#own, #stored, #crowd .one, #lighting, #lit, #normal', { opacity: 0 }, 0 );

	// the chair alone, in its own space
	tl.to( '#world, #in-world, #by', { opacity: 0, duration: 0.3 }, 0.5 );
	place( PLACED, HOME, 0.6, 0.6 );
	tl.to( '#cam', { scale: ZOOM, x: AREA.cx - OX, y: zy - OY, duration: 0.6, ease: 'power2.inOut' }, 0.6 );
	tl.to( '#own', { opacity: 1, duration: 0.3 }, own );
	tl.pulse( '#object', d.cue( 'That is object space' ), { amount: 1.06 } );

	// the world around it
	tl.to( '#own', { opacity: 0, duration: 0.3 }, shared - 0.3 );
	tl.to( '#cam', { scale: 1, x: 0, y: 0, duration: 0.8, ease: 'power2.inOut' }, shared );
	tl.to( '#world', { opacity: 1, duration: 0.5 }, shared + 0.2 );
	tl.to( '#in-world', { opacity: 1, duration: 0.3 }, d.cue( 'world space' ) );

	// the matrix: rotate, scale, move
	tl.to( '#by', { opacity: 1, duration: 0.3 }, connects + 0.3 );

	const turned = { ...HOME, angle: PLACED.angle }, scaled = { ...turned, scale: PLACED.scale };

	place( HOME, turned, rotates, 0.5 );
	place( turned, scaled, scales, 0.5 );
	place( scaled, PLACED, moves, 0.9 );

	// a hundred chairs
	tl.to( '#chair, #object, #in-world, #by', { opacity: 0, duration: 0.3 }, hundred - 0.3 );
	tl.to( '#crowd .one', { opacity: 1, duration: 0.15, stagger: 0.012 }, hundred );
	tl.to( '#stored', { opacity: 1, duration: 0.3 }, d.cue( 'the mesh is stored' ) );

	// one space for the light, the point and its normal
	tl.to( '#crowd .one, #stored', { opacity: 0, duration: 0.3 }, lighting - 0.3 );
	tl.to( '#chair, #object, #in-world, #by', { opacity: 1, duration: 0.3 }, lighting );
	tl.to( '#lighting, #lit', { opacity: 1, duration: 0.3 }, lighting + 0.3 );
	tl.to( '#normal', { opacity: 1, duration: 0.3 }, d.cue( 'positions and normals' ) );

	// back to the first picture
	tl.to( '#lighting, #lit, #normal', { opacity: 0, duration: 0.4 }, d.end );

}
