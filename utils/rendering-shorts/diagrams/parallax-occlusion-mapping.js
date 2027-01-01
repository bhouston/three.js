// A flat surface from the side, as the lid of a shallow box with a height map inside it. The view ray of one pixel is
// marched down through the box in equal steps of depth until it is below the stored height, and the hit is placed
// between the last two steps. The colour is read from the texel under the hit and not from the one under the point
// where the ray entered. The heights, the march, the hit, both texels and the texels no ray can reach are computed.
// Two renders (scenes/parallax-occlusion-mapping*.js) are shown in its place: the depth turned on, and the bricks with their straight edge.

import { C, AREA, circle, group, line, path, polygon, rect, text, textWidth } from '../shared/draw.js';

const TEXELS = 30, W = AREA.w / TEXELS;
const LID = 660, DEPTH = 330, STRIP = 64, LAYERS = 16; // the surface, the depth of the box, the colour texels, the steps through the box
const EYE = [ 150, 480 ];
const TOP = 0.12, GAP = 0.8; // how deep the top of a brick and the mortar are, as fractions of the box
const BRICKS = [ '#d9603f', '#e9b04f', '#c7527a', '#e38a4a', '#d9603f' ], MORTAR = '#9aa7b5';

const f = ( v ) => v.toFixed( 1 );

export default function ( d ) {

	const { tl } = d;

	// the height map: three texels of brick top, two of slope, two of mortar, two of slope
	const kind = ( i ) => ( i + 6 ) % 9, brick = ( i ) => Math.floor( ( i + 6 ) / 9 );
	const depths = Array.from( { length: TEXELS }, ( _, i ) => TOP + ( GAP - TOP ) * [ 2, 1, 0, 0, 0, 1, 2, 3, 3 ][ kind( i ) ] / 3 );
	const colours = depths.map( ( _, i ) => kind( i ) >= 7 ? MORTAR : BRICKS[ brick( i ) ] );

	// the depth of the surface under x, read with a linear filter, and the texel of x
	const depth = ( x ) => {

		const u = Math.min( TEXELS - 1, Math.max( 0, ( x - AREA.x ) / W - 0.5 ) ), i = Math.min( TEXELS - 2, Math.floor( u ) );
		return DEPTH * ( depths[ i ] + ( depths[ i + 1 ] - depths[ i ] ) * ( u - i ) );

	};

	const texel = ( x ) => Math.min( TEXELS - 1, Math.max( 0, Math.floor( ( x - AREA.x ) / W ) ) );

	// Marches the ray that enters the lid at x: a step is one layer of depth. The hit is where the line between the last
	// two steps crosses the line between the two heights read there.
	function march( x ) {

		const run = ( x - EYE[ 0 ] ) / ( LID - EYE[ 1 ] ), layer = DEPTH / LAYERS, steps = [];

		for ( let i = 1; i <= LAYERS; i ++ ) {

			const here = { x: x + run * layer * i, z: layer * i };

			steps.push( here );

			if ( here.z >= depth( here.x ) ) {

				const last = steps.at( - 2 ) ?? { x, z: 0 }, above = depth( last.x ) - last.z, below = here.z - depth( here.x ), t = above / ( above + below );
				return { enter: x, steps, hit: { x: last.x + ( here.x - last.x ) * t, z: last.z + ( here.z - last.z ) * t } };

			}

		}

		return { enter: x, steps, hit: steps.at( - 1 ) };

	}

	// the pixel that is shown enters over the end of a brick, and lands on the next one
	const ray = march( AREA.x + 7.5 * W - 10 ), { hit, steps } = ray, read = [ texel( ray.enter ), texel( hit.x ) ];

	if ( steps.length < 6 ) throw new Error( 'parallax-occlusion-mapping: the march is too short to show.' );
	if ( Math.abs( depth( hit.x ) - hit.z ) > DEPTH / LAYERS / 2 ) throw new Error( 'parallax-occlusion-mapping: the hit is not on the surface.' );
	if ( colours[ read[ 0 ] ] === colours[ read[ 1 ] ] ) throw new Error( 'parallax-occlusion-mapping: the two texels have the same colour.' );

	// every pixel of the lid: the texels that are never read are hidden behind a brick
	const seen = new Set( Array.from( { length: 180 }, ( _, i ) => texel( march( AREA.x + 2.5 + i * 5 ).hit.x ) ) );
	const hidden = depths.map( ( _, i ) => i ).filter( ( i ) => ! seen.has( i ) && kind( i ) >= 7 && i > 3 );
	const fan = [ 230, 400, 480, 560, 640, 720 ].map( march ).filter( ( other ) => other.hit.x < AREA.right - 20 );

	if ( hidden.length === 0 ) throw new Error( 'parallax-occlusion-mapping: no brick hides anything.' );

	const profile = Array.from( { length: 181 }, ( _, i ) => [ AREA.x + i * 5, LID + depth( AREA.x + i * 5 ) ] );
	const plate = ( id, x, y, label, fill, anchor = 'middle' ) => {

		const w = textWidth( label, 42 ) + 60, left = anchor === 'end' ? x - w : anchor === 'start' ? x : x - w / 2;
		return group( id, [ rect( left, y - 46, w, 66, { fill: C.ground, stroke: fill, sw: 4, rx: 12 } ), text( left + w / 2, y, label, { size: 42, weight: 700, anchor: 'middle', fill } ) ] );

	};

	// a texel that is read: a line down to it, and a frame around it
	const lookup = ( id, from, index, fill ) => group( id, [
		line( from.x, LID + from.z, AREA.x + ( index + 0.5 ) * W, LID + DEPTH, { stroke: fill, sw: 5, dash: '8 10' } ),
		rect( AREA.x + index * W - 5, LID + DEPTH - 5, W + 10, STRIP + 10, { stroke: fill, sw: 8, rx: 4 } ),
	] );

	const where = AREA.x + ( hidden.reduce( ( a, b ) => Math.abs( b - 17 ) < Math.abs( a - 17 ) ? b : a ) + 0.5 ) * W;

	d.add(
		// the box, and the height map in it
		rect( AREA.x, LID, AREA.w, DEPTH, { id: 'box', fill: C.ground, stroke: C.faint, sw: 4 } ),
		group( 'field', [
			polygon( [ ...profile, [ AREA.right, LID + DEPTH ], [ AREA.x, LID + DEPTH ]], { fill: C.panel } ),
			depths.map( ( _, i ) => path( 'M ' + profile.slice( i * 6, i * 6 + 7 ).map( ( [ x, y ] ) => `${ f( x ) } ${ f( y ) }` ).join( ' L ' ), { stroke: colours[ i ], sw: 12, 'stroke-linecap': 'butt' } ) ),
		] ),
		plate( 'field-name', AREA.right - 16, LID + DEPTH - 30, 'height map', C.ink, 'end' ),

		// the colour texture, and the lid
		colours.map( ( colour, i ) => rect( AREA.x + i * W, LID + DEPTH, W + 0.5, STRIP, { fill: colour } ) ),
		rect( AREA.x, LID + DEPTH, AREA.w, STRIP, { stroke: C.ink, sw: 4 } ),
		text( AREA.x, LID + DEPTH + STRIP + 52, 'colour texture', { size: 42, weight: 700 } ),
		line( AREA.x, LID, AREA.right, LID, { id: 'lid', stroke: C.ink, sw: 10 } ),
		text( AREA.right, LID - 26, 'lid', { id: 'lid-name', size: 42, weight: 700, anchor: 'end' } ),

		// the rays of other pixels
		group( 'fan', [
			fan.map( ( other ) => line( ...EYE, other.hit.x, LID + other.hit.z, { stroke: C.sun, sw: 4, opacity: 0.7 } ) ),
			fan.map( ( other ) => circle( other.hit.x, LID + other.hit.z, 9, { fill: C.sun } ) ),
			plate( null, where, LID + DEPTH * GAP - 30, 'hidden', C.warn ),
		] ),

		// one pixel: its ray, its steps and the two texels
		lookup( 'entered', { x: ray.enter, z: 0 }, read[ 0 ], C.warn ),
		lookup( 'there', hit, read[ 1 ], C.good ),
		line( ...EYE, ray.enter, LID, { id: 'ray', stroke: C.sun, sw: 7 } ),
		line( ray.enter, LID, hit.x, LID + hit.z, { id: 'inside', stroke: C.sun, sw: 7 } ),
		steps.map( ( step ) => circle( step.x, LID + step.z, 8, { cls: 'step', fill: C.ink } ) ),
		circle( ray.enter, LID, 13, { id: 'enter', fill: C.warn } ),
		circle( hit.x, LID + hit.z, 15, { id: 'hit', fill: C.good, stroke: C.ground, sw: 4 } ),
		group( 'eye', [
			path( `M ${ EYE[ 0 ] - 46 } ${ EYE[ 1 ] } Q ${ EYE[ 0 ] } ${ EYE[ 1 ] - 44 } ${ EYE[ 0 ] + 46 } ${ EYE[ 1 ] } Q ${ EYE[ 0 ] } ${ EYE[ 1 ] + 44 } ${ EYE[ 0 ] - 46 } ${ EYE[ 1 ] } Z`, { fill: C.ground, stroke: C.sun, sw: 6 } ),
			circle( ...EYE, 14, { fill: C.sun } ),
		] ),

		group( 'edge', [
			rect( AREA.x - 8, LID - 24, AREA.w + 16, 48, { stroke: C.warn, sw: 6, rx: 24 } ),
			plate( null, AREA.right, LID - 60, 'straight edge', C.warn, 'end' ),
		] ),
	);

	const pom = d.cue( 'Parallax occlusion' ), treat = d.cue( 'Treat the surface' ), map = d.cue( 'with a height map' ), each = d.cue( 'For each pixel' ), marchAt = d.cue( 'march it down' ), dips = d.cue( 'until it dips' );
	const sample = d.cue( 'Sample the colour' ), not = d.cue( 'not where' ), bricks = d.cue( 'Bricks now' ), overlap = d.cue( 'overlap each other' ), only = d.cue( 'Only the silhouette' );

	tl.set( '#fan, #edge, #lid-name, #field-name', { opacity: 0 }, 0 );

	// a flat surface: the texel under the pixel
	tl.to( '#field, #box, #inside, .step, #hit, #there', { opacity: 0, duration: 0.3 }, 0.6 );
	tl.pulse( '#entered', d.cue( 'the bumps do not' ) );
	tl.to( '#entered, #ray, #enter', { opacity: 0, duration: 0.3 }, pom );

	// the lid of a box, and the height map in it
	tl.to( '#lid-name', { opacity: 1, duration: 0.3 }, treat + 0.5 );
	tl.to( '#box', { opacity: 1, duration: 0.3 }, d.cue( 'shallow box' ) - 0.2 );
	tl.to( '#field, #field-name', { opacity: 1, duration: 0.4 }, map );

	// the march
	tl.to( '#ray, #enter', { opacity: 1, duration: 0.3 }, each + 0.6 );
	tl.to( '#lid-name, #field-name', { opacity: 0, duration: 0.3 }, marchAt - 0.2 );
	tl.to( '.step', { opacity: 1, duration: 0.1, stagger: ( dips + 0.4 - marchAt ) / steps.length }, marchAt );
	tl.to( '#inside', { opacity: 1, duration: 0.3 }, dips + 0.3 );
	tl.to( '#hit', { opacity: 1, duration: 0.2 }, dips + 0.5 );
	tl.pulse( '#hit', dips + 0.7, { amount: 1.5 } );

	// the texel under the hit, not under the entry
	tl.to( '#there', { opacity: 1, duration: 0.3 }, sample );
	tl.to( '#entered', { opacity: 1, duration: 0.3 }, not );

	// every pixel, and what none of them reaches
	tl.to( '#entered, #there, .step', { opacity: 0, duration: 0.3 }, bricks - 0.2 );
	tl.to( '#fan', { opacity: 1, duration: 0.4 }, bricks );
	tl.pulse( '#fan', overlap, { amount: 1.02 } );

	// the surface is still flat
	tl.to( '#fan', { opacity: 0, duration: 0.3 }, only - 0.2 );
	tl.to( '#edge', { opacity: 1, duration: 0.3 }, d.cue( 'the edge is still' ) - 0.4 );

	// the renders, on a plate over the diagram: the scene turns the depth on from 1.2 s to 2 s, at "adds that depth"
	const STAGE = [ 90, 540, 900, 560 ], off = d.cue( 'the edge is still' ) - 0.4;

	d.add(
		rect( AREA.x - 12, AREA.y - 4, AREA.w + 24, AREA.h + 8, { id: 'stage', fill: C.ground, stroke: C.faint, sw: 4, rx: 12 } ),
		text( AREA.x + 20, 492, 'normal map only', { id: 'render-flat', size: 44, weight: 700, fill: C.warn } ),
		text( AREA.x + 20, 492, 'parallax occlusion', { id: 'render-deep', size: 44, weight: 700, fill: C.good } ),
		text( AREA.cx, 1160, 'the square is still flat', { id: 'render-edge', size: 44, weight: 700, anchor: 'middle', fill: C.warn } ),
	);

	d.video( 'parallax-occlusion-mapping', { at: pom, duration: treat + 0.2 - pom, rect: STAGE } );
	d.video( 'parallax-occlusion-mapping-edge', { at: overlap, duration: d.end - overlap, rect: STAGE } );

	tl.set( '#stage, #render-flat, #render-deep, #render-edge', { opacity: 0 }, 0 );
	tl.to( '#stage, #render-flat', { opacity: 1, duration: 0.25 }, pom );
	tl.to( '#render-flat', { opacity: 0, duration: 0.25 }, pom + 1.3 );
	tl.to( '#render-deep', { opacity: 1, duration: 0.25 }, pom + 1.6 );
	tl.to( '#stage, #render-deep', { opacity: 0, duration: 0.25 }, treat - 0.05 );
	tl.to( '#stage, #render-deep', { opacity: 1, duration: 0.25 }, overlap );
	tl.to( '#render-edge', { opacity: 1, duration: 0.25 }, off );
	tl.set( '#edge', { opacity: 0 }, d.end - 0.3 ); // it was under the plate
	tl.to( '#stage, #render-deep, #render-edge', { opacity: 0, duration: 0.25 }, d.end - 0.25 );

	// back to the first picture
	tl.to( '#edge', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#entered, #there, .step', { opacity: 1, duration: 0.3 }, d.end + 0.2 );

}
