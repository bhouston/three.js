// The shadow test: one read of the map and one comparison of depths, and the staircase it leaves.

import { C, SAFE, group, line, rect, text } from '../shared/draw.js';
import { castRay, hard, project, truth } from '../shared/shadow2d.js';
import { band } from './_band.js';
import { borders, map, mapRow, scene, v } from './_map.js';

export default function ( d ) {

	const { tl } = d;
	const row = mapRow( 'row' ), [ , top ] = v.pt( scene.light ), [ , floorY ] = v.pt( { x: 0, y: 0 } );

	d.add( v.scene( scene ), row.back, row.svg );
	d.add( text( row.x( 0 ) - 20, row.y + 9, 'depth map', { size: 24, fill: C.dim, anchor: 'end' } ) );

	// a point of the floor: the texel it lands in, the depth stored there and its own depth as two bars
	function probe( id, p, verdict ) {

		const { z, i } = project( scene, map, p ), hit = map.hits[ i ], [ hx, hy ] = v.pt( hit );
		const bar = ( x, depth, label, fill ) => [ rect( x - 12, top, 24, depth * v.scale, { fill, rx: 4 } ), text( x, top - 16, label, { size: 24, anchor: 'middle', fill } ) ];

		return group( id, [
			v.dot( p, 11, { stroke: C.ground, sw: 3, cls: 'point' } ),
			group( null, [ v.ray( p, scene.light, { stroke: C.dim, sw: 2.5, dash: '8 8' } ), row.cell( i, { stroke: C.sun, sw: 4 } ) ], { cls: 'lands' } ),
			group( null, [
				v.ray( scene.light, hit, { sw: 5 } ), v.dot( hit, 8, { fill: C.sun } ),
				hit.y > 0.01 ? line( hx, hy, 1688, hy, { stroke: C.sun, sw: 2, dash: '4 8', opacity: 0.6 } ) : '',
				bar( 1700, map.depth[ i ], 'stored', C.sun ), bar( 1790, z, 'point', C.ink ),
			], { cls: 'compare' } ),
			text( SAFE.x, 300, verdict, { size: 40, weight: 700, cls: 'verdict' } ),
		] );

	}

	d.add( probe( 'a', { x: 1.4, y: 0 }, [ 'farther: ', [ 'in shadow', C.warn ]] ) );
	d.add( probe( 'b', { x: 2.6, y: 0 }, [ 'same depth: ', [ 'lit', C.good ]] ) );
	d.add( v.light( scene ) );

	// the answer along the floor: it can only change at the border of a texel
	const point = ( p ) => truth( scene, p, 1 ), label = ( offset, content ) => text( v.pt( { x: scene.floor[ 0 ], y: 0 } )[ 0 ] - 14, floorY + offset + 26, content, { size: 24, anchor: 'end', fill: C.dim } );
	const count = 180, cell = ( scene.floor[ 1 ] - scene.floor[ 0 ] ) / count, wrong = [];

	for ( let k = 0; k < count; k ++ ) {

		const p = { x: scene.floor[ 0 ] + ( k + 0.5 ) * cell, y: 0 };
		if ( hard( scene, map, p ) !== point( p ) ) wrong.push( rect( v.pt( p )[ 0 ] - cell * v.scale / 2, floorY + 52, cell * v.scale + 0.5, 8, { fill: C.warn } ) );

	}

	d.add( group( 'stairs', [
		band( v, scene, ( p ) => hard( scene, map, p ), { count, offset: 14, h: 36 } ),
		borders.map( ( x ) => {

			const direction = { x: x - scene.light.x, y: - scene.light.y }, t = castRay( scene, scene.light, direction );
			return [
				v.ray( scene.light, { x: scene.light.x + direction.x * t, y: scene.light.y + direction.y * t }, { sw: 1.5, opacity: 0.35 } ),
				line( v.pt( { x, y: 0 } )[ 0 ], floorY, v.pt( { x, y: 0 } )[ 0 ], floorY + 50, { stroke: C.sun, sw: 2, opacity: 0.8 } ),
			];

		} ),
		label( 14, 'shadow map' ),
	] ) );

	d.add( group( 'real', [ band( v, scene, point, { count, offset: 62, h: 36 } ), wrong, label( 62, 'real' ) ] ) );

	d.add( text( SAFE.x, 230, 'The shadow test', { id: 'head', size: 52, weight: 900 } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#a .point', d.cue( 'shading a pixel' ), { scale: 0.2 } );
	tl.show( '#a .lands', d.cue( 'find where' ), { duration: 0.6 } );
	tl.show( '#a .compare', d.cue( 'compare' ) );
	tl.show( '#a .verdict', d.cue( 'in shadow' ) );

	const second = d.cue( 'one texture read' );

	tl.hide( '#a', second - 0.3 );
	tl.show( '#b', second );
	tl.show( '#b .verdict', d.cue( 'one comparison' ) );

	tl.hide( '#b', d.cue( 'a yes or a no', - 0.3 ) );
	tl.show( '#stairs', d.cue( 'a yes or a no' ) );
	tl.show( '#real', d.cue( 'staircase' ) );

}
