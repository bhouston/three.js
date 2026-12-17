// A two-level bounding volume hierarchy, in two dimensions. One mesh, a fir tree of eight triangles, is placed six
// times, each with its own rotation, scale and position. First one hierarchy is built over all the triangles of the
// world. Then the two levels: a hierarchy over the triangles of the mesh in its own space (the bottom level), and a
// hierarchy over the boxes of the six instances (the top level). A ray crosses the top level, is brought into the
// space of the instance it reaches by the inverse of its matrix, and goes on through the bottom level. Then one
// instance moves and the top level is built again. The hierarchies, the ray in both spaces and the hit are computed.

import { C, AREA, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const PANEL = { y: 930, h: 265, x: 300, base: 1180, unit: 118 }; // the mesh in its own space: where its origin is drawn, and a unit of it
const INSTANCES = [ // the angle in degrees, the pixels of a unit, and where the origin of the mesh goes
	{ angle: 10, scale: 70, x: 190, y: 670 }, { angle: - 15, scale: 62, x: 360, y: 855 }, { angle: 25, scale: 72, x: 520, y: 670 },
	{ angle: - 30, scale: 66, x: 660, y: 850 }, { angle: 5, scale: 70, x: 800, y: 670 }, { angle: 40, scale: 60, x: 900, y: 855 },
];
const AIMED = 2, MOVED = 4, MOVE = [ 85, 15 ]; // the instance the ray is aimed at, the one that moves, and by how much
const FROM = [ 100, 830 ], AIM = [ 0.1, 1.0 ]; // where the ray starts, and the point of the mesh it is aimed at

// The mesh, in its own space: y is up, and the origin is at the foot of the trunk.
const MESH = [
	[[ - 0.12, 0 ], [ 0.12, 0 ], [ 0.12, 0.5 ]], [[ - 0.12, 0 ], [ 0.12, 0.5 ], [ - 0.12, 0.5 ]],
	...[[ 0.4, 0.6, 1.1 ], [ 0.85, 0.47, 1.5 ], [ 1.3, 0.33, 1.9 ]].flatMap( ( [ base, half, apex ] ) => [[[ - half, base ], [ 0, base ], [ 0, apex ]], [[ 0, base ], [ half, base ], [ 0, apex ]]] ),
];

function mix( a, b, t ) {

	return '#' + [ 1, 3, 5 ].map( ( i ) => Math.round( parseInt( a.slice( i, i + 2 ), 16 ) * ( 1 - t ) + parseInt( b.slice( i, i + 2 ), 16 ) * t ).toString( 16 ).padStart( 2, '0' ) ).join( '' );

}

// The box of some points: [ least x, least y, most x, most y ].
function bounds( list ) {

	const xs = list.map( ( p ) => p[ 0 ] ), ys = list.map( ( p ) => p[ 1 ] );
	return [ Math.min( ...xs ), Math.min( ...ys ), Math.max( ...xs ), Math.max( ...ys ) ];

}

const corners = ( [ x0, y0, x1, y1 ] ) => [[ x0, y0 ], [ x1, y0 ], [ x1, y1 ], [ x0, y1 ]];
const grown = ( [ x0, y0, x1, y1 ], by ) => [ x0 - by, y0 - by, x1 + by, y1 + by ];

// A hierarchy over boxes, top down: split at the median of their middles along the longer side, down to `leaf` in a box.
// A box is `pad` larger for each level above the deepest, so that nested boxes do not share edges.
function hierarchy( boxes, leaf, pad ) {

	const nodes = [];

	( function build( ids, level ) {

		const box = bounds( ids.flatMap( ( id ) => corners( boxes[ id ] ) ) ), node = { index: nodes.length, level, ids, box };

		nodes.push( node );

		if ( ids.length > leaf ) {

			const axis = box[ 2 ] - box[ 0 ] >= box[ 3 ] - box[ 1 ] ? 0 : 1, sorted = [ ...ids ].sort( ( a, b ) => boxes[ a ][ axis ] + boxes[ a ][ axis + 2 ] - boxes[ b ][ axis ] - boxes[ b ][ axis + 2 ] ), half = Math.ceil( sorted.length / 2 );

			node.children = [ build( sorted.slice( 0, half ), level + 1 ), build( sorted.slice( half ), level + 1 ) ];

		}

		return node;

	} )( boxes.map( ( _, i ) => i ), 0 );

	const depth = Math.max( ...nodes.map( ( node ) => node.level ) );

	for ( const node of nodes ) node.box = grown( node.box, pad * ( depth - node.level + 0.5 ) );

	return nodes;

}

// Does the ray cross the box: the slab test.
function crosses( [ ox, oy ], [ dx, dy ], [ x0, y0, x1, y1 ] ) {

	const tx = [ ( x0 - ox ) / dx, ( x1 - ox ) / dx ].sort( ( a, b ) => a - b ), ty = [ ( y0 - oy ) / dy, ( y1 - oy ) / dy ].sort( ( a, b ) => a - b );
	return Math.max( tx[ 0 ], ty[ 0 ], 0 ) <= Math.min( tx[ 1 ], ty[ 1 ] );

}

// How far along the ray it meets a triangle, or Infinity.
function meets( [ ox, oy ], [ dx, dy ], tri ) {

	let nearest = Infinity;

	for ( let k = 0; k < 3; k ++ ) {

		const [ ax, ay ] = tri[ k ], [ bx, by ] = tri[ ( k + 1 ) % 3 ], ex = bx - ax, ey = by - ay, det = ex * dy - ey * dx;

		if ( Math.abs( det ) < 1e-12 ) continue;

		const t = ( ex * ( ay - oy ) - ey * ( ax - ox ) ) / det, s = ( dx * ( ay - oy ) - dy * ( ax - ox ) ) / det;

		if ( t > 0 && s >= 0 && s <= 1 ) nearest = Math.min( nearest, t );

	}

	return nearest;

}

// The matrix of an instance and its inverse: a point of the mesh in the world, and back. w = 0 for a direction.
function toWorld( { angle, scale, x, y }, [ px, py ] ) {

	const cos = Math.cos( angle * Math.PI / 180 ), sin = Math.sin( angle * Math.PI / 180 );
	return [ x + scale * ( px * cos - py * sin ), y - scale * ( px * sin + py * cos ) ];

}

function toObject( { angle, scale, x, y }, [ wx, wy ], w = 1 ) {

	const cos = Math.cos( angle * Math.PI / 180 ), sin = Math.sin( angle * Math.PI / 180 ), u = ( wx - x * w ) / scale, v = - ( wy - y * w ) / scale;
	return [ u * cos + v * sin, - u * sin + v * cos ];

}

export default function ( d ) {

	const { tl } = d, inPanel = ( [ x, y ] ) => [ PANEL.x + PANEL.unit * x, PANEL.base - PANEL.unit * y ];
	const f = ( list ) => 'M ' + list.map( ( [ x, y ] ) => `${ x.toFixed( 1 ) } ${ y.toFixed( 1 ) }` ).join( ' L ' ) + ' Z';

	// the bottom level: over the triangles of the mesh, in its own space
	const bottom = hierarchy( MESH.map( bounds ), 2, 0.035 );

	// the top level: over the boxes of the instances, each the box of its mesh brought into the world
	const boxOf = ( instance ) => bounds( corners( bottom[ 0 ].box ).map( ( corner ) => toWorld( instance, corner ) ) );
	const top = hierarchy( INSTANCES.map( boxOf ), 1, 9 );
	const after = INSTANCES.map( ( instance, k ) => k === MOVED ? { ...instance, x: instance.x + MOVE[ 0 ], y: instance.y + MOVE[ 1 ] } : instance ), top2 = hierarchy( after.map( boxOf ), 1, 9 );

	// one hierarchy over every triangle of the world
	const world = INSTANCES.flatMap( ( instance ) => MESH.map( ( tri ) => tri.map( ( p ) => toWorld( instance, p ) ) ) ), giant = hierarchy( world.map( bounds ), 2, 3 );

	// the ray: through the top level, and inside each instance it reaches, through the bottom level in the space of the mesh
	const target = toWorld( INSTANCES[ AIMED ], AIM ), length = Math.hypot( target[ 0 ] - FROM[ 0 ], target[ 1 ] - FROM[ 1 ] ), direction = [ ( target[ 0 ] - FROM[ 0 ] ) / length, ( target[ 1 ] - FROM[ 1 ] ) / length ];
	const reached = [], inside = [];
	let nearest = Infinity, found = null;

	( function visit( node ) {

		if ( ! crosses( FROM, direction, node.box ) ) return;
		if ( node.children ) return node.children.forEach( visit );

		const instance = INSTANCES[ node.ids[ 0 ] ], from = toObject( instance, FROM ), along = toObject( instance, direction, 0 );

		reached.push( node );

		( function descend( part ) {

			const hit = crosses( from, along, part.box );

			inside.push( { node: part, hit } );

			if ( ! hit ) return;
			if ( part.children ) return part.children.forEach( descend );

			for ( const id of part.ids ) {

				const t = meets( from, along, MESH[ id ] ); // a direction is not made unit again, so a distance is the same in both spaces

				if ( t < nearest ) [ nearest, found ] = [ t, { instance, from, along, id } ];

			}

		} )( bottom[ 0 ] );

	} )( top[ 0 ] );

	const direct = Math.min( ...world.map( ( tri ) => meets( FROM, direction, tri ) ) );

	if ( found === null || Math.abs( nearest - direct ) > 1e-9 ) throw new Error( 'two-level-bvh: the two levels do not find what testing every triangle of the world finds.' );
	if ( reached.length !== 1 || reached[ 0 ].ids[ 0 ] !== AIMED ) throw new Error( 'two-level-bvh: the ray does not reach one instance only.' );

	const hit = [ FROM[ 0 ] + direction[ 0 ] * nearest, FROM[ 1 ] + direction[ 1 ] * nearest ], local = [ found.from[ 0 ] + found.along[ 0 ] * nearest, found.from[ 1 ] + found.along[ 1 ] * nearest ], back = toWorld( found.instance, local );

	if ( Math.hypot( back[ 0 ] - hit[ 0 ], back[ 1 ] - hit[ 1 ] ) > 1e-9 ) throw new Error( 'two-level-bvh: the hit in the space of the mesh is not the hit in the world.' );
	if ( giant.length <= bottom.length + top.length || top2.length !== top.length ) throw new Error( 'two-level-bvh: the two levels are not smaller than one hierarchy.' );

	console.log( `two-level-bvh: one hierarchy has ${ giant.length } boxes; the bottom level ${ bottom.length } and the top level ${ top.length }. The ray tests ${ inside.length } boxes of the bottom level, and hits at ${ local.map( ( c ) => c.toFixed( 2 ) ).join( ', ' ) } of the mesh.` );

	// the world: the instances, each a group that can move
	const leafFill = mix( C.ground, C.good, 0.6 ), trunkFill = mix( C.ground, C.sun, 0.55 );
	const mesh = ( place ) => MESH.map( ( tri, k ) => polygon( tri.map( place ), { fill: k < 2 ? trunkFill : leafFill, stroke: C.ground, sw: 4, 'stroke-linejoin': 'round' } ) );
	const box = ( [ x0, y0, x1, y1 ], opts ) => rect( x0, y0, x1 - x0, y1 - y0, { rx: 5, ...opts } );
	const feet = INSTANCES.map( ( instance ) => {

		const [ x0, , x1, y1 ] = boxOf( instance ); return [ ( x0 + x1 ) / 2, y1 ];

	} );

	const levels = ( nodes, id, stroke ) => group( id, nodes.map( ( node ) => box( node.box, { cls: `${ id }${ node.level } ${ node.children ? 'inner' : 'leaf' }`, stroke, sw: node.children ? 4 : 6 } ) ) );

	d.add(
		group( 'pointers', feet.map( ( foot ) => line( ...foot, PANEL.x, PANEL.y + 22, { stroke: C.dim, sw: 4, dash: '4 14' } ) ) ),
		INSTANCES.map( ( instance, k ) => group( `inst${ k }`, mesh( ( p ) => toWorld( instance, p ) ), { cls: 'inst' } ) ),
		group( 'giant', giant.map( ( node ) => box( node.box, { stroke: C.warn, sw: 4 } ) ) ),
		levels( top, 'top', C.sun ), levels( top2, 'next', C.sun ),
		box( reached[ 0 ].box, { id: 'reached', stroke: C.good, sw: 8 } ),
		group( 'through', bottom.map( ( node ) => path( f( corners( node.box ).map( ( corner ) => toWorld( found.instance, corner ) ) ), { stroke: C.bounce, sw: 4 } ) ) ),
		line( ...FROM, ...hit, { id: 'ray', stroke: C.ink, sw: 7, draw: true } ),
		circle( ...FROM, 13, { id: 'eye', fill: C.ink } ),
		circle( ...hit, 15, { id: 'hit', fill: C.ink, stroke: C.ground, sw: 4 } ),
	);

	// the names of the levels, and what is said of one hierarchy
	const note = ( id, x, y, label, fill, size = 50 ) => text( x, y, label, { id, size, weight: 700, fill } );

	d.add(
		note( 'top-name', AREA.x + 6, 468, 'TOP LEVEL', C.sun ), note( 'rebuilt', AREA.x + 330, 468, 'built again', C.ink, 46 ),
		note( 'copies', AREA.x + 20, 1010, 'every copy stored', C.warn ), note( 'frames', AREA.x + 20, 1090, 'rebuilt every frame', C.warn ),
	);

	// the mesh in its own space, with its hierarchy and the ray brought into it
	const start = nearest - 75, entry = [ found.from[ 0 ] + found.along[ 0 ] * start, found.from[ 1 ] + found.along[ 1 ] * start ];
	const origin = inPanel( [ 0, 0 ] ), axis = PANEL.unit * 0.62;

	d.add( group( 'panel', [
		rect( AREA.x, PANEL.y, AREA.w, PANEL.h, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		mesh( inPanel ),
		group( 'axes', [
			path( `M ${ origin[ 0 ] + axis } ${ origin[ 1 ] } H ${ origin[ 0 ] } V ${ origin[ 1 ] - axis }`, { stroke: C.ink, sw: 5 } ),
			circle( ...origin, 9, { fill: C.ink } ),
		] ),
		group( 'bottom', bottom.map( ( node ) => path( f( corners( node.box ).map( inPanel ) ), { cls: `bottom${ node.level }`, stroke: C.bounce, sw: node.level === 0 ? 6 : 4 } ) ) ),
		group( 'inside', [
			inside.map( ( step, k ) => path( f( corners( step.node.box ).map( inPanel ) ), { id: `in${ k }`, cls: 'in', stroke: step.hit ? C.good : C.warn, sw: 6 } ) ),
			line( ...inPanel( entry ), ...inPanel( local ), { id: 'ray2', stroke: C.ink, sw: 7, draw: true } ),
			circle( ...inPanel( local ), 15, { id: 'hit2', fill: C.ink, stroke: C.ground, sw: 4 } ),
		] ),
		note( 'bottom-name', 500, 1005, 'BOTTOM LEVEL', C.bounce ),
		note( 'once', 500, 1075, 'built once', C.ink, 46 ),
		note( 'space', 500, 1140, 'object space', C.dim, 46 ),
		note( 'same', 500, 1140, 'untouched', C.good, 46 ),
	] ) );

	if ( inPanel( entry ).some( ( c, i ) => c < [ AREA.x, PANEL.y ][ i ] + 8 || c > [ 490, PANEL.y + PANEL.h ][ i ] - 8 ) ) throw new Error( 'two-level-bvh: the ray in the space of the mesh leaves its panel.' );

	const moves = d.cue( 'and they move' ), giantAt = d.cue( 'One giant hierarchy' ), rebuilding = d.cue( 'and need rebuilding' ), two = d.cue( 'So split it' ), each = d.cue( 'Each distinct mesh' ), above = d.cue( 'Above them sits' ), leavesAt = d.cue( 'whose leaves are instances' ), pointer = d.cue( 'a transform and a pointer' ), ray = d.cue( 'A ray that reaches' ), moved = d.cue( 'is moved into' ), goes = d.cue( 'and continues inside' ), move = d.cue( 'Move an object' ), only = d.cue( 'only the top level' );

	tl.set( '#pointers, #giant, #next, #rebuilt, #copies, #frames, #space, #same', { opacity: 0 }, 0 );
	tl.set( '#ray, #ray2', { strokeDashoffset: 0 }, 0 );

	// the copies, and that they move
	tl.to( '#top, #reached, #through, #ray, #eye, #hit, #top-name, #panel', { opacity: 0, duration: 0.3 }, 0.4 );

	INSTANCES.forEach( ( _, k ) => tl.to( `#inst${ k }`, { keyframes: [ { x: k % 2 ? 22 : - 18, y: k % 3 ? - 14 : 16 }, { x: 0, y: 0 } ], duration: 1.6, ease: 'power1.inOut' }, moves - 0.3 ) );

	// one hierarchy over all of it
	tl.to( '#giant', { opacity: 1, duration: 0.4 }, giantAt );
	tl.to( '#copies', { opacity: 1, duration: 0.3 }, d.cue( 'would store the tree' ) );
	tl.to( '#frames', { opacity: 1, duration: 0.3 }, rebuilding );
	tl.to( '#giant, #copies, #frames', { opacity: 0, duration: 0.3 }, two );

	// the bottom level, in the space of the mesh
	tl.set( '#bottom path, #inside, #bottom-name, #once', { opacity: 0 }, each - 0.3 );
	tl.to( '.inst', { opacity: 0.35, duration: 0.3 }, each );
	tl.to( '#panel', { opacity: 1, duration: 0.3 }, each );
	tl.to( '.bottom0', { opacity: 1, duration: 0.3 }, d.cue( 'gets its own hierarchy' ) );
	tl.to( '.bottom1', { opacity: 1, duration: 0.3 }, d.cue( 'gets its own hierarchy' ) + 0.4 );
	tl.to( '.bottom2', { opacity: 1, duration: 0.3 }, d.cue( 'gets its own hierarchy' ) + 0.8 );
	tl.to( '#once', { opacity: 1, duration: 0.3 }, d.cue( 'built once' ) );
	tl.to( '#space', { opacity: 1, duration: 0.3 }, d.cue( 'in its own object space' ) );
	tl.pulse( '#axes', d.cue( 'in its own object space' ), { amount: 1.2 } );
	tl.to( '#bottom-name', { opacity: 1, duration: 0.3 }, d.cue( 'a bottom-level' ) );

	// the top level, over the instances
	tl.to( '.inst', { opacity: 1, duration: 0.3 }, above );
	tl.set( '#top rect', { opacity: 0 }, above - 0.1 );
	tl.to( '#top, #top-name', { opacity: 1, duration: 0.2 }, above );
	tl.to( '#top .inner', { opacity: 1, duration: 0.3, stagger: 0.12 }, above + 0.2 );
	tl.to( '#top .leaf', { opacity: 1, duration: 0.3, stagger: 0.08 }, leavesAt );
	tl.to( '#pointers', { opacity: 1, duration: 0.3 }, pointer );
	tl.to( '#space', { opacity: 0, duration: 0.3 }, pointer );

	// the ray, in the world and then in the space of the mesh
	tl.to( '#pointers', { opacity: 0, duration: 0.3 }, ray - 0.3 );
	tl.set( '#ray, #ray2', { strokeDashoffset: 1 }, ray - 0.3 );
	tl.set( '#hit2, .in', { opacity: 0 }, ray - 0.3 );
	tl.to( '#ray, #eye, #inside', { opacity: 1, duration: 0.2 }, ray - 0.2 );
	tl.to( '#ray', { strokeDashoffset: 1 - ( nearest - 150 ) / nearest, duration: 0.7, ease: 'power1.inOut' }, ray );
	tl.to( '#reached', { opacity: 1, duration: 0.2 }, ray + 0.7 );
	tl.to( '#ray2', { strokeDashoffset: 0.5, duration: 0.5, ease: 'power1.out' }, moved );
	tl.to( '.in', { opacity: 1, duration: 0.15, stagger: 0.45 / inside.length }, goes );
	tl.to( '#ray, #ray2', { strokeDashoffset: 0, duration: 0.35, ease: 'power1.inOut' }, goes + 0.15 );
	tl.to( '#hit, #hit2, #through', { opacity: 1, duration: 0.15 }, goes + 0.5 );

	// an instance moves: the top level again, and nothing else
	tl.to( '#ray, #eye, #hit, #reached, #through, #inside', { opacity: 0, duration: 0.2 }, move - 0.1 );
	tl.to( `#inst${ MOVED }`, { x: MOVE[ 0 ], y: MOVE[ 1 ], duration: 0.7, ease: 'power2.inOut' }, move );
	tl.to( '#top', { opacity: 0, duration: 0.3 }, only - 0.1 );
	tl.to( '#next, #rebuilt, #same', { opacity: 1, duration: 0.3 }, only );

	// back to the first picture
	tl.to( '#next, #rebuilt, #same', { opacity: 0, duration: 0.25 }, d.end - 0.1 );
	tl.to( `#inst${ MOVED }`, { x: 0, y: 0, duration: 0.3, ease: 'power2.inOut' }, d.end - 0.1 );
	tl.to( '#top, #ray, #eye, #hit, #reached, #through, #inside', { opacity: 1, duration: 0.25 }, d.end + 0.15 );

}
