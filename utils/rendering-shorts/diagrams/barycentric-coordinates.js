// A triangle with a colour at each corner, and a point that moves in it. The three barycentric weights of the point are
// the areas of the three small triangles it makes with the edges, over the area of the whole: they are drawn as those
// triangles, as three parts of one bar and as numbers, and the point has the colour they mix. Then the triangle is
// rasterized, every pixel with the mix at its centre, and the point leaves it, where one weight is negative.

import { C, circle, group, polygon, rect, text } from '../shared/draw.js';

const CORNERS = [[ 470, 606 ], [ 116, 1004 ], [ 964, 1004 ]];
const COLOURS = [[ 255, 80, 70 ], [ 70, 220, 100 ], [ 80, 130, 255 ]];
const CELL = 38, LEFT = 90, TOP = 598, COLUMNS = 23, ROWS = 11;

// twice the signed area of a triangle
const area = ( a, b, c ) => ( b[ 0 ] - a[ 0 ] ) * ( c[ 1 ] - a[ 1 ] ) - ( b[ 1 ] - a[ 1 ] ) * ( c[ 0 ] - a[ 0 ] );
const WHOLE = area( ...CORNERS );

// The weights of a point: the area of the triangle it makes with the edge facing each corner, over the whole.
const weights = ( p ) => [ area( p, CORNERS[ 1 ], CORNERS[ 2 ] ), area( CORNERS[ 0 ], p, CORNERS[ 2 ] ), area( CORNERS[ 0 ], CORNERS[ 1 ], p ) ].map( ( part ) => part / WHOLE );
const mix = ( w, values ) => values[ 0 ].map( ( _, k ) => w[ 0 ] * values[ 0 ][ k ] + w[ 1 ] * values[ 1 ][ k ] + w[ 2 ] * values[ 2 ][ k ] );
const css = ( w ) => `rgb(${ mix( w, COLOURS ).map( ( v ) => Math.round( Math.min( 255, Math.max( 0, v ) ) ) ).join( ',' ) })`;
const inside = ( w ) => w.every( ( v ) => v >= 0 );
const rounded = ( w ) => w.map( ( v ) => Math.round( v * 100 ) );

// the pixels, and the weights at the centre of each
const PIXELS = [];

for ( let j = 0; j < ROWS; j ++ ) for ( let i = 0; i < COLUMNS; i ++ ) {

	const centre = [ LEFT + ( i + 0.5 ) * CELL, TOP + ( j + 0.5 ) * CELL ], w = weights( centre );

	// the claim: the weights add up to one, and mix the corners into the point
	if ( Math.abs( w[ 0 ] + w[ 1 ] + w[ 2 ] - 1 ) > 1e-12 || Math.hypot( ...mix( w, CORNERS ).map( ( v, k ) => v - centre[ k ] ) ) > 1e-9 ) throw new Error( 'barycentric-coordinates: the weights do not add up to one and give the point.' );

	PIXELS.push( { i, j, centre, w } );

}

CORNERS.forEach( ( corner, k ) => {

	const w = weights( corner ), opposite = weights( CORNERS[ ( k + 1 ) % 3 ].map( ( v, n ) => ( v + CORNERS[ ( k + 2 ) % 3 ][ n ] ) / 2 ) );

	if ( Math.abs( w[ k ] - 1 ) > 1e-12 || Math.abs( opposite[ k ] ) > 1e-12 ) throw new Error( 'barycentric-coordinates: a weight is not one at its corner and zero on the opposite edge.' );

} );

// the pixel the point stops on in the triangle, and the one outside it: the nearest to these weights whose rounded weights still add up to one
const nearest = ( target, test ) => PIXELS.filter( ( { w } ) => test( w ) && rounded( w ).reduce( ( a, b ) => a + b ) === 100 ).reduce( ( best, pixel ) => Math.hypot( ...pixel.w.map( ( v, k ) => v - target[ k ] ) ) < Math.hypot( ...best.w.map( ( v, k ) => v - target[ k ] ) ) ? pixel : best );
const IN = nearest( [ 0.4, 0.35, 0.25 ], inside ), OUT = nearest( [ 0.5, 0.65, - 0.15 ], ( w ) => Math.min( ...w ) < - 0.1 );

if ( ! inside( IN.w ) || inside( OUT.w ) || OUT.w.filter( ( v ) => v < 0 ).length !== 1 ) throw new Error( 'barycentric-coordinates: the pixel outside has no negative weight.' );

export default function ( d ) {

	const { tl } = d, n = ( v ) => + v.toFixed( 1 ), START = [ 0.34, 0.33, 0.33 ], BAR = { x: 110, y: 1054, w: 760, h: 50 };
	const fills = COLOURS.map( ( colour ) => `rgb(${ colour.join( ',' ) })` ), keys = [ 'A', 'B', 'C' ];
	const points = ( list ) => list.map( ( p ) => `${ n( p[ 0 ] ) },${ n( p[ 1 ] ) }` ).join( ' ' );
	const facing = ( k, p ) => CORNERS.map( ( corner, i ) => i === k ? p : corner ); // the small triangle that faces corner k
	const home = mix( START, CORNERS );

	d.add(
		group( 'pixels', PIXELS.filter( ( { w } ) => inside( w ) ).map( ( { i, j, w } ) => rect( LEFT + i * CELL + 1.5, TOP + j * CELL + 1.5, CELL - 3, CELL - 3, { fill: css( w ), cls: 'px' } ) ) ),
		group( 'parts', keys.map( ( key, k ) => `<polygon id="s${ key }" points="${ points( facing( k, home ) ) }" fill="${ fills[ k ] }" fill-opacity="0.8" stroke="${ C.ground }" stroke-width="5" stroke-linejoin="round" />` ) ),
		polygon( CORNERS, { fill: 'none', stroke: C.ink, sw: 6, 'stroke-linejoin': 'round' } ),
		group( 'spokes', keys.map( ( key, k ) => `<line id="l${ key }" x1="${ CORNERS[ k ][ 0 ] }" y1="${ CORNERS[ k ][ 1 ] }" x2="${ n( home[ 0 ] ) }" y2="${ n( home[ 1 ] ) }" stroke="${ C.ink }" stroke-width="5" stroke-dasharray="6 14" stroke-linecap="round" />` ) ),
		CORNERS.map( ( corner, k ) => circle( ...corner, 26, { fill: fills[ k ], stroke: C.ink, sw: 6 } ) ),
		group( 'out', [
			rect( LEFT + OUT.i * CELL, TOP + OUT.j * CELL, CELL, CELL, { fill: C.ground, stroke: C.warn, sw: 6 } ),
			circle( ...OUT.centre, 46, { fill: 'none', stroke: C.warn, sw: 7 } ),
		] ),
		circle( ...home, 24, { id: 'p', fill: css( START ), stroke: C.ink, sw: 6 } ),
		text( home[ 0 ] + 44, home[ 1 ] - 26, '?', { id: 'q', size: 96, weight: 700 } ),

		// the weights: three parts of one bar, and three numbers
		group( 'bar', [
			keys.map( ( key, k ) => rect( BAR.x + BAR.w * START.slice( 0, k ).reduce( ( a, b ) => a + b, 0 ), BAR.y, BAR.w * START[ k ], BAR.h, { id: 'b' + key, fill: fills[ k ] } ) ),
			rect( BAR.x, BAR.y, BAR.w, BAR.h, { stroke: C.ink, sw: 5 } ),
			text( BAR.x + BAR.w + 24, BAR.y + 42, '= 1', { size: 50, weight: 700, mono: true } ),
		] ),
		group( 'numbers', keys.map( ( key, k ) => [
			rect( 110 + k * 300, 1134, 50, 50, { fill: fills[ k ], stroke: C.ink, sw: 4 } ),
			text( 176 + k * 300, 1178, START[ k ].toFixed( 2 ), { id: 'n' + key, size: 54, weight: 700, mono: true } ),
		] ) ),
	);

	// Moves the point to the weights `w`. Everything drawn is linear in the place of the point, so one tween a move is exact.
	const move = ( at, w, duration, ease = 'power1.inOut' ) => {

		const p = mix( w, CORNERS ), go = { duration, ease };

		tl.to( '#p', { attr: { cx: n( p[ 0 ] ), cy: n( p[ 1 ] ) }, fill: css( w ), ...go }, at );

		keys.forEach( ( key, k ) => {

			tl.to( '#s' + key, { attr: { points: points( facing( k, p ) ) }, ...go }, at );
			tl.to( '#l' + key, { attr: { x2: n( p[ 0 ] ), y2: n( p[ 1 ] ) }, ...go }, at );
			tl.to( '#b' + key, { attr: { x: n( BAR.x + BAR.w * Math.max( 0, w.slice( 0, k ).reduce( ( a, b ) => a + b, 0 ) ) ), width: n( BAR.w * Math.max( 0, w[ k ] ) ) }, ...go }, at );
			tl.to( '#n' + key, { textContent: rounded( w )[ k ] / 100, snap: { textContent: 0.01 }, ...go }, at );

		} );

	};

	const on = ( selector, at, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const every = d.cue( 'Every point' ), mixes = d.cue( 'a mix of' ), corner = d.cue( 'At a corner' ), edge = d.cue( 'On the opposite' ), each = d.cue( 'Each weight' ), small = d.cue( 'the area of' );
	const raster = d.cue( 'The rasterizer' ), negative = d.cue( 'If any weight' ), lost = keys[ OUT.w.findIndex( ( v ) => v < 0 ) ];

	tl.set( '#parts, #spokes, #out, #p, #q, #bar, #numbers', { opacity: 0 }, 0 );

	// only the corners have a colour
	off( '#pixels', 0.6 );
	on( '#p, #q', d.cue( 'So what is' ) );

	// a point is a mix of the corners
	off( '#q', every - 0.2 );
	on( '#spokes', every );
	move( every + 0.3, [ 0.6, 0.2, 0.2 ], 1.2 );
	on( '#bar, #numbers', mixes );
	move( mixes + 0.2, [ 0.2, 0.55, 0.25 ], 1.3 );
	move( mixes + 1.7, [ 0.25, 0.2, 0.55 ], 1.3 );

	// one at its corner, zero on the opposite edge
	move( corner + 0.1, [ 1, 0, 0 ], 1.2 );
	tl.pulse( '#nA', d.cue( 'weight is one' ), { amount: 1.3 } );
	move( edge, [ 0, 0.5, 0.5 ], 0.9 );
	move( edge + 0.95, [ 0, 0.25, 0.75 ], 0.6 );

	// each weight is an area
	move( each, [ 0.3, 0.3, 0.4 ], 0.9 );
	on( '#parts', small );
	move( small + 1.3, [ 0.5, 0.2, 0.3 ], 1.3 );
	move( small + 2.8, [ 0.2, 0.45, 0.35 ], 1.3 );
	tl.pulse( '#numbers', d.cue( 'barycentric coordinates' ), { amount: 1.08 } );

	// every pixel, and one outside
	off( '#parts, #spokes, #bar', raster - 0.4 );
	tl.set( '.px', { opacity: 0 }, raster - 0.2 );
	tl.set( '#pixels', { opacity: 1 }, raster - 0.1 );
	tl.to( '.px', { opacity: 1, duration: 0.15, stagger: 0.012 }, raster );
	move( raster + 0.4, IN.w, 1.2 );
	move( negative - 0.2, OUT.w, 1 );
	on( '#out', negative + 0.6 );
	tl.to( '#n' + lost, { fill: C.warn, duration: 0.2 }, negative + 0.6 );
	tl.pulse( '#n' + lost, negative + 0.8, { amount: 1.3 } );

	// back to the first picture
	off( '#out, #p, #numbers', d.end - 0.5 );

}
