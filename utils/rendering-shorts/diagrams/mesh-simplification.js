// Mesh simplification by edge collapses, ordered by the quadric error metric of Garland and Heckbert: a plain with a
// sharp ridge, as a grid of triangles, is collapsed one edge at a time, always the cheapest, to a tenth of its triangles.
// Between the two meshes: one collapse on a small patch, then a vertex with its planes seen from the side and the squared
// distances of a new position to them, then the cost of the edges of the mesh. The quadrics, the costs, the positions of
// the new vertices and every mesh of the run are computed.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const NX = 14, NY = 10, WIDE = 1.4, CREST = 0.6, FOOT = 0.4, LONG = 1.1; // the grid, and the ridge on it
const KEEP = 0.1; // the part of the triangles that is kept
const BORDER = 1000; // the weight of the planes that hold the border in place: large, as the paper has it
const S = 255, SHEAR = 0.3, DEPTH = 0.42, UP = 0.95; // the oblique view
const LIGHT = [ - 0.6, - 0.2, 0.6 ], CLAY = [ 236, 230, 218 ];
const FRAMES = 14; // the meshes of the run that are drawn

const sub = ( a, b ) => a.map( ( v, i ) => v - b[ i ] ), dot = ( a, b ) => a.reduce( ( s, v, i ) => s + v * b[ i ], 0 );
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const unit = ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) );
const key = ( a, b ) => a < b ? a + ',' + b : b + ',' + a;
const f = ( v ) => v.toFixed( 1 );

// The height of the ground: a ridge like a tent, highest in its middle, on a plain that rolls a little.
const height = ( x, y ) => CREST * Math.max( 0, 1 - ( x / LONG ) ** 2 ) * Math.max( 0, 1 - Math.abs( y ) / FOOT ) + 0.012 * Math.sin( 2.1 * x + 1 ) * Math.cos( 1.7 * y );

function grid() {

	const points = [], faces = [];

	for ( let j = 0; j <= NY; j ++ ) for ( let i = 0; i <= NX; i ++ ) {

		const x = WIDE * ( 2 * i / NX - 1 ), y = 2 * j / NY - 1;
		points.push( [ x, y, height( x, y ) ] );

	}

	for ( let j = 0; j < NY; j ++ ) for ( let i = 0; i < NX; i ++ ) {

		const a = j * ( NX + 1 ) + i, b = a + 1, c = a + NX + 2, e = a + NX + 1;
		faces.push( [ a, b, c ], [ a, c, e ] );

	}

	return { points, faces };

}

// A quadric: the ten numbers of a symmetric matrix that give the sum of the squared distances of a point to planes.
const quadric = ( [ a, b, c, e ], weight = 1 ) => [ a * a, a * b, a * c, a * e, b * b, b * c, b * e, c * c, c * e, e * e ].map( ( v ) => v * weight );
const errorAt = ( q, [ x, y, z ] ) => q[ 0 ] * x * x + 2 * q[ 1 ] * x * y + 2 * q[ 2 ] * x * z + 2 * q[ 3 ] * x + q[ 4 ] * y * y + 2 * q[ 5 ] * y * z + 2 * q[ 6 ] * y + q[ 7 ] * z * z + 2 * q[ 8 ] * z + q[ 9 ];

// The point where a quadric is least, or null where there is no single such point.
function least( q ) {

	const det = ( m ) => m[ 0 ] * ( m[ 4 ] * m[ 8 ] - m[ 5 ] * m[ 7 ] ) - m[ 1 ] * ( m[ 3 ] * m[ 8 ] - m[ 5 ] * m[ 6 ] ) + m[ 2 ] * ( m[ 3 ] * m[ 7 ] - m[ 4 ] * m[ 6 ] );
	const m = [ q[ 0 ], q[ 1 ], q[ 2 ], q[ 1 ], q[ 4 ], q[ 5 ], q[ 2 ], q[ 5 ], q[ 7 ] ], r = [ - q[ 3 ], - q[ 6 ], - q[ 8 ] ], whole = det( m );

	if ( Math.abs( whole ) < 1e-10 ) return null;

	return [ 0, 1, 2 ].map( ( column ) => det( m.map( ( v, i ) => i % 3 === column ? r[ Math.floor( i / 3 ) ] : v ) ) / whole );

}

/**
 * Collapses the cheapest edge of a mesh until it has `target` triangles. Calls `each( mesh, edge, costs )` before every collapse
 * and once more at the end, with the edge that is collapsed next and the cost of every edge.
 */
function simplify( { points, faces }, target, each ) {

	points = points.map( ( p ) => [ ...p ] ); faces = faces.map( ( face ) => [ ...face ] );

	const normalOf = ( [ a, b, c ], at = points ) => unit( cross( sub( at[ b ], at[ a ] ), sub( at[ c ], at[ a ] ) ) );
	const edgesOf = () => {

		const edges = new Map();

		for ( const face of faces ) face.forEach( ( a, i ) => {

			const b = face[ ( i + 1 ) % 3 ], k = key( a, b );
			if ( ! edges.has( k ) ) edges.set( k, { a: Math.min( a, b ), b: Math.max( a, b ), faces: [] } );
			edges.get( k ).faces.push( face );

		} );

		return [ ...edges.values() ];

	};

	// each vertex starts with the planes of its triangles, and a vertex of the border with a plane that stands on the border
	const quadrics = points.map( () => new Array( 10 ).fill( 0 ) ), give = ( id, q ) => q.forEach( ( v, i ) => ( quadrics[ id ][ i ] += v ) );

	for ( const face of faces ) {

		const n = normalOf( face ), q = quadric( [ ...n, - dot( n, points[ face[ 0 ] ] ) ] );
		face.forEach( ( id ) => give( id, q ) );

	}

	for ( const edge of edgesOf().filter( ( edge ) => edge.faces.length === 1 ) ) {

		const n = unit( cross( sub( points[ edge.b ], points[ edge.a ] ), normalOf( edge.faces[ 0 ] ) ) ), q = quadric( [ ...n, - dot( n, points[ edge.a ] ) ], BORDER );
		give( edge.a, q ); give( edge.b, q );

	}

	for ( ;; ) {

		const edges = edgesOf(), border = new Set( edges.filter( ( edge ) => edge.faces.length === 1 ).flatMap( ( edge ) => [ edge.a, edge.b ] ) );
		const around = new Map();

		for ( const face of faces ) for ( const id of face ) around.set( id, [ ...( around.get( id ) ?? [] ), face ] );

		for ( const edge of edges ) {

			const { a, b } = edge, q = quadrics[ a ].map( ( v, i ) => v + quadrics[ b ][ i ] ), middle = points[ a ].map( ( v, i ) => ( v + points[ b ][ i ] ) / 2 );
			let to = least( q );

			// without a single best point, or with one that is far from the edge, the best of its ends and its middle
			if ( to === null || Math.hypot( ...sub( to, middle ) ) > Math.hypot( ...sub( points[ a ], points[ b ] ) ) ) to = [ points[ a ], points[ b ], middle ].reduce( ( best, p ) => errorAt( q, p ) < errorAt( q, best ) ? p : best );

			edge.to = to; edge.q = q; edge.cost = Math.max( 0, errorAt( q, to ) );

			// a collapse must leave a surface: the ends share only the corners across the edge, and no triangle turns over
			const ring = ( id ) => new Set( around.get( id ).flat().filter( ( other ) => other !== id ) ), shared = [ ...ring( a ) ].filter( ( id ) => ring( b ).has( id ) );
			const moved = points.map( ( p, id ) => id === a || id === b ? to : p );

			edge.valid = shared.length === edge.faces.length && ! ( edge.faces.length === 2 && border.has( a ) && border.has( b ) )
				&& [ ...around.get( a ), ...around.get( b ) ].filter( ( face ) => ! edge.faces.includes( face ) ).every( ( face ) => dot( normalOf( face ), normalOf( face, moved ) ) > 0.2 );

		}

		const next = edges.filter( ( edge ) => edge.valid ).reduce( ( best, edge ) => best === null || edge.cost < best.cost ? edge : best, null ); // ponytail: a scan of every edge for each collapse; a heap when a mesh is large

		each( { points: points.map( ( p ) => [ ...p ] ), faces: faces.map( ( face ) => [ ...face ] ) }, faces.length > target ? next : null, edges );

		if ( faces.length <= target || next === null ) return;

		// the two ends become one vertex, which keeps the planes of both
		points[ next.a ] = next.to; quadrics[ next.a ] = next.q;
		faces = faces.filter( ( face ) => ! next.faces.includes( face ) ).map( ( face ) => face.map( ( id ) => id === next.b ? next.a : id ) );

	}

}

export default function ( d ) {

	const { tl } = d, start = grid(), target = Math.floor( start.faces.length * KEEP ), run = [];
	let costs;

	simplify( start, target, ( mesh, edge, edges ) => {

		costs ??= edges;
		run.push( { ...mesh, edge } );

	} );

	const last = run[ run.length - 1 ];

	if ( last.faces.length > start.faces.length * KEEP ) throw new Error( 'mesh-simplification: ninety percent of the triangles are not removed.' );
	if ( run.some( ( step, i ) => i > 0 && ! [ 1, 2 ].includes( run[ i - 1 ].faces.length - step.faces.length ) ) ) throw new Error( 'mesh-simplification: a collapse does not remove one or two triangles.' );

	// the shape is kept: how far the simplified surface is, up or down, from each vertex of the first mesh
	const lift = ( [ x, y ] ) => {

		for ( const face of last.faces ) {

			const [ a, b, c ] = face.map( ( id ) => last.points[ id ] ), area = ( b[ 0 ] - a[ 0 ] ) * ( c[ 1 ] - a[ 1 ] ) - ( b[ 1 ] - a[ 1 ] ) * ( c[ 0 ] - a[ 0 ] );
			const u = ( ( b[ 0 ] - x ) * ( c[ 1 ] - y ) - ( b[ 1 ] - y ) * ( c[ 0 ] - x ) ) / area, v = ( ( c[ 0 ] - x ) * ( a[ 1 ] - y ) - ( c[ 1 ] - y ) * ( a[ 0 ] - x ) ) / area, w = 1 - u - v;

			if ( Math.min( u, v, w ) >= - 1e-3 ) return u * a[ 2 ] + v * b[ 2 ] + w * c[ 2 ]; // the border may have moved by a hair

		}

		throw new Error( 'mesh-simplification: the simplified mesh does not cover the first.' );

	};

	const off = start.points.map( ( p ) => Math.abs( lift( p ) - p[ 2 ] ) ), rms = Math.sqrt( off.reduce( ( sum, v ) => sum + v * v, 0 ) / off.length );

	if ( rms > 0.05 * CREST ) throw new Error( `mesh-simplification: the shape is not kept (${ ( rms / CREST ).toFixed( 3 ) } of the height of the ridge).` );

	// flat areas are cheap and the ridge is not: the edges of the plain against those that touch the ridge
	const onRidge = ( [ x, y ] ) => Math.abs( y ) < FOOT + 1e-9 && Math.abs( x ) < LONG + 2 * WIDE / NX, mean = ( list ) => list.reduce( ( sum, v ) => sum + v, 0 ) / list.length;
	const plain = costs.filter( ( edge ) => ! onRidge( start.points[ edge.a ] ) && ! onRidge( start.points[ edge.b ] ) ), ridge = costs.filter( ( edge ) => ! plain.includes( edge ) );
	const cheap = mean( plain.map( ( edge ) => edge.cost ) ), dear = mean( ridge.map( ( edge ) => edge.cost ) );

	if ( cheap * 20 > dear ) throw new Error( 'mesh-simplification: the edges of the plain are not much cheaper than those of the ridge.' );

	// drawing a mesh, the far triangles first
	const light = unit( LIGHT ), at = ( cy ) => ( [ x, y, z ] ) => [ 540 + S * ( x + SHEAR * y ), cy - S * ( DEPTH * y + UP * z ) ];
	const front = ( p ) => ( p[ 1 ][ 0 ] - p[ 0 ][ 0 ] ) * ( p[ 2 ][ 1 ] - p[ 0 ][ 1 ] ) - ( p[ 1 ][ 1 ] - p[ 0 ][ 1 ] ) * ( p[ 2 ][ 0 ] - p[ 0 ][ 0 ] ) < 0;

	const draw = ( { points, faces }, cy ) => [ ...faces ].sort( ( a, b ) => b.reduce( ( s, id ) => s + points[ id ][ 1 ], 0 ) - a.reduce( ( s, id ) => s + points[ id ][ 1 ], 0 ) ).map( ( face ) => {

		const corners = face.map( ( id ) => points[ id ] ), tone = Math.pow( 0.18 + 0.82 * Math.max( 0, dot( unit( cross( sub( corners[ 1 ], corners[ 0 ] ), sub( corners[ 2 ], corners[ 0 ] ) ) ), light ) ), 1 / 2.2 );
		return polygon( corners.map( at( cy ) ), { fill: `rgb(${ CLAY.map( ( c ) => Math.round( c * tone ) ).join( ',' ) })`, stroke: C.ground, sw: 4, 'stroke-linejoin': 'round' } );

	} );

	const TOP = 700, LOW = 1040, word = ( x, y, content, opts = {} ) => text( x, y, content, { size: 44, weight: 700, anchor: 'middle', ...opts } );

	d.add(
		draw( start, TOP ),
		word( 540, TOP + 152, `${ start.faces.length } triangles`, { fill: C.dim } ),
	);

	// the cost of the edges that are seen, from cheap to dear
	const mixed = ( a, b, t ) => `rgb(${ [ 1, 3, 5 ].map( ( i ) => Math.round( parseInt( a.slice( i, i + 2 ), 16 ) * ( 1 - t ) + parseInt( b.slice( i, i + 2 ), 16 ) * t ) ).join( ',' ) })`;
	const most = Math.max( ...costs.map( ( edge ) => edge.cost ) ), seen = ( edge, mesh ) => edge.faces.some( ( face ) => front( face.map( ( id ) => at( 0 )( mesh.points[ id ] ) ) ) );
	const heat = ( list, cls ) => list.filter( ( edge ) => seen( edge, start ) ).map( ( edge ) => {

		const t = Math.pow( edge.cost / most, 0.25 ); // the costs span many orders of magnitude
		return line( ...at( TOP )( start.points[ edge.a ] ), ...at( TOP )( start.points[ edge.b ] ), { stroke: mixed( C.good, C.warn, t ), sw: 5 + 4 * t, cls } );

	} );

	const BAR = { x: 300, w: 640 };

	d.add(
		group( 'costs', [ heat( plain, 'plain' ), heat( ridge, 'ridge' ) ] ),
		group( 'bars', [
			group( 'bar-plain', [ word( BAR.x - 24, 975, 'flat', { anchor: 'end', fill: C.good } ), rect( BAR.x, 937, Math.max( 6, BAR.w * cheap / dear ), 50, { fill: C.good } ) ] ),
			group( 'bar-ridge', [ word( BAR.x - 24, 1075, 'sharp', { anchor: 'end', fill: C.warn } ), rect( BAR.x, 1037, BAR.w, 50, { fill: C.warn } ) ] ),
			word( BAR.x + BAR.w / 2, 1165, 'cost of an edge', { fill: C.dim, size: 40 } ),
		] ),
	);

	// the run: some of its meshes, each with the edge that is collapsed next, and the last
	const picked = Array.from( { length: FRAMES }, ( _, i ) => Math.round( i * ( run.length - 1 ) / ( FRAMES - 1 ) ) );

	d.add( picked.map( ( index, i ) => {

		const step = run[ index ], mark = step.edge && seen( step.edge, step ) ? line( ...at( LOW )( step.points[ step.edge.a ] ), ...at( LOW )( step.points[ step.edge.b ] ), { stroke: C.sun, sw: 10 } ) : '';
		return group( 'step' + i, [ draw( step, LOW ), mark, word( 540, LOW + 155, `${ step.faces.length } triangles`, { fill: C.sun } ) ], { cls: i === FRAMES - 1 ? undefined : 'step' } );

	} ) );

	// one collapse, on a patch: the ends of an edge become one vertex and its two triangles are gone
	const PATCH = { x: 400, y: 1025, s: 160 }, spot = ( [ x, y ] ) => [ PATCH.x + x * PATCH.s, PATCH.y - y * PATCH.s ];
	const A = [ - 0.5, 0 ], B = [ 0.5, 0 ], M = [ 0, 0 ], rim = { t: [ 0, 0.9 ], tl: [ - 1.1, 0.8 ], l: [ - 1.6, 0 ], bl: [ - 1.1, - 0.8 ], b: [ 0, - 0.9 ], br: [ 1.1, - 0.8 ], r: [ 1.6, 0 ], tr: [ 1.1, 0.8 ] };
	const fan = [[ A, rim.t, rim.tl ], [ A, rim.tl, rim.l ], [ A, rim.l, rim.bl ], [ A, rim.bl, rim.b ], [ B, rim.tr, rim.t ], [ B, rim.r, rim.tr ], [ B, rim.br, rim.r ], [ B, rim.b, rim.br ]], gone = [[ A, B, rim.t ], [ B, A, rim.b ]];
	const flat = ( corners, merged ) => corners.map( ( p ) => spot( merged && ( p === A || p === B ) ? M : p ).map( f ).join( ',' ) ).join( ' ' );
	const tile = ( corners, id, fill ) => `<polygon id="${ id }" points="${ flat( corners, false ) }" fill="${ fill }" stroke="${ C.ground }" stroke-width="5" stroke-linejoin="round" />`;
	const moves = [ ...fan.map( ( corners, i ) => [ '#fan' + i, corners ] ), ...gone.map( ( corners, i ) => [ '#gone' + i, corners ] ) ];

	d.add( group( 'patch', [
		fan.map( ( corners, i ) => tile( corners, 'fan' + i, `rgb(${ CLAY.map( ( c ) => Math.round( c * 0.8 ) ).join( ',' ) })` ) ),
		gone.map( ( corners, i ) => tile( corners, 'gone' + i, C.warn ) ),
		`<line id="edge" x1="${ f( spot( A )[ 0 ] ) }" y1="${ PATCH.y }" x2="${ f( spot( B )[ 0 ] ) }" y2="${ PATCH.y }" stroke="${ C.sun }" stroke-width="12" stroke-linecap="round" />`,
		group( 'others', [[ A, rim.tl ], [ B, rim.r ], [ A, rim.b ]].map( ( [ p, q ] ) => line( ...spot( p ), ...spot( q ), { stroke: C.sun, sw: 12, cls: 'other' } ) ) ),
		circle( ...spot( A ), 18, { id: 'endA', fill: C.sun, stroke: C.ground, sw: 5 } ), circle( ...spot( B ), 18, { id: 'endB', fill: C.sun, stroke: C.ground, sw: 5 } ),
		word( 720, 1000, '−2', { id: 'minus', anchor: 'start', fill: C.warn, size: 90 } ), word( 720, 1070, 'triangles', { id: 'minus2', anchor: 'start', fill: C.warn } ),
		word( 720, 1000, 'which edge?', { id: 'which', anchor: 'start', fill: C.sun } ), word( 720, 1070, 'where to?', { id: 'where', anchor: 'start', fill: C.sun } ),
	] ) );

	d.add( group( 'name', [ word( 100, 930, 'quadric error', { anchor: 'start', fill: C.sun, size: 46 } ), word( 100, 984, 'metric', { anchor: 'start', fill: C.sun, size: 46 } ) ] ) );

	// a vertex seen from the side, with the planes of its two triangles, and a new position with its distance to each
	const V = [ 430, 1060 ], ends = [[ 130, 1170 ], [ 760, 1150 ]], N = [ 520, 930 ];
	const planes = ends.map( ( end ) => {

		const u = unit( sub( end, V ) ), along = dot( sub( N, V ), u ), foot = [ V[ 0 ] + u[ 0 ] * along, V[ 1 ] + u[ 1 ] * along ], away = Math.hypot( ...sub( N, foot ) );
		return { end, u, foot, away };

	} );

	if ( planes.some( ( plane ) => Math.abs( Math.abs( ( N[ 0 ] - V[ 0 ] ) * plane.u[ 1 ] - ( N[ 1 ] - V[ 1 ] ) * plane.u[ 0 ] ) - plane.away ) > 1e-9 ) ) throw new Error( 'mesh-simplification: a distance to a plane is not perpendicular to it.' );

	d.add( group( 'side', [
		group( 'planes', [
			planes.map( ( { u } ) => line( V[ 0 ] - u[ 0 ] * 150, V[ 1 ] - u[ 1 ] * 150, V[ 0 ] + u[ 0 ] * 350, V[ 1 ] + u[ 1 ] * 350, { stroke: C.bounce, sw: 5, dash: '6 16' } ) ),
			word( 890, 1120, 'planes', { fill: C.bounce } ),
		] ),
		planes.map( ( { end } ) => line( ...V, ...end, { stroke: C.ink, sw: 9 } ) ),
		circle( ...V, 18, { fill: C.sun, stroke: C.ground, sw: 5 } ),
		group( 'squares', [
			planes.map( ( { u, foot, away } ) => {

				const k = away; // each square on the far side of its distance from the vertex
				return [
					polygon( [ N, foot, [ foot[ 0 ] + u[ 0 ] * k, foot[ 1 ] + u[ 1 ] * k ], [ N[ 0 ] + u[ 0 ] * k, N[ 1 ] + u[ 1 ] * k ]], { fill: C.warn, 'fill-opacity': 0.35, stroke: C.warn, sw: 4, 'stroke-linejoin': 'round' } ),
					line( ...N, ...foot, { stroke: C.warn, sw: 8 } ),
				];

			} ),
			circle( ...N, 16, { fill: C.ink, stroke: C.ground, sw: 5 } ),
			word( 800, 940, 'error', { fill: C.warn, anchor: 'start', size: 50 } ),
		] ),
		path( `M ${ f( V[ 0 ] + 22 ) } ${ f( V[ 1 ] - 22 ) } L ${ f( N[ 0 ] - 18 ) } ${ f( N[ 1 ] + 16 ) }`, { id: 'shift', stroke: C.dim, sw: 5, dash: '4 12' } ),
	] ) );

	const one = d.cue( 'One edge at a time' ), collapsing = d.cue( 'Collapsing an edge' ), vanish = d.cue( 'and two triangles vanish' ), question = d.cue( 'The question is' ), where = d.cue( 'and where to put' );
	const answer = d.cue( 'The answer is' ), remembers = d.cue( 'Each vertex remembers' ), squared = d.cue( 'and the error is' ), flatAreas = d.cue( 'Flat areas' ), sharp = d.cue( 'Sharp features' ), always = d.cue( 'Always collapse' );
	const fade = { duration: 0.35 };

	tl.set( '.step, #costs, .plain, .ridge, #bars, #bar-plain, #bar-ridge, #patch, .other, #minus, #minus2, #which, #where, #side, #planes, #squares, #shift, #name', { opacity: 0 }, 0 );

	// one collapse
	tl.to( `#step${ FRAMES - 1 }`, { opacity: 0, ...fade }, one - 0.2 );
	tl.to( '#patch', { opacity: 1, ...fade }, one );
	tl.pulse( '#edge', one + 0.4, { amount: 1.15 } );

	const merge = { duration: Math.min( 1.3, vanish - collapsing - 0.2 ), ease: 'power2.inOut' };

	moves.forEach( ( [ selector, corners ] ) => tl.to( selector, { attr: { points: flat( corners, true ) }, ...merge }, collapsing + 0.3 ) );
	tl.to( '#edge', { attr: { x1: spot( M )[ 0 ], x2: spot( M )[ 0 ] }, ...merge }, collapsing + 0.3 );
	tl.to( '#endA, #endB', { attr: { cx: spot( M )[ 0 ] }, ...merge }, collapsing + 0.3 );
	tl.to( '#minus, #minus2', { opacity: 1, ...fade }, vanish );

	// which edge, and where: the patch again, whole
	tl.to( '#minus, #minus2', { opacity: 0, duration: 0.2 }, question - 0.3 );
	moves.forEach( ( [ selector, corners ] ) => tl.to( selector, { attr: { points: flat( corners, false ) }, duration: 0.3 }, question - 0.3 ) );
	tl.to( '#edge', { attr: { x1: spot( A )[ 0 ], x2: spot( B )[ 0 ] }, duration: 0.3 }, question - 0.3 );
	tl.to( '#endA', { attr: { cx: spot( A )[ 0 ] }, duration: 0.3 }, question - 0.3 );
	tl.to( '#endB', { attr: { cx: spot( B )[ 0 ] }, duration: 0.3 }, question - 0.3 );
	tl.to( '#gone0, #gone1', { fill: `rgb(${ CLAY.map( ( c ) => Math.round( c * 0.8 ) ).join( ',' ) })`, duration: 0.3 }, question - 0.3 );
	tl.to( '#which', { opacity: 1, ...fade }, d.cue( 'which edge' ) );
	tl.to( '.other', { opacity: 1, duration: 0.25, stagger: 0.2 }, d.cue( 'which edge' ) );
	tl.to( '#where', { opacity: 1, ...fade }, where );
	tl.pulse( '#endA, #endB', where + 0.2, { amount: 1.5 } );

	// the quadric error metric: the planes of a vertex, and the squared distances to them
	tl.to( '#patch', { opacity: 0, ...fade }, answer - 0.3 );
	tl.to( '#name', { opacity: 1, ...fade }, answer );
	tl.to( '#side', { opacity: 1, ...fade }, remembers );
	tl.to( '#planes', { opacity: 1, ...fade }, d.cue( 'the planes of' ) );
	tl.to( '#squares, #shift', { opacity: 1, ...fade }, squared );

	// the cost of the edges of the mesh
	tl.to( '#side, #name', { opacity: 0, ...fade }, flatAreas - 0.4 );
	tl.set( '#costs, #bars', { opacity: 1 }, flatAreas - 0.1 );
	tl.to( '.plain, #bar-plain', { opacity: 1, ...fade }, flatAreas );
	tl.to( '.ridge, #bar-ridge', { opacity: 1, ...fade }, sharp );

	// the run, to the first picture
	tl.to( '#costs, #bars', { opacity: 0, ...fade }, always - 0.4 );

	const pace = Math.min( 0.3, ( d.end - 0.6 - always ) / FRAMES );

	picked.forEach( ( _, i ) => {

		tl.set( '#step' + i, { opacity: 1 }, always + i * pace );
		if ( i > 0 ) tl.set( '#step' + ( i - 1 ), { opacity: 0 }, always + i * pace + 0.02 );

	} );

}
