// Steps two and three of PCSS: the penumbra estimate sizes a PCF, so shadows are sharp at contact and wide far away.

import { C, group, line, text } from '../shared/draw.js';
import { makeMap, pcss, truth } from '../shared/shadow2d.js';
import { FLOOR, NEAR, P1, bracket, check, corner, expr, figure, formula, head, map, scene, span, taps, triangles, v } from './_pcss.js';

// a block that stands on the floor and a raised box, under the same light
const contact = { light: scene.light, boxes: [ { x0: - 6, y0: 0, x1: - 5.2, y1: 1.1 }, { x0: - 1.2, y0: 2.9, x1: 1.2, y1: 3.2 } ], floor: [ - 8.6, 7.9 ] };

export default function ( d ) {

	const { tl } = d;
	const f = formula(), row = v.mapRow( scene, map, { distance: NEAR, h: 30, id: 'row' } );
	const result = pcss( scene, map, P1, { near: NEAR } ), lit = result.filter.taps.filter( ( tap ) => tap.lit ).length;
	const [ px ] = v.pt( P1 ), [ cx, cy ] = v.pt( corner ), half = result.penumbra / 2 * v.scale, rowEnd = row.x( map.n );

	d.add( head( 'step2', '2 · Penumbra estimate' ), head( 'step3', '3 · PCF of that width' ) );

	// the scene of the blocker search, with what it found

	d.add( group( 'one', [
		triangles(),
		group( 'cone', v.region( [ scene.light, { x: P1.x - result.penumbra / 2, y: 0 }, { x: P1.x + result.penumbra / 2, y: 0 } ], { fill: C.sun, 'fill-opacity': 0.14 } ) ),
		figure(), f.svg, check( f.wl, f.y - 52 ), check( f.dr, f.y - 86 ), check( f.den + 30, f.y + 28 ),
		line( ...v.pt( scene.light ), row.x( 0 ), row.y, { stroke: C.faint, sw: 2 } ), line( ...v.pt( scene.light ), rowEnd, row.y, { stroke: C.faint, sw: 2 } ),
		row.svg,
		group( 'average', [ line( cx - 330, cy, cx + 120, cy, { stroke: C.warn, sw: 3, dash: '10 8' } ), text( cx + 136, cy + 9, 'average blocker depth', { size: 26, weight: 700, fill: C.warn } ) ] ),
		group( 'width', [ bracket( px - half, px + half, FLOOR + 30 ), expr( px, FLOOR + 76, [[ 'w', 'penumbra', null, C.sun ]], { size: 30, anchor: 'middle' } ).svg ] ),
		group( 'filter', [ taps( row, result.filter.taps, ( tap ) => tap.lit ? C.good : C.warn ), span( row, result.filter.taps ) ] ),
		text( rowEnd + 18, row.y + 10, [[ `${ lit } of ${ result.filter.taps.length }`, C.good ], ' lit' ], { id: 'answer', size: 30, weight: 700 } ),
		v.dot( P1, 11, { fill: C.sun, stroke: C.ground, sw: 3 } ),
	] ) );

	// contact hardening: what PCSS gives along the floor, over what the light really does

	const fine = makeMap( contact, 160, 1.5 ), at = ( x ) => pcss( contact, fine, { x, y: 0 }, { near: NEAR } );
	const mark = ( id, x, label ) => {

		const w = at( x ).penumbra / 2 * v.scale, [ mx ] = v.pt( { x, y: 0 } );
		return group( id, [ bracket( mx - w, mx + w, FLOOR - 22, { tick: 12 } ), text( mx, FLOOR - 40, label, { size: 30, weight: 700, anchor: 'middle', fill: C.sun } ) ] );

	};

	d.add( group( 'two', [
		v.scene( contact ),
		v.band( contact, ( p ) => pcss( contact, fine, p, { near: NEAR } ).visibility, { id: 'band-pcss', count: 192, offset: 18, h: 38 } ),
		v.band( contact, ( p ) => truth( contact, p, 200 ), { id: 'band-real', count: 192, offset: 68, h: 38 } ),
		text( v.pt( { x: contact.floor[ 0 ], y: 0 } )[ 0 ] - 16, FLOOR + 47, 'PCSS', { id: 'name-pcss', size: 30, weight: 700, anchor: 'end', fill: C.sun } ),
		text( v.pt( { x: contact.floor[ 0 ], y: 0 } )[ 0 ] - 16, FLOOR + 97, 'real', { id: 'name-real', size: 30, weight: 700, anchor: 'end' } ),
		mark( 'small', - 7.45, 'small filter' ), mark( 'wide', 2.5, 'wide filter' ),
	] ) );

	// the timeline

	tl.show( '#step2', 0.2, { x: - 24 } );
	tl.set( '#f-wl, #f-dr, #f-db1, #f-db2', { fill: C.good }, 0 );
	tl.draw( '#rays .ray', d.cue( 'into the similar triangles', - 0.5 ), { duration: 0.6, stagger: 0.1 } );
	tl.show( '#tri-up', d.cue( 'into the similar triangles' ) ).show( '#tri-down', d.cue( 'into the similar triangles', 0.3 ) );
	tl.show( '#width', d.cue( 'a penumbra width' ) ).to( '#f-wp', { fill: C.sun, duration: 0.3 }, d.cue( 'a penumbra width' ) );

	const third = d.cue( 'Step three' );

	tl.hide( '#step2, #tri-up, #tri-down, #rays, #average', third - 0.3 ).show( '#step3', third, { x: - 24 } );
	tl.show( '#cone', third + 0.3 );
	tl.show( '#filter', d.cue( 'a filter of that width' ) ).show( '#answer', d.cue( 'a filter of that width', 0.6 ) );

	const near = d.cue( 'Near contact' );

	tl.hide( '#one', near - 0.4 ).show( '#two', near );
	tl.show( '#band-pcss .cell, #name-pcss', near + 0.2, { stagger: 0.003 } ).show( '#band-real .cell, #name-real', near + 0.8, { stagger: 0.003 } );
	tl.show( '#small', d.cue( 'the filter is small' ) );
	tl.show( '#wide', d.cue( 'the filter is wide' ) );

}
