// Step one of PCSS: the blocker search reads the shadow map around the point and averages the nearer depths.

import { C, group, line, text } from '../shared/draw.js';
import { pcss } from '../shared/shadow2d.js';
import { FLOOR, NEAR, P1, P2, check, corner, figure, formula, head, map, scene, span, taps, v } from './_pcss.js';

export default function ( d ) {

	const { tl } = d;
	const f = formula(), row = v.mapRow( scene, map, { distance: NEAR, h: 30, id: 'row' } );
	const [ cx ] = v.pt( corner ), rowEnd = row.x( map.n );

	d.add( head( 'head', 'PCSS' ), head( 'step', '1 · Blocker search' ) );
	d.add( figure(), f.svg );

	// what the formula needs

	d.add(
		check( f.wl, f.y - 52, { id: 'ok-wl' } ), check( f.dr, f.y - 86, { id: 'ok-dr' } ),
		text( f.den + 14, f.y + 40, '?', { id: 'ask', size: 44, weight: 900, fill: C.warn, mono: true } ),
		check( f.den + 30, f.y + 28, { id: 'ok-db' } ),
	);

	d.add( group( 'map', [
		line( ...v.pt( scene.light ), row.x( 0 ), row.y, { stroke: C.faint, sw: 2 } ), line( ...v.pt( scene.light ), rowEnd, row.y, { stroke: C.faint, sw: 2 } ),
		row.svg,
		text( rowEnd + 18, row.y + 10, 'shadow map', { id: 'map-name', size: 30, fill: C.dim } ),
	] ) );

	// the search of one point: its texels, what they see, and the ones that are closer to the light

	const search = ( id, p, color ) => {

		const result = pcss( scene, map, p, { near: NEAR } ), blocked = result.search.filter( ( tap ) => tap.blocked );
		const rays = ( list, stroke, cls ) => list.map( ( tap ) => [ v.ray( scene.light, map.hits[ tap.i ], { stroke, sw: 2, cls, draw: true } ), v.dot( map.hits[ tap.i ], 6, { fill: stroke, cls: 'hit' } ) ] );

		d.add( group( id, [
			group( `${ id }-read`, [ rays( result.search, color, 'read' ), taps( row, result.search, () => color ), span( row, result.search ) ] ),
			group( `${ id }-near`, [ rays( blocked, C.warn, 'near' ), taps( row, blocked, () => C.warn ) ] ),
			group( `${ id }-p`, [ v.ray( p, scene.light, { sw: 2, dash: '4 8', 'stroke-opacity': 0.7 } ), v.dot( p, 11, { fill: C.sun, stroke: C.ground, sw: 3 } ) ] ),
		] ) );

		return { result, blocked };

	};

	const one = search( 'one', P1, C.dim ), depth = v.pt( { x: 0, y: scene.light.y - one.result.blocker } )[ 1 ];

	d.add( group( 'average', [
		line( cx - 330, depth, cx + 120, depth, { stroke: C.warn, sw: 3, dash: '10 8' } ),
		text( cx + 136, depth + 9, 'average blocker depth', { size: 26, weight: 700, fill: C.warn } ),
	] ) );

	d.add( text( v.pt( P1 )[ 0 ], FLOOR + 58, `${ one.blocked.length } of ${ one.result.search.length } closer to the light`, { id: 'one-note', size: 26, anchor: 'middle', fill: C.warn } ) );

	search( 'two', P2, C.good );
	d.add( text( v.pt( P2 )[ 0 ], FLOOR + 58, 'fully lit', { id: 'two-note', size: 30, weight: 700, anchor: 'middle', fill: C.good } ) );

	// the timeline

	tl.to( '#f-wl', { fill: C.good, duration: 0.3 }, d.cue( 'The size of the light', 0.6 ) ).show( '#ok-wl', d.cue( 'The size of the light', 0.6 ) );
	tl.to( '#f-dr', { fill: C.good, duration: 0.3 }, d.cue( 'The depth of the receiver', 0.6 ) ).show( '#ok-dr', d.cue( 'The depth of the receiver', 0.6 ) );
	tl.to( '#f-db1, #f-db2', { fill: C.warn, duration: 0.3 }, d.cue( 'the depth of the occluder' ) ).show( '#ask', d.cue( 'the depth of the occluder' ), { scale: 0.4 } );
	tl.show( '#map', d.cue( 'the shadow map has it' ) );

	const first = d.cue( 'step one' );

	tl.hide( '#head', first - 0.3 ).show( '#step', first, { x: - 24 } );
	tl.show( '#one-p', first + 0.3 );

	const read = d.cue( 'read a handful' );

	tl.hide( '#map-name', read - 0.2 );
	tl.show( '#one-read', read ).draw( '#one-read .read', read, { duration: 0.5, stagger: 0.08 } );
	tl.show( '#one-near, #one-note', d.cue( 'average the depths' ) ).draw( '#one-near .near', d.cue( 'average the depths' ), { duration: 0.4 } );

	const found = d.cue( 'closer to the light' );

	tl.show( '#average', found, { x: - 16 } );
	tl.hide( '#ask', found + 0.5 ).show( '#ok-db', found + 0.7 ).to( '#f-db1, #f-db2', { fill: C.good, duration: 0.3 }, found + 0.7 );

	const none = d.cue( 'If there are none' );

	tl.hide( '#one-note', none - 0.3 ).to( '#one-read, #one-near, #one-p', { opacity: 0.18, duration: 0.3 }, none - 0.3 ).to( '#average', { opacity: 0.4, duration: 0.3 }, none - 0.3 );
	tl.show( '#two-p', none ).show( '#two-read', none + 0.2 ).draw( '#two-read .read', none + 0.2, { duration: 0.5, stagger: 0.08 } );
	tl.show( '#two-note', d.cue( 'fully lit' ) );

	// the second search finds nothing nearer: its group of blockers is empty
	tl.set( '#two-near', { opacity: 0 }, 0 );

}
