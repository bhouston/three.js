// The view frustum, twice. First in an oblique 3D view that is computed: the eye, the four slanted sides, the near
// slice and the far base, with cubes that are kept or rejected by testing their corners against the six planes.
// Then from the side, with a toy depth buffer of 32 levels: the boundaries of the levels are drawn where standard
// perspective depth puts them between near and far. Two distant surfaces, drawn wall first with the test "less",
// move a little: with the near plane close they share a level in some frames and not in others (the pixel flickers),
// and with near pushed out and far brought in they never do. Every frame of that is computed.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';

// the 3D view: x to the side (towards the viewer of the drawing), y up, z away from the eye
const NEAR = 2.8, FAR = 8.5, TAN_H = 0.62, TAN_V = 0.34;
const EYE = [ 120, 850 ], UNIT = 70;
const project = ( [ x, y, z ] ) => [ EYE[ 0 ] + UNIT * ( z + 0.42 * x ), EYE[ 1 ] + UNIT * ( 0.25 * x - y ) ];

// the six planes: a point n . p + d >= 0 is inside
const PLANES = [
	{ name: 'near', n: [ 0, 0, 1 ], d: - NEAR }, { name: 'far', n: [ 0, 0, - 1 ], d: FAR },
	{ name: 'left', n: [ 1, 0, TAN_H ], d: 0 }, { name: 'right', n: [ - 1, 0, TAN_H ], d: 0 },
	{ name: 'bottom', n: [ 0, 1, TAN_V ], d: 0 }, { name: 'top', n: [ 0, - 1, TAN_V ], d: 0 },
];

// the centre and half the side of each cube, and the plane that should reject it
const CUBES = [
	[ 0, 0, 1.3, 0.32, 'near' ], [ 2.5, - 1, 10.3, 0.5, 'far' ], [ - 2.5, 3.4, 5, 0.5, 'top' ],
	[ 0.3, 0.3, 3.7, 0.35 ], [ 1.5, - 0.5, 4.8, 0.5 ], [ - 2, 0.8, 6.5, 0.6 ], [ 2.5, 1, 7.5, 0.55 ], [ - 0.5, - 1.5, 7.8, 0.6 ],
].map( ( [ x, y, z, h, expected ] ) => ( { x, y, z, h, expected } ) );

const SIGNS = [ - 1, 1 ];
const corners = ( { x, y, z, h } ) => SIGNS.flatMap( ( a ) => SIGNS.flatMap( ( b ) => SIGNS.map( ( c ) => [ x + a * h, y + b * h, z + c * h ] ) ) );
const side = ( plane, p ) => plane.n[ 0 ] * p[ 0 ] + plane.n[ 1 ] * p[ 1 ] + plane.n[ 2 ] * p[ 2 ] + plane.d;

// The plane that all the corners of a cube are outside of, 'in' when all are inside all, or 'cross'.
function classify( cube ) {

	const points = corners( cube ), out = PLANES.find( ( plane ) => points.every( ( p ) => side( plane, p ) < 0 ) );

	if ( out !== undefined ) return out.name;
	return PLANES.every( ( plane ) => points.every( ( p ) => side( plane, p ) >= 0 ) ) ? 'in' : 'cross';

}

// the side view and its depth buffer
const LEVELS = 32, SIDE_FAR = 9.5, SCALE = 80, SIDE_EYE = [ 120, 800 ], DT = 0.1;
const CLOSE = 0.5, OUT = 3, IN = 8.4; // where the near plane is pulled to, then pushed to, and where far is brought to
const WALL_Z = 6.7, POSTER_Z = 6.2, SWAY = 0.5, PERIOD = 1.2;
const WALL = '#8f959e', POSTER = '#e85d9a';

const depth = ( z, near, far ) => far / ( far - near ) * ( 1 - near / z ); // standard perspective depth, 0 at near and 1 at far
const level = ( z, near, far ) => Math.min( LEVELS - 1, Math.floor( depth( z, near, far ) * LEVELS ) );
const boundary = ( k, near, far ) => near / ( 1 - k / LEVELS * ( far - near ) / far ); // the distance at which level k starts
const smooth = ( u ) => {

	const v = Math.min( 1, Math.max( 0, u ) ); return v * v * ( 3 - 2 * v );

};

export default function ( d ) {

	const { tl } = d;

	// ---- the 3D view

	CUBES.forEach( ( cube ) => {

		cube.verdict = classify( cube );
		if ( cube.verdict !== ( cube.expected ?? 'in' ) ) throw new Error( `view-frustum: a cube should be "${ cube.expected ?? 'in' }", it is "${ cube.verdict }".` );

	} );

	const quad = ( z ) => [[ - 1, 1 ], [ 1, 1 ], [ 1, - 1 ], [ - 1, - 1 ]].map( ( [ a, b ] ) => project( [ a * z * TAN_H, b * z * TAN_V, z ] ) ); // back top, front top, front bottom, back bottom
	const near = quad( NEAR ), far = quad( FAR );
	const face = ( k ) => [ near[ k ], near[ ( k + 1 ) % 4 ], far[ ( k + 1 ) % 4 ], far[ k ] ]; // 0 top, 1 front, 2 bottom, 3 back
	const edge = ( a, b, opts ) => line( ...a, ...b, { stroke: C.sun, sw: 6, ...opts } );
	const sideFace = ( k ) => polygon( face( k ), { fill: C.sun, 'fill-opacity': 1, opacity: 0.1, cls: 'side' } );
	const hidden = { opacity: 0.4, sw: 4 };

	const cube = ( c, k ) => {

		const { x, y, z, h } = c;
		const faces = [
			[[ x - h, y - h, z - h ], [ x + h, y - h, z - h ], [ x + h, y + h, z - h ], [ x - h, y + h, z - h ]], // towards the eye
			[[ x - h, y + h, z - h ], [ x + h, y + h, z - h ], [ x + h, y + h, z + h ], [ x - h, y + h, z + h ]], // top
			[[ x + h, y - h, z - h ], [ x + h, y - h, z + h ], [ x + h, y + h, z + h ], [ x + h, y + h, z - h ]], // towards the viewer
		].map( ( f ) => f.map( project ) );

		return [
			c.verdict === 'in' ? '' : group( 'g' + k, faces.map( ( f ) => polygon( f, { fill: C.ground, 'fill-opacity': 0.6, stroke: C.warn, sw: 4, dash: '10 8', 'stroke-linejoin': 'round' } ) ), { cls: 'ghost' } ),
			group( 's' + k, faces.map( ( f, i ) => polygon( f, { fill: C.good, 'fill-opacity': [ 0.5, 1, 0.75 ][ i ], stroke: C.ground, sw: 4, 'stroke-linejoin': 'round' } ) ), { cls: c.verdict === 'in' ? 'kept' : 'cut' } ),
		];

	};

	const plate = ( x, y, label, fill, id ) => {

		const w = label.length * 25 + 40; return group( id, [ rect( x - w / 2, y - 46, w, 64, { fill: C.ground, stroke: fill, sw: 4, rx: 10 } ), text( x, y, label, { size: 40, weight: 700, anchor: 'middle', fill } ) ] );

	};

	// the field of view, in the vertical plane through the eye
	const HALF = Math.atan( TAN_V ), arc = Array.from( { length: 13 }, ( _, k ) => {

		const a = - HALF + k / 12 * 2 * HALF; return project( [ 0, 2.3 * Math.sin( a ), 2.3 * Math.cos( a ) ] );

	} );

	const order = CUBES.map( ( c, k ) => [ c, k ] ).sort( ( a, b ) => a[ 0 ].x - b[ 0 ].x || b[ 0 ].z - a[ 0 ].z );

	d.add( group( 'view', [
		polygon( far, { id: 'farfill', fill: C.bounce, opacity: 0.16 } ),
		sideFace( 2 ), sideFace( 3 ),
		edge( far[ 3 ], far[ 0 ], hidden ), edge( far[ 3 ], far[ 2 ], hidden ), edge( near[ 3 ], far[ 3 ], hidden ),
		group( 'tipdash', near.map( ( p ) => line( ...EYE, ...p, { stroke: C.dim, sw: 4, dash: '10 10' } ) ) ),
		group( 'tipsolid', [ polygon( [ EYE, near[ 1 ], near[ 2 ] ], { fill: C.sun, 'fill-opacity': 0.25 } ), near.map( ( p ) => edge( EYE, p ) ) ] ),
		order.map( ( [ c, k ] ) => cube( c, k ) ),
		sideFace( 0 ), sideFace( 1 ),
		polygon( near, { id: 'nearfill', fill: C.sun, opacity: 0.3 } ),
		[ 0, 1, 2 ].map( ( k ) => edge( near[ k ], far[ k ] ) ),
		edge( far[ 0 ], far[ 1 ] ), edge( far[ 1 ], far[ 2 ] ),
		polygon( near, { fill: 'none', stroke: C.sun, sw: 6, 'stroke-linejoin': 'round' } ),
		polygon( far, { id: 'farline', fill: 'none', stroke: C.bounce, sw: 8, 'stroke-linejoin': 'round' } ),
		polygon( far, { id: 'screen', fill: 'none', stroke: C.ink, sw: 8, 'stroke-linejoin': 'round' } ),
		group( 'fov', [ line( ...EYE, ...project( [ 0, 0, 2.3 ] ), { stroke: C.ink, sw: 4, dash: '8 8' } ), `<polyline points="${ arc.map( ( p ) => p.map( ( v ) => v.toFixed( 1 ) ).join( ',' ) ).join( ' ' ) }" fill="none" stroke="${ C.ink }" stroke-width="7" stroke-linecap="round" />` ] ),
		circle( ...EYE, 13, { id: 'eye', fill: C.ink } ),
		text( 90, 920, 'EYE', { id: 'eyelabel', size: 38, weight: 700, fill: C.dim } ),
		plate( 250, 1050, 'ANGLE', C.ink, 'angle' ), plate( 760, 520, 'ASPECT RATIO', C.ink, 'aspect' ),
		plate( 250, 1050, 'NEAR', C.sun, 'nearplate' ), plate( 800, 520, 'FAR', C.bounce, 'farplate' ),
	] ) );

	// ---- the side view

	const tBoth = d.cue( 'Both are needed' ), tSpread = d.cue( 'spread a fixed' ), tPull = d.cue( 'Pull the near' ), tFlicker = d.cue( 'distant surfaces' ), tPush = d.cue( 'So push near out' ), tIn = d.cue( 'bring far in' );
	const tOff = d.end - 0.2;

	// the planes and the surfaces at a time
	const state = ( t ) => {

		const close = Math.exp( Math.log( NEAR ) + ( Math.log( CLOSE ) - Math.log( NEAR ) ) * smooth( ( t - tPull ) / 0.9 ) );
		const n = t < tPush ? close : Math.exp( Math.log( CLOSE ) + ( Math.log( OUT ) - Math.log( CLOSE ) ) * smooth( ( t - tPush ) / 0.9 ) );
		const f = SIDE_FAR + ( IN - SIDE_FAR ) * smooth( ( t - tIn ) / 0.8 );
		const sway = t < tFlicker ? 0 : SWAY * Math.sin( 2 * Math.PI * ( t - tFlicker ) / PERIOD );

		return { t, n, f, sway, wins: level( POSTER_Z + sway, n, f ) < level( WALL_Z + sway, n, f ) }; // the wall is drawn first, the test is "less"

	};

	const frames = Array.from( { length: Math.floor( ( tOff - tBoth ) / DT ) + 1 }, ( _, i ) => state( tBoth + i * DT ) );
	const during = ( from, to ) => frames.filter( ( s ) => s.t >= from && s.t < to );
	const flips = ( list ) => list.filter( ( s, i ) => i > 0 && s.wins !== list[ i - 1 ].wins ).length;
	const closeFrames = during( tPull + 0.9, tPush ), fixed = during( tIn + 0.8, tOff + 1 );

	if ( tPush - tPull < 1.2 || tIn - tPush < 0 || fixed.length < 3 ) throw new Error( 'view-frustum: the narration leaves no time for the planes to move.' );
	if ( ! frames[ 0 ].wins ) throw new Error( 'view-frustum: the surfaces should be apart before the near plane is pulled in.' );
	if ( closeFrames[ 0 ].wins || state( tFlicker ).wins ) throw new Error( 'view-frustum: with the near plane close, the two surfaces should share a level.' );
	if ( flips( closeFrames ) < 2 ) throw new Error( 'view-frustum: with the near plane close, the pixel should flicker.' );
	if ( boundary( LEVELS, CLOSE, SIDE_FAR ) - boundary( LEVELS - 1, CLOSE, SIDE_FAR ) < 20 * ( boundary( 1, CLOSE, SIDE_FAR ) - CLOSE ) ) throw new Error( 'view-frustum: the distant levels should be sparse.' );
	if ( fixed.some( ( s ) => ! s.wins ) ) throw new Error( 'view-frustum: near out and far in should separate the surfaces.' );

	const sx = ( z ) => SIDE_EYE[ 0 ] + z * SCALE, half = ( z ) => z * TAN_V * SCALE;
	const tick = ( k, { n, f } ) => {

		const z = boundary( k, n, f ); return { x1: + sx( z ).toFixed( 1 ), x2: + sx( z ).toFixed( 1 ), y1: + ( SIDE_EYE[ 1 ] - half( z ) ).toFixed( 1 ), y2: + ( SIDE_EYE[ 1 ] + half( z ) ).toFixed( 1 ) };

	};

	const ticks = Array.from( { length: LEVELS + 1 }, ( _, k ) => {

		const a = tick( k, frames[ 0 ] ), end = k === 0 || k === LEVELS;
		return `<line id="t${ k }" class="${ end ? 'end' : 'tick' }" x1="${ a.x1 }" y1="${ a.y1 }" x2="${ a.x2 }" y2="${ a.y2 }" stroke="${ k === 0 ? C.sun : k === LEVELS ? C.bounce : C.ink }" stroke-width="${ end ? 9 : 4 }" stroke-linecap="round" />`;

	} );

	const marker = ( id, label, fill ) => group( id, [ line( 0, 496, 0, SIDE_EYE[ 1 ], { stroke: fill, sw: 4, dash: '10 10' } ), text( 0, 478, label, { size: 42, weight: 700, anchor: 'middle', fill } ) ] );
	const bar = ( z, r, stroke ) => line( sx( z ), SIDE_EYE[ 1 ] - r, sx( z ), SIDE_EYE[ 1 ] + r, { stroke, sw: 12 } );
	const status = ( id, label, fill ) => group( id, [ rect( 258, 1104, label.length * 25 + 40, 64, { fill: C.ground, stroke: fill, sw: 4, rx: 10 } ), text( 278, 1150, label, { size: 40, weight: 700, fill } ) ] );

	d.add( group( 'side', [
		line( ...SIDE_EYE, sx( SIDE_FAR ), SIDE_EYE[ 1 ] - half( SIDE_FAR ), { stroke: C.faint, sw: 5 } ), line( ...SIDE_EYE, sx( SIDE_FAR ), SIDE_EYE[ 1 ] + half( SIDE_FAR ), { stroke: C.faint, sw: 5 } ),
		ticks,
		marker( 'nearmark', 'NEAR', C.sun ), marker( 'farmark', 'FAR', C.bounce ),
		text( ( sx( NEAR ) + sx( SIDE_FAR ) ) / 2, 478, 'DEPTH LEVELS', { id: 'levels', size: 40, weight: 700, anchor: 'middle', fill: C.ink } ),
		group( 'pair', [
			group( 'surfaces', [ bar( WALL_Z, 96, WALL ), bar( POSTER_Z, 64, POSTER ) ] ),
			text( 100, 1040, 'PIXEL', { size: 40, weight: 700, fill: C.dim } ),
			rect( 100, 1060, 130, 130, { fill: WALL, stroke: C.ink, sw: 4, rx: 8 } ), rect( 100, 1060, 130, 130, { id: 'poster', fill: POSTER, stroke: C.ink, sw: 4, rx: 8 } ),
			status( 'same', 'SAME LEVEL', C.warn ), status( 'apart', 'APART', C.good ),
		] ),
		circle( ...SIDE_EYE, 13, { fill: C.ink } ),
	] ) );

	// ---- the timeline

	const on = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 1, duration: 0.3, ...vars }, at ), off = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 0, duration: 0.3, ...vars }, at );
	const start = 1.9, pyramid = d.cue( 'a pyramid' ), sliced = d.cue( 'the top sliced off' ), sides = d.cue( 'The four slanted' ), fov = d.cue( 'field of view' ), shape = d.cue( 'the shape of the screen' );
	const slice = d.cue( 'The slice is' ), closer = d.cue( 'anything closer' ), base = d.cue( 'The base is' ), beyond = d.cue( 'anything beyond' );

	tl.set( '.cut, #tipsolid, #screen, #fov, #angle, #aspect, #side, #pair, .tick, #levels', { opacity: 0 }, 0 );
	tl.set( '#farline', { opacity: 0.5 }, 0 );
	tl.set( '#nearmark', { x: sx( frames[ 0 ].n ) }, 0 );
	tl.set( '#farmark', { x: sx( frames[ 0 ].f ) }, 0 );

	// everything in front of the camera
	off( '#nearplate, #farplate, .ghost', start );
	on( '.cut', start );

	// a pyramid, its top sliced off
	on( '#tipsolid', pyramid );
	tl.pulse( '#eye', d.cue( 'its tip at the eye' ), { amount: 1.8 } );
	off( '#tipsolid', sliced );
	tl.to( '#nearfill', { opacity: 0.75, duration: 0.3 }, sliced );
	tl.to( '#nearfill', { opacity: 0.3, duration: 0.3 }, sides );

	// the four sides: the field of view and the shape of the screen
	tl.to( '.side', { opacity: 0.4, duration: 0.3, stagger: 0.15 }, sides );
	on( '#fov, #angle', fov );
	on( '#screen, #aspect', shape );
	off( '#fov, #angle', shape );
	off( '#screen, #aspect', slice - 0.2 );
	tl.to( '.side', { opacity: 0.1, duration: 0.3 }, slice - 0.2 );
	on( '#g2', slice - 0.2 );
	off( '#s2', slice - 0.2 );

	// near and far
	tl.to( '#nearfill', { opacity: 0.75, duration: 0.3 }, slice );
	on( '#nearplate', slice + 0.2 );
	on( '#g0', closer );
	off( '#s0', closer );
	tl.to( '#nearfill', { opacity: 0.3, duration: 0.3 }, base );
	tl.to( '#farfill', { opacity: 0.5, duration: 0.3 }, base );
	on( '#farline', base );
	on( '#farplate', base + 0.2 );
	on( '#g1', beyond );
	off( '#s1', beyond );

	// from the side: the levels of the depth buffer between the two planes
	off( '#view', tBoth - 0.1 );
	on( '#side', tBoth + 0.1 );
	on( '.tick', tSpread, { duration: 0.2, stagger: 0.02 } );
	on( '#levels', tSpread + 0.3 );
	off( '#levels', tPull - 0.2 );
	on( '#pair', tPull + 0.3 );

	frames.forEach( ( s, i ) => {

		const last = frames[ i - 1 ];

		if ( i === 0 || s.wins !== last.wins ) {

			tl.set( '#poster, #apart', { opacity: s.wins ? 1 : 0 }, s.t );
			tl.set( '#same', { opacity: s.wins ? 0 : 1 }, s.t );

		}

		if ( i === 0 ) return;

		const move = { duration: DT, ease: 'none' };

		if ( s.sway !== last.sway ) tl.to( '#surfaces', { x: + ( s.sway * SCALE ).toFixed( 1 ), ...move }, last.t );
		if ( s.n !== last.n ) tl.to( '#nearmark', { x: + sx( s.n ).toFixed( 1 ), ...move }, last.t );
		if ( s.f !== last.f ) tl.to( '#farmark', { x: + sx( s.f ).toFixed( 1 ), ...move }, last.t );
		if ( s.n !== last.n || s.f !== last.f ) for ( let k = 0; k <= LEVELS; k ++ ) tl.to( '#t' + k, { attr: tick( k, s ), ...move }, last.t );

	} );

	// back to the first picture
	off( '#side', tOff );
	tl.to( '#farfill', { opacity: 0.16, duration: 0.3 }, tOff );
	tl.to( '#farline', { opacity: 0.5, duration: 0.3 }, tOff );
	on( '#view', tOff + 0.1 );

}
