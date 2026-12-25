// An area light, a blocker and the ground from the side. Each cell of the ground shoots one shadow ray per frame at a
// random point of the light (a seeded hash of the cell and the frame): it is lit or it is not. The strip under the
// ground shows one frame, then the average of more and more frames, which converges on the fraction of the light each
// cell sees. The blocker is then lowered to the ground, where the penumbra is sharp. The average here is a plain mean
// of the frames. The rays, the frames and their averages are computed.

import { C, AREA, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const LIGHT = { y: 600, x0: 470, x1: 690 }, GROUND = 1080, BAR = { x0: 90, x1: 520 }; // the blocker ends at x1
const HIGH = 800, LOW = 1045; // the two heights of the blocker
const CELL = 30, CELLS = AREA.w / CELL, STRIP = 60, MINE = 11; // the cell whose rays are drawn
const SEED = 311; // picked so that the eight rays that are drawn are spread over the light
const COUNTS = [ 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 64, 128, 256 ], RAYS = 8;
const LIT = [ 233, 226, 211 ], DARK = [ 38, 34, 30 ];

// A number in [ 0, 1 ) for a cell and a frame: one step of mulberry32 from a seed of the two.
function random( cell, frame ) {

	let a = ( Math.imul( cell + 1, 0x9E3779B1 ) ^ Math.imul( frame + 1, 0x85EBCA6B ) ) + Math.imul( SEED + 1, 0x6D2B79F5 ) | 0;

	a = Math.imul( a ^ a >>> 15, a | 1 );
	a ^= a + Math.imul( a ^ a >>> 7, a | 61 );

	return ( ( a ^ a >>> 14 ) >>> 0 ) / 4294967296;

}

const center = ( cell ) => AREA.x + ( cell + 0.5 ) * CELL;

// The shadow ray of a cell in a frame, for the blocker at height y: the point of the light it aims at, where it crosses the height of the blocker, and whether it is stopped there.
function ray( cell, frame, y ) {

	const x = center( cell ), target = LIGHT.x0 + random( cell, frame ) * ( LIGHT.x1 - LIGHT.x0 ), cross = x + ( target - x ) * ( GROUND - y ) / ( GROUND - LIGHT.y );

	return { target, cross, blocked: cross >= BAR.x0 && cross <= BAR.x1 };

}

// The share of the first `count` frames in which a cell is lit, and the fraction of the light it sees.
const average = ( cell, count, y ) => Array.from( { length: count }, ( _, frame ) => ray( cell, frame, y ).blocked ? 0 : 1 ).reduce( ( a, b ) => a + b ) / count;
const reach = ( x, y ) => BAR.x1 + ( BAR.x1 - x ) * ( GROUND - y ) / ( y - LIGHT.y ); // where the line from a point of the light past the edge of the blocker reaches the ground
const seen = ( x, y ) => Math.min( 1, Math.max( 0, ( x - reach( LIGHT.x1, y ) ) / ( reach( LIGHT.x0, y ) - reach( LIGHT.x1, y ) ) ) );

const shade = ( fraction ) => `rgb(${ DARK.map( ( v, k ) => Math.round( v + ( LIT[ k ] - v ) * fraction ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d;

	const cells = Array.from( { length: CELLS }, ( _, cell ) => cell ), last = COUNTS[ COUNTS.length - 1 ];
	const strip = ( id, value, cls ) => group( id, cells.map( ( cell ) => rect( AREA.x + cell * CELL, GROUND, CELL + 0.5, STRIP, { fill: shade( value( cell ) ) } ) ), { cls } );

	// one frame is noise, and many frames are the penumbra
	const first = cells.map( ( cell ) => average( cell, 1, HIGH ) ), flips = first.filter( ( v, i ) => i > 0 && v !== first[ i - 1 ] ).length;

	if ( flips < 4 ) throw new Error( 'ray-traced-soft-shadows: one frame should be noisy.' );

	for ( const y of [ HIGH, LOW ] ) if ( cells.some( ( cell ) => Math.abs( average( cell, last, y ) - seen( center( cell ), y ) ) > 0.1 ) ) throw new Error( 'ray-traced-soft-shadows: the average of the frames should be the fraction of the light that is seen.' );

	const width = ( y ) => reach( LIGHT.x0, y ) - reach( LIGHT.x1, y );

	if ( width( LOW ) > CELL || width( HIGH ) < 8 * CELL ) throw new Error( 'ray-traced-soft-shadows: the penumbra should be sharp at contact and wide far away.' );

	// the blocker at one height, and the lines from the ends of the light past its edge
	const scene = ( id, y ) => group( id, [
		line( LIGHT.x1, LIGHT.y, reach( LIGHT.x1, y ), GROUND, { stroke: C.dim, sw: 4, dash: '14 10' } ),
		line( LIGHT.x0, LIGHT.y, reach( LIGHT.x0, y ), GROUND, { stroke: C.dim, sw: 4, dash: '14 10' } ),
		rect( BAR.x0, y - 12, BAR.x1 - BAR.x0, 24, { fill: C.ink, rx: 4 } ),
	] );

	d.add(
		rect( AREA.x, GROUND, AREA.w, STRIP, { fill: C.panel } ),
		COUNTS.map( ( count, i ) => strip( `mean${ i }`, ( cell ) => average( cell, count, HIGH ), 'mean' ) ),
		[ 1, 2, 3 ].map( ( frame ) => strip( `single${ frame }`, ( cell ) => ray( cell, frame, HIGH ).blocked ? 0 : 1, 'single' ) ),
		strip( 'lowStrip', ( cell ) => average( cell, last, LOW ) ),
		scene( 'high', HIGH ), scene( 'low', LOW ),
		line( AREA.x, GROUND, AREA.right, GROUND, { stroke: C.ink, sw: 6 } ),
		group( 'light', [ rect( LIGHT.x0, LIGHT.y - 14, LIGHT.x1 - LIGHT.x0, 28, { fill: C.sun, rx: 8 } ), text( LIGHT.x1 + 24, LIGHT.y + 14, 'light', { size: 40, weight: 700, fill: C.sun } ) ] ),
	);

	// what three points of the ground see of the light
	const fan = ( id, x, name, fill ) => {

		const from = LIGHT.x1 - seen( x, HIGH ) * ( LIGHT.x1 - LIGHT.x0 ), middle = ( LIGHT.x0 + LIGHT.x1 ) / 2;

		return group( id, [
			from === LIGHT.x1 ? line( x, GROUND, x + ( middle - x ) * ( GROUND - HIGH - 12 ) / ( GROUND - LIGHT.y ), HIGH + 12, { stroke: fill, sw: 6 } ) : [ polygon( [[ x, GROUND ], [ from, LIGHT.y ], [ LIGHT.x1, LIGHT.y ]], { fill, 'fill-opacity': 0.4 } ), line( from, LIGHT.y, LIGHT.x1, LIGHT.y, { stroke: fill, sw: 14 } ) ],
			circle( x, GROUND, 16, { fill, stroke: C.ground, sw: 4 } ),
			text( x, GROUND + STRIP + 52, name, { size: 40, weight: 700, anchor: 'middle', fill } ),
		], { cls: 'see' } );

	};

	const mine = center( MINE ), none = center( 2 ), all = center( 21 );

	if ( seen( all, HIGH ) !== 1 || seen( none, HIGH ) !== 0 || Math.abs( seen( mine, HIGH ) - 0.5 ) > 0.1 ) throw new Error( 'ray-traced-soft-shadows: the three points should see all, none and part of the light.' );

	// the rays of one cell, a frame each
	const rays = Array.from( { length: RAYS }, ( _, frame ) => ray( MINE, frame, HIGH ) );

	if ( rays.every( ( r ) => r.blocked ) || rays.every( ( r ) => ! r.blocked ) ) throw new Error( 'ray-traced-soft-shadows: some rays of the cell should reach the light and some should not.' );

	d.add(
		fan( 'seeAll', all, 'all', C.good ), fan( 'seeNone', none, 'none', C.warn ), fan( 'seePart', mine, 'part', C.sun ),
		rays.map( ( r, i ) => {

			const stroke = r.blocked ? C.warn : C.good, end = r.blocked ? [ r.cross, HIGH + 12 ] : [ r.target, LIGHT.y + 14 ];
			return group( `ray${ i }`, [ line( mine, GROUND, ...end, { stroke, sw: 5 } ), r.blocked ? circle( ...end, 10, { fill: stroke } ) : '', circle( r.target, LIGHT.y, 10, { fill: C.ink, stroke: C.ground, sw: 4 } ) ], { cls: 'ray' } );

		} ),
		circle( mine, GROUND, 16, { id: 'point', fill: C.ink, stroke: C.ground, sw: 5 } ),
	);

	const start = 1.9, honest = d.cue( 'The honest way' ), every = d.cue( 'But pick a different' ), sharp = d.cue( 'sharp at contact' ), wide = d.cue( 'wide far away' ), needs = d.cue( 'It needs noise' );
	const on = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 1, duration: 0.3, ...vars }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );

	tl.set( '#low, #lowStrip, .see, .single', { opacity: 0 }, 0 );

	// all, none or part of the light
	off( '.ray', start );
	tl.pulse( '#light', d.cue( 'real lights have a size' ), { amount: 1.25 } );
	on( '#seeAll', d.cue( 'all of the light' ) );
	on( '#seeNone', d.cue( 'none of it' ) );
	on( '#seePart', d.cue( 'or part of it' ) );
	off( '.see, .mean', honest );

	// one ray, and one frame
	on( '#ray0', d.cue( 'shoot one ray' ) );
	on( '#mean0', d.cue( 'One ray gives' ) );

	// a ray per frame, and the average of the frames
	const span = sharp - 0.5 - every;

	for ( let i = 1; i < RAYS; i ++ ) on( `#ray${ i }`, every + span * 0.5 * i / RAYS, { duration: 0.2 } );
	for ( let i = 1; i < COUNTS.length; i ++ ) on( `#mean${ i }`, every + span * i / ( COUNTS.length - 1 ), { duration: 0.2 } );

	// sharp at contact, wide far away
	off( '#high, .ray, #point', sharp );
	on( '#low, #lowStrip', sharp );
	off( '#low, #lowStrip', wide );
	on( '#high, #point', wide );

	// a different frame each time
	[ 1, 2, 3 ].forEach( ( frame, i ) => tl.set( `#single${ frame }`, { opacity: 1 }, needs + 0.2 + i * 0.6 ) );
	off( '.single', d.end - 0.2 );
	on( '.ray', d.end );

}
