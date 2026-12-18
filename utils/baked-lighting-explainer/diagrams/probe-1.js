// Light probes: a cross-section of a room that holds baked light, one probe whose rim is what it sees in each direction, a grid of them, and an object lit by the four around it.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';
import { along, blend, hitBox, mix, ring, walls } from './_room.js';

const ROOM = [ 220, 262, 1700, 838 ], TH = 24;
const ISLAND = [ 1150, 690, 1264, 838 ];
const WINDOW = [ 300, 520 ], SUN = [ 1, 0.9 ]; // the window on the left wall (y), and the direction of the sun
const PATCH = WINDOW.map( ( y ) => ROOM[ 0 ] + ( ROOM[ 3 ] - y ) / SUN[ 1 ] * SUN[ 0 ] ).reverse(); // where the sun lands on the floor (x)

const SKY = '#cfe8ff', LIT = '#ffd98a', WARM = '#ffb469', STONE = '#343a44';
const BASE = { floor: '#8a5f38', left: '#5470a8', ceiling: '#6079b0', right: '#2fa894' };
const COLS = 6, ROWS = 3, R = 40, N = 16, BIG = 1.7; // BIG: the scale of the first probe while it is alone

// the baked light of a point of the walls: warm near the sunlit patch, darker and cooler far from it
function baked( [ x, y ] ) {

	let base;

	if ( y >= ROOM[ 3 ] - 0.5 ) {

		if ( x >= PATCH[ 0 ] && x <= PATCH[ 1 ] ) return LIT;
		base = BASE.floor;

	} else if ( x <= ROOM[ 0 ] + 0.5 ) {

		if ( y >= WINDOW[ 0 ] && y <= WINDOW[ 1 ] ) return SKY;
		base = BASE.left;

	} else base = y <= ROOM[ 1 ] + 0.5 ? BASE.ceiling : BASE.right;

	const w = 1 / ( 1 + ( Math.hypot( x - ( PATCH[ 0 ] + PATCH[ 1 ] ) / 2, y - ROOM[ 3 ] ) / 420 ) ** 2 );

	return mix( mix( base, C.ground, 0.4 * ( 1 - w ) ), WARM, 0.85 * w );

}

// what a ray sees: the island if it is in the way, the walls otherwise
function seen( o, d ) {

	const tRoom = hitBox( o, d, ROOM ), tIsland = hitBox( o, d, ISLAND );

	return tIsland < tRoom ? { point: along( o, d, tIsland ), colour: STONE } : { point: along( o, d, tRoom ), colour: baked( along( o, d, tRoom ) ) };

}

export default function ( d ) {

	const head = ( id, content, fill = C.ink ) => text( ROOM[ 0 ] - TH, 206, content, { id, size: 34, weight: 700, fill } );

	// the room
	d.add(
		polygon( [[ ROOM[ 0 ], WINDOW[ 0 ] ], [ ROOM[ 0 ], WINDOW[ 1 ] ], [ PATCH[ 0 ], ROOM[ 3 ] ], [ PATCH[ 1 ], ROOM[ 3 ] ]], { fill: C.sun, opacity: 0.1 } ),
		walls( ROOM, TH, baked ),
		rect( ISLAND[ 0 ], ISLAND[ 1 ], ISLAND[ 2 ] - ISLAND[ 0 ], ISLAND[ 3 ] - ISLAND[ 1 ], { fill: STONE } ),
		head( 'h0', 'Light-mapped room' ), head( 'h1', 'Light from every direction', C.sun ), head( 'h2', 'A grid of probes', C.sun ), head( 'h3', 'Blend the nearest probes', C.sun ),
	);

	// the probes: a rim of N arcs, each the colour of what a ray in its direction hits
	const probes = [];

	for ( let j = 0; j < ROWS; j ++ ) for ( let i = 0; i < COLS; i ++ ) {

		const centre = [ ROOM[ 0 ] + ( i + 0.5 ) * ( ROOM[ 2 ] - ROOM[ 0 ] ) / COLS, ROOM[ 1 ] + ( j + 0.5 ) * ( ROOM[ 3 ] - ROOM[ 1 ] ) / ROWS ];
		const hits = Array.from( { length: N }, ( _, k ) => [ Math.cos( k / N * Math.PI * 2 ), Math.sin( k / N * Math.PI * 2 ) ] ).map( ( dir ) => ( { dir, ...seen( centre, dir ) } ) );

		probes.push( { i, j, centre, hits, colours: hits.map( ( hit ) => hit.colour ) } );

	}

	// the object stands on the island, between four probes
	const kx = ( ISLAND[ 0 ] + ISLAND[ 2 ] ) / 2, ky = ISLAND[ 1 ], kettle = [ kx, ky - 36 ];
	const near = probes.filter( ( { centre } ) => Math.abs( centre[ 0 ] - kettle[ 0 ] ) < ( ROOM[ 2 ] - ROOM[ 0 ] ) / COLS && Math.abs( centre[ 1 ] - kettle[ 1 ] ) < ( ROOM[ 3 ] - ROOM[ 1 ] ) / ROWS );
	const weights = near.map( ( { centre } ) => ( 1 - Math.abs( centre[ 0 ] - kettle[ 0 ] ) / ( ( ROOM[ 2 ] - ROOM[ 0 ] ) / COLS ) ) * ( 1 - Math.abs( centre[ 1 ] - kettle[ 1 ] ) / ( ( ROOM[ 3 ] - ROOM[ 1 ] ) / ROWS ) ) );
	const light = blend( near.map( ( { colours } ) => blend( colours ) ), weights );

	if ( near.length !== 4 ) throw new Error( 'probe-1: the object is not between four probes.' );

	const first = probes.find( ( { i, j } ) => i === 2 && j === 1 );

	d.add( first.hits.filter( ( _, k ) => k % 2 === 0 ).map( ( hit ) => line( ...along( first.centre, hit.dir, BIG * ( R + 12 ) ), ...hit.point, { stroke: hit.colour, sw: 3, draw: true, cls: 'ray' } ) ) );

	d.add( near.map( ( { centre } ) => line( ...along( centre, [ kettle[ 0 ] - centre[ 0 ], kettle[ 1 ] - centre[ 1 ] ], ( R + 14 ) / Math.hypot( kettle[ 0 ] - centre[ 0 ], kettle[ 1 ] - centre[ 1 ] ) ), ...kettle, { stroke: C.sun, sw: 3, draw: true, cls: 'link' } ) ) );

	for ( const probe of probes ) {

		const { centre, colours } = probe, isFirst = probe === first;

		d.add( group( isFirst ? 'p0' : undefined, [
			ring( ...centre, R, colours, { cls: isFirst ? 'rim' : undefined } ),
			circle( ...centre, 5, { fill: C.ink } ),
			near.includes( probe ) ? circle( ...centre, R + 14, { fill: 'none', stroke: C.sun, sw: 3, cls: 'hl' } ) : '',
		], { cls: [ isFirst ? '' : 'gp', near.includes( probe ) ? '' : 'far' ].join( ' ' ).trim() } ) );

	}

	d.add( group( 'kettle', [
		path( `M ${ kx - 32 } ${ ky - 56 } Q ${ kx - 68 } ${ ky - 40 } ${ kx - 38 } ${ ky - 12 }`, { stroke: '#8d939b', sw: 6, cls: 'lit-stroke' } ),
		path( `M ${ kx + 30 } ${ ky - 38 } L ${ kx + 60 } ${ ky - 62 }`, { stroke: '#8d939b', sw: 9, cls: 'lit-stroke' } ),
		path( `M ${ kx - 42 } ${ ky } L ${ kx - 30 } ${ ky - 64 } Q ${ kx } ${ ky - 80 } ${ kx + 30 } ${ ky - 64 } L ${ kx + 42 } ${ ky } Z`, { fill: '#8d939b', stroke: 'none', cls: 'lit-fill' } ),
		circle( kx, ky - 78, 7, { fill: '#8d939b', cls: 'lit-fill' } ),
	] ) );

	const tProbe = d.cue( 'A probe is' ), tLight = d.cue( 'bounced light' ), tGrid = d.cue( 'We fill the room' ), tObject = d.cue( 'An object' ), tTakes = d.cue( 'takes its light' );

	// one probe, large, its rays and the rim they fill
	d.tl.set( '#p0', { scale: BIG, svgOrigin: first.centre.join( ' ' ) }, 0 );
	d.tl.show( '#p0', tProbe ).hide( '#h0', tProbe ).show( '#h1', tProbe + 0.3 );
	d.tl.draw( '.ray', tLight, { duration: 0.5, stagger: 0.1 } ).show( '.rim', tLight + 0.4, { duration: 0.3, stagger: 0.07 } );

	// the grid
	d.tl.hide( '.ray', tGrid ).to( '#p0', { scale: 1, duration: 0.6, ease: 'power2.inOut' }, tGrid + 0.1 );
	d.tl.show( '.gp', tGrid + 0.5, { stagger: 0.05 } ).hide( '#h1', tGrid ).show( '#h2', tGrid + 0.3 );

	// the object and the four probes around it
	d.tl.show( '#kettle', tObject, { y: - 24 } ).show( '.hl', tTakes ).to( '.far', { opacity: 0.3, duration: 0.4 }, tTakes );
	d.tl.draw( '.link', tTakes + 0.2, { duration: 0.6 } ).hide( '#h2', tTakes ).show( '#h3', tTakes + 0.3 );
	d.tl.to( '.lit-fill', { fill: light, duration: 0.6 }, tTakes + 0.8 ).to( '.lit-stroke', { stroke: light, duration: 0.6 }, tTakes + 0.8 );

}
