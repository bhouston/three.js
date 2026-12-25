// A room in cross-section with a dark box, path-traced in flatland three ways. Cut: every path stops after a fixed
// number of bounces, and what the later bounces would have found is lost. Russian roulette: after each bounce a path
// survives with a chance equal to what it carries, and a survivor is divided by that chance. Truth: paths that are
// never stopped. A line is as thick as what the path carries. The bars are the light that reaches the camera with each,
// as a share of the truth. The paths and the three energies are computed.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const ROOM = { x0: 470, x1: 970, y0: 600, y1: 1160 };
const LIGHT = [ 760, 880 ], BOX = { x0: 700, x1: 840, y: 1010 };
const CAMERA = [ 535, 700 ], AIM = 50 * Math.PI / 180, HALF = 25 * Math.PI / 180;
const CUT = 3, WALL = 0.75, DARK = 0.25, RUNS = 600000, SHOWN = 6;
const BARS = { xs: [ 150, 270, 392 ], w: 84, base: 1100, h: 330 };

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

// The surfaces, with a normal that points into the room, and what they reflect.
const SCENE = [
	{ a: [ ROOM.x0, ROOM.y1 ], b: [ ROOM.x1, ROOM.y1 ], n: [ 0, - 1 ], albedo: WALL },
	{ a: [ ROOM.x0, ROOM.y0 ], b: [ LIGHT[ 0 ], ROOM.y0 ], n: [ 0, 1 ], albedo: WALL },
	{ a: [ LIGHT[ 0 ], ROOM.y0 ], b: [ LIGHT[ 1 ], ROOM.y0 ], n: [ 0, 1 ], emit: true },
	{ a: [ LIGHT[ 1 ], ROOM.y0 ], b: [ ROOM.x1, ROOM.y0 ], n: [ 0, 1 ], albedo: WALL },
	{ a: [ ROOM.x0, ROOM.y0 ], b: [ ROOM.x0, ROOM.y1 ], n: [ 1, 0 ], albedo: WALL },
	{ a: [ ROOM.x1, ROOM.y0 ], b: [ ROOM.x1, ROOM.y1 ], n: [ - 1, 0 ], albedo: WALL },
	{ a: [ BOX.x0, BOX.y ], b: [ BOX.x0, ROOM.y1 ], n: [ - 1, 0 ], albedo: DARK },
	{ a: [ BOX.x0, BOX.y ], b: [ BOX.x1, BOX.y ], n: [ 0, - 1 ], albedo: DARK },
	{ a: [ BOX.x1, BOX.y ], b: [ BOX.x1, ROOM.y1 ], n: [ 1, 0 ], albedo: DARK },
];

// The first surface a ray meets.
function cast( o, dx, dy, skip ) {

	let best = Infinity, found = null;

	for ( const seg of SCENE ) {

		if ( seg === skip ) continue;

		const ex = seg.b[ 0 ] - seg.a[ 0 ], ey = seg.b[ 1 ] - seg.a[ 1 ], wx = seg.a[ 0 ] - o[ 0 ], wy = seg.a[ 1 ] - o[ 1 ], det = ex * dy - ey * dx;

		if ( Math.abs( det ) < 1e-9 ) continue;

		const t = ( ex * wy - ey * wx ) / det, s = ( dx * wy - dy * wx ) / det;

		if ( t > 1e-6 && s >= 0 && s <= 1 && t < best ) {

			best = t; found = seg;

		}

	}

	return found === null ? null : { seg: found, p: [ o[ 0 ] + best * dx, o[ 1 ] + best * dy ] };

}

// One path from the camera, at most `bounces` bounces long, worth what it carries when it reaches the light. With
// `roulette`, after each bounce it survives with a chance equal to what it carries, and is then divided by that chance.
// Each leg is kept with what the path carried along it, before and after the roulette.
function trace( random, bounces, roulette ) {

	const angle = AIM + Math.atan( ( random() * 2 - 1 ) * Math.tan( HALF ) ), legs = [];
	let o = CAMERA, dx = Math.cos( angle ), dy = Math.sin( angle ), skip = null, carried = 1, before = 1;

	for ( let k = 0; k <= bounces; k ++ ) {

		const hit = cast( o, dx, dy, skip );

		if ( hit === null ) break;

		legs.push( { a: o, b: hit.p, before, carried } );

		if ( hit.seg.emit ) return { legs, value: carried, end: 'light' };
		if ( k === bounces ) break;

		carried *= hit.seg.albedo;
		before = carried;

		if ( roulette ) {

			const chance = Math.min( 1, carried );

			if ( random() >= chance ) return { legs, value: 0, end: 'killed', dark: hit.seg.albedo === DARK };

			carried /= chance;

		}

		const [ nx, ny ] = hit.seg.n, sin = 2 * random() - 1, cos = Math.sqrt( 1 - sin * sin );

		o = hit.p; skip = hit.seg;
		dx = nx * cos - ny * sin; dy = ny * cos + nx * sin;

	}

	return { legs, value: 0, end: 'cut' };

}

// The light that reaches the camera with each way of stopping, and how many bounces a path costs.
function measure() {

	const sums = [ 0, 0, 0 ], cost = [ 0, 0, 0 ];

	[[ CUT, false ], [ 1000, true ], [ 1000, false ]].forEach( ( [ bounces, roulette ], k ) => {

		const random = rng( 100 + k );

		for ( let run = 0; run < RUNS; run ++ ) {

			const path = trace( random, bounces, roulette );
			sums[ k ] += path.value / RUNS; cost[ k ] += path.legs.length / RUNS;

		}

	} );

	return { energy: sums.map( ( v ) => v / sums[ 2 ] ), cost };

}

export default function ( d ) {

	const { tl } = d, { energy, cost } = measure();

	if ( energy[ 0 ] > 0.85 ) throw new Error( `russian-roulette: cutting the paths only loses ${ ( 100 - energy[ 0 ] * 100 ).toFixed( 1 ) }% of the light.` );
	if ( Math.abs( energy[ 1 ] - 1 ) > 0.01 ) throw new Error( `russian-roulette: the roulette does not make up the lost energy (${ energy[ 1 ].toFixed( 4 ) }).` );
	if ( cost[ 1 ] > 0.5 * cost[ 2 ] ) throw new Error( `russian-roulette: the roulette does not save work (${ cost }).` );

	// the paths that are shown: with the roulette, some die on the dark box, some on a wall, and some reach the light
	const paths = ( seed, bounces, roulette ) => {

		const random = rng( seed );
		return Array.from( { length: SHOWN }, () => trace( random, bounces, roulette ) );

	};

	const count = ( list, test ) => list.filter( test ).length;
	const fine = ( list ) => count( list, ( p ) => p.end === 'killed' && p.dark ) >= 2 && count( list, ( p ) => p.end === 'killed' && ! p.dark ) >= 2 && count( list, ( p ) => p.end === 'light' && p.legs.length >= 3 ) >= 2 && list.every( ( p ) => p.legs.length <= 6 && p.legs.every( ( leg ) => Math.hypot( leg.b[ 0 ] - leg.a[ 0 ], leg.b[ 1 ] - leg.a[ 1 ] ) > 60 ) );
	let seed = 1;

	while ( ! fine( paths( seed, 1000, true ) ) && seed < 20000 ) seed ++;

	const played = paths( seed, 1000, true );

	if ( ! fine( played ) ) throw new Error( 'russian-roulette: no paths to show.' );

	// and without it: the same number of paths, never stopped, of which the first legs are kept and the rest is lost
	const lasting = ( list ) => count( list, ( p ) => p.legs.length > CUT + 1 ) >= 3 && count( list, ( p ) => p.end === 'light' && p.legs.length > CUT + 1 ) >= 1;
	let other = 1;

	while ( ! lasting( paths( 50000 + other, 7, false ) ) && other < 20000 ) other ++;

	const whole = paths( 50000 + other, 7, false );

	if ( ! lasting( whole ) ) throw new Error( 'russian-roulette: no cut paths to show.' );

	const width = ( carried ) => + ( 4 + 10 * Math.min( 1, carried ) ** 2 ).toFixed( 1 );
	const raw = ( id, cls, leg, opts ) => `<line id="${ id }" class="${ cls }" x1="${ leg.a[ 0 ].toFixed( 1 ) }" y1="${ leg.a[ 1 ].toFixed( 1 ) }" x2="${ leg.b[ 0 ].toFixed( 1 ) }" y2="${ leg.b[ 1 ].toFixed( 1 ) }" stroke-linecap="round" ${ opts } />`;
	const cross = ( [ x, y ], opts ) => group( null, [ line( x - 15, y - 15, x + 15, y + 15, { stroke: C.warn, sw: 9 } ), line( x - 15, y + 15, x + 15, y - 15, { stroke: C.warn, sw: 9 } ) ], opts );

	const lens = [ Math.cos( AIM ), Math.sin( AIM ) ], across = [ - lens[ 1 ], lens[ 0 ] ];
	const cam = ( along, side ) => [ CAMERA[ 0 ] + lens[ 0 ] * along + across[ 0 ] * side, CAMERA[ 1 ] + lens[ 1 ] * along + across[ 1 ] * side ];
	const boosts = [];

	d.add(
		rect( ROOM.x0, ROOM.y0, ROOM.x1 - ROOM.x0, ROOM.y1 - ROOM.y0, { fill: C.ground } ),
		rect( BOX.x0, BOX.y, BOX.x1 - BOX.x0, ROOM.y1 - BOX.y, { id: 'box', fill: '#3a352e', stroke: C.ink, sw: 6 } ),

		// cut after a fixed number of bounces: the legs that are kept, the cut, and the legs that are lost
		group( 'kept', whole.map( ( path ) => path.legs.slice( 0, CUT + 1 ).map( ( leg ) => line( ...leg.a, ...leg.b, { stroke: C.sun, sw: width( leg.carried ) } ) ) ) ),
		group( 'lost', whole.map( ( path ) => path.legs.slice( CUT + 1, CUT + 3 ).map( ( leg ) => line( ...leg.a, ...leg.b, { stroke: C.warn, sw: 5, dash: '14 12' } ) ) ) ),
		group( 'cuts', whole.filter( ( path ) => path.legs.length > CUT + 1 ).map( ( path ) => cross( path.legs[ CUT ].b ) ) ),

		// the roulette: a layer per bounce
		played.map( ( path, i ) => path.legs.map( ( leg, k ) => {

			const id = `p${ i }-${ k }`;

			if ( leg.before !== leg.carried ) boosts.push( [ id, width( leg.before ), width( leg.carried ) ] );

			return [
				raw( id, `layer${ k }`, leg, `stroke="${ C.sun }" stroke-width="${ width( leg.carried ) }"` ),
				k < path.legs.length - 1 ? '' : path.end === 'light' ? circle( ...leg.b, 13, { fill: C.good, stroke: C.ground, sw: 4, cls: `layer${ k }` } ) : cross( leg.b, { cls: `layer${ k } ${ path.dark ? 'dark' : 'pale' }` } ),
			];

		} ) ),

		rect( ROOM.x0, ROOM.y0, ROOM.x1 - ROOM.x0, ROOM.y1 - ROOM.y0, { stroke: C.ink, sw: 8 } ),
		rect( LIGHT[ 0 ], ROOM.y0 - 13, LIGHT[ 1 ] - LIGHT[ 0 ], 26, { fill: '#f2b632', stroke: C.ink, sw: 4, rx: 6 } ),
		polygon( [ cam( 0, - 24 ), cam( - 56, - 24 ), cam( - 56, 24 ), cam( 0, 24 ) ], { fill: C.ink } ),
		polygon( [ cam( 0, - 10 ), cam( 24, - 22 ), cam( 24, 22 ), cam( 0, 10 ) ], { fill: C.ink } ),
	);

	// the energy of each
	const bars = [[ 'cut', C.warn ], [ 'roulette', C.good ], [ 'truth', C.ink ]];

	d.add(
		line( 100, BARS.base, 444, BARS.base, { stroke: C.ink, sw: 5 } ),
		bars.map( ( [ name, fill ], k ) => {

			const h = BARS.h * energy[ k ], x = BARS.xs[ k ];

			return group( `bar${ k }`, [
				rect( x - BARS.w / 2, BARS.base - h, BARS.w, h, { fill } ),
				text( x, BARS.base - h - 18, Math.round( energy[ k ] * 100 ) + '%', { size: 38, weight: 700, anchor: 'middle' } ),
				text( x, BARS.base + 50, name, { size: 36, weight: 700, anchor: 'middle', fill } ),
			] );

		} ),
		group( 'boost', [
			rect( 110, 604, 324, 68, { fill: C.panel, stroke: C.ink, sw: 4, rx: 10 } ),
			text( 272, 653, '× 1 / chance', { size: 42, weight: 700, anchor: 'middle' } ),
		] ),
	);

	const layers = Math.max( ...played.map( ( path ) => path.legs.length ) ), every = Array.from( { length: layers }, ( _, k ) => `.layer${ k }` ).join( ', ' );
	const stop = d.cue( 'Stop after a fixed' ), carried = d.cue( 'the light those later' ), gone = d.cue( 'just disappears' ), dark = d.cue( 'The image comes out' );
	const fixes = d.cue( 'Russian roulette fixes' ), after = d.cue( 'After each bounce' ), little = d.cue( 'more often' ), average = d.cue( 'On average' );

	tl.set( '#kept, #lost, #cuts, #boost', { opacity: 0 }, 0 );

	// a fixed number of bounces: the rest is lost
	tl.to( every + ', #bar0, #bar1, #bar2', { opacity: 0, duration: 0.3 }, stop - 0.3 );
	tl.to( '#kept', { opacity: 1, duration: 0.4 }, stop );
	tl.to( '#cuts', { opacity: 1, duration: 0.3 }, d.cue( 'number of bounces' ) );
	tl.to( '#lost', { opacity: 1, duration: 0.4 }, carried );
	tl.to( '#lost', { opacity: 0, duration: 0.5 }, gone );
	tl.to( '#bar2', { opacity: 1, duration: 0.3 }, dark );
	tl.to( '#bar0', { opacity: 1, duration: 0.3 }, d.cue( 'too dark' ) );

	// the roulette, bounce by bounce: what a path carries after a bounce is thin
	tl.to( '#kept, #cuts', { opacity: 0, duration: 0.3 }, fixes + 0.6 );
	boosts.forEach( ( [ id, thin ] ) => tl.set( '#' + id, { attr: { 'stroke-width': thin } }, fixes ) );

	for ( let k = 0; k < layers; k ++ ) tl.to( `.layer${ k }`, { opacity: 1, duration: 0.25 }, after + k * ( little - after - 0.2 ) / layers );

	tl.pulse( '.dark', little + 0.5, { amount: 1.5 } );
	tl.pulse( '#box', little + 0.5, { amount: 1.08 } );

	// the survivors are boosted
	boosts.forEach( ( [ id, , thick ] ) => tl.to( '#' + id, { attr: { 'stroke-width': thick }, duration: 0.6 }, d.cue( 'contribution boosted' ) ) );
	tl.to( '#boost', { opacity: 1, duration: 0.3 }, d.cue( 'by one over' ) );
	tl.to( '#boost', { opacity: 0, duration: 0.3 }, average - 0.2 );
	tl.to( '#bar1', { opacity: 1, duration: 0.4 }, d.cue( 'exactly made up' ) - 0.3 );
	tl.pulse( '#bar1', d.cue( 'The result is correct' ), { amount: 1.08 } );

}
