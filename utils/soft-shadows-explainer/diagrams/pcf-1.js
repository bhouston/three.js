// PCF: an average of depths is no surface, so the comparisons are averaged instead.

import { C, SAFE, group, text } from '../shared/draw.js';
import { hard, pcf, texelU } from '../shared/shadow2d.js';
import { band } from './_band.js';
import { map, mapRow, scene, v } from './_map.js';

export default function ( d ) {

	const { tl } = d;
	const row = mapRow( 'row' ), [ , floorY ] = v.pt( { x: 0, y: 0 } );

	d.add( v.scene( scene ), row.back, row.svg );
	d.add( text( row.x( 0 ) - 20, row.y + 9, 'depth map', { size: 24, fill: C.dim, anchor: 'end' } ) );

	// two neighbours at a shadow edge, one on the occluder and one on the floor, and the average of their depths
	let e = map.n / 2;
	while ( map.depth[ e + 1 ] - map.depth[ e ] < 1 ) e ++;

	// blurred, the far texel holds the average: a point part of the way down its ray
	const near = map.hits[ e ], far = map.hits[ e + 1 ], z = ( map.depth[ e ] + map.depth[ e + 1 ] ) / 2;
	const mid = { x: scene.light.x + texelU( map, e + 1 ) * z, y: scene.light.y - z }, [ mx, my ] = v.pt( mid );

	d.add( group( 'blur', [
		group( 'two', [
			v.ray( scene.light, near ), v.ray( scene.light, far ), v.dot( near, 8, { fill: C.sun } ), v.dot( far, 8, { fill: C.sun } ),
			row.cell( e, { stroke: C.sun, sw: 4 } ), row.cell( e + 1, { stroke: C.sun, sw: 4 } ),
			text( v.pt( near )[ 0 ], v.pt( near )[ 1 ] + 64, 'near', { size: 26, anchor: 'middle', fill: C.sun } ),
			text( v.pt( far )[ 0 ] + 18, v.pt( far )[ 1 ] - 18, 'far', { size: 26, fill: C.sun } ),
		] ),
		group( 'average', [
			v.dot( mid, 12, { fill: C.warn, stroke: C.ground, sw: 3 } ),
			text( mx - 26, my + 10, 'no surface here', { size: 30, weight: 700, anchor: 'end', fill: C.warn } ),
		] ),
	] ) );

	// PCF at a point of the floor near that edge: a comparison at each tap
	const p = { x: 1.4, y: 0 }, radius = 2, { taps } = pcf( scene, map, p, radius );
	const closer = taps.filter( ( tap ) => ! tap.lit ).length, percent = Math.round( closer / taps.length * 100 );

	d.add( group( 'pcf', [
		v.ray( p, scene.light, { stroke: C.dim, sw: 2.5, dash: '8 8' } ),
		group( 'taps', taps.map( ( tap ) => group( null, [
			v.ray( scene.light, map.hits[ tap.i ], { stroke: tap.lit ? C.good : C.warn, sw: 3 } ),
			v.dot( map.hits[ tap.i ], 7, { fill: tap.lit ? C.good : C.warn } ),
			row.cell( tap.i, { fill: tap.lit ? C.good : C.warn, stroke: C.ground, sw: 1.5 } ),
		], { cls: 'tap' } ) ) ),
		v.dot( p, 11, { stroke: C.ground, sw: 3 } ),
		text( row.x( map.n ) + 50, row.y - 4, `${ closer } of ${ taps.length } closer`, { id: 'count', size: 40, weight: 700 } ),
		text( row.x( map.n ) + 50, row.y + 58, `${ percent }% shadow`, { id: 'percent', size: 52, weight: 900, fill: C.warn } ),
	] ) );

	d.add( v.light( scene ) );

	const label = ( offset, content ) => text( v.pt( { x: scene.floor[ 0 ], y: 0 } )[ 0 ] - 14, floorY + offset + 26, content, { size: 24, anchor: 'end', fill: C.dim } );

	d.add( group( 'bands', [
		band( v, scene, ( q ) => hard( scene, map, q ), { count: 180, offset: 14, h: 36 } ), label( 14, 'hard' ),
		band( v, scene, ( q ) => pcf( scene, map, q, radius ).visibility, { count: 180, offset: 58, h: 36 } ), label( 58, 'PCF' ),
	] ) );

	d.add( text( SAFE.x, 230, 'Percentage closer filtering', { id: 'head', size: 52, weight: 900 } ) );
	d.add( group( 'credit', [
		text( SAFE.x, 284, 'Reeves, Salesin, Cook · Pixar, 1987', { size: 30, fill: C.sun, weight: 700 } ),
		text( SAFE.x, 322, 'Rendering Antialiased Shadows with Depth Maps', { size: 26, fill: C.dim } ),
	] ) );

	tl.show( '#credit', d.cue( 'Pixar' ) );
	tl.show( '#head', d.cue( 'percentage closer filtering' ), { x: - 24 } );

	tl.show( '#two', d.cue( 'blur the depth map' ) );
	tl.show( '#average', d.cue( 'the average of two depths' ) );

	const instead = d.cue( 'So instead' );

	tl.hide( '#blur', instead - 0.3 );
	tl.show( '#pcf', instead );
	tl.show( '#taps .tap', d.cue( 'several texels' ), { stagger: 0.18 } );
	tl.show( '#count', d.cue( 'average the answers' ) );
	tl.show( '#percent', d.cue( 'percentage of those' ), { scale: 0.8 } );
	tl.show( '#bands', d.cue( 'where the name' ) );

}
