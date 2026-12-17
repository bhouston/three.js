// A bounding volume hierarchy in two dimensions. Small triangles are scattered over the frame and a ray crosses them:
// first every triangle is tested. Then the hierarchy is built, top down: a box around everything, its triangles split
// at the median along the longer side of the box, and again until a box holds four. The ray is traced through it: a
// box it misses is skipped with all that is in it, a box it hits has its two children tested. The triangles, the
// tree, the traversal and both counts of tests are computed.

import { C, AREA, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const COUNT = 128, LEAF = 4; // triangles, and how many a box holds at most
const FIELD = { x: 112, y: 452, w: 856, h: 580 }; // where the triangles are
const RAY = { from: [ 96, 684 ], angle: 44 }; // where the ray starts, and its direction in degrees
const TREE = { y: 1068, step: 25 }; // the tree under the picture: its first row, and the distance between rows

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

function triangles() {

	const random = mulberry32( 4 );

	return Array.from( { length: COUNT }, () => {

		const cx = FIELD.x + random() * FIELD.w, cy = FIELD.y + ( 1 - random() ) * FIELD.h, turn = random() * 6.28, r = 15 + random() * 9;
		return [ 0, 1, 2 ].map( ( k ) => [ cx + r * Math.cos( turn + k * 2.094 ), cy - r * Math.sin( turn + k * 2.094 ) ] );

	} );

}

// The box of some triangles: [ left, top, right, bottom ].
function bounds( tris ) {

	const xs = tris.flat().map( ( p ) => p[ 0 ] ), ys = tris.flat().map( ( p ) => p[ 1 ] );
	return [ Math.min( ...xs ), Math.min( ...ys ), Math.max( ...xs ), Math.max( ...ys ) ];

}

// Top down: the triangles of a box are split at the median of their middles, along the longer side of the box.
function build( tris, ids, level, nodes ) {

	const box = bounds( ids.map( ( id ) => tris[ id ] ) ), node = { index: nodes.length, level, ids, box };

	nodes.push( node );

	if ( ids.length > LEAF ) {

		const axis = box[ 2 ] - box[ 0 ] >= box[ 3 ] - box[ 1 ] ? 0 : 1, middle = ( id ) => ( tris[ id ][ 0 ][ axis ] + tris[ id ][ 1 ][ axis ] + tris[ id ][ 2 ][ axis ] ) / 3;
		const sorted = [ ...ids ].sort( ( a, b ) => middle( a ) - middle( b ) ), half = sorted.length / 2;

		node.children = [ build( tris, sorted.slice( 0, half ), level + 1, nodes ), build( tris, sorted.slice( half ), level + 1, nodes ) ];

	}

	return node;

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

export default function ( d ) {

	const { tl } = d, tris = triangles(), nodes = [], root = build( tris, tris.map( ( _, i ) => i ), 0, nodes );
	const depth = Math.max( ...nodes.map( ( node ) => node.level ) ), leaves = nodes.filter( ( node ) => ! node.children );

	// a box is drawn, and tested, a little larger the higher it is in the tree, so that nested boxes do not share edges
	for ( const node of nodes ) {

		const pad = 2 + 3 * ( depth - node.level );
		node.box = [ node.box[ 0 ] - pad, node.box[ 1 ] - pad, node.box[ 2 ] + pad, node.box[ 3 ] + pad ];

	}

	// the ray through the tree
	const angle = RAY.angle * Math.PI / 180, direction = [ Math.cos( angle ), Math.sin( angle ) ], steps = [];
	let nearest = Infinity, found = - 1, tested = 0;

	( function visit( node, skipped ) {

		if ( skipped ) {

			node.skipped = steps.length - 1; // the step that skipped it
			if ( node.children ) node.children.forEach( ( child ) => visit( child, true ) );
			return;

		}

		const hit = crosses( RAY.from, direction, node.box );

		steps.push( { node, hit } );
		node.step = steps.length - 1;

		if ( ! hit ) node.skipped = node.step;

		if ( node.children ) node.children.forEach( ( child ) => visit( child, ! hit ) );
		else if ( hit ) for ( const id of node.ids ) {

			const t = meets( RAY.from, direction, tris[ id ] );

			tested ++;
			if ( t < nearest ) [ nearest, found ] = [ t, id ];

		}

	} )( root, false );

	// every triangle
	const brute = tris.map( ( tri ) => meets( RAY.from, direction, tri ) ), first = brute.indexOf( Math.min( ...brute ) );
	const million = 2 * Math.ceil( Math.log2( 1e6 / LEAF ) ); // two box tests a level, down a tree over a million triangles

	if ( leaves.some( ( leaf ) => leaf.ids.length > LEAF ) || nodes.length !== 2 * leaves.length - 1 ) throw new Error( 'bvh: the tree is not a binary tree with a few triangles in each leaf.' );
	if ( found === - 1 || found !== first ) throw new Error( 'bvh: the tree does not find the triangle that testing them all finds.' );
	if ( ( steps.length + tested ) * 3 > COUNT ) throw new Error( `bvh: ${ steps.length } box tests and ${ tested } triangle tests are not few beside ${ COUNT }.` );
	if ( million < 24 || million > 60 ) throw new Error( 'bvh: a million triangles are not a few dozen box tests.' );

	console.log( `bvh: ${ COUNT } triangles, ${ nodes.length } boxes, ${ steps.length } box tests and ${ tested } triangle tests; down a tree over a million triangles, ${ million } box tests.` );

	const target = [ RAY.from[ 0 ] + direction[ 0 ] * nearest, RAY.from[ 1 ] + direction[ 1 ] * nearest ];
	const box = ( [ x0, y0, x1, y1 ], opts ) => rect( x0, y0, x1 - x0, y1 - y0, { rx: 5, ...opts } );

	// the triangles, a group for each leaf, and the boxes
	d.add(
		leaves.map( ( leaf ) => group( `leaf${ leaf.index }`, leaf.ids.map( ( id ) => polygon( tris[ id ], { fill: C.dim, cls: 'tri' } ) ) ) ),
		nodes.map( ( node ) => box( node.box, { id: `b${ node.index }`, cls: `b lv${ node.level }`, stroke: C.bounce, sw: node.level === 0 ? 6 : 4 } ) ),
		steps.map( ( step, k ) => box( step.node.box, step.hit ? { id: `v${ k }`, cls: 'v', stroke: C.good, sw: 6 } : { id: `v${ k }`, cls: 'v', stroke: C.warn, sw: 6, fill: C.warn, 'fill-opacity': 0.12 } ) ),
		group( 'hit', [ polygon( tris[ found ], { fill: C.sun, stroke: C.sun, sw: 6, 'stroke-linejoin': 'round' } ), circle( ...target, 34, { fill: 'none', stroke: C.sun, sw: 6 } ) ] ),
		line( ...RAY.from, target[ 0 ] + direction[ 0 ] * 160, target[ 1 ] + direction[ 1 ] * 160, { id: 'beyond', stroke: C.sun, sw: 5, dash: '4 16' } ),
		line( ...RAY.from, ...target, { id: 'ray', stroke: C.sun, sw: 7 } ),
		circle( ...RAY.from, 13, { fill: C.sun } ),
	);

	// the tree: leaves in the order they are reached, a parent over the middle of its children
	let column = 0;

	( function place( node ) {

		if ( node.children ) node.children.forEach( place );

		node.at = [ node.children ? ( node.children[ 0 ].at[ 0 ] + node.children[ 1 ].at[ 0 ] ) / 2 : AREA.x + 10 + ( column ++ + 0.5 ) * ( AREA.w - 20 ) / leaves.length, TREE.y + node.level * TREE.step ];

	} )( root );

	d.add( group( 'tree', [
		nodes.filter( ( node ) => node.children ).map( ( node ) => node.children.map( ( child ) => line( ...node.at, ...child.at, { stroke: C.faint, sw: 4, cls: `tn${ child.level }` } ) ) ),
		nodes.map( ( node ) => circle( ...node.at, 8, { id: `n${ node.index }`, fill: C.bounce, cls: `tn${ node.level }` } ) ),
	] ) );

	// the two counts
	const count = ( id, x, name, value, fill ) => group( id, [
		rect( x, 1096, 430, 96, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		text( x + 24, 1160, name, { size: 42, weight: 700 } ),
		text( x + 408, 1164, value, { id: id + '-n', size: 62, weight: 700, anchor: 'end', fill } ),
	] );

	d.add( count( 'all', AREA.x, 'test all', COUNT, C.warn ), count( 'few', AREA.x + 470, 'with boxes', steps.length + tested, C.good ) );

	const all = d.cue( 'Testing them all' ), boxes = d.cue( 'So put the triangles' ), one = d.cue( 'One box around' ), split = d.cue( 'Split its contents' ), again = d.cue( 'Split those again' ), until = d.cue( 'until every box' ), tree = d.cue( 'That tree is' ), trace = d.cue( 'To trace a ray' ), top = d.cue( 'test the top box' ), misses = d.cue( 'If the ray misses' ), last = d.cue( 'A million triangles become' );
	const dimmed = leaves.filter( ( leaf ) => leaf.skipped !== undefined ).map( ( leaf ) => `#leaf${ leaf.index }` ).join( ', ' );

	tl.set( '.b, #tree, #beyond', { opacity: 0 }, 0 );
	tl.set( dimmed, { opacity: 0.3 }, 0 );

	// every triangle is tested
	tl.to( '.v, #hit, #few', { opacity: 0, duration: 0.3 }, 0.4 );
	tl.to( dimmed, { opacity: 1, duration: 0.3 }, 0.4 );
	tl.to( '#beyond', { opacity: 1, duration: 0.3 }, 0.4 );
	tl.set( '#all-n', { textContent: 0 }, 0.7 );
	tl.to( '.tri', { keyframes: [ { fill: C.warn, duration: 0.1 }, { fill: C.dim, duration: 0.25 } ], stagger: 1.3 / COUNT }, all );
	tl.to( '#all-n', { textContent: COUNT, duration: 1.3, ease: 'none', snap: { textContent: 1 } }, all );
	tl.to( '#hit', { opacity: 1, duration: 0.2 }, all + 1.4 );

	// the boxes, a level at a time
	tl.to( '#all, #hit', { opacity: 0, duration: 0.3 }, boxes );
	tl.to( '#tree', { opacity: 1, duration: 0.1 }, one - 0.2 );

	const levels = [ one, split, again, d.cue( 'and again' ), until, until + 0.8 ];

	if ( levels.length !== depth + 1 ) throw new Error( 'bvh: the tree is not as deep as the narration splits it.' );

	tl.set( Array.from( { length: depth }, ( _, k ) => `.tn${ k + 1 }` ).join( ', ' ), { opacity: 0 }, 0 );

	levels.forEach( ( at, level ) => {

		tl.to( `.lv${ level }`, { opacity: 1, duration: 0.3, stagger: 0.3 / 2 ** level }, at );
		if ( level > 0 ) tl.to( `.tn${ level }`, { opacity: 1, duration: 0.3 }, at );
		if ( level > 0 ) tl.to( `.lv${ level - 1 }`, { opacity: 0.3, duration: 0.3 }, at );

	} );

	tl.pulse( '#tree', tree + 0.2, { amount: 1.05 } );

	// the ray through them
	tl.to( '.b', { opacity: 0.12, duration: 0.3 }, trace );
	tl.to( '#tree circle', { fill: C.faint, duration: 0.3 }, trace );

	const beat = ( last - 0.7 - misses ) / ( steps.length - 1 );

	steps.forEach( ( step, k ) => {

		const at = k === 0 ? top : misses + ( k - 1 ) * beat, under = leaves.filter( ( leaf ) => leaf.skipped === k ).map( ( leaf ) => `#leaf${ leaf.index }` ).join( ', ' );

		tl.to( `#v${ k }`, { opacity: 1, duration: 0.15 }, at );
		tl.to( `#n${ step.node.index }`, { fill: step.hit ? C.good : C.warn, attr: { r: 11 }, duration: 0.15 }, at );

		if ( under !== '' ) tl.to( under, { opacity: 0.3, duration: 0.2 }, at );
		if ( step.hit && step.node.ids.includes( found ) && ! step.node.children ) tl.to( '#hit', { opacity: 1, duration: 0.2 }, at + 0.15 );

	} );

	// the counts: this is the first picture again
	tl.to( '#tree, .b, #beyond', { opacity: 0, duration: 0.3 }, last - 0.3 );
	tl.to( '#all, #few', { opacity: 1, duration: 0.3 }, last );

}
