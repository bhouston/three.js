// A floor with a decal just above it, seen by a pitched and rolled camera and rasterized into a grid of pixels with a
// toy depth buffer: standard perspective depth rounded to 8 bits, depth test "less", floor drawn first. The decal shows
// only where its rounded depth is smaller than the floor's, which gives stripes that slide as the camera rises a little.
// Two neighbouring pixels are read out on a ruler of depth steps, and the four cures are each computed with the same
// rasterizer (the fourth with an 8-bit toy float, 3 bits of exponent and 5 of mantissa, holding reversed depth): each
// must leave no pixel wrong.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const COLS = 25, ROWS = 16, CELL = 36, LEFT = 90, TOP = 606;
const PITCH = 40 * Math.PI / 180, ROLL = 14 * Math.PI / 180, SCALE = 0.6 / ROWS; // the camera
const FAR = 100, LEVELS = 255, BAND = 0.8; // the decal is a band of the floor, this wide to each side
const BASE = { height: 2, gap: 0.135, near: 0.08, offset: 0, reversed: false };
const FRAMES = 6, RISE = 0.05;
const FLOOR = '#8f959e', DECAL = '#f0b400';

// The depth along the view axis at which the ray of pixel i, j meets the plane `drop` below the camera, and where.
function hit( i, j, drop ) {

	const u = ( i + 0.5 - COLS / 2 ) * SCALE, v = ( ROWS / 2 - j - 0.5 ) * SCALE;
	const x = u * Math.cos( ROLL ) - v * Math.sin( ROLL ), y = u * Math.sin( ROLL ) + v * Math.cos( ROLL );
	const down = Math.sin( PITCH ) - y * Math.cos( PITCH );

	if ( down <= 0 ) throw new Error( 'z-fighting: every pixel should see the floor.' );

	return { z: drop / down, x: x * drop / down };

}

// standard depth in steps of the buffer, before rounding, and reversed depth rounded to the toy float
const steps = ( z, near ) => FAR / ( FAR - near ) * ( 1 - near / z ) * LEVELS;

function reversed( z, near ) {

	const value = ( near / z - near / FAR ) * FAR / ( FAR - near ), e = Math.floor( Math.log2( value ) );
	if ( e < - 8 ) throw new Error( 'z-fighting: the toy float has no exponent that small.' );
	return Math.round( value / 2 ** e * 32 ) / 32 * 2 ** e;

}

// Every pixel of the decal: whether it wins the depth test, and its two depths in steps.
function rasterize( { height, gap, near, offset, reversed: flip } ) {

	const pixels = [];

	for ( let j = 0; j < ROWS; j ++ ) for ( let i = 0; i < COLS; i ++ ) {

		const floor = hit( i, j, height ), decal = hit( i, j, height - gap );

		if ( Math.abs( floor.x ) > BAND ) continue;
		if ( decal.z < near ) throw new Error( 'z-fighting: the near plane should not clip the decal.' );

		const a = steps( floor.z, near ), b = steps( decal.z, near );
		const wins = flip ? reversed( decal.z, near ) > reversed( floor.z, near ) : Math.round( b ) - offset < Math.round( a );

		pixels.push( { i, j, wins, floor: a, decal: b } );

	}

	return pixels;

}

const lost = ( pixels, rows ) => {

	const part = pixels.filter( ( p ) => rows( p.j ) ); return part.filter( ( p ) => ! p.wins ).length / part.length;

};

const mean = ( list ) => list.reduce( ( a, b ) => a + b ) / list.length;

export default function ( d ) {

	const { tl } = d;
	const frames = Array.from( { length: FRAMES }, ( _, k ) => rasterize( { ...BASE, height: BASE.height + k * RISE } ) );

	// the claims: closer than a step, stripes that change with the frame, worse with distance, and four cures
	if ( frames[ 0 ].some( ( p ) => p.floor - p.decal >= 1 || p.floor <= p.decal ) ) throw new Error( 'z-fighting: the decal should be in front of the floor by less than a step.' );

	frames.forEach( ( frame, k ) => {

		const next = frames[ ( k + 1 ) % FRAMES ], changed = frame.filter( ( p ) => {

			const q = next.find( ( o ) => o.i === p.i && o.j === p.j ); return q !== undefined && q.wins !== p.wins;

		} ).length;
		if ( changed < frame.length * 0.15 ) throw new Error( 'z-fighting: the stripes should change from frame to frame.' );

	} );

	const far = mean( frames.map( ( f ) => lost( f, ( j ) => j < ROWS / 3 ) ) ), near = mean( frames.map( ( f ) => lost( f, ( j ) => j >= ROWS * 2 / 3 ) ) );

	if ( far < near + 0.15 ) throw new Error( 'z-fighting: it should get worse with distance.' );

	const cures = [[ 'MOVE THEM APART', { gap: 0.6 } ], [ 'NEAR PLANE OUT', { near: 0.4 } ], [ 'DEPTH OFFSET', { offset: 1 } ], [ 'REVERSED DEPTH', { reversed: true } ]];

	for ( const [ name, change ] of cures ) if ( rasterize( { ...BASE, ...change } ).some( ( p ) => ! p.wins ) ) throw new Error( `z-fighting: "${ name }" should cure it.` );

	// two neighbours of a row that the test answers differently
	const pair = frames[ 0 ].flatMap( ( p ) => {

		const q = frames[ 0 ].find( ( o ) => o.j === p.j && o.i === p.i + 1 ); return q !== undefined && ! p.wins && q.wins && p.j > ROWS / 2 ? [[ p, q ]] : [];

	} )[ 0 ];

	if ( pair === undefined ) throw new Error( 'z-fighting: no two neighbours with different answers.' );

	const cell = ( { i, j }, fill ) => rect( LEFT + i * CELL + 1.5, TOP + j * CELL + 1.5, CELL - 3, CELL - 3, { fill, rx: 4 } );
	const all = Array.from( { length: ROWS * COLS }, ( _, k ) => cell( { i: k % COLS, j: Math.floor( k / COLS ) }, FLOOR ) );
	const plate = ( x, y, label, fill, anchor = 'middle' ) => {

		const w = label.length * 22 + 36, left = anchor === 'end' ? x - w : x - w / 2; return [ rect( left, y - 44, w, 62, { fill: C.ground, stroke: C.edge, sw: 4, rx: 10 } ), text( left + w / 2, y, label, { size: 40, weight: 700, anchor: 'middle', fill } ) ];

	};

	d.add(
		group( 'legend', [ rect( 90, 446, 48, 48, { fill: FLOOR, rx: 6 } ), text( 154, 486, 'FLOOR', { size: 44, weight: 700 } ), rect( 380, 446, 48, 48, { fill: DECAL, rx: 6 } ), text( 444, 486, 'DECAL ON IT', { size: 44, weight: 700 } ) ] ),
		group( 'grid', [
			all,
			frames.map( ( frame, k ) => group( 'f' + k, frame.filter( ( p ) => p.wins ).map( ( p ) => cell( p, DECAL ) ) ) ),
			group( 'clean', frames[ 0 ].map( ( p ) => cell( p, DECAL ) ) ),
		] ),
		group( 'worse', [ plate( 984, TOP + 64, `FAR: ${ Math.round( far * 100 ) }% LOST`, C.warn, 'end' ), plate( 984, TOP + ROWS * CELL - 28, `NEAR: ${ Math.round( near * 100 ) }% LOST`, C.ink, 'end' ) ] ),
		cures.map( ( [ name ], k ) => text( 90, 572, `${ k + 1 }  ${ name }`, { id: 'cure' + k, size: 52, weight: 700, fill: C.good } ) ),
	);

	// the two pixels on a ruler of depth steps: each depth is stored as the nearest step
	const STEP = 300, X = 540;

	const ruler = ( [ floor, decal ], y, verdict, fill ) => {

		const mid = ( floor + decal ) / 2, at = ( value ) => X + ( value - mid ) * STEP;
		const ticks = [ - 1, 0, 1, 2 ].map( ( o ) => Math.floor( mid ) + o ).filter( ( k ) => Math.abs( at( k ) - X ) < 400 );
		const snap = ( value, stroke, dy ) => [ path( `M ${ at( value ) } ${ y + dy } H ${ at( Math.round( value ) ) }`, { stroke, sw: 8 } ), circle( at( Math.round( value ) ), y + dy, 11, { fill: stroke } ) ];

		return [
			line( 130, y, 950, y, { stroke: C.dim, sw: 5 } ),
			ticks.map( ( k ) => line( at( k ), y - 44, at( k ), y + 44, { stroke: C.ink, sw: 6 } ) ),
			snap( floor, FLOOR, 22 ), snap( decal, DECAL, - 22 ),
			circle( at( floor ), y + 22, 17, { fill: FLOOR, stroke: C.ink, sw: 4 } ), circle( at( decal ), y - 22, 17, { fill: DECAL, stroke: C.ink, sw: 4 } ),
			text( X, y + 112, verdict, { size: 44, weight: 700, anchor: 'middle', fill } ),
			{ ticks: ticks.map( at ) },
		];

	};

	const rows = [ ruler( [ pair[ 0 ].floor, pair[ 0 ].decal ], 800, 'SAME STEP: FLOOR STAYS', C.warn ), ruler( [ pair[ 1 ].floor, pair[ 1 ].decal ], 1020, 'TWO STEPS: DECAL WINS', C.good ) ];
	const [ t0, t1 ] = rows[ 0 ].pop().ticks;

	rows[ 1 ].pop();

	d.add( group( 'ruler', [
		rect( 90, 606, 900, 576, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		text( 130, 668, 'NEARER', { size: 36, weight: 700, fill: C.dim } ), text( 950, 668, 'FARTHER', { size: 36, weight: 700, fill: C.dim, anchor: 'end' } ),
		path( `M ${ t0 } ${ 746 } v -24 H ${ t1 } v 24`, { stroke: C.sun, sw: 5 } ), text( ( t0 + t1 ) / 2, 708, 'ONE STEP', { size: 40, weight: 700, fill: C.sun, anchor: 'middle' } ),
		rows,
	] ) );

	const start = 1.9, precision = d.cue( 'The depth buffer' ), changes = d.cue( 'and the answer changes' ), distance = d.cue( 'It gets worse' ), cure = [ 'move the surfaces', 'push the near', 'add a small', 'or use a reversed' ].map( ( phrase ) => d.cue( phrase ) );

	tl.set( '#f1, #f2, #f3, #f4, #f5, #clean, #worse, #ruler, #cure0, #cure1, #cure2, #cure3', { opacity: 0 }, 0 );

	// the camera rises a little with every frame
	let shown = 0;
	const cycle = ( from, to, every ) => {

		for ( let t = from; t < to; t += every ) {

			const next = ( shown + 1 ) % FRAMES; tl.set( '#f' + shown, { opacity: 0 }, t ); tl.set( '#f' + next, { opacity: 1 }, t ); shown = next;

		}

	};

	cycle( start, precision - 0.3, 0.3 );

	// two pixels, on the ruler
	tl.to( '#grid', { opacity: 0.12, duration: 0.3 }, precision );
	tl.to( '#ruler', { opacity: 1, duration: 0.3 }, precision + 0.1 );
	tl.to( '#ruler', { opacity: 0, duration: 0.3 }, changes - 0.2 );
	tl.to( '#grid', { opacity: 1, duration: 0.3 }, changes - 0.1 );

	cycle( changes + 0.2, cure[ 0 ] - 0.5, 0.3 );
	tl.to( '#worse', { opacity: 1, duration: 0.3 }, distance );
	tl.to( '#worse', { opacity: 0, duration: 0.3 }, cure[ 0 ] - 0.6 );

	// each cure clears the fight
	cure.forEach( ( at, k ) => {

		if ( k > 0 ) tl.to( '#cure' + ( k - 1 ) + ', #clean', { opacity: 0, duration: 0.15 }, at - 0.15 );
		tl.to( '#cure' + k, { opacity: 1, duration: 0.2 }, at );
		tl.to( '#clean', { opacity: 1, duration: 0.3 }, at + 0.45 );

	} );

	tl.to( '#cure3, #clean', { opacity: 0, duration: 0.3 }, d.end - 0.2 );
	tl.set( '#f' + shown, { opacity: 0 }, d.end - 0.2 );
	tl.set( '#f0', { opacity: 1 }, d.end - 0.2 );

}
