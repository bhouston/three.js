// A room in cross-section: a hanging lamp, a table and a coloured wall. The lamp's rays stop at the first surface they
// meet (direct light), then three one-bounce paths reach what the lamp cannot see. The strip under the floor is the
// brightness of the floor, computed in flatland: the direct light alone, then with one bounce from every surface added,
// tinted by what it bounced off. The legs of the table are behind the slice and block nothing.

import { C, arrow, circle, group, line, rect, text } from '../shared/draw.js';

const ROOM = { x0: 110, x1: 970, y0: 560, y1: 1040 };
const LAMP = [ 300, 670 ], TABLE = { x0: 430, x1: 730, y: 880, t: 7 }, SPOT = [ 580, 1040 ];
const CELLS = 24, STRIP = { y: 1058, h: 62 }, GREY = [ 0.75, 0.75, 0.75 ], RAYS = 11;
const BOUNCES = [[[ 240, 1040 ], [ 560, 887 ]], [[ 970, 800 ], SPOT ], [[ 520, 560 ], [ 880, 1040 ]]]; // off the floor, the wall and the ceiling

const rgb = ( hex ) => [ 1, 3, 5 ].map( ( i ) => parseInt( hex.slice( i, i + 2 ), 16 ) / 255 );

// The table is the only thing in the way.
function visible( p, q ) {

	if ( ( p[ 1 ] - TABLE.y ) * ( q[ 1 ] - TABLE.y ) >= 0 ) return true;

	const x = p[ 0 ] + ( q[ 0 ] - p[ 0 ] ) * ( TABLE.y - p[ 1 ] ) / ( q[ 1 ] - p[ 1 ] );
	return x < TABLE.x0 || x > TABLE.x1;

}

// The light of the lamp on a point with normal n: in flatland it falls off with the distance, not its square.
function direct( p, n ) {

	const lx = LAMP[ 0 ] - p[ 0 ], ly = LAMP[ 1 ] - p[ 1 ], r = Math.hypot( lx, ly );
	return visible( p, LAMP ) ? Math.max( 0, ( n[ 0 ] * lx + n[ 1 ] * ly ) / r ) / r : 0;

}

const surfaces = ( wall ) => [
	{ a: [ ROOM.x0, ROOM.y1 ], b: [ ROOM.x1, ROOM.y1 ], n: [ 0, - 1 ], albedo: GREY },
	{ a: [ ROOM.x0, ROOM.y0 ], b: [ ROOM.x1, ROOM.y0 ], n: [ 0, 1 ], albedo: GREY },
	{ a: [ ROOM.x0, ROOM.y0 ], b: [ ROOM.x0, ROOM.y1 ], n: [ 1, 0 ], albedo: GREY },
	{ a: [ ROOM.x1, ROOM.y0 ], b: [ ROOM.x1, ROOM.y1 ], n: [ - 1, 0 ], albedo: wall },
	{ a: [ TABLE.x0, TABLE.y - TABLE.t ], b: [ TABLE.x1, TABLE.y - TABLE.t ], n: [ 0, - 1 ], albedo: GREY },
	{ a: [ TABLE.x0, TABLE.y + TABLE.t ], b: [ TABLE.x1, TABLE.y + TABLE.t ], n: [ 0, 1 ], albedo: GREY },
];

// Every surface in short pieces, each with the direct light it reflects.
function pieces( all ) {

	const list = [];

	for ( const { a, b, n, albedo } of all ) {

		const length = Math.hypot( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] ), count = Math.round( length / 10 );

		for ( let i = 0; i < count; i ++ ) {

			const s = ( i + 0.5 ) / count, p = [ a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * s, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * s ], lit = direct( p, n );
			if ( lit > 0 ) list.push( { p, n, out: albedo.map( ( c ) => c * lit ), dl: length / count } );

		}

	}

	return list;

}

// One bounce: what the lit pieces send to a point, with the form factor of flatland.
function indirect( p, n, list ) {

	const sum = [ 0, 0, 0 ];

	for ( const piece of list ) {

		const vx = piece.p[ 0 ] - p[ 0 ], vy = piece.p[ 1 ] - p[ 1 ], r = Math.hypot( vx, vy );
		const here = ( n[ 0 ] * vx + n[ 1 ] * vy ) / r, there = - ( piece.n[ 0 ] * vx + piece.n[ 1 ] * vy ) / r;

		if ( here <= 0 || there <= 0 || ! visible( p, piece.p ) ) continue;

		piece.out.forEach( ( c, i ) => sum[ i ] += c * here * there / ( 2 * r ) * piece.dl );

	}

	return sum;

}

// Where a ray of the lamp first lands.
function cast( dx, dy, all ) {

	let best = Infinity;

	for ( const { a, b } of all ) {

		const ex = b[ 0 ] - a[ 0 ], ey = b[ 1 ] - a[ 1 ], wx = a[ 0 ] - LAMP[ 0 ], wy = a[ 1 ] - LAMP[ 1 ], det = ex * dy - ey * dx;

		if ( Math.abs( det ) < 1e-9 ) continue;

		const t = ( ex * wy - ey * wx ) / det, s = ( dx * wy - dy * wx ) / det;
		if ( t > 1e-6 && s >= 0 && s <= 1 ) best = Math.min( best, t );

	}

	return [ LAMP[ 0 ] + best * dx, LAMP[ 1 ] + best * dy ];

}

export default function ( d ) {

	const { tl } = d, all = surfaces( rgb( C.bounce ) ), list = pieces( all ), up = [ 0, - 1 ];
	const cellW = ( ROOM.x1 - ROOM.x0 ) / CELLS;

	// the floor, cell by cell
	const cells = Array.from( { length: CELLS }, ( _, i ) => {

		const p = [ ROOM.x0 + ( i + 0.5 ) * cellW, ROOM.y1 ];
		return { x: ROOM.x0 + i * cellW, lit: direct( p, up ), bounced: indirect( p, up, list ) };

	} );

	const gain = 1 / Math.max( ...cells.map( ( cell ) => GREY[ 0 ] * ( cell.lit + Math.max( ...cell.bounced ) ) ) ), tone = ( v ) => Math.min( 1, v * gain ) ** ( 1 / 2.2 );
	const shade = ( v ) => `rgb(${ v.map( ( c ) => Math.round( 255 * tone( c ) ) ).join( ',' ) })`;
	const spot = indirect( SPOT, up, list );

	if ( direct( SPOT, up ) !== 0 ) throw new Error( 'direct-vs-indirect: the lamp sees the spot under the table.' );
	if ( cells.some( ( cell ) => Math.min( ...cell.bounced ) <= 0 ) || tone( spot[ 1 ] ) < 0.2 ) throw new Error( 'direct-vs-indirect: the bounced light does not fill the shadow.' );
	if ( spot[ 2 ] < spot[ 0 ] * 1.15 ) throw new Error( 'direct-vs-indirect: the light under the table has not picked up the colour of the wall.' );

	for ( const [ mid, end ] of BOUNCES ) if ( ! visible( LAMP, mid ) || ! visible( mid, end ) ) throw new Error( 'direct-vs-indirect: a bounce path is blocked.' );

	// the direct rays: a fan below the lamp
	const hits = Array.from( { length: RAYS }, ( _, i ) => {

		const angle = ( 18 + 144 * i / ( RAYS - 1 ) ) * Math.PI / 180;
		return cast( Math.cos( angle ), Math.sin( angle ), all );

	} );

	const block = [ LAMP[ 0 ] + ( SPOT[ 0 ] - LAMP[ 0 ] ) * ( TABLE.y - TABLE.t - LAMP[ 1 ] ) / ( SPOT[ 1 ] - LAMP[ 1 ] ), TABLE.y - TABLE.t ];
	const label = { size: 40, weight: 700, anchor: 'middle', stroke: C.ground, sw: 12, 'paint-order': 'stroke' };

	d.add(
		group( 'rays', hits.map( ( hit ) => [ line( ...LAMP, ...hit, { stroke: C.sun, sw: 4 } ), circle( ...hit, 8, { fill: C.sun } ) ] ), { opacity: 0.45 } ),
		[ TABLE.x0 + 24, TABLE.x1 - 24 ].map( ( x ) => line( x, TABLE.y, x, ROOM.y1, { stroke: C.faint, sw: 6, dash: '14 12' } ) ),
		line( ROOM.x0, ROOM.y0, ROOM.x1, ROOM.y0, { stroke: C.ink, sw: 8 } ),
		line( ROOM.x0, ROOM.y0, ROOM.x0, ROOM.y1, { stroke: C.ink, sw: 8 } ),
		line( ROOM.x0, ROOM.y1, ROOM.x1, ROOM.y1, { stroke: C.ink, sw: 8 } ),
		line( ROOM.x1, ROOM.y0, ROOM.x1, ROOM.y1, { id: 'wall', stroke: C.bounce, sw: 18 } ),
		rect( TABLE.x0, TABLE.y - TABLE.t, TABLE.x1 - TABLE.x0, TABLE.t * 2, { fill: C.ink } ),
		line( LAMP[ 0 ], ROOM.y0, ...LAMP, { stroke: C.ink, sw: 5 } ),
		circle( ...LAMP, 28, { fill: C.sun, stroke: C.ink, sw: 5 } ),
		group( 'blocked', [
			line( ...LAMP, ...block, { stroke: C.warn, sw: 6, dash: '16 12' } ),
			line( block[ 0 ] - 16, block[ 1 ] - 30, block[ 0 ] + 16, block[ 1 ] + 2, { stroke: C.warn, sw: 8 } ),
			line( block[ 0 ] - 16, block[ 1 ] + 2, block[ 0 ] + 16, block[ 1 ] - 30, { stroke: C.warn, sw: 8 } ),
		] ),
		BOUNCES.map( ( [ mid, end ], i ) => group( 'bounce' + i, [
			line( ...LAMP, ...mid, { stroke: C.sun, sw: 6 } ),
			arrow( ...mid, ...end, { stroke: i === 1 ? C.bounce : C.ink, sw: 6, head: 24 } ),
			circle( ...mid, 12, { fill: i === 1 ? C.bounce : C.ink } ),
		], { cls: 'bounce' } ) ),
		circle( ...SPOT, 22, { id: 'spot', fill: 'none', stroke: C.warn, sw: 7 } ),
		text( 250, 1010, 'lit', { id: 'lit', ...label, fill: C.sun } ),
		text( SPOT[ 0 ], 985, 'black', { id: 'black', ...label, fill: C.ink } ),
	);

	// the floor as it looks: the direct light, and over it the direct and the bounced light
	const strip = ( id, color ) => group( id, cells.map( ( cell ) => rect( cell.x, STRIP.y, cellW + 0.5, STRIP.h, { fill: shade( color( cell ) ) } ) ) );

	d.add(
		strip( 'strip-direct', ( cell ) => GREY.map( ( c ) => c * cell.lit ) ),
		strip( 'strip-full', ( cell ) => GREY.map( ( c, i ) => c * ( cell.lit + cell.bounced[ i ] ) ) ),
		rect( ROOM.x0, STRIP.y, ROOM.x1 - ROOM.x0, STRIP.h, { stroke: C.edge, sw: 4 } ),
		text( 540, 1178, 'direct', { id: 'name-direct', size: 46, weight: 700, anchor: 'middle', fill: C.sun } ),
		text( 540, 1178, [[ 'direct', C.sun ], ' + ', [ 'indirect', C.bounce ]], { id: 'name-both', size: 46, weight: 700, anchor: 'middle' } ),
	);

	const straight = d.cue( 'Light that travels straight' ), stop = d.cue( 'But light does not stop' ), named = d.cue( 'That is indirect light' );

	tl.set( '#blocked, #lit, #black, #name-direct', { opacity: 0 }, 0 );
	tl.pulse( '#spot', 0.5, { amount: 1.4 } );
	tl.to( '#blocked', { opacity: 1, duration: 0.3 }, d.cue( 'No lamp can see' ) );

	// the direct light alone
	tl.to( '.bounce, #strip-full, #name-both, #blocked', { opacity: 0, duration: 0.3 }, straight - 0.3 );
	tl.to( '#name-direct', { opacity: 1, duration: 0.3 }, straight );
	tl.to( '#rays', { opacity: 1, duration: 0.3 }, straight );
	tl.to( '#lit', { opacity: 1, duration: 0.3 }, d.cue( 'lit here' ) );
	tl.to( '#black', { opacity: 1, duration: 0.3 }, d.cue( 'black in every shadow' ) );

	// it bounces
	tl.to( '#lit, #black', { opacity: 0, duration: 0.3 }, stop - 0.2 );
	tl.to( '#rays', { opacity: 0.45, duration: 0.3 }, stop );
	[ 'It bounces off the floor', 'the walls', 'the ceiling' ].forEach( ( phrase, i ) => tl.to( '#bounce' + i, { opacity: 1, duration: 0.3 }, d.cue( phrase ) ) );
	tl.to( '#strip-full', { opacity: 1, duration: 0.5 }, d.cue( 'picking up their colour' ) );
	tl.pulse( '#bounce1', d.cue( 'picking up their colour' ), { amount: 1.06 } );
	tl.to( '#name-direct', { opacity: 0, duration: 0.3 }, named - 0.2 );
	tl.to( '#name-both', { opacity: 1, duration: 0.3 }, named );
	tl.pulse( '#spot', d.cue( 'It fills the shadows' ), { amount: 1.4 } );

}
