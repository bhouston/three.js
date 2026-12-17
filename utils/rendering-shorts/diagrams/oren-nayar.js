// A sphere lit from where the eye is, like the full moon, in chunky pixels, shaded with Lambert's model and with the
// model of Oren and Nayar (1994). Then why, from the side at a grazing angle: a smooth surface, and one of V-shaped
// grooves whose facets are each Lambertian, with the part of them that the light and the eye reach. Then both models
// as curves from the centre of the disc to its edge. The pixels, the facets, what the eye sees and the curves are computed.

import { C, AREA, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const SIGMA = 0.9; // the roughness of Oren and Nayar: the spread of the slopes of the facets, in radians
const CELL = 32, SIZE = 13, DISCS = { y: 650, x: [ 102, 562 ] };
const GRAZE = 70, SLOPE = 40, PERIOD = 150, TOP = 930, FLOOR = 1090; // the grooves: the angle of the light and the eye from the normal, of a facet from the surface, in degrees
const PLOT = { x: 170, y: 1090, w: 780, h: 450 };

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );
const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const grey = ( v ) => `rgb(${ Array( 3 ).fill( Math.round( encode( Math.min( 1, v ) ) * 255 ) ).join( ',' ) })`;
const dot = ( a, b ) => a.reduce( ( sum, v, i ) => sum + v * b[ i ], 0 );

// The radiance of a rough matte surface of normal `n`, lit from `l` and seen from `v`, over that of a smooth one facing the light.
function orenNayar( n, l, v, sigma ) {

	const cosI = dot( n, l ), cosR = dot( n, v );

	if ( cosI <= 0 || cosR <= 0 ) return 0;

	const s2 = sigma * sigma, A = 1 - 0.5 * s2 / ( s2 + 0.33 ), B = 0.45 * s2 / ( s2 + 0.09 );
	const thetaI = Math.acos( Math.min( 1, cosI ) ), thetaR = Math.acos( Math.min( 1, cosR ) );

	// the angle between the light and the view, around the normal
	const lp = l.map( ( x, i ) => x - n[ i ] * cosI ), vp = v.map( ( x, i ) => x - n[ i ] * cosR ), length = Math.hypot( ...lp ) * Math.hypot( ...vp );
	const cosPhi = length > 1e-9 ? dot( lp, vp ) / length : 0;

	return cosI * ( A + B * Math.max( 0, cosPhi ) * Math.sin( Math.max( thetaI, thetaR ) ) * Math.tan( Math.min( thetaI, thetaR ) ) );

}

// the sphere at a distance `r` from the centre of its disc, lit and seen from the front
const front = ( r, sigma ) => orenNayar( [ r, 0, Math.sqrt( 1 - r * r ) ], [ 0, 0, 1 ], [ 0, 0, 1 ], sigma );

export default function ( d ) {

	const { tl } = d;

	// what the narration says of the two models
	if ( [ 0, 0.3, 0.6, 0.9 ].some( ( r ) => Math.abs( front( r, 0 ) - Math.sqrt( 1 - r * r ) ) > 1e-9 ) ) throw new Error( 'oren-nayar: without roughness the model is not Lambert\'s.' );
	if ( front( 0.999, 0 ) > 0.05 || front( 0.999, SIGMA ) < 0.6 * front( 0, SIGMA ) ) throw new Error( 'oren-nayar: the edge of the rough sphere does not stay bright.' );

	const pixels = [];

	for ( let j = 0; j < SIZE; j ++ ) for ( let i = 0; i < SIZE; i ++ ) {

		const r = Math.hypot( ( i + 0.5 ) / SIZE * 2 - 1, ( j + 0.5 ) / SIZE * 2 - 1 );
		if ( r < 1 ) pixels.push( { i, j, r, values: [ front( r, 0 ), front( r, SIGMA ) ] } );

	}

	// the flatter falloff: how much the pixels of each disc vary, over their mean
	const spread = ( k ) => {

		const mean = pixels.reduce( ( sum, p ) => sum + p.values[ k ], 0 ) / pixels.length;
		return Math.sqrt( pixels.reduce( ( sum, p ) => sum + ( p.values[ k ] - mean ) ** 2, 0 ) / pixels.length ) / mean;

	};

	if ( spread( 1 ) > spread( 0 ) / 3 ) throw new Error( 'oren-nayar: the rough sphere does not look like a flat disc.' );

	const disc = ( k, label ) => group( 'disc' + k, [
		rect( DISCS.x[ k ] - 12, DISCS.y - 12, SIZE * CELL + 24, SIZE * CELL + 24, { fill: '#14161c', rx: 16 } ),
		pixels.map( ( p ) => rect( DISCS.x[ k ] + p.i * CELL, DISCS.y + p.j * CELL, CELL + 0.5, CELL + 0.5, { fill: grey( p.values[ k ] ) } ) ),
		text( DISCS.x[ k ] + SIZE * CELL / 2, DISCS.y + SIZE * CELL + 84, label, { size: 52, weight: 700, anchor: 'middle', fill: k === 1 ? C.sun : C.ink } ),
	] );

	d.add( disc( 0, 'Lambert' ), disc( 1, 'Oren–Nayar' ) );

	// the grooves from the side. The light and the eye are up and to the left; y is down
	const toLight = [ - Math.sin( rad( GRAZE ) ), - Math.cos( rad( GRAZE ) ) ], depth = PERIOD / 2 * Math.tan( rad( SLOPE ) );
	const facing = [ - Math.sin( rad( SLOPE ) ), - Math.cos( rad( SLOPE ) ) ], away = [ Math.sin( rad( SLOPE ) ), - Math.cos( rad( SLOPE ) ) ];
	const smooth = Math.max( 0, dot( [ 0, - 1 ], toLight ) ), lit = Math.max( 0, dot( facing, toLight ) ), hidden = dot( away, toLight ); // Lambert's cosine, of the surface and of each facet

	// a ray that grazes a peak meets the next facet that faces it at `reach` of a period: below that, the facet is in shadow and out of sight
	const reach = Math.tan( rad( SLOPE ) ) / ( Math.tan( rad( SLOPE ) ) + 1 / Math.tan( rad( GRAZE ) ) );

	// the eye sees only facets that face it, all of them lit: what it sees is their radiance
	const seen = { smooth, rough: lit };

	if ( hidden > 0 || reach <= 0.5 || reach >= 1 ) throw new Error( 'oren-nayar: the facets that face away are not hidden.' );
	if ( seen.rough < 2 * seen.smooth ) throw new Error( 'oren-nayar: the facets that face the light do not keep the edge bright.' );

	const peaks = Array.from( { length: 7 }, ( _, k ) => AREA.x + k * PERIOD ), profile = peaks.flatMap( ( x, k ) => k === 6 ? [[ x, TOP ]] : [[ x, TOP ], [ x + PERIOD / 2, TOP + depth ]] );
	const on = ( k, u ) => [ peaks[ k ] + u * PERIOD, TOP + ( 1 - u ) * PERIOD * Math.tan( rad( SLOPE ) ) ]; // a point of the facet that faces the light, at `u` of its period
	const MID = TOP + depth / 2, FROM = 690, RAYS = [ 3, 4, 5 ];
	const body = ( points ) => polygon( [ ...points, [ AREA.right, FLOOR ], [ AREA.x, FLOOR ]], { fill: C.ink, stroke: C.ink, sw: 6, 'stroke-linejoin': 'round' } );
	const bright = ( a, b, value ) => [ line( ...a, ...b, { stroke: C.ink, sw: 26 } ), line( ...a, ...b, { stroke: grey( value ), sw: 14 } ) ];

	// a ray from the light to a point, from as far back as the frame allows
	const ray = ( to, stroke, opts = {} ) => {

		const back = Math.min( ( to[ 1 ] - FROM ) / - toLight[ 1 ], ( to[ 0 ] - AREA.x - 10 ) / - toLight[ 0 ] );
		return group( null, arrow( to[ 0 ] + toLight[ 0 ] * back, to[ 1 ] + toLight[ 1 ] * back, to[ 0 ] + toLight[ 0 ] * 16, to[ 1 ] + toLight[ 1 ] * 16, { stroke, sw: 6, head: 24, ...opts } ) );

	};

	const EYE = [ 170, 520 ], swatch = ( id, value ) => rect( EYE[ 0 ] - 60, EYE[ 1 ] + 50, 120, 90, { id, fill: grey( value ), stroke: C.ink, sw: 6, rx: 10 } );
	const word = ( id, label, fill ) => text( AREA.right, 1180, label, { id, size: 60, weight: 700, anchor: 'end', fill } );

	d.add( group( 'side', [
		group( 'flat', [ body( [[ AREA.x, MID ], [ AREA.right, MID ]] ), bright( [ AREA.x + 10, MID ], [ AREA.right - 10, MID ], smooth ), RAYS.map( ( k ) => ray( [ peaks[ k ] + PERIOD * 0.8, MID - 10 ], C.sun ) ) ] ),
		group( 'rough', [
			body( profile ),
			group( 'facets', peaks.slice( 0, 6 ).map( ( _, k ) => bright( on( k, reach + 0.04 ), on( k, 0.97 ), lit ) ) ),
			RAYS.map( ( k ) => ray( on( k, reach + ( 1 - reach ) * 0.7 ), C.sun ) ),
			group( 'sight', RAYS.map( ( k ) => ray( on( k, reach + ( 1 - reach ) * 0.3 ), C.bounce, { dash: '14 12' } ) ) ),
		] ),
		swatch( 'seenSmooth', seen.smooth ), swatch( 'seenRough', seen.rough ),
		path( `M ${ EYE[ 0 ] - 46 } ${ EYE[ 1 ] } q 46 -44 92 0 q -46 44 -92 0 Z`, { fill: C.ground, stroke: C.ink, sw: 6 } ), circle( ...EYE, 15, { fill: C.ink } ),
		circle( 400, 520, 40, { fill: C.sun } ), text( 470, 536, 'light', { size: 44, weight: 700, fill: C.sun } ),
		word( 'wordSmooth', 'smooth', C.ink ), word( 'wordRough', 'rough', C.sun ),
	] ) );

	// the two models, from the centre of the disc to its edge
	const px = ( r, value ) => [ PLOT.x + r * PLOT.w, PLOT.y - value * PLOT.h ];
	const curve = ( id, sigma, stroke, opts = {} ) => path( 'M ' + Array.from( { length: 101 }, ( _, i ) => px( Math.min( 0.9999, i / 100 ), front( Math.min( 0.9999, i / 100 ), sigma ) ).map( f ).join( ' ' ) ).join( ' L ' ), { id, stroke, sw: 9, ...opts } );
	const name = ( x, y, label, fill, id ) => text( x, y, label, { id, size: 48, weight: 700, fill, stroke: C.ground, sw: 12, 'paint-order': 'stroke' } );

	d.add( group( 'plot', [
		path( `M ${ PLOT.x } ${ PLOT.y - PLOT.h - 30 } V ${ PLOT.y } H ${ PLOT.x + PLOT.w + 30 }`, { stroke: C.dim, sw: 5 } ),
		text( PLOT.x - 70, PLOT.y - PLOT.h - 60, 'brightness', { size: 40, weight: 700, fill: C.dim } ),
		text( PLOT.x, PLOT.y + 60, 'centre', { size: 40, weight: 700, fill: C.dim } ), text( PLOT.x + PLOT.w, PLOT.y + 60, 'edge', { size: 40, weight: 700, fill: C.dim, anchor: 'end' } ),
		curve( 'half', SIGMA / 2, C.sun, { opacity: 0.45 } ),
		curve( 'lambert', 0, C.ink, { draw: true } ), curve( 'rougher', SIGMA, C.sun, { draw: true } ),
		name( PLOT.x + 380, PLOT.y - 0.45 * PLOT.h, 'Lambert', C.ink, 'nameLambert' ),
		name( PLOT.x + 30, PLOT.y - front( 0, SIGMA ) * PLOT.h + 70, 'rougher', C.sun, 'nameRough' ),
	] ) );

	const show = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), hide = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const model = d.cue( 'Lambert\'s diffuse' ), real = d.cue( 'Real rough' ), stays = d.cue( 'so the edge stays' ), formula = d.cue( 'turned that' );

	tl.set( '#side, #rough, #sight, #seenRough, #wordRough, #plot, #half, #nameLambert, #nameRough', { opacity: 0 }, 0 );

	// what a sphere lit from the front should look like, and what the moon does
	tl.to( '#disc1', { opacity: 0.2, duration: 0.3 }, d.cue( 'It is a sphere' ) );
	show( '#disc1', d.cue( 'They do not' ) );
	tl.to( '#disc0', { opacity: 0.2, duration: 0.3 }, d.cue( 'They do not' ) );

	// a smooth surface near the edge, and a rough one
	hide( '#disc0, #disc1', model - 0.2 );
	show( '#side', model );
	hide( '#flat, #seenSmooth, #wordSmooth', real );
	show( '#rough, #wordRough', real );
	show( '#sight', d.cue( 'you still see' ) );
	tl.pulse( '#facets', d.cue( 'the facets that' ), { amount: 1.03 } );
	show( '#seenRough', stays - 0.3 );

	// the formula
	hide( '#side', formula - 0.2 );
	show( '#plot', formula );
	tl.draw( '#lambert', d.cue( 'Lambert,' ) - 0.5, { duration: 0.8 } );
	show( '#nameLambert', d.cue( 'Lambert,' ) );
	tl.draw( '#rougher', d.cue( 'plus a term' ), { duration: 0.8 } );
	show( '#half, #nameRough', d.cue( 'roughness' ) );

	// back to the first picture
	hide( '#plot', d.end - 0.3 );
	show( '#disc0, #disc1', d.end - 0.2 );

}
