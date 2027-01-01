// One row of a depth buffer from the side: pixels across, depth downward. Each pixel is a slab from the depth it stores
// to that depth plus a thickness, and a thin object hangs in front of the floor. A ray is marched a pixel at a time,
// then the row is shrunk into a pyramid whose cells keep the nearest and the farthest depth beneath them, drawn as boxes,
// and the ray is traced through it: a cell whose box the ray passes in front of or behind is skipped in one step, and
// one it overlaps is opened a level down. The row, the pyramid, both traversals, their counts and what a pyramid of the
// nearest depth alone would do are computed.

import { C, AREA, circle, group, line, path, rect, text } from '../shared/draw.js';

const N = 32, W = 28, X0 = AREA.cx - N * W / 2; // pixels of the row, and the width of one
const NEAR = 500, FAR = 1120; // where depth 0 and depth 1 are drawn
const THICK = 0.08; // how thick a surface is taken to be behind the depth it stores
const RAY = { z: 0.42, slope: 0.0125 }; // the depth of the ray at the left edge, and what it gains per pixel
const THIN = [ 12, 13 ], START = 3; // the pixels of the thin object, and the level the trace starts at

const px = ( x ) => X0 + x * W, py = ( z ) => NEAR + z * ( FAR - NEAR ), rayZ = ( x ) => RAY.z + RAY.slope * x;

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// The row: a far floor, a thin object in front of it, and a slope that rises toward the camera.
function buffer() {

	const random = mulberry32( 11 );

	return Array.from( { length: N }, ( _, i ) => {

		const floor = 0.86 + ( random() - 0.5 ) * 0.04;
		if ( THIN.includes( i ) ) return 0.22;
		if ( i >= 22 ) return 0.86 - ( i - 21 ) * 0.035;
		return floor;

	} );

}

// The trace of the ray through a pyramid. `overlaps( level, cell )` says whether a cell can block the ray.
function trace( overlaps, top ) {

	const looks = [];
	let x = 0, level = START;

	while ( x < N && looks.length < 200 ) {

		const cell = Math.floor( x / 2 ** level ), skip = ! overlaps( level, cell );

		looks.push( { level, cell, from: cell * 2 ** level, to: ( cell + 1 ) * 2 ** level, skip } );

		if ( skip ) {

			x = ( cell + 1 ) * 2 ** level;
			level = Math.min( level + 1, top );
			while ( x % 2 ** level !== 0 ) level --; // a coarser cell is entered only at its edge

		} else if ( level === 0 ) return { looks, hit: cell };
		else level --;

	}

	return { looks, hit: - 1 };

}

export default function ( d ) {

	const { tl } = d, depth = buffer();

	// the pyramid: the nearest and the farthest depth of the two cells beneath
	const levels = [ depth.map( ( z ) => ( { min: z, max: z } ) ) ];

	while ( levels.at( - 1 ).length > 1 ) {

		const last = levels.at( - 1 );
		levels.push( Array.from( { length: last.length / 2 }, ( _, i ) => ( { min: Math.min( last[ 2 * i ].min, last[ 2 * i + 1 ].min ), max: Math.max( last[ 2 * i ].max, last[ 2 * i + 1 ].max ) } ) ) );

	}

	const TOP = levels.length - 1;

	// over a cell the ray goes from one depth to a farther one: it misses the cell when all of that is in front of the
	// nearest depth, or all of it is behind the farthest
	const span = ( level, cell ) => [ rayZ( cell * 2 ** level ), rayZ( ( cell + 1 ) * 2 ** level ) ];
	const inFront = ( level, cell ) => span( level, cell )[ 1 ] < levels[ level ][ cell ].min;
	const behind = ( level, cell ) => span( level, cell )[ 0 ] > levels[ level ][ cell ].max + THICK;
	const overlaps = ( level, cell ) => ! inFront( level, cell ) && ! behind( level, cell );

	// a pixel at a time
	let linear = 0;
	while ( linear < N && ! overlaps( 0, linear ) ) linear ++;
	const hit = linear, linearSteps = hit + 1;

	const { looks, hit: found } = trace( overlaps, TOP ), minOnly = trace( ( level, cell ) => ! inFront( level, cell ), TOP );
	const skips = looks.filter( ( look ) => look.skip ), slips = looks.findIndex( ( look ) => look.skip && behind( look.level, look.cell ) ), opens = looks.findIndex( ( look ) => ! look.skip );

	if ( hit >= N || found !== hit || THIN.includes( hit ) ) throw new Error( 'hi-z-tracing: the two marches do not hit the same pixel behind the thin object.' );
	if ( looks.length >= linearSteps ) throw new Error( `hi-z-tracing: ${ looks.length } steps through the pyramid are no fewer than ${ linearSteps }.` );
	if ( ! THIN.includes( minOnly.hit ) ) throw new Error( 'hi-z-tracing: the nearest depth alone does not stop the ray at the thin object.' );
	if ( slips === - 1 || ! THIN.includes( looks[ slips ].from ) || looks[ slips ].level === 0 ) throw new Error( 'hi-z-tracing: the ray does not pass behind the thin object in one coarse step.' );
	if ( ! looks[ 0 ].skip || looks[ 0 ].to - looks[ 0 ].from < 8 || opens === - 1 || opens > slips ) throw new Error( 'hi-z-tracing: the trace does not skip, then open, then pass behind.' );

	console.log( `hi-z-tracing: linear ${ linearSteps } steps, min-max ${ looks.length } (${ skips.length } skips), hit at pixel ${ hit }; min only stops at pixel ${ minOnly.hit }.` );

	// the row, as slabs, and the ray
	const box = ( level, cell, opts ) => rect( px( cell * 2 ** level ) + 3, py( levels[ level ][ cell ].min ), 2 ** level * W - 6, py( levels[ level ][ cell ].max + THICK ) - py( levels[ level ][ cell ].min ), opts );
	const end = hit + 0.5, thin = px( THIN[ 0 ] + THIN.length / 2 );

	d.add(
		depth.map( ( z, i ) => rect( px( i ) + 1, py( z ), W - 2, py( z + THICK ) - py( z ), { fill: THIN.includes( i ) ? C.dim : C.faint } ) ),
		depth.map( ( z, i ) => line( px( i ) + 3, py( z ), px( i + 1 ) - 3, py( z ), { stroke: C.ink, sw: 6 } ) ),
		group( 'thin', [ text( thin, py( depth[ THIN[ 0 ] ] ) - 24, 'thin object', { size: 38, weight: 700, anchor: 'middle' } ) ] ),
	);

	// the pyramid, a level at a time
	d.add( levels.slice( 1, 4 ).map( ( cells, k ) => group( `level${ k + 1 }`, cells.map( ( _, i ) => box( k + 1, i, { stroke: C.bounce, sw: 6, rx: 4 } ) ), { cls: 'level' } ) ) );

	// what one coarse cell stores
	const ONE = { level: 2, cell: THIN[ 0 ] / 4 }, one = levels[ ONE.level ][ ONE.cell ], ox = px( ( ONE.cell + 1 ) * 4 ) + 14;
	const word = ( y, label ) => [ rect( ox, y - 44, 250, 58, { fill: C.ground, rx: 10 } ), text( ox + 14, y, label, { size: 38, weight: 700, fill: C.bounce } ) ];

	d.add( group( 'one', [ box( ONE.level, ONE.cell, { stroke: C.bounce, sw: 9, rx: 4 } ), word( py( one.min ) + 34, 'nearest' ), word( py( one.max + THICK ) - 6, 'farthest' ) ] ) );

	// the looks through the pyramid: a cell that is skipped stays, one that is opened flashes
	d.add( looks.map( ( look, k ) => box( look.level, look.cell, look.skip ? { id: `look${ k }`, cls: 'skip', fill: C.good, 'fill-opacity': 0.28, stroke: C.good, sw: 5, rx: 4 } : { id: `look${ k }`, cls: 'open', stroke: C.warn, sw: 7, rx: 4 } ) ) );

	d.add(
		line( px( 0 ), py( rayZ( 0 ) ), px( end ), py( rayZ( end ) ), { stroke: C.sun, sw: 8 } ),
		circle( px( end ), py( rayZ( end ) ), 17, { fill: 'none', stroke: C.sun, sw: 7 } ),
		Array.from( { length: linearSteps }, ( _, i ) => circle( px( i + 0.5 ), py( rayZ( i + 0.5 ) ), 9, { fill: C.ink, stroke: C.ground, sw: 4, cls: 'step' } ) ),
		skips.map( ( look, k ) => circle( px( look.to ), py( rayZ( look.to ) ), 12, { id: `land${ k }`, cls: 'land', fill: C.good, stroke: C.ground, sw: 4 } ) ),
		circle( px( 0 ), py( rayZ( 0 ) ), 13, { fill: C.sun } ),
		text( px( 0 ), py( rayZ( 0 ) ) - 30, 'ray', { size: 38, weight: 700, fill: C.sun } ),
	);

	// where the nearest depth alone would have stopped the ray
	const stop = [ px( minOnly.hit + 0.5 ), py( rayZ( minOnly.hit + 0.5 ) ) ];

	d.add( group( 'stop', [
		[[ C.ground, 18 ], [ C.warn, 9 ]].map( ( [ stroke, sw ] ) => path( `M ${ stop[ 0 ] - 20 } ${ stop[ 1 ] - 20 } l 40 40 m 0 -40 l -40 40`, { stroke, sw } ) ),
		text( stop[ 0 ], stop[ 1 ] + 76, 'nearest only', { size: 38, weight: 700, anchor: 'middle', fill: C.warn } ),
	] ) );

	// the two counts
	d.add(
		text( AREA.x, 1184, [ 'by pixel ', [ String( linearSteps ), C.warn ]], { id: 'linear', size: 44, weight: 700 } ),
		text( AREA.right, 1184, [ 'pyramid ', [ String( looks.length ), C.good ]], { id: 'pyramid', size: 44, weight: 700, anchor: 'end' } ),
	);

	const shrink = d.cue( 'So shrink the depth buffer' ), stores = d.cue( 'where each coarse pixel' ), now = d.cue( 'Now the ray checks' ), misses = d.cue( 'If its depth over a cell' ), over = d.cue( 'If it overlaps' ), far = d.cue( 'Keeping the far depth' );

	tl.set( '.level, #one, .open, .step, #stop', { opacity: 0 }, 0 );

	// a pixel at a time
	tl.to( '.skip, .land, #pyramid, #thin', { opacity: 0, duration: 0.3 }, 0.6 );
	tl.to( '.step', { opacity: 1, duration: 0.1, stagger: 2.6 / linearSteps }, 1.2 );
	tl.to( '.step', { fill: C.warn, duration: 0.3 }, d.cue( 'That\'s slow' ) );
	tl.to( '.step, #linear', { opacity: 0, duration: 0.3 }, shrink - 0.2 );

	// the pyramid, then one of its cells
	const each = ( stores - shrink ) / 3;

	for ( let k = 1; k <= 3; k ++ ) {

		tl.to( `#level${ k }`, { opacity: 1, duration: 0.25 }, shrink + ( k - 1 ) * each );
		tl.to( `#level${ k }`, { opacity: 0, duration: 0.25 }, k < 3 ? shrink + k * each : stores );

	}

	tl.to( '#one', { opacity: 1, duration: 0.3 }, stores + 0.2 );
	tl.to( '#one', { opacity: 0, duration: 0.3 }, now - 0.2 );
	tl.to( `#level${ START }`, { opacity: 1, duration: 0.3 }, now );
	tl.to( `#level${ START }`, { opacity: 0, duration: 0.3 }, misses - 0.1 );

	// the trace: the first skip, the first cell that is opened, the step behind the thin object, and the rest
	const anchors = [[ 0, misses + 0.9 ], [ opens, over + 0.3 ], [ slips, far + 0.9 ], [ looks.length - 1, d.end - 0.3 ]];
	const when = ( k ) => {

		const b = anchors.findIndex( ( anchor ) => anchor[ 0 ] >= k ), [ k0, t0 ] = anchors[ Math.max( 0, b - 1 ) ], [ k1, t1 ] = anchors[ b ];
		return k1 === k0 ? t1 : t0 + ( t1 - t0 ) * ( k - k0 ) / ( k1 - k0 );

	};

	let landed = 0;

	looks.forEach( ( look, k ) => {

		const at = when( k );

		tl.to( `#look${ k }`, { opacity: 1, duration: 0.15 }, at );

		if ( look.skip ) tl.to( `#land${ landed ++ }`, { opacity: 1, duration: 0.15 }, at + 0.15 );
		else tl.to( `#look${ k }`, { opacity: 0, duration: 0.2 }, at + 0.45 );

	} );

	tl.to( '#thin, #stop', { opacity: 1, duration: 0.3 }, far - 0.3 );
	tl.to( '#stop', { opacity: 0, duration: 0.3 }, far + 1.6 );
	tl.to( '#linear, #pyramid', { opacity: 1, duration: 0.3 }, d.end - 0.2 );

}
