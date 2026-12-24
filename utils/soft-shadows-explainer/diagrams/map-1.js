// The shadow map: the scene seen from the light, kept as one depth per texel.

import { C, SAFE, group, rect, text } from '../shared/draw.js';
import { view } from '../shared/shadow2d.js';
import { map, mapRow, scene, v } from './_map.js';

export default function ( d ) {

	const { tl } = d;
	const row = mapRow( 'row' ), one = 15;

	// the map again under the floor, each texel as wide as the floor it covers
	const big = view( 960, 826, 100 ).mapRow( scene, map, { distance: scene.light.y, h: 48, id: 'big' } );

	d.add( v.scene( scene ) );

	// what the light sees: a ray through each texel to its first hit
	d.add( group( 'rays', map.hits.map( ( hit ) => v.ray( scene.light, hit, { sw: 2, opacity: 0.55, cls: 'ray', draw: true } ) ) ) );
	d.add( group( 'hits', map.hits.map( ( hit ) => v.dot( hit, 5, { fill: C.sun, cls: 'hit' } ) ) ) );

	d.add( group( 'one', [ v.ray( scene.light, map.hits[ one ], { sw: 5 } ), v.dot( map.hits[ one ], 9, { fill: C.sun } ) ] ) );
	d.add( row.back, row.svg, row.cell( one, { id: 'one-texel', stroke: C.sun, sw: 4 } ) );
	d.add( v.light( scene ) );

	d.add( big.svg, rect( big.x( one ), big.y - big.h / 2, big.w, big.h, { id: 'one-big', stroke: C.sun, sw: 4 } ) );
	d.add( group( 'row-note', [
		text( big.x( 0 ) - 16, big.y + 10, 'depth map', { size: 30, weight: 700, anchor: 'end' } ),
		text( 960, big.y + 58, 'nearer = brighter', { size: 24, fill: C.dim, anchor: 'middle' } ),
	] ) );

	d.add( text( SAFE.x, 230, 'The shadow map', { id: 'head', size: 52, weight: 900 } ) );
	d.add( group( 'credit', [
		text( SAFE.x, 284, 'Lance Williams, 1978', { size: 30, fill: C.sun, weight: 700 } ),
		text( SAFE.x, 322, 'Casting Curved Shadows on Curved Surfaces', { size: 26, fill: C.dim } ),
	] ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#credit', d.cue( 'Lance Williams' ) );

	const render = d.cue( 'Render the scene' ), keep = d.cue( 'keep only the depth' );

	tl.draw( '#rays .ray', render, { duration: 0.5, stagger: 0.05 } );
	tl.show( '#hits .hit', render + 0.4, { duration: 0.2, stagger: 0.05 } );
	tl.show( '#row-back', render + 0.3, { duration: 0.2 } );
	tl.show( '#row .texel', render + 0.4, { duration: 0.25, stagger: 0.05 } );
	tl.show( '#big .texel', keep, { duration: 0.25, stagger: 0.04 } );
	tl.show( '#row-note', keep + 0.3 );
	tl.to( '#rays', { opacity: 0.45, duration: 0.4 }, d.cue( 'for each texel' ) );
	tl.show( '#one, #one-texel, #one-big', d.cue( 'for each texel' ) );

}
