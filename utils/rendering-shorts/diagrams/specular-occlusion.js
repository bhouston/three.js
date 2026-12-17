// A crevice from the side, and a shiny point on its floor. Rays cast from the point against the walls give the open
// part of its hemisphere, the visibility cone. The eye looks in through the opening, and the mirror direction points at
// a wall: followed blindly it leaks the sky through the wall. The reflection cone around the mirror direction (wide for
// a rough surface, narrow for a smooth one) is cut by the visibility cone, and the share of it that is inside is what
// is kept of the reflection. The cones are uniform in this slice. The open arc and the two shares are computed.

import { C, arrow, circle, group, line, path, polygon, text } from '../shared/draw.js';

const LEFT = 90, RIGHT = 990, RIM = 680, FLOOR = 1040, X0 = 280, X1 = 800;
const SEGMENTS = [[[ LEFT, RIM ], [ X0, RIM ]], [[ X0, RIM ], [ X0, FLOOR ]], [[ X0, FLOOR ], [ X1, FLOOR ]], [[ X1, FLOOR ], [ X1, RIM ]], [[ X1, RIM ], [ RIGHT, RIM ]]];
const P = [ 620, FLOOR ], RAD = Math.PI / 180;
const VIEW = - 32 * RAD, MIRROR = - VIEW; // angles from straight up, to the right
const ROUGH = 30 * RAD, SMOOTH = 10 * RAD; // the half angles of the two reflection cones
const SKY = 440, R = 300;

// How far along the ray from o in direction d the segment a b is hit, or Infinity.
function hit( o, d, [ a, b ] ) {

	const ex = b[ 0 ] - a[ 0 ], ey = b[ 1 ] - a[ 1 ], det = ex * d[ 1 ] - ey * d[ 0 ];
	if ( Math.abs( det ) < 1e-9 ) return Infinity;

	const t = ( ex * ( a[ 1 ] - o[ 1 ] ) - ey * ( a[ 0 ] - o[ 0 ] ) ) / det, u = ( d[ 0 ] * ( a[ 1 ] - o[ 1 ] ) - d[ 1 ] * ( a[ 0 ] - o[ 0 ] ) ) / det;

	return t > 1e-6 && u >= 0 && u <= 1 ? t : Infinity;

}

const dir = ( a ) => [ Math.sin( a ), - Math.cos( a ) ];
const cast = ( a ) => Math.min( ...SEGMENTS.map( ( segment ) => hit( P, dir( a ), segment ) ) );
const at = ( a, r = R ) => [ P[ 0 ] + Math.sin( a ) * r, P[ 1 ] - Math.cos( a ) * r ];
const sector = ( a0, a1, r = R ) => [ P, ...Array.from( { length: 25 }, ( _, s ) => at( a0 + ( a1 - a0 ) * s / 24, r ) ) ];

export default function ( d ) {

	const { tl } = d;

	// the open arc: the rays that leave the crevice
	const STEPS = 3600, free = [];

	for ( let s = 0; s < STEPS; s ++ ) {

		const a = ( ( s + 0.5 ) / STEPS - 0.5 ) * Math.PI;
		if ( cast( a ) === Infinity ) free.push( a );

	}

	const lo = free[ 0 ], hi = free[ free.length - 1 ];

	if ( Math.abs( ( hi - lo ) / ( Math.PI / STEPS ) + 1 - free.length ) > 0.5 ) throw new Error( 'specular-occlusion: the open directions should be one arc.' );
	if ( cast( VIEW ) !== Infinity ) throw new Error( 'specular-occlusion: the eye should see the point.' );
	if ( cast( MIRROR ) === Infinity ) throw new Error( 'specular-occlusion: the mirror direction should hit the wall.' );

	// the share of a reflection cone that is inside the open arc
	const kept = ( half ) => Math.max( 0, Math.min( MIRROR + half, hi ) - Math.max( MIRROR - half, lo ) ) / ( 2 * half );
	const shares = [ kept( ROUGH ), kept( SMOOTH ) ];

	if ( shares.some( ( share ) => share <= 0.05 || share >= 0.95 ) || MIRROR - ROUGH < lo ) throw new Error( 'specular-occlusion: each cone should be partly blocked, by the wall on its right.' );

	const outline = [[ LEFT, RIM ], [ X0, RIM ], [ X0, FLOOR ], [ X1, FLOOR ], [ X1, RIM ], [ RIGHT, RIM ]];
	const eye = at( VIEW, 600 ), wall = at( MIRROR, cast( MIRROR ) ), leak = at( MIRROR, ( RIGHT - 5 - P[ 0 ] ) / Math.sin( MIRROR ) ), name = at( ( lo + hi ) / 2, 372 );

	d.add(
		polygon( [ ...outline, [ RIGHT, 1100 ], [ LEFT, 1100 ]], { fill: C.panel } ),
		path( 'M ' + outline.map( ( p ) => p.join( ' ' ) ).join( ' L ' ), { stroke: C.ink, sw: 5 } ),
		group( 'sky', [ line( LEFT, SKY, RIGHT, SKY, { stroke: C.sun, sw: 14 } ), text( 600, SKY + 60, 'bright sky', { size: 40, weight: 700, anchor: 'middle', fill: C.sun } ) ] ),
		group( 'open', [
			polygon( sector( lo, hi, 330 ), { fill: C.good, 'fill-opacity': 0.3 } ),
			line( ...P, ...at( lo, 330 ), { stroke: C.good, sw: 5 } ), line( ...P, ...at( hi, 330 ), { stroke: C.good, sw: 5 } ),
			text( name[ 0 ], name[ 1 ] + 14, 'open', { size: 40, weight: 700, anchor: 'middle', fill: C.good } ),
		] ),
		group( 'view', [
			line( ...eye, ...P, { stroke: C.bounce, sw: 5, dash: '14 12' } ),
			path( `M ${ eye[ 0 ] - 38 } ${ eye[ 1 ] } Q ${ eye[ 0 ] } ${ eye[ 1 ] - 36 } ${ eye[ 0 ] + 38 } ${ eye[ 1 ] } Q ${ eye[ 0 ] } ${ eye[ 1 ] + 36 } ${ eye[ 0 ] - 38 } ${ eye[ 1 ] } Z`, { stroke: C.bounce, sw: 6, fill: C.ground } ),
			circle( ...eye, 12, { fill: C.bounce } ),
		] ),
	);

	// the leak: the mirror direction, followed through the wall to the sky
	d.add(
		group( 'leak', arrow( ...P, ...leak, { stroke: C.sun, sw: 7, head: 30 } ) ),
		circle( ...wall, 22, { id: 'wall', fill: 'none', stroke: C.warn, sw: 7 } ),
		text( 900, 790, 'leak', { id: 'leakName', size: 46, weight: 700, anchor: 'middle', fill: C.warn } ),
	);

	// a reflection cone, whole, and cut by the open arc
	const cone = ( id, half ) => group( id, [
		polygon( sector( MIRROR - half, Math.min( MIRROR + half, hi ) ), { fill: C.sun, 'fill-opacity': 0.8 } ),
		polygon( sector( Math.min( MIRROR + half, hi ), MIRROR + half ), { fill: C.warn, 'fill-opacity': 0.6 } ),
		line( ...P, ...at( MIRROR ), { stroke: C.ink, sw: 5, dash: '4 12' } ),
	] );

	const percent = ( share ) => Math.round( share * 100 ) + '% kept';

	d.add(
		group( 'plain', [ polygon( sector( MIRROR - ROUGH, MIRROR + ROUGH ), { fill: C.sun, 'fill-opacity': 0.8 } ), line( ...P, ...at( MIRROR ), { stroke: C.ink, sw: 5, dash: '4 12' } ) ] ),
		cone( 'rough', ROUGH ), cone( 'smooth', SMOOTH ),
		circle( ...P, 16, { id: 'point', fill: C.ink, stroke: C.ground, sw: 5 } ),
		text( LEFT, 1176, 'rough', { id: 'wordRough', size: 52, weight: 700 } ), text( LEFT, 1176, 'smooth', { id: 'wordSmooth', size: 52, weight: 700 } ),
		text( RIGHT, 1176, percent( shares[ 0 ] ), { id: 'keptRough', size: 64, weight: 900, anchor: 'end', fill: C.sun } ),
		text( RIGHT, 1176, percent( shares[ 1 ] ), { id: 'keptSmooth', size: 64, weight: 900, anchor: 'end', fill: C.sun } ),
	);

	const start = 1.9, reflections = d.cue( 'But what about reflections' ), fix = d.cue( 'Specular occlusion is the fix' ), ask = d.cue( 'Ask how much' ), smooth = d.cue( 'Smooth surfaces' ), rough = d.cue( 'rough ones' );
	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );

	tl.set( '#leak, #wall, #leakName, #plain, #smooth, #wordSmooth, #keptSmooth', { opacity: 0 }, 0 );

	// the reflection that leaks
	off( '#rough, #wordRough, #keptRough, #open', Math.max( start, reflections ) );
	on( '#leak', d.cue( 'will happily reflect' ) );
	tl.pulse( '#sky', d.cue( 'the bright sky' ), { amount: 1.08 } );
	on( '#wall', d.cue( 'even though the wall' ) );
	on( '#leakName', d.cue( 'That is light leaking' ) );
	off( '#leak, #wall, #leakName', fix );

	// the cone, and how much of it is open
	on( '#plain', d.cue( 'A reflection gathers' ) );
	on( '#open', ask );
	off( '#plain', d.cue( 'lies inside' ) );
	on( '#rough', d.cue( 'lies inside' ) );
	on( '#keptRough', d.cue( 'fade the reflection' ) );

	// narrow and wide
	off( '#rough, #keptRough', smooth );
	on( '#smooth, #keptSmooth, #wordSmooth', smooth );
	off( '#smooth, #keptSmooth, #wordSmooth', rough );
	on( '#rough, #keptRough, #wordRough', rough );

}
