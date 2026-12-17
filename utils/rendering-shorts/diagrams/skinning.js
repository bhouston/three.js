// An arm in two dimensions: a tube of vertices over two bones, the upper arm and the forearm. Every vertex has a weight
// for each bone, shown as its colour, and its position is linear blend skinning: the position each bone would give it,
// blended by those weights. One vertex at the elbow is shown with the two positions that are blended.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const SHOULDER = [ 120, 930 ], ELBOW = [ 540, 930 ], LENGTH = 420, HALF = 100; // the bones and half the width of the arm, in pixels
const COLUMNS = 13, ZONE = 2; // the columns of vertices, and how many of them either side of the elbow share the weight
const HERO = 65, STEP = 8; // the bend of the elbow in degrees; a bend is tweened in pieces of STEP
const FOREARM = 9, JOINT = 6; // the columns of the two vertices that are picked out

const smooth = ( t ) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * ( 3 - 2 * t );
const fmt = ( p ) => `${ p[ 0 ].toFixed( 1 ) } ${ p[ 1 ].toFixed( 1 ) }`;
const mix = ( a, b, t ) => '#' + [ 1, 3, 5 ].map( ( i ) => Math.round( parseInt( a.slice( i, i + 2 ), 16 ) * ( 1 - t ) + parseInt( b.slice( i, i + 2 ), 16 ) * t ).toString( 16 ).padStart( 2, '0' ) ).join( '' );

// the vertices at rest: a column is one above and one below the bones. `w` is the weight of the forearm, and 1 - w that of the upper arm
const VERTS = [];

for ( let c = 0; c < COLUMNS; c ++ ) for ( const side of [ - 1, 1 ] ) VERTS.push( { c, side, rest: [ SHOULDER[ 0 ] + c * 2 * LENGTH / ( COLUMNS - 1 ), SHOULDER[ 1 ] + side * HALF ], w: smooth( ( c - ( COLUMNS - 1 ) / 2 + ZONE ) / ( 2 * ZONE ) ) } );

// where the forearm, turned up by `deg` about the elbow, takes a point of the rest pose. The upper arm leaves it where it is.
function forearm( deg, [ x, y ] ) {

	const a = - deg * Math.PI / 180, cos = Math.cos( a ), sin = Math.sin( a );

	return [ ELBOW[ 0 ] + ( x - ELBOW[ 0 ] ) * cos - ( y - ELBOW[ 1 ] ) * sin, ELBOW[ 1 ] + ( x - ELBOW[ 0 ] ) * sin + ( y - ELBOW[ 1 ] ) * cos ];

}

// Linear blend skinning: the two positions, blended by the weights.
function pose( deg ) {

	const points = VERTS.map( ( v ) => forearm( deg, v.rest ).map( ( q, i ) => v.rest[ i ] * ( 1 - v.w ) + q * v.w ) );
	const top = points.filter( ( _, i ) => i % 2 === 0 ), bottom = points.filter( ( _, i ) => i % 2 === 1 );

	return {
		points, bottom,
		skin: 'M ' + [ ...top, ...bottom.toReversed() ].map( fmt ).join( ' L ' ) + ' Z',
		rungs: top.map( ( p, i ) => `M ${ fmt( p ) } L ${ fmt( bottom[ i ] ) }` ).join( ' ' ),
		wrist: forearm( deg, [ ELBOW[ 0 ] + LENGTH, ELBOW[ 1 ] ] ),
	};

}

export default function ( d ) {

	const { tl } = d, hero = pose( HERO ), index = ( c ) => c * 2 + 1; // the vertex of a column on the outside of the bend
	const far = VERTS[ index( FOREARM ) ], near = VERTS[ index( JOINT ) ];

	if ( far.w !== 1 ) throw new Error( 'skinning: the vertex of the forearm does not follow one bone only.' );
	if ( Math.abs( near.w - 0.5 ) > 1e-12 ) throw new Error( 'skinning: the vertex at the elbow is not shared evenly.' );

	// the outside of the elbow turns a little at every vertex, and not all at one
	for ( let i = 1; i < hero.bottom.length - 1; i ++ ) {

		const [ a, b, c ] = [ hero.bottom[ i - 1 ], hero.bottom[ i ], hero.bottom[ i + 1 ] ];
		const turn = Math.abs( Math.atan2( c[ 1 ] - b[ 1 ], c[ 0 ] - b[ 0 ] ) - Math.atan2( b[ 1 ] - a[ 1 ], b[ 0 ] - a[ 0 ] ) ) * 180 / Math.PI;

		if ( turn > HERO * 0.6 ) throw new Error( 'skinning: the skin does not stretch smoothly across the joint.' );

	}

	const colors = VERTS.map( ( v ) => mix( C.sun, C.bounce, v.w ) );
	const picked = hero.points[ index( JOINT ) ], rigid = forearm( HERO, near.rest ), spot = hero.points[ index( FOREARM ) ];
	const BAR = { x: 400, y: 1110, w: 540, h: 64 };

	d.add(
		path( hero.skin, { id: 'skin', fill: C.panel, stroke: C.faint, sw: 6 } ),
		path( hero.rungs, { id: 'rungs', stroke: C.faint, sw: 4 } ),
		group( 'bones', [
			line( ...SHOULDER, ...ELBOW, { stroke: C.sun, sw: 16 } ),
			`<line id="bone" x1="${ ELBOW[ 0 ] }" y1="${ ELBOW[ 1 ] }" x2="${ hero.wrist[ 0 ].toFixed( 1 ) }" y2="${ hero.wrist[ 1 ].toFixed( 1 ) }" stroke="${ C.bounce }" stroke-width="16" stroke-linecap="round" />`,
			circle( ...SHOULDER, 20, { fill: C.ground, stroke: C.ink, sw: 6 } ),
			circle( ...ELBOW, 20, { fill: C.ground, stroke: C.ink, sw: 6 } ),
			circle( ...hero.wrist, 20, { id: 'wrist', fill: C.ground, stroke: C.ink, sw: 6 } ),
		] ),
		// the two positions that are blended, for the vertex at the elbow
		group( 'ghost', [
			line( ...near.rest, ...rigid, { stroke: C.ink, sw: 5, dash: '4 14' } ),
			circle( ...near.rest, 22, { fill: 'none', stroke: C.sun, sw: 7 } ),
			circle( ...rigid, 22, { fill: 'none', stroke: C.bounce, sw: 7 } ),
		] ),
		hero.points.map( ( p, i ) => circle( ...p, 16, { id: 'v' + i, fill: colors[ i ], stroke: C.ground, sw: 4, cls: 'v' } ) ),
		circle( ...spot, 32, { id: 'pick', fill: 'none', stroke: C.ink, sw: 7 } ),
		group( 'bar', [
			text( BAR.x - 30, BAR.y + 47, 'weights', { size: 46, weight: 700, anchor: 'end' } ),
			rect( BAR.x, BAR.y, BAR.w, BAR.h, { fill: C.sun, rx: 10 } ),
			rect( BAR.x, BAR.y, BAR.w, BAR.h, { id: 'share', fill: C.bounce, rx: 10 } ),
		] ),
		group( 'sum', [
			rect( 240, 1096, 600, 100, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
			text( 540, 1163, [ 'v′ = ', [ 'w₁', C.sun ], ' M₁ v + ', [ 'w₂', C.bounce ], ' M₂ v' ], { size: 50, weight: 700, anchor: 'middle' } ),
		] ),
	);

	// from one bend to another, through the bends between
	function bend( from, to, at, until ) {

		const pieces = Math.ceil( Math.abs( to - from ) / STEP ), duration = ( until - at ) / pieces, go = { duration, ease: 'none' };

		for ( let k = 1; k <= pieces; k ++ ) {

			const now = pose( from + ( to - from ) * k / pieces ), t = at + ( k - 1 ) * duration;

			tl.to( '#skin', { attr: { d: now.skin }, ...go }, t );
			tl.to( '#rungs', { attr: { d: now.rungs }, ...go }, t );
			tl.to( '#bone', { attr: { x2: + now.wrist[ 0 ].toFixed( 1 ), y2: + now.wrist[ 1 ].toFixed( 1 ) }, ...go }, t );
			tl.to( '#wrist', { attr: { cx: + now.wrist[ 0 ].toFixed( 1 ), cy: + now.wrist[ 1 ].toFixed( 1 ) }, ...go }, t );
			VERTS.forEach( ( v, i ) => v.w > 0 && tl.to( '#v' + i, { attr: { cx: + now.points[ i ][ 0 ].toFixed( 1 ), cy: + now.points[ i ][ 1 ].toFixed( 1 ) }, ...go }, t ) );

		}

	}

	const under = d.cue( 'Under the skin' ), own = d.cue( 'each with its own' ), every = d.cue( 'Every vertex' ), weight = d.cue( 'with a weight' ), move = d.cue( 'Move the bones' );
	const by = d.cue( 'is transformed by' ), blended = d.cue( 'blended by weight' ), middle = d.cue( 'Near the middle' ), elbow = d.cue( 'At the elbow' ), so = d.cue( 'so the skin' ), called = d.cue( 'It is called' ), cheap = d.cue( 'It is cheap' );

	tl.set( '#ghost, #pick, #bar, #sum', { opacity: 0 }, 0 );

	// one mesh, bending
	tl.to( '#bones', { opacity: 0, duration: 0.3 }, 0.4 );
	tl.to( '.v', { fill: C.ink, duration: 0.3 }, 0.4 );
	bend( HERO, 0, 0.5, 1.1 );
	bend( 0, HERO, 1.2, 2.0 );

	// the skeleton
	tl.to( '#bones', { opacity: 1, duration: 0.4 }, under + 0.5 );
	bend( HERO, 25, own, own + 0.6 );
	bend( 25, HERO, own + 0.6, own + 1.2 );

	// the weights
	bend( HERO, 0, every, every + 0.6 );
	VERTS.forEach( ( v, i ) => tl.to( '#v' + i, { fill: colors[ i ], duration: 0.3 }, weight + v.c * 0.05 ) );

	// the bones move, and the vertices follow
	bend( 0, HERO, move + 0.1, move + 1 );
	tl.to( '#ghost', { opacity: 1, duration: 0.3 }, by );
	tl.pulse( '#v' + index( JOINT ), blended, { amount: 1.6 } );
	tl.to( '#ghost', { opacity: 0, duration: 0.3 }, middle - 0.2 );

	// one bone, and two
	tl.to( '#pick, #bar', { opacity: 1, duration: 0.3 }, middle + 0.2 );
	tl.to( '#pick', { attr: { cx: + picked[ 0 ].toFixed( 1 ), cy: + picked[ 1 ].toFixed( 1 ) }, duration: 0.4, ease: 'power2.inOut' }, elbow );
	tl.to( '#share', { attr: { x: BAR.x + BAR.w / 2, width: BAR.w / 2 }, duration: 0.4, ease: 'power2.inOut' }, elbow + 0.5 );
	tl.to( '#pick, #bar', { opacity: 0, duration: 0.3 }, so );

	// and the arm keeps moving
	bend( HERO, 15, so + 0.3, so + 1.1 );
	bend( 15, HERO, so + 1.1, so + 1.9 );
	tl.to( '#sum', { opacity: 1, duration: 0.3 }, called + 0.3 );
	bend( HERO, 0, cheap, cheap + 0.8 );
	bend( 0, 90, cheap + 0.8, cheap + 1.8 );
	bend( 90, HERO, cheap + 1.8, d.end - 0.5 );
	tl.to( '#sum', { opacity: 0, duration: 0.3 }, d.end - 0.4 );

}
