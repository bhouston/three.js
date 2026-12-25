// A landscape seen from the light, under the grid of pages of a virtual shadow map, and the frustum of the camera on
// it. The pixels of the camera are cast onto the ground (their rows are even steps of the angle below the horizon, so
// they are dense near the camera and sparse far away). Each asks for the page it falls on, at the mip level whose
// texels are the size of the pixel there: small pages near, pages of twice and four times the side farther away, all of
// the same number of texels. Those pages are the ones that get memory; the bar is their share of all the pages of all
// the levels. An object then moves, and the pages it touches are the ones redrawn. All of it is computed.

import { C, AREA, circle, group, path, rect, text } from '../shared/draw.js';

const GRID = { x: AREA.x, y: 440, cols: 24, rows: 16, cell: 37.5 }, LEVELS = 3; // the finest pages, and the mip levels above them
const CAMERA = { at: [ 290, 1005 ], heading: 28, half: 26, near: 40, far: 560, height: 60 }; // degrees from up, and pixels
const REACH = 180; // how far a pixel is when it covers one texel of the finest level
const COLUMNS = 61, ROWS = 200; // the pixels of the camera
const OBJECT = { from: [ 335, 890 ], by: [ 70, - 30 ], r: 20 };
const BAR = { y: 1075, h: 50 }, SEED = 11;

const rad = ( deg ) => deg * Math.PI / 180;

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// Where the pixel of a column and a row of the screen lands on the ground, and how far that is.
function land( column, row ) {

	const { at, heading, half, near, far, height } = CAMERA, low = Math.atan( height / far ), high = Math.atan( height / near );
	const distance = height / Math.tan( low + ( high - low ) * row ), angle = rad( heading + ( column * 2 - 1 ) * half );

	return { distance, point: [ at[ 0 ] + Math.sin( angle ) * distance, at[ 1 ] - Math.cos( angle ) * distance ] };

}

const side = ( level ) => GRID.cell * 2 ** level;
const inside = ( [ x, y ] ) => x >= GRID.x && x < GRID.x + GRID.cols * GRID.cell && y >= GRID.y && y < GRID.y + GRID.rows * GRID.cell;

export default function ( d ) {

	const { tl } = d;
	const W = GRID.cols * GRID.cell, H = GRID.rows * GRID.cell;

	// every pixel marks its page
	const marked = new Map();

	for ( let c = 0; c < COLUMNS; c ++ ) for ( let r = 0; r < ROWS; r ++ ) {

		const { distance, point } = land( c / ( COLUMNS - 1 ), r / ( ROWS - 1 ) );
		if ( ! inside( point ) ) continue;

		// the level whose texels are no smaller than the pixel: the size of a pixel on the ground grows with its distance
		const level = Math.min( LEVELS - 1, Math.max( 0, Math.ceil( Math.log2( distance / REACH ) ) ) );
		const i = Math.floor( ( point[ 0 ] - GRID.x ) / side( level ) ), j = Math.floor( ( point[ 1 ] - GRID.y ) / side( level ) ), key = `${ level } ${ i } ${ j }`;

		if ( ! marked.has( key ) ) marked.set( key, { level, x: GRID.x + i * side( level ), y: GRID.y + j * side( level ), distance: 0, count: 0 } );

		const page = marked.get( key );
		page.distance += distance;
		page.count ++;

	}

	const pages = [ ...marked.values() ].sort( ( a, b ) => b.level - a.level ); // the finest are drawn last
	const total = Array.from( { length: LEVELS }, ( _, level ) => GRID.cols * GRID.rows / 4 ** level ).reduce( ( a, b ) => a + b ), share = pages.length / total;
	const mean = ( level ) => {

		const of = pages.filter( ( page ) => page.level === level ); return of.reduce( ( sum, page ) => sum + page.distance / page.count, 0 ) / of.length;

	};

	if ( share > 0.2 ) throw new Error( 'virtual-shadow-maps: most of the map is looked at.' );
	if ( ! ( mean( 0 ) < mean( 1 ) && mean( 1 ) < mean( 2 ) ) ) throw new Error( 'virtual-shadow-maps: the fine pages are not the near ones.' );

	// the object, and the pages it is on while it moves
	const { from, by, r } = OBJECT, box = [ Math.min( from[ 0 ], from[ 0 ] + by[ 0 ] ) - r, Math.min( from[ 1 ], from[ 1 ] + by[ 1 ] ) - r, Math.max( from[ 0 ], from[ 0 ] + by[ 0 ] ) + r, Math.max( from[ 1 ], from[ 1 ] + by[ 1 ] ) + r ];
	const redrawn = pages.filter( ( page ) => page.x < box[ 2 ] && page.x + side( page.level ) > box[ 0 ] && page.y < box[ 3 ] && page.y + side( page.level ) > box[ 1 ] );

	if ( redrawn.length === 0 || redrawn.length > pages.length / 3 ) throw new Error( 'virtual-shadow-maps: the object does not touch a few of the pages.' );

	// the landscape: trees and a river
	const random = mulberry32( SEED );
	const trees = Array.from( { length: 34 }, () => circle( GRID.x + 20 + random() * ( W - 40 ), GRID.y + 20 + random() * ( H - 40 ), 9 + random() * 9, { fill: C.good, opacity: 0.55 } ) );
	const river = path( `M ${ GRID.x } ${ GRID.y + 190 } C ${ GRID.x + 260 } ${ GRID.y + 90 }, ${ GRID.x + 430 } ${ GRID.y + 420 }, ${ GRID.x + 650 } ${ GRID.y + 330 } S ${ GRID.x + 820 } ${ GRID.y + 480 }, ${ GRID.x + W } ${ GRID.y + 430 }`, { stroke: C.bounce, sw: 22, opacity: 0.45 } );

	const lines = [
		...Array.from( { length: GRID.cols + 1 }, ( _, i ) => `M ${ GRID.x + i * GRID.cell } ${ GRID.y } v ${ H }` ),
		...Array.from( { length: GRID.rows + 1 }, ( _, j ) => `M ${ GRID.x } ${ GRID.y + j * GRID.cell } h ${ W }` ),
	].join( ' ' );

	// the frustum, from above
	const { at, heading, half, far } = CAMERA, corner = ( deg ) => [ at[ 0 ] + Math.sin( rad( deg ) ) * far, at[ 1 ] - Math.cos( rad( deg ) ) * far ];
	const a = corner( heading - half ), b = corner( heading + half );

	if ( ! inside( a ) || ! inside( b ) || ! inside( corner( heading ) ) ) throw new Error( 'virtual-shadow-maps: the frustum leaves the map.' );

	const plate = ( id, x, y, label, fill ) => group( id, [ rect( x - 14, y - 46, label.length * 21 + 28, 62, { fill: C.ground, stroke: fill, sw: 4, rx: 10 } ), text( x, y, label, { size: 40, weight: 700, fill } ) ] );
	const nearest = pages.filter( ( page ) => page.level === 0 ).reduce( ( best, page ) => page.x > best.x ? page : best ), farthest = pages.filter( ( page ) => page.level === LEVELS - 1 ).reduce( ( best, page ) => page.y < best.y ? page : best );
	const one = [ GRID.x + 3 * GRID.cell, GRID.y + 2 * GRID.cell ];

	d.add(
		rect( GRID.x, GRID.y, W, H, { fill: C.panel } ),
		river, trees,
		path( lines, { id: 'grid', stroke: C.edge, sw: 4, 'stroke-linecap': 'butt' } ),
		rect( GRID.x, GRID.y, W, H, { id: 'flood', fill: C.warn, 'fill-opacity': 0.4, stroke: C.warn, sw: 8 } ),
		pages.map( ( page ) => group( null, [
			rect( page.x, page.y, side( page.level ), side( page.level ), { fill: C.ground } ),
			rect( page.x, page.y, side( page.level ), side( page.level ), { fill: C.sun, 'fill-opacity': [ 0.5, 0.32, 0.16 ][ page.level ], stroke: C.sun, sw: 4 } ),
		], { cls: `page level${ page.level }` } ) ),
		redrawn.map( ( page ) => rect( page.x, page.y, side( page.level ), side( page.level ), { fill: C.warn, 'fill-opacity': 0.45, stroke: C.warn, sw: 7, cls: 'redrawn' } ) ),
		Array.from( { length: 7 }, ( _, c ) => Array.from( { length: 6 }, ( _, r ) => land( c / 6, r / 8 ).point ).filter( inside ).map( ( point ) => circle( ...point, 7, { fill: C.ink, cls: 'pixel' } ) ) ),
		group( 'frustum', [
			path( `M ${ at.join( ' ' ) } L ${ a.join( ' ' ) } A ${ far } ${ far } 0 0 1 ${ b.join( ' ' ) } Z`, { stroke: C.ink, sw: 6 } ),
			circle( ...at, 18, { fill: C.ink } ),
		] ),
		group( 'object', [ circle( ...from, r, { fill: C.warn, stroke: C.ink, sw: 5 } ) ] ),
		group( 'one', [ rect( ...one, GRID.cell, GRID.cell, { stroke: C.ink, sw: 7 } ), plate( null, one[ 0 ] + GRID.cell + 28, one[ 1 ] + 34, '1 page', C.ink ) ] ),
		plate( 'fine', nearest.x + GRID.cell + 30, nearest.y + 34, 'fine', C.sun ),
		plate( 'coarse', Math.min( farthest.x + side( LEVELS - 1 ) + 30, AREA.right - 170 ), farthest.y + 60, 'coarse', C.sun ),
		plate( 'again', box[ 2 ] + 70, box[ 3 ] + 10, `${ redrawn.length } redrawn`, C.warn ),

		rect( AREA.x, BAR.y, AREA.w, BAR.h, { fill: C.panel, stroke: C.ink, sw: 4, rx: 6 } ),
		rect( AREA.x, BAR.y, AREA.w, BAR.h, { id: 'whole', fill: C.warn, rx: 6 } ),
		rect( AREA.x, BAR.y, AREA.w * share, BAR.h, { id: 'real', fill: C.good, rx: 6 } ),
		text( AREA.x, 1188, 'real memory', { size: 48, weight: 700 } ),
		text( AREA.right, 1190, `${ Math.round( share * 100 ) }%`, { id: 'share', size: 60, weight: 700, anchor: 'end', fill: C.good } ),
		text( AREA.right, 1190, '100%', { id: 'all', size: 60, weight: 700, anchor: 'end', fill: C.warn } ),
	);

	const fade = ( selector, opacity, at, more = {} ) => tl.to( selector, { opacity, duration: 0.3, ...more }, at );

	const billions = d.cue( 'a shadow map would need billions' ), most = d.cue( 'But most of it' ), virtual = d.cue( 'A virtual shadow map' ), frame = d.cue( 'Each frame' ), marks = d.cue( 'marks which pages' );
	const only = d.cue( 'Only those pages get real memory' ), moved = d.cue( 'only pages where something moved' ), sharp = d.cue( 'Sharp shadows near and far' );

	tl.set( '#flood, .redrawn, .pixel, #object, #one, #fine, #coarse, #again, #whole, #all', { opacity: 0 }, 0 );

	// the whole map, in memory
	fade( '.page, #frustum, #real, #share', 0, billions - 0.3 );
	fade( '#flood, #whole, #all', 1, billions );
	tl.pulse( '#all', d.cue( 'Far more than any memory' ), { amount: 1.2 } );

	// what the camera sees of it
	fade( '#frustum', 1, most );
	fade( '#flood', 0.35, most + 0.3 );

	// pages, and nothing behind them yet
	fade( '#flood, #whole, #all', 0, virtual );
	fade( '#one', 1, d.cue( 'split into small pages' ) );
	fade( '#one', 0, frame - 0.2 );

	// the pixels mark the pages they need
	fade( '.pixel', 1, d.cue( 'looks at the visible pixels' ), { stagger: 0.02 } );
	[ 0, 1, 2 ].forEach( ( level ) => fade( `.level${ level }`, 1, marks + level * 0.5 ) );
	fade( '.pixel', 0, marks + 1.2 );
	fade( '#fine, #coarse', 1, d.cue( 'at the resolution they need' ) );

	// memory for those alone
	fade( '#fine, #coarse', 0, only - 0.2 );
	tl.fromTo( '#real', { attr: { width: 0 }, opacity: 1 }, { attr: { width: AREA.w * share }, opacity: 1, duration: 0.8, ease: 'power2.out', immediateRender: false }, only );
	fade( '#share', 1, only + 0.4 );

	// something moves
	fade( '#object', 1, moved - 0.3 );
	tl.to( '#object', { x: by[ 0 ], y: by[ 1 ], duration: 1.3, ease: 'power1.inOut' }, moved );
	fade( '.redrawn', 1, moved + 0.5 );
	fade( '#again', 1, moved + 0.9 );

	// back to the first picture
	fade( '#object, .redrawn, #again', 0, sharp - 0.2 );
	tl.set( '#object', { x: 0, y: 0 }, sharp + 0.2 );
	tl.pulse( '.level0', sharp, { amount: 1.05 } );

}
