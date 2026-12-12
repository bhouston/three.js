// What a geometry check cannot see: a shadow moves over a wall, nothing changes its depth, and the history holds the old colour.

import { C, group, rect, tag, text } from '../shared/draw.js';
import { blend, render, view } from '../shared/taa2d.js';
import { check, head, wall } from './_ghost.js';

const W = 16, H = 9, FRAMES = 20;
const ALPHA = 0.15; // a slow blend, so that the lag is plain to see

// the shadow of a post, `k` frames into its sweep
const shadow = ( k ) => [[ 0.8 * k - 6, 0 ], [ 0.8 * k + 2, 0 ], [ 0.8 * k, H ], [ 0.8 * k - 8, H ]];

export default function ( d ) {

	const { tl } = d;
	const v = view( 120, 270, 62 ), lit = render( wall, W, H );

	// the wall under the shadow, as each frame renders it
	const frame = ( k ) => {

		const mask = render( { background: [ 0, 0, 0 ], shapes: [ { points: shadow( k ), color: [ 1, 1, 1 ] } ] }, W, H );
		return lit.map( ( row, j ) => row.map( ( color, i ) => color.map( ( c ) => c * ( 1 - 0.75 * mask[ j ][ i ][ 0 ] ) ) ) );

	};

	// the history: every depth agrees, so nothing is rejected, and the shadow of the frames before stays in it
	const images = [ frame( 0 ) ];

	for ( let k = 1; k <= FRAMES; k ++ ) images.push( blend( images[ k - 1 ], frame( k ), ALPHA ) );

	d.add( head( 'head', 'Same geometry, new colour' ), head( 'name', '2 · Neighbourhood clamping' ) );

	d.add( group( 'wall', [
		images.map( ( image, k ) => v.image( image, { id: `im${ k }`, cls: 'im' } ) ),
		v.grid( W, H, { stroke: C.edge } ),
		`<clipPath id="clip">${ rect( 120, 270, W * 62, H * 62 ) }</clipPath>`,
		group( null, v.shapes( { shapes: [ { points: shadow( 0 ) } ] }, { id: 'edge', stroke: C.ink, 'stroke-dasharray': '10 8' } ), { 'clip-path': 'url(#clip)' } ),
	] ) );

	d.add( tag( v.X( W ) - 20, v.Y( H ) - 76, 'the shadow now', { id: 'true', anchor: 'end' } ) );
	d.add( tag( 140, v.Y( H ) - 76, 'the history: where it was', { id: 'ghost', fill: C.warn } ) );

	// the depth buffer of the same frames: flat

	const x = 1200;

	d.add( group( 'depth', [
		rect( x, 270, W * 36, H * 36, { fill: 'rgb(69,74,82)', stroke: C.edge, sw: 2 } ),
		view( x, 270, 36 ).grid( W, H, { stroke: C.edge } ),
		text( x, 270 + H * 36 + 46, 'depth: no change', { size: 30, weight: 700, fill: C.good } ),
		check( x + 286, 270 + H * 36 + 34 ),
	] ) );

	const names = [ 'lighting', 'shadows', 'reflections', 'particles' ];

	d.add( group( 'list', names.map( ( name, i ) => text( x + ( i >> 1 ) * 300, 740 + ( i & 1 ) * 66, name, { id: `miss${ i }`, size: 44, weight: 700 } ) ) ) );

	d.add( group( 'credit', [
		text( x, 740, 'Karis, 2014', { size: 52, weight: 900, fill: C.sun } ),
		text( x, 798, 'Unreal Engine 4', { size: 40, weight: 700 } ),
		text( x, 846, 'High Quality Temporal Supersampling', { size: 26, fill: C.dim } ),
	] ) );

	// the timeline: the shadow sweeps until the fix is named

	const named = d.cue( 'So the real workhorse' ), each = named / ( FRAMES + 1 );

	tl.set( '#wall .im', { opacity: 0 }, 0 ).set( '#im0', { opacity: 1 }, 0 );

	for ( let k = 1; k <= FRAMES; k ++ ) tl.set( `#im${ k }`, { opacity: 1 }, k * each ).set( '#edge', { x: 0.8 * k * v.cell }, k * each );

	tl.show( '#depth', d.cue( 'depth tests miss' ) );
	names.forEach( ( name, i ) => tl.show( `#miss${ i }`, d.cue( [ 'lighting changes', 'moving shadows', 'reflections', 'particles' ][ i ] ), { x: - 16 } ) );
	tl.show( '#true', d.cue( 'moving shadows' ) ).show( '#ghost', d.cue( 'Anything that changes colour' ) );

	tl.hide( '#head, #list, #true, #ghost', named - 0.3 ).to( '#wall, #depth', { opacity: 0.3, duration: 0.4 }, named );
	tl.show( '#name', d.cue( 'neighbourhood clamping' ), { x: - 24 } );
	tl.show( '#credit', d.cue( 'Brian Karis' ) );

}
