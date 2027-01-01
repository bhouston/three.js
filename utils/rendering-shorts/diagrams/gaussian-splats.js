// A picture, a sunset over hills and water, made of forty soft elliptical blobs: 2D Gaussians, each with a position,
// two sizes and a rotation, a colour and an opacity, blended back to front. They are fitted here as the narration
// says: rough blobs coloured from the picture, rendered, compared with it, and nudged whenever a nudge shrinks the
// difference, thousands of times (a seeded random search, where the real method follows the gradient). The picture,
// the blobs at every stage and the difference are computed; a blob is drawn as a radial gradient that follows its
// Gaussian out to three standard deviations.

import { C, AREA, circle, group, line, rect, text } from '../shared/draw.js';

const GW = 30, GH = 20, S = 30, X0 = AREA.x, Y0 = 580; // the picture in pixels, and a pixel on the screen
const COUNT = 40, STEPS = 10000, SHOWN = [ 0, 80, 500, 2500, STEPS ]; // blobs, nudges that are tried, and the stages that are drawn
const RING = 1.25; // the standard deviations at which a blob is outlined
const GROUND = [ 13 / 255, 15 / 255, 18 / 255 ]; // what the blobs are blended onto
const FALLOFF = [ 0, 0.15, 0.3, 0.45, 0.6, 0.8, 1 ]; // where the gradient of a blob has a stop, as a part of three standard deviations

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const clamp = ( v, low, high ) => Math.min( high, Math.max( low, v ) );
const lerp = ( a, b, t ) => a.map( ( v, i ) => v + ( b[ i ] - v ) * t );
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( clamp( v, 0, 1 ) * 255 ) ).join( ',' ) })`;

// The photograph: a sky, a sun, two hills and water, at u across and v down.
function photo( u, v ) {

	const bell = ( at, width ) => Math.exp( - ( ( ( u - at ) / width ) ** 2 ) ), horizon = 0.68, hills = horizon - Math.max( 0.3 * bell( 0.2, 0.17 ), 0.2 * bell( 0.9, 0.14 ) );

	if ( v > horizon ) return Math.abs( u - 0.6 ) < 0.07 ? [ 0.98, 0.62, 0.3 ] : [ 0.07, 0.22, 0.33 ]; // water, and the sun on it
	if ( v > hills ) return [ 0.17, 0.1, 0.25 ];
	if ( Math.hypot( u - 0.6, ( v - 0.42 ) * GH / GW ) < 0.09 ) return [ 1, 0.93, 0.62 ];

	return lerp( [ 0.12, 0.17, 0.45 ], [ 0.98, 0.5, 0.28 ], clamp( v / horizon, 0, 1 ) ** 1.5 );

}

// How much of each pixel a blob covers: its opacity times its Gaussian, out to three standard deviations.
function footprint( { x, y, sx, sy, angle, opacity }, out ) {

	const cos = Math.cos( angle ), sin = Math.sin( angle );

	for ( let j = 0, k = 0; j < GH; j ++ ) for ( let i = 0; i < GW; i ++, k ++ ) {

		const dx = i + 0.5 - x, dy = j + 0.5 - y, a = ( dx * cos + dy * sin ) / sx, b = ( dy * cos - dx * sin ) / sy, q = a * a + b * b;
		out[ k ] = q > 9 ? 0 : opacity * Math.exp( - 0.5 * q );

	}

	return out;

}

// Fits the blobs to the photograph, and returns them and the difference at the stages that are drawn.
function fit() {

	const random = mulberry32( 3 ), pixels = GW * GH;
	const target = Array.from( { length: pixels }, ( _, k ) => photo( ( k % GW + 0.5 ) / GW, ( Math.floor( k / GW ) + 0.5 ) / GH ) );

	// rough blobs: on a jittered grid, round, coloured by the photograph under them, at depths of their own
	const blobs = Array.from( { length: COUNT }, ( _, n ) => {

		const x = ( n % 8 + 0.2 + random() * 0.6 ) * GW / 8, y = ( Math.floor( n / 8 ) + 0.2 + random() * 0.6 ) * GH / 5;
		return { x, y, sx: 2.4, sy: 2.4, angle: 0, colour: photo( x / GW, y / GH ), opacity: 0.7, depth: random() };

	} ).sort( ( a, b ) => b.depth - a.depth ); // sorted by depth, the farthest first

	const covers = blobs.map( ( blob ) => footprint( blob, new Float32Array( pixels ) ) ), trial = new Float32Array( pixels );

	// the difference between the photograph and the blobs, blended back to front
	const difference = ( index, cover, colour ) => {

		let sum = 0;

		for ( let k = 0; k < pixels; k ++ ) {

			let [ r, g, b ] = GROUND;

			for ( let n = 0; n < COUNT; n ++ ) {

				const a = n === index ? cover[ k ] : covers[ n ][ k ];
				if ( a === 0 ) continue;

				const c = n === index ? colour : blobs[ n ].colour;
				r += ( c[ 0 ] - r ) * a; g += ( c[ 1 ] - g ) * a; b += ( c[ 2 ] - b ) * a;

			}

			sum += ( r - target[ k ][ 0 ] ) ** 2 + ( g - target[ k ][ 1 ] ) ** 2 + ( b - target[ k ][ 2 ] ) ** 2;

		}

		return Math.sqrt( sum / ( 3 * pixels ) );

	};

	const copy = () => blobs.map( ( blob ) => ( { ...blob, colour: [ ...blob.colour ] } ) ), stages = [];
	let best = difference( - 1 );

	for ( let step = 0; step <= STEPS; step ++ ) {

		if ( SHOWN.includes( step ) ) stages.push( { blobs: copy(), difference: best } );
		if ( step === STEPS ) break;

		// one nudge of one blob: where it is, its size and stretch, its rotation, its colour or its opacity
		const index = Math.floor( random() * COUNT ), blob = blobs[ index ], kind = Math.floor( random() * 5 ), by = 1 - 0.75 * step / STEPS, jolt = () => ( random() * 2 - 1 ) * by;
		const next = { ...blob, colour: [ ...blob.colour ] };

		if ( kind === 0 ) Object.assign( next, { x: clamp( blob.x + jolt() * 1.5, 0, GW ), y: clamp( blob.y + jolt() * 1.5, 0, GH ) } );
		if ( kind === 1 ) Object.assign( next, { sx: clamp( blob.sx * Math.exp( jolt() * 0.35 ), 0.8, 8 ), sy: clamp( blob.sy * Math.exp( jolt() * 0.35 ), 0.8, 8 ) } );
		if ( kind === 2 ) next.angle = blob.angle + jolt() * 0.6;
		if ( kind === 3 ) next.colour = blob.colour.map( ( v ) => clamp( v + jolt() * 0.25, 0, 1 ) );
		if ( kind === 4 ) next.opacity = clamp( blob.opacity + jolt() * 0.3, 0.15, 1 );

		const now = difference( index, footprint( next, trial ), next.colour );

		if ( now < best ) {

			best = now; blobs[ index ] = next; covers[ index ].set( trial );

		}

	}

	return { target, stages };

}

export default function ( d ) {

	const { tl } = d, { target, stages } = fit(), last = stages.at( - 1 ), first = stages[ 0 ];

	if ( last.difference > first.difference * 0.6 ) throw new Error( `gaussian-splats: the nudges only took the difference from ${ first.difference.toFixed( 3 ) } to ${ last.difference.toFixed( 3 ) }.` );
	if ( stages.some( ( stage, k ) => k > 0 && stage.difference > stages[ k - 1 ].difference ) ) throw new Error( 'gaussian-splats: a stage is worse than the one before it.' );

	console.log( `gaussian-splats: difference ${ stages.map( ( stage ) => stage.difference.toFixed( 3 ) ).join( ' > ' ) }.` );

	// a blob on the screen: a circle of three standard deviations, stretched and turned, filled with its Gaussian
	const place = ( { x, y, sx, sy, angle }, k = 3 ) => `translate(${ ( X0 + x * S ).toFixed( 1 ) } ${ ( Y0 + y * S ).toFixed( 1 ) }) rotate(${ ( angle * 180 / Math.PI ).toFixed( 1 ) }) scale(${ ( k * sx * S ).toFixed( 1 ) } ${ ( k * sy * S ).toFixed( 1 ) })`;
	const gradient = ( id, { colour, opacity } ) => `<radialGradient id="${ id }">${ FALLOFF.map( ( t ) => `<stop offset="${ t }" stop-color="${ css( colour ) }" stop-opacity="${ ( t === 1 ? 0 : opacity * Math.exp( - 4.5 * t * t ) ).toFixed( 3 ) }" />` ).join( '' ) }</radialGradient>`;
	const filled = ( id, blob, cls ) => `<defs>${ gradient( id, blob ) }</defs><circle r="1" fill="url(#${ id })" transform="${ place( blob ) }"${ cls ? ` class="${ cls }"` : '' } />`;
	const ground = () => rect( X0, Y0, GW * S, GH * S, { fill: css( GROUND ) } );

	d.add(
		`<defs><clipPath id="frame"><rect x="${ X0 }" y="${ Y0 }" width="${ GW * S }" height="${ GH * S }" /></clipPath></defs>`,
		stages.slice( 0, - 1 ).map( ( stage, k ) => group( `stage${ k }`, [ ground(), stage.blobs.map( ( blob, n ) => filled( `g${ k }-${ n }`, blob ) ) ], { cls: 'stage', 'clip-path': 'url(#frame)' } ) ),
		group( 'final', [ ground(), last.blobs.map( ( blob, n ) => filled( `g-${ n }`, blob, 'blob' ) ) ], { 'clip-path': 'url(#frame)' } ),
		rect( X0, Y0, GW * S, GH * S, { id: 'veil', fill: css( GROUND ) } ),
	);

	// the blobs as outlines
	d.add( group( 'outlines', last.blobs.map( ( blob ) => `<circle r="1" fill="none" stroke="${ C.ink }" stroke-width="4" vector-effect="non-scaling-stroke" transform="${ place( blob, RING ) }" />` ), { 'clip-path': 'url(#frame)' } ) );

	// one of them, large and stretched, taken apart
	const reach = ( blob ) => RING * Math.max( blob.sx, blob.sy ), stretch = ( blob ) => Math.max( blob.sx, blob.sy ) / Math.min( blob.sx, blob.sy );
	const inside = last.blobs.filter( ( blob ) => blob.x > reach( blob ) && blob.x < GW - reach( blob ) && blob.y > reach( blob ) && blob.y < GH - reach( blob ) && blob.opacity > 0.5 && stretch( blob ) >= 1.5 );

	if ( inside.length === 0 ) throw new Error( 'gaussian-splats: no blob is stretched, opaque and whole in the picture.' );

	const one = inside.reduce( ( a, b ) => a.sx * a.sy > b.sx * b.sy ? a : b );

	const ox = X0 + one.x * S, oy = Y0 + one.y * S, cos = Math.cos( one.angle ), sin = Math.sin( one.angle ), ax = RING * one.sx * S, ay = RING * one.sy * S;
	const name = ( id, x, y, label ) => text( x, y, label, { id, size: 46, weight: 700, cls: 'name' } );

	d.add(
		group( 'solid', filled( 'g-solid', { ...one, opacity: 1 } ), { 'clip-path': 'url(#frame)' } ),
		group( 'true', filled( 'g-true', one ), { 'clip-path': 'url(#frame)' } ),
		group( 'shape', [
			`<circle r="1" fill="none" stroke="${ C.sun }" stroke-width="6" vector-effect="non-scaling-stroke" transform="${ place( one, RING ) }" />`,
			line( ox - cos * ax, oy - sin * ax, ox + cos * ax, oy + sin * ax, { stroke: C.sun, sw: 6 } ),
			line( ox + sin * ay, oy - cos * ay, ox - sin * ay, oy + cos * ay, { stroke: C.sun, sw: 6 } ),
		] ),
		circle( ox, oy, 12, { id: 'centre', fill: C.sun, stroke: C.ground, sw: 4 } ),
		name( 'name0', AREA.x, 480, 'position' ), name( 'name1', AREA.cx, 480, 'size, stretch' ),
		name( 'name2', AREA.x, 546, 'colour' ), name( 'name3', AREA.cx, 546, 'opacity' ),
		text( AREA.x, 540, 'back to front', { id: 'order', size: 52, weight: 700 } ),
	);

	// the photograph, and how far the blobs are from it
	const BAR = { x: 330, y: 500, w: AREA.right - 330, h: 46 }, THUMB = 0.22;

	d.add(
		group( 'photo', [ target.map( ( colour, k ) => rect( X0 + k % GW * S, Y0 + Math.floor( k / GW ) * S, S + 0.5, S + 0.5, { fill: css( colour ) } ) ), rect( X0, Y0, GW * S, GH * S, { stroke: C.ink, sw: 4 } ) ] ),
		group( 'compare', [
			text( BAR.x, BAR.y - 22, 'difference', { size: 44, weight: 700 } ),
			rect( BAR.x, BAR.y, BAR.w, BAR.h, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ),
			rect( BAR.x, BAR.y, BAR.w, BAR.h, { id: 'bar', fill: C.warn, rx: 8 } ),
		] ),
		rect( X0, Y0, GW * S, GH * S, { stroke: C.edge, sw: 4 } ),
	);

	const each = d.cue( 'Each one has' ), render = d.cue( 'To render' ), sort = d.cue( 'sort them' ), photos = d.cue( 'From photographs' ), rough = d.cue( 'Start with rough' ), compare = d.cue( 'compare with' ), nudge = d.cue( 'nudge every' ), result = d.cue( 'The result' );

	tl.set( '.stage, #veil, #outlines, #solid, #true, #shape, #centre, .name, #order, #photo, #compare', { opacity: 0 }, 0 );
	tl.set( '#photo', { svgOrigin: `${ X0 } ${ Y0 }` }, 0 );

	// what a blob has
	tl.to( '#veil', { opacity: 0.8, duration: 0.3 }, each );
	tl.to( '#outlines', { opacity: 0.45, duration: 0.3 }, each );
	tl.to( '#centre, #name0', { opacity: 1, duration: 0.3 }, d.cue( 'a position' ) );
	tl.to( '#shape, #name1', { opacity: 1, duration: 0.3 }, d.cue( 'a size and stretch' ) );
	tl.to( '#solid, #name2', { opacity: 1, duration: 0.3 }, d.cue( 'a colour that' ) );
	tl.to( '#true, #name3', { opacity: 1, duration: 0.3 }, d.cue( 'an opacity' ) );
	tl.to( '#solid', { opacity: 0, duration: 0.5 }, d.cue( 'an opacity' ) );

	// sorted by depth, and blended back to front
	tl.to( '#veil, #outlines, #solid, #true, #shape, #centre, .name, .blob', { opacity: 0, duration: 0.3 }, render - 0.1 );
	tl.to( '#order', { opacity: 1, duration: 0.3 }, sort );
	tl.to( '.blob', { opacity: 1, duration: 0.2, stagger: 1.9 / COUNT }, sort );
	tl.to( '#order', { opacity: 0, duration: 0.3 }, photos - 0.6 );

	// the photograph, then rough blobs under it
	tl.to( '#photo', { opacity: 1, duration: 0.4 }, photos );
	tl.set( '#final', { opacity: 0 }, rough - 0.05 );
	tl.set( '#stage0', { opacity: 1 }, rough - 0.05 );
	tl.to( '#photo', { scale: THUMB, y: 432 - Y0, duration: 0.6, ease: 'power2.inOut' }, rough );
	tl.to( '#compare', { opacity: 1, duration: 0.3 }, compare );

	// nudged, a stage at a time, and the difference shrinks
	const beat = ( result - 0.4 - nudge ) / ( stages.length - 1 );

	stages.slice( 1 ).forEach( ( stage, k ) => {

		const at = nudge + k * beat;

		tl.to( k + 1 === stages.length - 1 ? '#final' : `#stage${ k + 1 }`, { opacity: 1, duration: beat * 0.6 }, at );
		tl.to( '#bar', { attr: { width: + ( BAR.w * stage.difference / first.difference ).toFixed( 1 ) }, duration: beat * 0.6 }, at );
		tl.set( `#stage${ k }`, { opacity: 0 }, at + beat * 0.7 );

	} );

	// back to the first picture
	tl.to( '#photo, #compare', { opacity: 0, duration: 0.4 }, result + 0.3 );

}
