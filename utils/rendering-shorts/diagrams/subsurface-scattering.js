// A slab of skin in cross-section: light arrives at one point, a BRDF bounce leaves from that point, and random walks
// under the surface (free paths, a new direction at each event, a chance of absorption) come out somewhere else.
// Then a shadow edge as a strip of pixels: a step of light blurred by where the walks of red, green and blue light come
// out, over the same step with no blur. The walks, the exit distances and both strips are computed.

import { C, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const SURFACE = 700, ENTRY = [ 400, SURFACE ], MFP = 80; // the mean free path, in pixels
const ALBEDO = [ 0.97, 0.8, 0.7 ]; // the chance that an event scatters and does not absorb: red light survives longest
const WALKS = 5, SEED = 6, RED = '#c8321e';
const CELLS = 24, CELL = 37.5, BIN = 0.75, RUNS = 30000; // a pixel of the strip is BIN mean free paths wide

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

// A walk from the surface straight down, in mean free paths. It returns how far along the surface it comes out, or null when it is absorbed.
function walk( random, albedo, points ) {

	let x = 0, y = 0, dx = 0, dy = 1;

	for ( ;; ) {

		const dist = - Math.log( 1 - random() );

		if ( dy < 0 && y + dy * dist <= 0 ) {

			x -= dx * y / dy;
			points?.push( [ x, 0 ] );
			return x;

		}

		x += dx * dist;
		y += dy * dist;
		points?.push( [ x, y ] );

		if ( random() > albedo ) return null;

		const angle = random() * 2 * Math.PI;
		dx = Math.cos( angle );
		dy = Math.sin( angle );

	}

}

export default function ( d ) {

	const { tl } = d;

	// where the light of each colour comes out, as a histogram over the pixels of the strip
	const kernels = ALBEDO.map( ( albedo, c ) => {

		const random = rng( 100 + c ), bins = new Map();
		let far = 0, exits = 0;

		for ( let i = 0; i < RUNS; i ++ ) {

			const x = walk( random, albedo );
			if ( x === null ) continue;

			const bin = Math.round( x / BIN );
			bins.set( bin, ( bins.get( bin ) ?? 0 ) + 1 / RUNS );
			far += Math.abs( x );
			exits ++;

		}

		return { bins, mean: far / exits, total: exits / RUNS };

	} );

	if ( kernels[ 0 ].mean < 1 ) throw new Error( 'subsurface-scattering: the light comes out where it went in.' );

	// the walks that are shown: the first of the red ones that come out, fit the slab and stay apart
	const random = rng( SEED ), shown = [], sides = [ 0, 0 ];

	for ( let i = 0; i < 5000 && shown.length < WALKS; i ++ ) {

		const points = [[ 0, 0 ]], x = walk( random, ALBEDO[ 0 ], points );

		if ( x === null || Math.abs( x ) < 1.5 || points.length > 14 ) continue;

		const px = points.map( ( p ) => [ ENTRY[ 0 ] + p[ 0 ] * MFP, SURFACE + p[ 1 ] * MFP ] ), exit = px.at( - 1 ), before = px.at( - 2 ), r = Math.hypot( exit[ 0 ] - before[ 0 ], exit[ 1 ] - before[ 1 ] );
		const dir = [ ( exit[ 0 ] - before[ 0 ] ) / r, ( exit[ 1 ] - before[ 1 ] ) / r ], side = x < 0 ? 0 : 1;

		if ( px.some( ( p ) => p[ 0 ] < 120 || p[ 0 ] > 960 || p[ 1 ] > 1085 ) || dir[ 1 ] > - 0.5 || sides[ side ] > 2 || shown.some( ( other ) => Math.abs( other.exit[ 0 ] - exit[ 0 ] ) < 70 ) ) continue;

		sides[ side ] ++;
		shown.push( { px, exit, dir } );

	}

	if ( shown.length < WALKS || Math.min( ...sides ) === 0 ) throw new Error( 'subsurface-scattering: not enough walks to show.' );

	const farthest = shown.reduce( ( a, b ) => b.exit[ 0 ] > a.exit[ 0 ] ? b : a );

	d.add( group( 'slab', [
		rect( 90, SURFACE, 900, 1190 - SURFACE, { fill: C.panel } ),
		line( 90, SURFACE, 990, SURFACE, { stroke: C.ink, sw: 8 } ),
		shown.map( ( { px } ) => path( 'M ' + px.map( ( p ) => p.map( ( v ) => v.toFixed( 1 ) ).join( ' ' ) ).join( ' L ' ), { stroke: RED, sw: 6, cls: 'walk', pathLength: 1, dash: 1, 'stroke-dashoffset': 0 } ) ),
		shown.map( ( { exit, dir } ) => group( null, [ arrow( ...exit, exit[ 0 ] + dir[ 0 ] * 110, exit[ 1 ] + dir[ 1 ] * 110, { stroke: RED, sw: 7, head: 24 } ), circle( ...exit, 11, { fill: RED } ) ], { cls: 'exit' } ) ),
		group( 'bounce', [ arrow( ...ENTRY, 610, 470, { stroke: C.bounce, sw: 8, head: 28 } ) ] ),
		arrow( 190, 470, ...ENTRY, { stroke: C.sun, sw: 12, head: 34 } ),
		circle( ...ENTRY, 14, { fill: C.sun } ),
		group( 'dist', [
			line( ENTRY[ 0 ], SURFACE - 40, farthest.exit[ 0 ], SURFACE - 40, { stroke: C.ink, sw: 6 } ),
			line( ENTRY[ 0 ], SURFACE - 62, ENTRY[ 0 ], SURFACE - 18, { stroke: C.ink, sw: 6 } ),
			line( farthest.exit[ 0 ], SURFACE - 62, farthest.exit[ 0 ], SURFACE - 18, { stroke: C.ink, sw: 6 } ),
			text( ( ENTRY[ 0 ] + farthest.exit[ 0 ] ) / 2, SURFACE - 78, 'distance', { size: 42, weight: 700, anchor: 'middle', stroke: C.ground, sw: 12, 'paint-order': 'stroke' } ),
		] ),
		group( 'brdf', [
			circle( ...ENTRY, 34, { fill: 'none', stroke: C.warn, sw: 7 } ),
			text( 985, 600, 'BRDF: one point', { size: 44, weight: 700, anchor: 'end', fill: C.bounce, stroke: C.ground, sw: 12, 'paint-order': 'stroke' } ),
		] ),
		text( 540, 1162, 'subsurface scattering', { id: 'name', size: 48, weight: 700, anchor: 'middle', fill: C.sun } ),
	] ) );

	// a shadow edge: light on the left half, and each pixel gathers what comes out of it from its neighbours
	const lit = ( i ) => i < CELLS / 2 ? 1 : 0;
	const soft = Array.from( { length: CELLS }, ( _, i ) => kernels.map( ( { bins } ) => [ ...bins ].reduce( ( sum, [ bin, share ] ) => sum + share * lit( i - bin ), 0 ) ) );
	const hard = Array.from( { length: CELLS }, ( _, i ) => kernels.map( ( { total } ) => total * lit( i ) ) );
	const shade = ( v ) => `rgb(${ v.map( ( c ) => Math.round( 255 * Math.min( 1, c ) ** ( 1 / 2.2 ) ) ).join( ',' ) })`;
	const edge = soft[ CELLS / 2 ];

	if ( edge[ 0 ] < 0.02 || edge[ 0 ] < 2 * edge[ 1 ] || edge[ 0 ] < 2 * edge[ 2 ] ) throw new Error( 'subsurface-scattering: the shadow edge does not bleed red.' );

	const strip = ( y, cells ) => [ cells.map( ( v, i ) => rect( 90 + i * CELL, y, CELL + 0.5, 150, { fill: shade( v ) } ) ), rect( 90, y, 900, 150, { stroke: C.edge, sw: 4 } ) ];
	const title = { size: 44, weight: 700 }, mid = 90 + CELLS / 2 * CELL;

	d.add( group( 'edge', [
		group( 'sss', [
			text( 90, 560, 'subsurface', { ...title, fill: C.sun } ),
			text( 990, 560, 'shadow', { ...title, anchor: 'end', fill: C.dim } ),
			strip( 585, soft ),
		] ),
		group( 'bleed', [
			line( mid, 760, mid + 3 * CELL, 760, { stroke: RED, sw: 8 } ),
			text( mid + 1.5 * CELL, 810, 'red bleed', { ...title, anchor: 'middle', fill: RED } ),
		] ),
		group( 'plastic', [
			text( 90, 935, 'BRDF only', { ...title, fill: C.bounce } ),
			strip( 960, hard ),
		] ),
	] ) );

	const off = d.cue( 'Light does not just bounce' ), goes = d.cue( 'It goes in' ), name = d.cue( 'That is subsurface' ), brdf = d.cue( 'A BRDF cannot' ), skin = d.cue( 'Skin, wax' ), result = d.cue( 'The result is' );

	tl.set( '#dist, #name, #brdf, #edge, #bleed, #plastic', { opacity: 0 }, 0 );
	tl.pulse( '.exit', d.cue( 'and they glow red' ), { amount: 1.15 } );

	// it does not just bounce: it goes in, and comes out somewhere else
	tl.to( '.walk, .exit', { opacity: 0, duration: 0.3 }, off - 0.2 );
	tl.pulse( '#bounce', off + 0.3, { amount: 1.1 } );
	tl.to( '#bounce', { opacity: 0, duration: 0.3 }, goes - 0.2 );
	tl.set( '.walk', { strokeDashoffset: 1, opacity: 1 }, goes - 0.05 );
	tl.to( '.walk', { strokeDashoffset: 0, duration: 1.4, stagger: 0.12, ease: 'power1.inOut' }, goes );
	tl.to( '.exit', { opacity: 1, duration: 0.3, stagger: 0.12 }, d.cue( 'and comes back out' ) );
	tl.to( '#dist', { opacity: 1, duration: 0.3 }, d.cue( 'a little distance' ) );
	tl.to( '#dist', { opacity: 0, duration: 0.3 }, name - 0.2 );
	tl.to( '#name', { opacity: 1, duration: 0.3 }, name );

	// what a BRDF assumes
	tl.to( '.walk, .exit, #name', { opacity: 0.15, duration: 0.3 }, brdf - 0.2 );
	tl.to( '#bounce, #brdf', { opacity: 1, duration: 0.3 }, brdf );
	tl.to( '#brdf, #name', { opacity: 0, duration: 0.3 }, skin - 0.2 );
	tl.to( '.walk, .exit', { opacity: 1, duration: 0.3 }, skin );
	tl.pulse( '.exit', skin + 0.4, { amount: 1.15 } );

	// the shadow edge
	tl.to( '#slab', { opacity: 0, duration: 0.3 }, result - 0.3 );
	tl.to( '#edge', { opacity: 1, duration: 0.3 }, result );
	tl.to( '#bleed', { opacity: 1, duration: 0.3 }, d.cue( 'and shadow edges' ) + 0.4 );
	tl.to( '#plastic', { opacity: 1, duration: 0.3 }, d.cue( 'Without it' ) );

	// back to the first picture
	tl.to( '#edge', { opacity: 0, duration: 0.3 }, d.duration - 0.7 );
	tl.to( '#slab', { opacity: 1, duration: 0.3 }, d.duration - 0.4 );

}
