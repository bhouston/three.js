// Where PCSS gives: two occluders at different depths average into a blocker that is not there.

import { C, group, line, rect, text } from '../shared/draw.js';
import { makeMap, pcss, truth } from '../shared/shadow2d.js';
import { FLOOR, head, span, taps, v } from './_pcss.js';

const NEAR = 1.9;
const scene = { light: { x: 0, y: 5.6, r: 1 }, boxes: [ { x0: - 2.4, y0: 3.05, x1: 0.6, y1: 3.3 }, { x0: - 0.6, y0: 0.5, x1: 1.55, y1: 0.8 } ], floor: [ - 8.6, 7.9 ] };
const P = { x: 1.8, y: 0 };

export default function ( d ) {

	const { tl } = d;
	const map = makeMap( scene, 24, 1 ), row = v.mapRow( scene, map, { distance: NEAR, h: 30, id: 'row' } );
	const result = pcss( scene, map, P, { near: NEAR } ), blocked = result.search.filter( ( tap ) => tap.blocked );
	const ghost = scene.light.y - result.blocker, [ , gy ] = v.pt( { x: 0, y: ghost } );
	const hits = blocked.map( ( tap ) => map.hits[ tap.i ] ), gx0 = v.pt( hits[ 0 ] )[ 0 ] - 60, gx1 = v.pt( hits[ hits.length - 1 ] )[ 0 ] + 60;

	d.add( head( 'head', 'One flat blocker, assumed' ) );

	d.add(
		line( ...v.pt( scene.light ), row.x( 0 ), row.y, { stroke: C.faint, sw: 2 } ), line( ...v.pt( scene.light ), row.x( map.n ), row.y, { stroke: C.faint, sw: 2 } ),
		row.svg, v.scene( scene ),
	);

	d.add( scene.boxes.map( ( box, k ) => text( v.pt( { x: box.x0, y: 0 } )[ 0 ] - 20, v.pt( { x: 0, y: box.y0 } )[ 1 ] - 2, [ 'near the light', 'near the floor' ][ k ], { size: 30, fill: C.bounce, anchor: 'end' } ) ) );

	// the blocker search of one point finds both boxes

	d.add( group( 'search', [
		v.ray( P, scene.light, { sw: 2, dash: '4 8', 'stroke-opacity': 0.7 } ),
		result.search.map( ( tap ) => [ v.ray( scene.light, map.hits[ tap.i ], { stroke: tap.blocked ? C.warn : C.dim, sw: 2, cls: 'read', draw: true } ), v.dot( map.hits[ tap.i ], 6, { fill: tap.blocked ? C.warn : C.dim } ) ] ),
		taps( row, result.search, ( tap ) => tap.blocked ? C.warn : C.dim ), span( row, result.search ),
	] ), v.dot( P, 11, { fill: C.sun, stroke: C.ground, sw: 3, id: 'p' } ) );

	// their depths, and the average: a blocker between the two

	d.add( group( 'ghost', [
		group( 'pull', hits.map( ( hit ) => line( v.pt( hit )[ 0 ], v.pt( hit )[ 1 ], v.pt( hit )[ 0 ], gy, { stroke: C.warn, sw: 2, dash: '3 7' } ) ) ),
		rect( gx0, gy - 12, gx1 - gx0, 24, { stroke: C.warn, sw: 3, dash: '10 8', rx: 4, fill: C.warn, 'fill-opacity': 0.12 } ),
		text( gx1 + 20, gy + 10, 'no blocker here', { id: 'ghost-name', size: 30, weight: 700, fill: C.warn } ),
	] ) );

	// along the floor: PCSS over what the light really does, and where they part

	const fine = makeMap( scene, 160, 1.5 ), count = 192, [ f0, f1 ] = scene.floor, cell = ( f1 - f0 ) / count;
	const filtered = ( p ) => pcss( scene, fine, p, { near: NEAR } ).visibility, real = ( p ) => truth( scene, p, 200 );

	// the longest stretch of the floor where the two differ
	let run = [], wrong = [];

	for ( let k = 0; k <= count; k ++ ) {

		const p = { x: f0 + ( k + 0.5 ) * cell, y: 0 };

		if ( k < count && Math.abs( filtered( p ) - real( p ) ) > 0.12 ) run.push( p.x );
		else {

			if ( run.length > wrong.length ) wrong = run;
			run = [];

		}

	}

	const w0 = v.pt( { x: wrong[ 0 ] - cell / 2, y: 0 } )[ 0 ], w1 = v.pt( { x: wrong[ wrong.length - 1 ] + cell / 2, y: 0 } )[ 0 ];

	const left = v.pt( { x: f0, y: 0 } )[ 0 ] - 16;

	d.add( group( 'bands', [
		v.band( scene, filtered, { id: 'band-pcss', count, offset: 18, h: 38 } ),
		v.band( scene, real, { id: 'band-real', count, offset: 68, h: 38 } ),
		text( left, FLOOR + 47, 'PCSS', { size: 30, weight: 700, anchor: 'end', fill: C.sun } ),
		text( left, FLOOR + 97, 'real', { size: 30, weight: 700, anchor: 'end' } ),
		group( 'wrong', [ rect( w0, FLOOR + 12, w1 - w0, 100, { stroke: C.warn, sw: 3, rx: 4 } ), line( w1, FLOOR + 12, w1 + 150, FLOOR - 34, { stroke: C.warn, sw: 3 } ), text( w1 + 162, FLOOR - 28, 'wrong width', { size: 30, weight: 700, fill: C.warn } ) ] ),
	] ) );

	// the timeline

	tl.show( '#head', d.cue( 'It assumes' ), { x: - 24 } );

	const overlap = d.cue( 'When occluders' );

	tl.show( '#p', overlap ).show( '#search', overlap + 0.3 ).draw( '#search .read', overlap + 0.3, { duration: 0.5, stagger: 0.08 } );
	tl.show( '#ghost', d.cue( 'their depths are averaged' ), { duration: 0.6 } );
	tl.show( '#ghost-name', d.cue( 'a blocker that isn\'t there' ) );

	const width = d.cue( 'the penumbra comes out' );

	tl.to( '#search', { opacity: 0.3, duration: 0.3 }, width - 0.2 );
	tl.show( '#bands', width ).show( '#band-pcss .cell, #band-real .cell', width, { stagger: 0.002 } );
	tl.show( '#wrong', d.cue( 'the wrong width' ) );

}
