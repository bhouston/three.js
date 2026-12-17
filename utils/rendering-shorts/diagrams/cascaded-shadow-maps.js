// A view frustum from above, the camera at the bottom. One shadow map of N by N texels stretched over the whole
// frustum, then the frustum cut into three slices by distance, each with its own map of N by N texels fitted to the
// bounding box of the slice. The boxes, the texel sizes (the bars) and the sizes on screen are computed.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const APEX = [ 440, 1170 ], TAN = 0.5; // the camera, and the tangent of half of its field of view
const SPLITS = [ 0, 150, 350, 700 ]; // the distances that bound the slices, growing with distance
const N = 5; // texels along a side of every map
const THING = { distance: 110, r: 22 }; // something on the ground near the camera
const FARTHER = 600; // the same thing, far away
const BARS = 820;

// The bounding box of the frustum between two distances.
const box = ( from, to ) => ( { x: APEX[ 0 ] - TAN * to, y: APEX[ 1 ] - to, w: 2 * TAN * to, h: to - from } );

// A map over a box: its outline and the lines between its texels.
function grid( id, b, stroke ) {

	const lines = [];

	for ( let i = 1; i < N; i ++ ) lines.push( `M ${ b.x + i * b.w / N } ${ b.y } v ${ b.h } M ${ b.x } ${ b.y + i * b.h / N } h ${ b.w }` );

	return group( id, [ rect( b.x, b.y, b.w, b.h, { fill: stroke, 'fill-opacity': 0.1, stroke, sw: 6 } ), path( lines.join( ' ' ), { stroke, sw: 4, 'stroke-linecap': 'butt' } ) ] );

}

export default function ( d ) {

	const { tl } = d, far = SPLITS.at( - 1 );
	const whole = box( 0, far ), slices = [ 0, 1, 2 ].map( ( i ) => box( SPLITS[ i ], SPLITS[ i + 1 ] ) );
	const texel = ( b ) => Math.max( b.w, b.h ) / N; // the longer side of a texel on the ground
	const sizes = slices.map( texel ), colors = [ C.sun, C.bounce, C.ink ], names = [ 'near', 'middle', 'far' ];

	// how much of the width of the screen something takes
	const onScreen = ( distance ) => Math.asin( THING.r / distance ) / Math.atan( TAN );
	const share = [ THING.distance, FARTHER ].map( onScreen );

	if ( texel( whole ) < 3 * 2 * THING.r ) throw new Error( 'cascaded-shadow-maps: a texel of the single map is not a big patch of ground.' );
	if ( ! ( sizes[ 0 ] < 2 * THING.r && sizes[ 0 ] < sizes[ 1 ] && sizes[ 1 ] < sizes[ 2 ] ) ) throw new Error( 'cascaded-shadow-maps: the near texels are not tiny, or the far ones not coarse.' );
	if ( share[ 0 ] < 3 * share[ 1 ] ) throw new Error( 'cascaded-shadow-maps: the near thing is not much bigger on screen.' );

	const thing = [ APEX[ 0 ], APEX[ 1 ] - THING.distance ];

	// the texel of the single map that the thing is in
	const size = texel( whole ), hit = [ whole.x + Math.floor( ( thing[ 0 ] - whole.x ) / size ) * size, whole.y + Math.floor( ( thing[ 1 ] - whole.y ) / size ) * size ];

	// the frustum, the camera and the thing: always there
	d.add(
		polygon( [ APEX, [ whole.x, whole.y ], [ whole.x + whole.w, whole.y ]], { fill: C.panel, stroke: C.ink, sw: 5, 'stroke-linejoin': 'round' } ),
		text( BARS, 560, 'texel size', { id: 'head', size: 32, fill: C.dim } ),
	);

	// one map over everything
	d.add(
		grid( 'single', whole, C.dim ),
		rect( ...hit, size, size, { id: 'blocky', fill: '#000', 'fill-opacity': 0.6 } ),
		rect( ...hit, size, size, { id: 'hit', stroke: C.warn, sw: 8 } ),
		group( 'one', [ text( BARS, 1085, 'one texel', { size: 34, weight: 700, fill: C.warn } ), rect( BARS, 1103, size, 20, { fill: C.warn, rx: 4 } ) ] ),
	);

	// perspective: the same thing near and far, and the angle each takes at the camera
	const wedge = ( distance ) => polygon( [ APEX, [ APEX[ 0 ] - THING.r, APEX[ 1 ] - distance ], [ APEX[ 0 ] + THING.r, APEX[ 1 ] - distance ]], { fill: C.bounce, 'fill-opacity': 0.45 } );
	const percent = ( v ) => Math.round( v * 100 ) + '%';

	d.add( group( 'persp', [
		wedge( FARTHER ), wedge( THING.distance ),
		circle( APEX[ 0 ], APEX[ 1 ] - FARTHER, THING.r, { fill: C.good } ),
		text( APEX[ 0 ] + 44, APEX[ 1 ] - FARTHER + 18, percent( share[ 1 ] ), { size: 52, weight: 700, fill: C.bounce } ),
		text( APEX[ 0 ] + 100, thing[ 1 ] + 18, percent( share[ 0 ] ), { size: 52, weight: 700, fill: C.bounce } ),
		text( 690, 800, 'share of', { size: 40, weight: 700 } ), text( 690, 850, 'the screen', { size: 40, weight: 700 } ),
	] ) );

	// the cascades: the cuts, a map per slice, and the size of a texel of each
	d.add(
		slices.map( ( b, i ) => grid( `c${ i }`, b, colors[ i ] ) ),
		group( 'cuts', SPLITS.slice( 1, - 1 ).map( ( distance ) => line( APEX[ 0 ] - TAN * distance, APEX[ 1 ] - distance, APEX[ 0 ] + TAN * distance, APEX[ 1 ] - distance, { stroke: C.ink, sw: 8 } ) ) ),
		slices.map( ( b, i ) => group( `b${ i }`, [
			text( BARS, b.y + b.h / 2 - 10, names[ i ], { size: 34, weight: 700, fill: colors[ i ] } ),
			rect( BARS, b.y + b.h / 2 + 8, sizes[ i ], 20, { fill: colors[ i ], rx: 4 } ),
		] ) ),
	);

	d.add(
		circle( ...thing, THING.r, { fill: C.good } ),
		circle( ...APEX, 16, { fill: C.ink, stroke: C.ground, sw: 4 } ),
		text( APEX[ 0 ] - 30, 1200, 'camera', { size: 32, weight: 700, anchor: 'end' } ),
	);

	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const stretch = d.cue( 'Stretch it over' ), perspective = d.cue( 'But perspective' ), cut = d.cue( 'So cut the view' ), give = d.cue( 'give each slice' );

	tl.set( '#single, #hit, #one, #blocky, #persp', { opacity: 0 }, 0 );

	// one map
	off( '#c0, #c1, #c2, #b0, #b1, #b2, #cuts', stretch - 0.3 );
	on( '#single', stretch );
	on( '#hit, #one', d.cue( 'near the camera each texel' ) );
	on( '#blocky', d.cue( 'blocky shadows' ) );

	// near things are big on screen
	off( '#single, #hit, #one, #blocky, #head', perspective - 0.3 );
	on( '#persp', perspective );

	// the slices and their maps
	off( '#persp', cut - 0.3 );
	on( '#cuts, #head', cut );
	tl.to( '#c0, #c1, #c2', { opacity: 1, duration: 0.3, stagger: 0.35 }, give );
	on( '#b0', d.cue( 'The near slice is small' ) );
	tl.pulse( '#c0', d.cue( 'its texels are tiny' ), { amount: 1.15 } );
	on( '#b1, #b2', d.cue( 'The far slices are huge' ) );

}
