// A scene from above: a camera, its frustum (four of its six planes are seen from here, the top and bottom ones are
// not), and objects all around, each in a bounding circle (a sphere, from above). The signed distance of a centre to
// each plane is a dot product with the inward normal of the plane; an object is culled when that distance is below
// minus its radius for any one plane. The objects are then grouped under four larger bounding circles: a group whose
// circle is entirely outside one plane is rejected with that one test. Every verdict drawn is computed.

import { AREA, C, arrow, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const CAM = [ 540, 900 ], HALF = Math.PI / 6, NEAR = 40, FAR = 420;
const COS = Math.cos( HALF ), SIN = Math.sin( HALF ), TAN = Math.tan( HALF );

// the planes seen from above: a point and the normal that points into the frustum
const PLANES = [
	{ p: [ CAM[ 0 ], CAM[ 1 ] - NEAR ], n: [ 0, - 1 ] },
	{ p: [ CAM[ 0 ], CAM[ 1 ] - FAR ], n: [ 0, 1 ] },
	{ p: CAM, n: [ COS, - SIN ] },
	{ p: CAM, n: [ - COS, - SIN ] },
];

// x, y, radius and the group of each object
const OBJECTS = [
	[ 470, 600, 44, 'A' ], [ 610, 540, 40, 'A' ], [ 560, 740, 36, 'A' ], [ 455, 770, 30, 'A' ], [ 640, 650, 34, 'A' ],
	[ 210, 640, 38, 'B' ], [ 300, 720, 34, 'B' ], [ 200, 790, 40, 'B' ], [ 310, 840, 30, 'B' ],
	[ 770, 560, 40, 'C' ], [ 870, 640, 36, 'C' ], [ 890, 500, 34, 'C' ],
	[ 440, 1040, 34, 'D' ], [ 540, 1085, 32, 'D' ], [ 640, 1040, 34, 'D' ],
].map( ( [ x, y, r, set ] ) => ( { x, y, r, set } ) );

const EXAMPLE = 10; // the object whose test is shown

const distance = ( plane, { x, y } ) => ( x - plane.p[ 0 ] ) * plane.n[ 0 ] + ( y - plane.p[ 1 ] ) * plane.n[ 1 ];
const outside = ( volume ) => PLANES.findIndex( ( plane ) => distance( plane, volume ) < - volume.r ); // the plane that rejects it, or -1

// A circle around the circles of a group.
function enclose( members ) {

	const x = members.reduce( ( sum, m ) => sum + m.x, 0 ) / members.length, y = members.reduce( ( sum, m ) => sum + m.y, 0 ) / members.length;
	return { x, y, r: Math.max( ...members.map( ( m ) => Math.hypot( m.x - x, m.y - y ) + m.r ) ) };

}

export default function ( d ) {

	const { tl } = d;

	OBJECTS.forEach( ( object ) => {

		object.plane = outside( object ); object.culled = object.plane !== - 1;

	} );

	const parents = [ 'A', 'B', 'C', 'D' ].map( ( set ) => {

		const members = OBJECTS.filter( ( o ) => o.set === set ), parent = enclose( members ); return { ...parent, set, members, rejected: outside( parent ) !== - 1 };

	} );
	const culled = OBJECTS.filter( ( o ) => o.culled ), example = OBJECTS[ EXAMPLE ];

	if ( culled.length <= OBJECTS.length / 2 ) throw new Error( 'frustum-culling: most of the scene should be outside.' );
	if ( ! OBJECTS.some( ( o ) => ! o.culled && PLANES.some( ( plane ) => Math.abs( distance( plane, o ) ) < o.r ) ) ) throw new Error( 'frustum-culling: an object that crosses a plane should be kept.' );
	if ( parents.filter( ( p ) => p.rejected ).length !== 2 || parents.some( ( p ) => p.rejected && p.members.some( ( o ) => ! o.culled ) ) ) throw new Error( 'frustum-culling: two branches should be rejected whole.' );
	if ( ! example.culled || [ ...OBJECTS, ...parents ].some( ( o ) => o.x - o.r < AREA.x || o.x + o.r > AREA.right || o.y - o.r < AREA.y || o.y + o.r > AREA.bottom ) ) throw new Error( 'frustum-culling: the scene should fit.' );

	// an object: a fan of triangles whose corners are on its bounding circle
	const mesh = ( { x, y, r, set, culled: out }, index ) => {

		const sides = index === EXAMPLE ? 14 : 5 + index % 4, corners = Array.from( { length: sides }, ( _, k ) => {

			const a = index * 0.7 + k * 2 * Math.PI / sides; return [ x + Math.cos( a ) * r, y + Math.sin( a ) * r ];

		} );
		return group( 'o' + index, [ polygon( corners, { fill: C.sun } ), corners.map( ( corner ) => line( x, y, ...corner, { stroke: C.ground, sw: 4 } ) ) ], { cls: `obj ${ out ? 'cull' : 'keep' } g${ set }` } );

	};

	const frustum = [[ CAM[ 0 ] - NEAR * TAN, CAM[ 1 ] - NEAR ], [ CAM[ 0 ] + NEAR * TAN, CAM[ 1 ] - NEAR ], [ CAM[ 0 ] + FAR * TAN, CAM[ 1 ] - FAR ], [ CAM[ 0 ] - FAR * TAN, CAM[ 1 ] - FAR ]];
	const plate = ( x, y, label, fill ) => {

		const w = label.length * 23 + 36; return [ rect( x - w / 2, y - 44, w, 62, { fill: C.ground, stroke: fill, sw: 4, rx: 10 } ), text( x, y, label, { size: 38, weight: 700, anchor: 'middle', fill } ) ];

	};

	// every plane goes on past the frustum, and its normal points in
	const planes = PLANES.map( ( { p, n }, k ) => {

		const along = [ - n[ 1 ], n[ 0 ] ], at = k < 2 ? [ p[ 0 ] + ( k === 0 ? - 150 : 150 ), p[ 1 ] ] : [ p[ 0 ] - along[ 0 ] * Math.sign( along[ 1 ] ) * 330, p[ 1 ] - Math.abs( along[ 1 ] ) * 330 ];

		return [
			line( p[ 0 ] - along[ 0 ] * 1500, p[ 1 ] - along[ 1 ] * 1500, p[ 0 ] + along[ 0 ] * 1500, p[ 1 ] + along[ 1 ] * 1500, { stroke: C.bounce, sw: 4, dash: '14 14' } ),
			group( null, arrow( ...at, at[ 0 ] + n[ 0 ] * 52, at[ 1 ] + n[ 1 ] * 52, { stroke: C.good, sw: 7, head: 22 } ), { cls: 'normal' } ),
		];

	} );

	// the example: how far its centre is behind the plane that rejects it
	const reject = PLANES[ example.plane ], gap = distance( reject, example ), foot = [ example.x - reject.n[ 0 ] * gap, example.y - reject.n[ 1 ] * gap ];

	d.add(
		`<defs><clipPath id="stage"><rect x="${ AREA.x }" y="${ AREA.y }" width="${ AREA.w }" height="${ AREA.h }" /></clipPath></defs>`,
		group( 'planes', planes, { 'clip-path': 'url(#stage)' } ),
		group( 'frustum', [ polygon( frustum, { fill: C.bounce, 'fill-opacity': 0.16, stroke: C.bounce, sw: 6, 'stroke-linejoin': 'round' } ) ] ),
		OBJECTS.map( mesh ),
		group( 'camera', [ polygon( [[ CAM[ 0 ], CAM[ 1 ] - 6 ], [ CAM[ 0 ] - 22, CAM[ 1 ] - 40 ], [ CAM[ 0 ] + 22, CAM[ 1 ] - 40 ]], { fill: C.ink } ), rect( CAM[ 0 ] - 28, CAM[ 1 ] - 12, 56, 40, { fill: C.ink, rx: 8 } ) ] ),
		OBJECTS.map( ( o, k ) => circle( o.x, o.y, o.r + 7, { id: 'b' + k, fill: 'none', stroke: C.ink, sw: 4, cls: 'bs' } ) ),
		culled.map( ( o ) => circle( o.x, o.y, o.r + 7, { fill: 'none', stroke: C.warn, sw: 6, cls: 'bw' + ( o === example ? ' first' : '' ) } ) ),
		parents.map( ( p ) => circle( p.x, p.y, p.r, { fill: 'none', stroke: p.rejected ? C.warn : C.ink, sw: 6, dash: p.rejected ? undefined : '16 12', cls: p.rejected ? 'par parx' : 'par' } ) ),
		group( 'note', [ text( 90, 1140, 'SEEN FROM ABOVE:', { size: 36, weight: 700, fill: C.bounce } ), text( 90, 1186, '4 OF 6 PLANES', { size: 36, weight: 700, fill: C.bounce } ) ] ),
		group( 'test', [ line( example.x, example.y, ...foot, { stroke: C.warn, sw: 7 } ), circle( ...foot, 10, { fill: C.warn } ), circle( example.x, example.y, 10, { fill: C.warn } ) ] ),
		group( 'outside', plate( 840, 742, 'ALL OUTSIDE', C.warn ) ),
		group( 'dot', [ arrow( CAM[ 0 ], CAM[ 1 ] - 50, example.x - 30, example.y + 26, { stroke: C.ink, sw: 6, head: 22 } ), plate( 826, 812, 'DOT, PER PLANE', C.good ) ] ),
		group( 'tags', [ plate( 255, 586, '1 TEST', C.warn ), plate( 800, 1080, '1 TEST', C.warn ) ] ),
	);

	const most = d.cue( 'Most of a large' ), six = d.cue( 'bounded by six' ), wrap = d.cue( 'Wrap every object' ), test = d.cue( 'Then test that' ), skipped = d.cue( 'the whole object' ), many = d.cue( 'however many' ), dots = d.cue( 'A few dot products' ), tree = d.cue( 'Arrange the volumes' ), branches = d.cue( 'entire branches' );
	const on = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 1, duration: 0.3, ...vars }, at ), off = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 0, duration: 0.3, ...vars }, at );
	const dim = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 0.22, duration: 0.3, ...vars }, at );

	tl.set( '.cull', { opacity: 0.22 }, 0 );
	tl.set( '#planes, #note, .bs, .bw, .par, #test, #outside, #dot, #tags', { opacity: 0 }, 0 );

	// the whole scene, most of it behind or beside the camera
	off( '#frustum', most );
	on( '.cull', most );
	tl.pulse( '.gD', d.cue( 'behind you' ), { amount: 1.2 } );
	tl.pulse( '.gB', d.cue( 'off to the side' ), { amount: 1.2 } );

	// the frustum and its planes
	on( '#frustum', d.cue( 'The camera sees' ) );
	on( '#planes, #note', six );

	// bounding volumes, and the test of one
	off( '#note', wrap );
	on( '.bs', wrap + 0.2, { stagger: 0.05 } );
	on( '#test', test + 0.2 );
	tl.pulse( '#b' + EXAMPLE, d.cue( 'against the six' ), { amount: 1.2 } );
	on( '#outside', d.cue( 'If it lies entirely' ) + 0.3 );
	dim( '#o' + EXAMPLE, skipped );
	on( '.bw.first', skipped );
	off( '#test, #outside', many );
	dim( '.cull', many + 0.2, { stagger: 0.06 } );
	on( '.bw', many + 0.2, { stagger: 0.06 } );

	// a dot product with each normal
	on( '#dot', dots );
	tl.pulse( '.normal', dots + 0.2, { amount: 1.3 } );
	off( '#dot', tree - 0.2 );

	// a tree: a branch is rejected by the test of its own volume
	off( '.bs, .bw', tree );
	on( '.cull', tree );
	on( '.par', d.cue( 'the volumes in a tree' ), { stagger: 0.1 } );
	dim( '.gB, .gD', branches );
	on( '#tags', d.cue( 'rejected with' ) );
	off( '.par, #tags, #planes', d.end - 0.2 );
	dim( '.cull', d.end - 0.2 );

}
