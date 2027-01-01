// A block of terrain in an oblique projection: a plateau, a slope, a floor and two walls. One checker texture is
// projected onto all of it along X, along Y and along Z, with the world position as the coordinates, each projection
// tinted with the colour of its axis so that they can be told apart. The blend weights are the absolute normal,
// divided by its sum. Every cell is the texture read at its centre; the weights of each face are computed and checked.
// A render (scenes/triplanar-mapping*.js) is shown in its place at the start and at the end: a lump with one projection, and with three.

import { C, AREA, arrow, group, polygon, rect, text, textWidth } from '../shared/draw.js';

const U = 220, ORIGIN = [ 308, 820 ], DEPTH = [ - 0.45, 0.35 ]; // a unit, where the world's origin is drawn, and where a unit of z goes
const CHECK = 0.25; // the side of a square of the texture, and of a cell
const ROOT = Math.SQRT1_2;

const project = ( [ x, y, z ] ) => [ ORIGIN[ 0 ] + U * ( x + z * DEPTH[ 0 ] ), ORIGIN[ 1 ] + U * ( - y + z * DEPTH[ 1 ] ) ];
const add = ( a, b, k = 1 ) => [ a[ 0 ] + b[ 0 ] * k, a[ 1 ] + b[ 1 ] * k, a[ 2 ] + b[ 2 ] * k ];
const hex = ( colour ) => [ 1, 3, 5 ].map( ( i ) => parseInt( colour.slice( i, i + 2 ), 16 ) );

// the texture: a checker
const texture = ( u, v ) => ( Math.floor( u / CHECK ) + Math.floor( v / CHECK ) ) % 2 === 0 ? 0.22 : 1;

// the three projections of a point: the texture read with two of the three world coordinates
const projections = ( [ x, y, z ] ) => [ texture( z, y ), texture( x, z ), texture( x, y ) ];

// the blend weights of a normal
function weights( normal ) {

	const a = normal.map( Math.abs ), sum = a[ 0 ] + a[ 1 ] + a[ 2 ];
	return a.map( ( v ) => v / sum );

}

// A face that is a parallelogram: a corner, two edges, and its cells.
function face( name, normal, light, corner, e1, e2 ) {

	const n1 = Math.round( Math.max( ...e1.map( Math.abs ) ) / CHECK ), n2 = Math.round( Math.max( ...e2.map( Math.abs ) ) / CHECK ), cells = [];

	for ( let i = 0; i < n1; i ++ ) for ( let j = 0; j < n2; j ++ ) {

		const at = ( a, b ) => add( add( corner, e1, a / n1 ), e2, b / n2 );
		cells.push( { quad: [ at( i, j ), at( i + 1, j ), at( i + 1, j + 1 ), at( i, j + 1 ) ], centre: at( i + 0.5, j + 0.5 ) } );

	}

	return { name, normal, light, cells, outline: [ corner, add( corner, e1 ), add( add( corner, e1 ), e2 ), add( corner, e2 ) ] };

}

// The front wall: the profile of the terrain. The slope cuts its cells along their diagonals.
function front() {

	const top = ( x ) => x <= 1 ? 1 : x >= 2 ? 0 : 2 - x, cells = [];

	for ( let i = 0; i < 12; i ++ ) for ( let j = - 4; j < 4; j ++ ) {

		const x = i * CHECK, y = j * CHECK, centre = [ x + CHECK / 2, y + CHECK / 2, 2 ];

		if ( y + CHECK <= top( x + CHECK ) + 1e-9 ) cells.push( { quad: [[ x, y, 2 ], [ x + CHECK, y, 2 ], [ x + CHECK, y + CHECK, 2 ], [ x, y + CHECK, 2 ]], centre } );
		else if ( y < top( x ) - 1e-9 ) cells.push( { quad: [[ x, y, 2 ], [ x + CHECK, y, 2 ], [ x, y + CHECK, 2 ]], centre: [ x + CHECK / 3, y + CHECK / 3, 2 ] } );

	}

	return { name: 'front', normal: [ 0, 0, 1 ], light: 0.8, cells, outline: [[ 0, - 1, 2 ], [ 3, - 1, 2 ], [ 3, 0, 2 ], [ 2, 0, 2 ], [ 1, 1, 2 ], [ 0, 1, 2 ]] };

}

export default function ( d ) {

	const { tl } = d, axes = [ C.warn, C.good, C.bounce ], tints = axes.map( hex ), names = [ 'X', 'Y', 'Z' ];

	const faces = [
		face( 'plateau', [ 0, 1, 0 ], 1, [ 0, 1, 0 ], [ 1, 0, 0 ], [ 0, 0, 2 ] ),
		face( 'slope', [ ROOT, ROOT, 0 ], 0.9, [ 1, 1, 0 ], [ 1, - 1, 0 ], [ 0, 0, 2 ] ),
		face( 'floor', [ 0, 1, 0 ], 1, [ 2, 0, 0 ], [ 1, 0, 0 ], [ 0, 0, 2 ] ),
		face( 'side', [ 1, 0, 0 ], 0.65, [ 3, - 1, 0 ], [ 0, 1, 0 ], [ 0, 0, 2 ] ),
		front(),
	];

	const by = Object.fromEntries( faces.map( ( each ) => [ each.name, each ] ) );

	// what the narration says of the weights
	const close = ( a, b ) => a.every( ( v, i ) => Math.abs( v - b[ i ] ) < 1e-9 );

	if ( ! close( weights( by.floor.normal ), [ 0, 1, 0 ] ) || ! close( weights( by.side.normal ), [ 1, 0, 0 ] ) || ! close( weights( by.front.normal ), [ 0, 0, 1 ] ) ) throw new Error( 'triplanar-mapping: a floor or a wall does not take one projection.' );
	if ( ! close( weights( by.slope.normal ), [ 0.5, 0.5, 0 ] ) ) throw new Error( 'triplanar-mapping: the slope does not mix two projections.' );

	// the projection along Y is smeared down the front wall: it does not change with height
	if ( by.front.cells.some( ( cell ) => projections( cell.centre )[ 1 ] !== projections( [ cell.centre[ 0 ], 0.1, 2 ] )[ 1 ] ) ) throw new Error( 'triplanar-mapping: the top projection is not smeared on a wall.' );

	// the shape, textured with the weights `w( face )`
	const shape = ( id, w ) => group( id, faces.map( ( each ) => each.cells.map( ( cell ) => {

		const read = projections( cell.centre ), blend = w( each ), rgb = [ 0, 1, 2 ].map( ( c ) => Math.round( each.light * ( blend[ 0 ] * read[ 0 ] * tints[ 0 ][ c ] + blend[ 1 ] * read[ 1 ] * tints[ 1 ][ c ] + blend[ 2 ] * read[ 2 ] * tints[ 2 ][ c ] ) ) ), fill = `rgb(${ rgb.join( ',' ) })`;

		return polygon( cell.quad.map( project ), { fill, stroke: fill, sw: 1 } );

	} ) ) );

	const edges = ( list, stroke, sw ) => list.map( ( name ) => polygon( by[ name ].outline.map( project ), { fill: 'none', stroke, sw, 'stroke-linejoin': 'round' } ) );
	const plate = ( at, label, fill ) => {

		const [ x, y ] = project( at ), w = textWidth( label, 42 ) + 60;
		return [ rect( x - w / 2, y - 30, w, 66, { fill: C.ground, stroke: fill, sw: 4, rx: 12 } ), text( x, y + 16, label, { size: 42, weight: 700, anchor: 'middle', fill } ) ];

	};

	// the normal of a face, from its middle
	const normal = ( name, from, length ) => {

		const a = project( from ), b = project( add( from, by[ name ].normal, length ) );
		return group( 'n-' + name, [ arrow( ...a, ...b, { stroke: C.ground, sw: 16, head: 30 } ), arrow( ...a, ...b, { stroke: C.sun, sw: 8, head: 24 } ) ], { cls: 'normal' } );

	};

	// the axes, and the weights of the face that is shown
	const TRIAD = [ 200, 540 ], axis = ( i ) => {

		const unit = [ 0, 1, 2 ].map( ( k ) => k === i ? 1 : 0 ), [ x, y ] = project( unit ), dx = x - project( [ 0, 0, 0 ] )[ 0 ], dy = y - project( [ 0, 0, 0 ] )[ 1 ], k = 100 / Math.hypot( dx, dy );
		return group( 'axis' + i, [
			arrow( ...TRIAD, TRIAD[ 0 ] + dx * k, TRIAD[ 1 ] + dy * k, { stroke: axes[ i ], sw: 9, head: 24 } ),
			text( TRIAD[ 0 ] + dx * k * 1.32, TRIAD[ 1 ] + dy * k * 1.32 + 16, names[ i ], { size: 46, weight: 700, anchor: 'middle', fill: axes[ i ] } ),
		], { cls: 'axis' } );

	};

	const BAR = { x: 600, y: 440, w: 330, h: 34, gap: 50 };
	const bars = group( 'bars', names.map( ( name, i ) => [
		text( BAR.x - 26, BAR.y + i * BAR.gap + 32, name, { size: 42, weight: 700, anchor: 'middle', fill: axes[ i ] } ),
		rect( BAR.x, BAR.y + i * BAR.gap, BAR.w, BAR.h, { fill: C.panel, stroke: C.faint, sw: 4 } ),
		rect( BAR.x, BAR.y + i * BAR.gap, 0, BAR.h, { id: 'bar' + i, fill: axes[ i ] } ),
	] ) );

	d.add(
		shape( 'blend', ( each ) => weights( each.normal ) ),
		shape( 'pz', () => [ 0, 0, 1 ] ), shape( 'py', () => [ 0, 1, 0 ] ), shape( 'px', () => [ 1, 0, 0 ] ),
		edges( [ 'plateau', 'slope', 'floor', 'side', 'front' ], C.ink, 5 ),

		group( 'sharp', [ edges( [ 'plateau', 'floor' ], C.ink, 10 ), plate( [ 0.5, 1, 1 ], 'correct', C.ink ) ] ),
		group( 'smeared', [ edges( [ 'front', 'side' ], C.sun, 10 ), plate( [ 1.4, - 0.45, 2 ], 'smeared', C.sun ) ] ),

		group( 'pick-floor', edges( [ 'plateau', 'floor' ], C.sun, 10 ), { cls: 'pick' } ),
		group( 'pick-side', edges( [ 'side' ], C.sun, 10 ), { cls: 'pick' } ),
		group( 'pick-front', edges( [ 'front' ], C.sun, 10 ), { cls: 'pick' } ),
		group( 'pick-slope', edges( [ 'slope' ], C.sun, 10 ), { cls: 'pick' } ),
		normal( 'plateau', [ 0.5, 1, 1 ], 0.6 ), normal( 'floor', [ 2.5, 0, 1 ], 0.6 ), normal( 'slope', [ 1.5, 0.5, 1 ], 0.6 ), normal( 'side', [ 3, - 0.5, 1 ], 0.38 ), normal( 'front', [ 1.2, - 0.4, 2 ], 0.6 ),

		[ 0, 1, 2 ].map( axis ), bars,
	);

	const projectAt = d.cue( 'Project the texture' ), x = d.cue( 'straight along' ), y = d.cue( 'X, Y and Z' ) + 0.2, z = d.cue( 'Z axes' ) + 0.4, each = d.cue( 'Each projection looks' ), smeared = d.cue( 'smeared on' );
	const so = d.cue( 'So blend' ), floors = d.cue( 'floors take' ), walls = d.cue( 'walls take' ), slopes = d.cue( 'slopes mix' ), none = d.cue( 'No seams' );

	// shows the weights of a face
	const weigh = ( w, at ) => w.forEach( ( v, i ) => tl.to( '#bar' + i, { attr: { width: + ( v * BAR.w ).toFixed( 1 ) }, duration: 0.3 }, at ) );

	tl.set( '#px, #py, #pz, #sharp, #smeared, .pick, .normal, .axis, #bars', { opacity: 0 }, 0 );
	tl.pulse( '#blend', d.cue( 'Triplanar mapping' ), { amount: 1.02 } );

	// the three projections, one at a time
	tl.to( '.axis', { opacity: 0.25, duration: 0.3 }, projectAt + 1 );
	[[ 'x', x ], [ 'y', y ], [ 'z', z ]].forEach( ( [ name, at ], i ) => {

		tl.to( '#p' + name, { opacity: 1, duration: 0.3 }, at );
		tl.to( '#axis' + i, { opacity: 1, duration: 0.3 }, at );
		if ( i > 0 ) tl.to( `#p${ 'xyz'[ i - 1 ] }`, { opacity: 0, duration: 0.3 }, at + 0.3 );
		if ( i > 0 ) tl.to( '#axis' + ( i - 1 ), { opacity: 0.25, duration: 0.3 }, at );

	} );

	// the one along Y: right on the floors, smeared on the walls
	tl.to( '#py, #axis1', { opacity: 1, duration: 0.3 }, each );
	tl.to( '#pz', { opacity: 0, duration: 0.3 }, each + 0.3 );
	tl.to( '#axis2', { opacity: 0.25, duration: 0.3 }, each );
	tl.to( '#sharp', { opacity: 1, duration: 0.3 }, d.cue( 'looks right' ) );
	tl.to( '#smeared', { opacity: 1, duration: 0.3 }, smeared );

	// blended by the normal
	tl.to( '#sharp, #smeared, #py', { opacity: 0, duration: 0.4 }, so );
	tl.to( '.axis', { opacity: 0, duration: 0.3 }, so );
	tl.to( '.normal', { opacity: 1, duration: 0.3, stagger: 0.1 }, d.cue( 'by the surface normal' ) );
	tl.to( '#bars', { opacity: 1, duration: 0.3 }, floors - 0.3 );

	[[ 'floor', floors, by.floor ], [ 'side', walls, by.side ], [ 'front', walls + 0.65, by.front ], [ 'slope', slopes, by.slope ]].forEach( ( [ name, at, shown ], i, all ) => {

		tl.to( '#pick-' + name, { opacity: 1, duration: 0.2 }, at );
		tl.to( '#pick-' + name, { opacity: 0, duration: 0.2 }, all[ i + 1 ]?.[ 1 ] ?? none );
		weigh( weights( shown.normal ), at );

	} );

	// the renders, on a plate over the diagram: the scene goes to one projection from 0.6 s, and back at "Triplanar mapping"
	const STAGE = [ 90, 430, 900, 680 ], triplanar = d.cue( 'Triplanar mapping' ), shown = d.cue( 'with no texture' );
	let tail = d.duration - d.end;
	while ( d.end + tail < d.duration ) tail += 1e-12; // the last clip does not fade out

	d.add(
		rect( AREA.x - 10, AREA.y - 4, AREA.w + 20, AREA.h + 12, { id: 'stage', fill: C.ground } ),
		text( AREA.cx, 1172, 'one projection: smeared', { id: 'render-one', size: 46, weight: 700, anchor: 'middle', fill: C.warn } ),
		text( AREA.cx, 1172, 'triplanar', { id: 'render-three', size: 46, weight: 700, anchor: 'middle', fill: C.good } ),
	);

	d.video( 'triplanar-mapping', { at: 0, duration: shown, rect: STAGE } );
	d.video( 'triplanar-mapping-loop', { at: d.end, duration: tail, rect: STAGE } );

	tl.set( '#render-one', { opacity: 0 }, 0 );
	tl.to( '#render-three', { opacity: 0, duration: 0.25 }, 0.6 );
	tl.to( '#render-one', { opacity: 1, duration: 0.25 }, 0.9 );
	tl.to( '#render-one', { opacity: 0, duration: 0.25 }, triplanar );
	tl.to( '#render-three', { opacity: 1, duration: 0.25 }, triplanar + 0.4 );
	tl.to( '#stage, #render-three', { opacity: 0, duration: 0.25 }, shown - 0.25 );
	tl.to( '#stage, #render-three', { opacity: 1, duration: 0.25 }, d.end );

	// back to the first picture
	tl.to( '.normal, #bars', { opacity: 0, duration: 0.3 }, none );

}
