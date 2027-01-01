// Projection from the side: a screen, and one object at two distances. With the eye near, the rays from the object
// converge on it and the far copy is smaller on the screen; as the eye recedes to infinity the rays become parallel,
// the two are the same size and the view volume goes from a pyramid to a box. Every ray, size and volume is computed
// from where the eye is. Then an engineering drawing, three orthographic views of one block with a coordinate dropped,
// and a sun whose parallel rays, traced to a post and the ground, fill the box of a directional light's shadow map.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const AXIS = 790, SCREEN = 380, EYE = 120; // the height of the view axis, and where the screen and the near eye are
const THINGS = [ 600, 880 ], HALF = 115; // where the object stands, near and far, and half its height
const PLANES = [ 480, 960 ], PIVOT = [ 720, 160 ]; // the near and far planes, and a point the edge of the volume goes through
const NEAR = 1 / ( SCREEN - EYE ); // the eye, as one over its distance to the screen: zero is an eye at infinity

const BLOCK = { profile: [[ 0, 0 ], [ 3, 0 ], [ 3, 1 ], [ 1, 1 ], [ 1, 2 ], [ 0, 2 ]], depth: 2, unit: 120 };
const SUN = { angle: 22 * Math.PI / 180, ground: 1060, post: [ 560, 800, 680, 1060 ], center: [ 640, 900 ], half: 170, from: - 380 };

const f = ( v ) => v.toFixed( 1 );

// How far x is from the eye, over how far `of` is: what a height at `of` is scaled by when it is seen at x.
const ratio = ( k, x, of ) => k === 0 ? 1 : ( x - ( SCREEN - 1 / k ) ) / ( of - ( SCREEN - 1 / k ) );

// The picture for an eye at one over k from the screen.
function picture( k ) {

	const left = k === 0 ? 90 : Math.max( SCREEN - 1 / k, 90 );
	const things = THINGS.map( ( x ) => ( { x, size: HALF * ratio( k, SCREEN, x ), reach: HALF * ratio( k, left, x ) } ) );
	const volume = PLANES.map( ( x ) => PIVOT[ 1 ] * ratio( k, x, PIVOT[ 0 ] ) );

	return { left, things, volume: `M ${ PLANES[ 0 ] } ${ f( AXIS - volume[ 0 ] ) } L ${ PLANES[ 1 ] } ${ f( AXIS - volume[ 1 ] ) } L ${ PLANES[ 1 ] } ${ f( AXIS + volume[ 1 ] ) } L ${ PLANES[ 0 ] } ${ f( AXIS + volume[ 0 ] ) } Z`, sides: volume };

}

export default function ( d ) {

	const { tl } = d, ortho = picture( 0 ), persp = picture( NEAR ), colors = [ C.sun, C.bounce ];

	// the claims
	if ( persp.things[ 1 ].size >= persp.things[ 0 ].size ) throw new Error( 'orthographic-projection: perspective does not make the far object smaller.' );
	if ( ortho.things.some( ( thing ) => thing.size !== HALF ) ) throw new Error( 'orthographic-projection: the object is not its own size, near and far.' );
	if ( ortho.sides[ 0 ] !== ortho.sides[ 1 ] || persp.sides[ 0 ] >= persp.sides[ 1 ] ) throw new Error( 'orthographic-projection: the volume is not a box, or was not a pyramid.' );
	if ( persp.things.some( ( thing ) => HALF > PIVOT[ 1 ] * ratio( NEAR, thing.x, PIVOT[ 0 ] ) ) ) throw new Error( 'orthographic-projection: the object is not inside the pyramid.' );

	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 44, weight: 700, ...opts } );
	const marker = ( id, fill, size = 4 ) => `<marker id="${ id }" markerWidth="${ size }" markerHeight="${ size }" refX="${ size - 1 }" refY="${ size / 2 }" orient="auto"><path d="M 0 0 L ${ size } ${ size / 2 } L 0 ${ size } Z" fill="${ fill }" /></marker>`;
	const percent = ( thing ) => Math.round( thing.size / HALF * 100 );
	const measure = ( x ) => [ line( x, AXIS - HALF, x, AXIS + HALF, { stroke: C.good, sw: 5 } ), line( x - 18, AXIS - HALF, x + 18, AXIS - HALF, { stroke: C.good, sw: 5 } ), line( x - 18, AXIS + HALF, x + 18, AXIS + HALF, { stroke: C.good, sw: 5 } ) ];

	// from the side: the hero is the eye at infinity
	d.add(
		`<defs>${ marker( 'ms', C.sun ) }</defs>`,
		group( 'side', [
			label( 540, 500, 'perspective', { id: 'mode', size: 52, anchor: 'middle', fill: C.dim } ),
			path( ortho.volume, { id: 'volume', fill: C.panel, stroke: C.faint, sw: 5, 'stroke-linejoin': 'round' } ),
			line( 90, AXIS, 990, AXIS, { stroke: C.faint, sw: 4, dash: '14 12' } ),
			[ 1, 0 ].map( ( i ) => [ - 1, 1 ].map( ( side ) => `<line id="ray${ i }${ side + 1 }" x1="${ ortho.left }" y1="${ AXIS + side * ortho.things[ i ].reach }" x2="${ THINGS[ i ] }" y2="${ AXIS + side * HALF }" stroke="${ colors[ i ] }" stroke-width="5" stroke-linecap="round" />` ) ),
			group( 'screen', [ line( SCREEN, 560, SCREEN, 1020, { stroke: C.ink, sw: 6 } ), label( SCREEN, 1066, 'screen', { size: 38, anchor: 'middle', fill: C.dim } ) ] ),
			THINGS.map( ( x, i ) => [
				line( x, AXIS - HALF, x, AXIS + HALF, { stroke: colors[ i ], sw: 16, 'stroke-linecap': 'butt' } ),
				`<line id="mark${ i }" class="mark" x1="${ SCREEN - 11 + i * 22 }" y1="${ AXIS - HALF }" x2="${ SCREEN - 11 + i * 22 }" y2="${ AXIS + HALF }" stroke="${ colors[ i ] }" stroke-width="16" />`,
			] ),
			circle( EYE, AXIS, 18, { id: 'eye', fill: C.ink, stroke: C.ground, sw: 5 } ),
			group( 'measure', measure( 930 ) ),
			group( 'sizes', [
				label( 150, 1160, 'near', { fill: C.sun } ), label( 380, 1160, percent( ortho.things[ 0 ] ), { id: 'size0', anchor: 'end', mono: true } ), label( 386, 1160, '%', { mono: true } ),
				label( 590, 1160, 'far', { fill: C.bounce } ), label( 790, 1160, percent( ortho.things[ 1 ] ), { id: 'size1', anchor: 'end', mono: true } ), label( 796, 1160, '%', { mono: true } ),
			] ),
		] ),
	);

	// an engineering drawing: the edges of a block, with one coordinate dropped a view, and the block itself in an oblique view
	const { profile, depth, unit } = BLOCK, edges = [];

	profile.forEach( ( [ x, y ], i ) => {

		const [ nx, ny ] = profile[ ( i + 1 ) % profile.length ];

		edges.push( [[ x, y, 0 ], [ nx, ny, 0 ]], [[ x, y, depth ], [ nx, ny, depth ]], [[ x, y, 0 ], [ x, y, depth ]] );

	} );

	const views = {
		front: ( [ x, y ] ) => [ 150 + unit * x, 1100 - unit * y ],
		top: ( [ x, , z ] ) => [ 150 + unit * x, 780 - unit * z ],
		side: ( [ , y, z ] ) => [ 600 + unit * z, 1100 - unit * y ],
		block: ( [ x, y, z ] ) => [ 640 + 80 * ( x + 0.5 * z ), 770 - 80 * ( y + 0.35 * z ) ],
	};

	const drawn = ( to, opts ) => path( edges.map( ( [ a, b ] ) => [ to( a ), to( b ) ] ).filter( ( [ a, b ] ) => Math.hypot( a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ] ) > 1 ).map( ( [ a, b ] ) => `M ${ f( a[ 0 ] ) } ${ f( a[ 1 ] ) } L ${ f( b[ 0 ] ) } ${ f( b[ 1 ] ) }` ).join( ' ' ), opts );

	// a length along an axis is the same length in every view that keeps the axis
	if ( Math.abs( ( views.front( [ 3, 0, 0 ] )[ 0 ] - views.front( [ 0, 0, 0 ] )[ 0 ] ) - ( views.top( [ 3, 0, 2 ] )[ 0 ] - views.top( [ 0, 0, 2 ] )[ 0 ] ) ) > 1e-9 ) throw new Error( 'orthographic-projection: a length is not the same in two views.' );

	d.add( group( 'drawing', [
		path( 'M 150 860 V 780 M 510 860 V 780 M 510 1100 H 600 M 510 860 H 600', { stroke: C.faint, sw: 4, dash: '8 10' } ),
		group( 'vblock', drawn( views.block, { stroke: C.sun, sw: 5 } ) ),
		group( 'vfront', [ drawn( views.front, { stroke: C.ink, sw: 6 } ), label( 330, 1160, 'front', { anchor: 'middle', fill: C.dim } ) ] ),
		group( 'vtop', [ drawn( views.top, { stroke: C.ink, sw: 6 } ), label( 330, 520, 'top', { anchor: 'middle', fill: C.dim } ) ] ),
		group( 'vside', [ drawn( views.side, { stroke: C.ink, sw: 6 } ), label( 720, 1160, 'side', { anchor: 'middle', fill: C.dim } ) ] ),
	] ) );

	// the sun: parallel rays from the plane of the shadow map, each traced to the post or to the ground
	const { angle, ground, post, center, half, from } = SUN, dir = [ Math.sin( angle ), Math.cos( angle ) ], across = [ dir[ 1 ], - dir[ 0 ] ];
	const to = ( ground - center[ 1 ] + half * dir[ 0 ] ) / dir[ 1 ]; // the far plane, where the side of the box reaches the ground
	const at = ( t, s ) => [ center[ 0 ] + t * dir[ 0 ] + s * across[ 0 ], center[ 1 ] + t * dir[ 1 ] + s * across[ 1 ] ];

	const rays = [ - 141, - 94, - 47, 0, 47, 94, 141 ].map( ( s ) => {

		const o = at( from, s ), tx = [ ( post[ 0 ] - o[ 0 ] ) / dir[ 0 ], ( post[ 2 ] - o[ 0 ] ) / dir[ 0 ] ], ty = [ ( post[ 1 ] - o[ 1 ] ) / dir[ 1 ], ( post[ 3 ] - o[ 1 ] ) / dir[ 1 ] ];
		const enter = Math.max( Math.min( ...tx ), Math.min( ...ty ) ), leave = Math.min( Math.max( ...tx ), Math.max( ...ty ) ), floor = ( ground - o[ 1 ] ) / dir[ 1 ];
		const hit = enter < leave && enter > 0, t = hit ? enter : floor;

		return { o, end: [ o[ 0 ] + t * dir[ 0 ], o[ 1 ] + t * dir[ 1 ] ], hit, shaded: hit ? o[ 0 ] + floor * dir[ 0 ] : null };

	} );

	// the shadow on the ground: from the foot of the post to where the ray past its top corner lands
	const shadow = post[ 2 ] + ( ground - post[ 1 ] ) * Math.tan( angle );

	if ( ! rays.some( ( ray ) => ray.hit ) || rays.every( ( ray ) => ray.hit ) ) throw new Error( 'orthographic-projection: the rays do not both hit and miss the post.' );
	if ( rays.some( ( ray ) => ray.hit ? ray.shaded > shadow + 1e-9 : ray.end[ 0 ] > post[ 0 ] && ray.end[ 0 ] < shadow ) ) throw new Error( 'orthographic-projection: the shadow is not where the rays are stopped.' );

	const sun = at( from - 95, 0 ), box = [ at( from, - half ), at( from, half ), at( to, half ), at( to, - half ) ];

	// the light in the box, down to the ground: the box cut by the ground
	const lit = box.flatMap( ( a, i ) => {

		const b = box[ ( i + 1 ) % 4 ], cut = [ a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * ( ground - a[ 1 ] ) / ( b[ 1 ] - a[ 1 ] ), ground ];

		return a[ 1 ] <= ground ? ( b[ 1 ] <= ground ? [ a ] : [ a, cut ] ) : ( b[ 1 ] <= ground ? [ cut ] : [] );

	} );

	d.add( group( 'sun', [
		polygon( lit, { fill: C.sun, opacity: 0.16 } ),
		polygon( [[ post[ 2 ], post[ 1 ] ], [ shadow, ground ], [ post[ 2 ], ground ]], { fill: C.ground } ),
		group( 'box', [ polygon( box, { fill: 'none', stroke: C.dim, sw: 5, dash: '14 12', 'stroke-linejoin': 'round' } ) ] ),
		line( 90, ground, 990, ground, { stroke: C.dim, sw: 6 } ),
		rays.map( ( ray ) => `<line class="sunray" x1="${ f( ray.o[ 0 ] ) }" y1="${ f( ray.o[ 1 ] ) }" x2="${ f( ray.end[ 0 ] ) }" y2="${ f( ray.end[ 1 ] ) }" stroke="${ C.sun }" stroke-width="5" marker-end="url(#ms)" />` ),
		rect( post[ 0 ], post[ 1 ], post[ 2 ] - post[ 0 ], post[ 3 ] - post[ 1 ], { fill: C.bounce, stroke: C.ground, sw: 5 } ),
		circle( ...sun, 30, { fill: C.sun } ),
		group( 'map', [ line( ...at( from, - half ), ...at( from, half ), { stroke: C.ink, sw: 9 } ), label( at( from, half )[ 0 ] + 30, at( from, half )[ 1 ] + 30, 'shadow map' ) ] ),
	] ) );

	// The side view, from one eye to another: a ray is a straight line at each, but it is not a straight path between them.
	function morph( from, to, at, until, pieces = 6 ) {

		const duration = ( until - at ) / pieces;
		let last = picture( from );

		for ( let k = 1; k <= pieces; k ++ ) {

			const now = picture( from + ( to - from ) * k / pieces ), t = at + ( k - 1 ) * duration, go = { duration, ease: 'none' };

			tl.to( '#volume', { attr: { d: now.volume }, ...go }, t );

			now.things.forEach( ( thing, i ) => {

				for ( const side of [ - 1, 1 ] ) tl.to( `#ray${ i }${ side + 1 }`, { attr: { x1: now.left, y1: AXIS + side * thing.reach }, ...go }, t );

				tl.to( '#mark' + i, { attr: { y1: AXIS - thing.size, y2: AXIS + thing.size }, ...go }, t );

				if ( percent( thing ) !== percent( last.things[ i ] ) ) tl.count( '#size' + i, t, percent( last.things[ i ] ), percent( thing ), { duration, ease: 'none' } );

			} );

			last = now;

		}

	}

	const show = ( id, at ) => tl.to( id, { opacity: 1, duration: 0.3 }, at ), hide = ( id, at ) => tl.to( id, { opacity: 0, duration: 0.3 }, at );
	const orthographic = d.cue( 'Orthographic projection' ), same = d.cue( 'the same size' ), measured = d.cue( 'measure straight' ), why = d.cue( 'That is why' ), sees = d.cue( 'It is also' );
	const map = d.cue( 'shadow map' ), volume = d.cue( 'The view volume' );

	tl.set( '#eye, #mode, #measure, #drawing, #vfront, #vtop, #vside, #vblock, #sun, #box, #map', { opacity: 0 }, 0 );

	// the eye comes near, and goes back to infinity
	morph( 0, NEAR, 0.3, 1.1 );
	show( '#eye, #mode', 0.9 );
	tl.pulse( '.mark', d.cue( 'smaller' ), { amount: 1.15 } );
	hide( '#eye, #mode', orthographic + 0.2 );
	morph( NEAR, 0, orthographic + 0.2, orthographic + 1.7 );
	tl.pulse( '.mark', same, { amount: 1.15 } );
	tl.pulse( '#size0, #size1', same + 0.3, { amount: 1.2 } );
	show( '#measure', d.cue( 'Parallel lines' ) + 0.3 );
	tl.to( '#measure', { x: SCREEN - 50 - 930, duration: 0.9, ease: 'power2.inOut' }, measured - 0.2 );

	// an engineering drawing
	hide( '#side', why - 0.2 );
	show( '#drawing', why );
	show( '#vblock, #vfront', why + 0.3 );
	show( '#vtop', d.cue( 'floor plans' ) );
	show( '#vside', d.cue( 'editor side' ) );

	// the sun
	hide( '#drawing', sees - 0.3 );
	show( '#sun', sees );
	tl.fromTo( '.sunray', { opacity: 0 }, { opacity: 1, duration: 0.3, stagger: 0.08 }, d.cue( 'its rays' ) - 0.6 );
	show( '#box, #map', map - 0.4 );

	// the volume: a pyramid, and then a box
	morph( 0, NEAR, sees + 1, sees + 1.2, 1 );
	tl.set( '#measure', { opacity: 0, x: 0 }, sees + 1 );
	tl.set( '#eye', { opacity: 1 }, sees + 1 );
	hide( '#sun', volume - 0.3 );
	show( '#side, #mode', volume );
	hide( '#eye, #mode', volume + 0.9 );
	morph( NEAR, 0, volume + 0.9, volume + 2.1 );
	tl.pulse( '#volume', volume + 2.2, { amount: 1.04 } );

}
