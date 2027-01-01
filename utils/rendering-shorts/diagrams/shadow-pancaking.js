// A directional light's shadow map from the side: the box of the light is fitted around what the camera sees, and its
// depth range is cut into the same number of steps whether it is loose (reaching back to a tall tower) or tight. With
// the tight box the tower is in front of the near plane: clipped, it writes no depth and its shadow on the ground is
// lost. Clamped to the near plane (pancaked) it writes the depth of the near plane, and the shadow is back.
// The box, the steps, the pancake and the shadows on the ground (a depth compare against the map) are computed.

import { C, AREA, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const ANGLE = 40 * Math.PI / 180, L = [ Math.cos( ANGLE ), Math.sin( ANGLE ) ], U = [ - L[ 1 ], L[ 0 ] ]; // the light travels along L; U is across it
const GROUND = 1080, CELL = 30, STRIP = 56, STEPS = 8;
const TOWER = { x0: 150, x1: 230, y0: 560 }, BOX = { x0: 700, x1: 760, y0: 1020 };
const VIEW = { x0: 420, x1: 900, y0: 1000 }; // what the camera sees of the scene
const LIT = '#ece6f5', DARK = '#0b0818';

const depth = ( p ) => p[ 0 ] * L[ 0 ] + p[ 1 ] * L[ 1 ], across = ( p ) => p[ 0 ] * U[ 0 ] + p[ 1 ] * U[ 1 ];
const world = ( s, z ) => [ s * U[ 0 ] + z * L[ 0 ], s * U[ 1 ] + z * L[ 1 ] ];
const corners = ( { x0, x1, y0 } ) => [[ x0, y0 ], [ x1, y0 ], [ x1, GROUND ], [ x0, GROUND ]];
const sides = ( box ) => corners( box ).map( ( p, i, all ) => [ p, all[ ( i + 1 ) % 4 ] ] );
const CASTERS = [ ...sides( TOWER ), ...sides( BOX ), [[ - 2000, GROUND ], [ 3000, GROUND ]]];

// How far along the ray from o in direction d the segment a b is hit, or Infinity.
function hit( o, d, [ a, b ] ) {

	const ex = b[ 0 ] - a[ 0 ], ey = b[ 1 ] - a[ 1 ], det = ex * d[ 1 ] - ey * d[ 0 ];
	if ( Math.abs( det ) < 1e-9 ) return Infinity;

	const t = ( ex * ( a[ 1 ] - o[ 1 ] ) - ey * ( a[ 0 ] - o[ 0 ] ) ) / det, u = ( d[ 0 ] * ( a[ 1 ] - o[ 1 ] ) - d[ 1 ] * ( a[ 0 ] - o[ 0 ] ) ) / det;

	return t > 1e-6 && u >= 0 && u <= 1 ? t : Infinity;

}

// The depth the map holds at `s` across the light, for rays that start at depth `from`: the first thing they reach.
const stored = ( s, from ) => from + Math.min( ...CASTERS.map( ( segment ) => hit( world( s, from ), L, segment ) ) );

const points = ( list ) => list.map( ( [ x, y ] ) => `${ x.toFixed( 1 ) },${ y.toFixed( 1 ) }` ).join( ' ' );

export default function ( d ) {

	const { tl } = d;

	// the box of the light, tight around the view, and loose enough to hold the tower
	const seen = corners( VIEW ), near = Math.min( ...seen.map( depth ) ), far = Math.max( ...seen.map( depth ) ), s0 = Math.min( ...seen.map( across ) ), s1 = Math.max( ...seen.map( across ) );
	const loose = Math.min( ...corners( TOWER ).map( depth ) );

	if ( Math.max( ...corners( TOWER ).map( depth ) ) >= near ) throw new Error( 'shadow-pancaking: the tower should be in front of the near plane.' );
	if ( ( far - near ) * 1.8 > far - loose ) throw new Error( 'shadow-pancaking: the tight range should have much finer steps.' );

	// the ground the camera sees, tested against the map: with the tower clipped, with it pancaked, and exactly
	const cells = [];
	let saved = 0;

	for ( let x = VIEW.x0; x < VIEW.x1; x += CELL ) {

		const p = [ x + CELL / 2, GROUND ], s = across( p ), z = depth( p );
		const clipped = z > stored( s, near ) + 1, pancaked = z > Math.max( near, stored( s, 0 ) ) + 1, exact = z > stored( s, 0 ) + 1;

		if ( pancaked !== exact || ( clipped && ! pancaked ) ) throw new Error( 'shadow-pancaking: the pancake should cast the shadow of the tower.' );
		if ( pancaked && ! clipped ) saved ++;

		cells.push( rect( x, GROUND, CELL + 0.5, STRIP, { fill: clipped ? DARK : LIT } ) );
		if ( pancaked && ! clipped ) cells.push( rect( x, GROUND, CELL + 0.5, STRIP, { fill: DARK, cls: 'saved' } ) );

	}

	if ( saved < 6 ) throw new Error( 'shadow-pancaking: the shadow of the tower should cross the view.' );

	// a box of the light from depth z0, in steps
	const box = ( id, z0 ) => {

		const step = ( far - z0 ) / STEPS, mark = [ world( s0 - 28, z0 + step * 2 ), world( s0 - 28, z0 + step * 3 ) ];

		return {
			bands: group( id, [
				Array.from( { length: STEPS }, ( _, i ) => polygon( [ world( s0, z0 + i * step ), world( s1, z0 + i * step ), world( s1, z0 + ( i + 1 ) * step ), world( s0, z0 + ( i + 1 ) * step ) ], { fill: C.sun, 'fill-opacity': i % 2 ? 0.14 : 0.34 } ) ),
				Array.from( { length: STEPS - 1 }, ( _, i ) => line( ...world( s0, z0 + ( i + 1 ) * step ), ...world( s1, z0 + ( i + 1 ) * step ), { stroke: C.sun, sw: 4, opacity: 0.7 } ) ),
				line( ...world( s0, z0 ), ...world( s0, far ), { stroke: C.sun, sw: 5 } ), line( ...world( s1, z0 ), ...world( s1, far ), { stroke: C.sun, sw: 5 } ),
				line( ...world( s0, z0 ), ...world( s1, z0 ), { stroke: C.sun, sw: 10 } ),
			], { 'clip-path': 'url(#above)' } ),
			mark,
		};

	};

	const tight = box( 'tight', near ), wide = box( 'loose', loose );
	const label = ( id, mark, words ) => group( id, [ line( ...mark[ 0 ], ...mark[ 1 ], { stroke: C.ink, sw: 9 } ), text( Math.max( ...mark.map( ( p ) => p[ 0 ] ) ) + 26, ( mark[ 0 ][ 1 ] + mark[ 1 ][ 1 ] ) / 2 + 4, words, { size: 40, weight: 700, fill: C.ink } ) ] );
	const corner = world( s0, near );

	d.add(
		`<defs><clipPath id="above"><rect x="${ AREA.x }" y="${ AREA.y }" width="${ AREA.w }" height="${ GROUND - AREA.y }" /></clipPath></defs>`,
		group( 'slab', [ line( ...world( s0, 0 ), ...corner, { stroke: C.faint, sw: 4, dash: '10 12' } ), line( ...world( s1, 0 ), ...world( s1, near ), { stroke: C.faint, sw: 4, dash: '10 12' } ) ], { 'clip-path': 'url(#above)' } ),
		wide.bands, tight.bands,
		rect( AREA.x, GROUND, AREA.w, STRIP, { fill: C.edge } ), cells,
		line( AREA.x, GROUND, AREA.right, GROUND, { stroke: C.ink, sw: 8 } ),
		rect( BOX.x0, BOX.y0, BOX.x1 - BOX.x0, GROUND - BOX.y0, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		rect( TOWER.x0, TOWER.y0, TOWER.x1 - TOWER.x0, GROUND - TOWER.y0, { id: 'tower', fill: C.panel, stroke: C.ink, sw: 6 } ),
		group( 'sun', [
			...Array.from( { length: 8 }, ( _, i ) => line( 140 + Math.cos( i * Math.PI / 4 ) * 40, 480 + Math.sin( i * Math.PI / 4 ) * 40, 140 + Math.cos( i * Math.PI / 4 ) * 56, 480 + Math.sin( i * Math.PI / 4 ) * 56, { stroke: C.ink, sw: 6 } ) ),
			circle( 140, 480, 28, { fill: C.ink } ),
		] ),
		group( 'camera', [ path( `M ${ VIEW.x0 } ${ GROUND + STRIP + 6 } v 14 H ${ VIEW.x1 } v -14`, { stroke: C.bounce, sw: 6 } ), text( ( VIEW.x0 + VIEW.x1 ) / 2, 1198, 'camera view', { size: 40, weight: 700, anchor: 'middle', fill: C.bounce } ) ] ),
		label( 'coarse', wide.mark, 'coarse steps' ), label( 'fine', tight.mark, 'fine steps' ),
		text( corner[ 0 ] + 22, corner[ 1 ] - 16, 'near plane', { id: 'nearName', size: 40, weight: 700, fill: C.sun } ),
	);

	// the part of the tower that the map would see, where it stands and flat on the near plane
	const inside = [], tower = corners( TOWER );

	tower.forEach( ( a, i ) => {

		const b = tower[ ( i + 1 ) % 4 ], sa = across( a ), sb = across( b );

		if ( sa <= s1 ) inside.push( a );
		if ( ( sa <= s1 ) !== ( sb <= s1 ) ) inside.push( [ a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * ( s1 - sa ) / ( sb - sa ), a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * ( s1 - sa ) / ( sb - sa ) ] );

	} );

	const flat = inside.map( ( p ) => world( across( p ), near ) );

	// a point in the shadow of the tower: the light that would reach it stops at the tower, and at the pancake
	const shaded = [ VIEW.x0 + CELL * 6.5, GROUND ], onPlane = world( across( shaded ), near ), onTower = world( across( shaded ), stored( across( shaded ), 0 ) );

	if ( depth( onTower ) >= near || near >= depth( shaded ) ) throw new Error( 'shadow-pancaking: the pancake should be between the tower and what it shadows.' );

	d.add(
		polygon( inside, { id: 'piece', fill: C.warn, 'fill-opacity': 0.75 } ),
		group( 'proof', [ line( ...onTower, ...onPlane, { stroke: C.good, sw: 5, dash: '6 12' } ), line( ...onPlane, ...shaded, { stroke: C.good, sw: 6 } ), circle( ...onTower, 11, { fill: C.good } ), circle( ...shaded, 13, { fill: C.good, stroke: C.ground, sw: 4 } ) ] ),
		`<polygon id="squash" points="${ points( flat ) }" fill="${ C.good }" stroke="${ C.good }" stroke-width="16" stroke-linejoin="round" />`,
	);

	const start = 1.9, fit = d.cue( 'as tight as possible' ), cut = d.cue( 'is cut off' ), squash = d.cue( 'is squashed flat' ), final = d.cue( 'Tight range' );
	const on = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 1, duration: 0.3, ...vars }, at ), off = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 0, duration: 0.3, ...vars }, at );

	tl.set( '#loose, #coarse, #piece, #proof', { opacity: 0 }, 0 );

	// a loose range, then a tight one
	off( '#tight, #fine, #nearName, #squash, #camera, #slab', start );
	on( '#loose, #coarse', start + 0.2 );
	off( '#loose, #coarse', fit );
	on( '#tight, #fine', fit + 0.2 );
	on( '#camera', d.cue( 'what the camera sees' ) );

	// the tower is clipped, and its shadow is lost
	off( '#fine', d.cue( 'But then a tall tower' ) );
	tl.pulse( '#tower', d.cue( 'But then a tall tower' ), { amount: 1.08 } );
	on( '#slab, #nearName, #piece', cut );
	off( '.saved', d.cue( 'its shadow vanishes' ), { stagger: 0.04 } );

	// the pancake
	off( '#piece', squash - 0.1 );
	tl.fromTo( '#squash', { attr: { points: points( inside ) } }, { attr: { points: points( flat ) }, duration: 1, ease: 'power2.inOut', immediateRender: false }, squash );
	on( '#squash', squash, { duration: 0.15 } );
	on( '.saved', squash + 1, { stagger: 0.04 } );
	on( '#proof', d.cue( 'all that counts' ) );
	off( '#proof', final );
	on( '#fine', final );

}
