// One row of a depth buffer from the side: pixels across, depth downward, the nearest depth on top. A ray is marched
// through it one pixel at a time, then the mip chain is built (each coarser texel keeps the nearest depth of the two
// texels of the row beneath it, which are four in the full buffer), and the ray is traced again through the chain:
// it skips a block when it stays in front of the block's depth, and drops a level when it does not. The buffer, the
// chain, both traversals and their step counts are computed.

import { C, AREA, circle, group, line, path, rect, text } from '../shared/draw.js';

const N = 32, W = 28, X0 = AREA.cx - N * W / 2; // pixels of the row, and the width of one
const NEAR = 470, FAR = 1070; // where depth 0 and depth 1 are drawn
const RAY = { z: 0.08, slope: 0.018 }; // the depth of the ray at the left edge, and what it gains per pixel

const px = ( x ) => X0 + x * W, py = ( z ) => NEAR + z * ( FAR - NEAR ), rayZ = ( x ) => RAY.z + RAY.slope * x;

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// The row: a far floor, a box on it, and a slope that rises toward the camera.
function buffer() {

	const random = mulberry32( 7 );

	return Array.from( { length: N }, ( _, i ) => {

		const floor = 0.88 + ( random() - 0.5 ) * 0.05;
		if ( i >= 9 && i <= 11 ) return 0.62;
		if ( i >= 21 ) return Math.max( 0.2, 0.85 - ( i - 20 ) * 0.05 );
		return floor;

	} );

}

export default function ( d ) {

	const { tl } = d, depth = buffer();

	// the chain: the nearest depth of the two texels beneath
	const levels = [ depth ];

	while ( levels.at( - 1 ).length > 1 ) {

		const last = levels.at( - 1 );
		levels.push( Array.from( { length: last.length / 2 }, ( _, i ) => Math.min( last[ 2 * i ], last[ 2 * i + 1 ] ) ) );

	}

	const TOP = levels.length - 1;

	// a texel stops the ray when the ray is at or behind its depth before it leaves the texel
	const blocked = ( level, cell ) => rayZ( ( cell + 1 ) * 2 ** level ) >= levels[ level ][ cell ];

	// one pixel at a time
	let linear = 0;
	while ( linear < N && ! blocked( 0, linear ) ) linear ++;
	const hit = linear, linearSteps = hit + 1;

	// through the chain: a step is one look at a texel
	const looks = [];
	let x = 0, level = 2, found = - 1;

	while ( x < N && looks.length < 200 ) {

		const cell = Math.floor( x / 2 ** level ), skip = ! blocked( level, cell );

		looks.push( { level, from: cell * 2 ** level, to: ( cell + 1 ) * 2 ** level, z: levels[ level ][ cell ], skip, x } );

		if ( skip ) {

			x = ( cell + 1 ) * 2 ** level;
			level = Math.min( level + 1, TOP );
			while ( x % 2 ** level !== 0 ) level --; // a coarser texel is entered only at its edge

		} else if ( level === 0 ) {

			found = cell; break;

		} else level --;

	}

	const skips = looks.filter( ( look ) => look.skip ), widest = Math.max( ...skips.map( ( look ) => look.to - look.from ) );
	const empty = Array.from( { length: linearSteps }, ( _, i ) => depth[ i ] - rayZ( i + 0.5 ) > 0.15 ).filter( Boolean ).length;

	if ( hit >= N || found !== hit ) throw new Error( 'hi-z: the two marches do not hit the same pixel.' );
	if ( looks.length * 2 > linearSteps ) throw new Error( `hi-z: ${ looks.length } steps through the chain are not half of ${ linearSteps }.` );
	if ( empty * 2 < linearSteps ) throw new Error( 'hi-z: most steps of the linear march are not in empty space.' );
	if ( widest < 8 || skips.at( - 1 ).to - skips.at( - 1 ).from > 2 ) throw new Error( 'hi-z: the steps are not big in empty space and small at the surface.' );

	console.log( `hi-z: linear ${ linearSteps } steps, Hi-Z ${ looks.length } steps (${ skips.length } skips), hit at pixel ${ hit }.` );

	// the row, and the ray down to where it hits
	const tops = 'M ' + depth.map( ( z, i ) => `${ px( i ) } ${ py( z ).toFixed( 1 ) } H ${ px( i + 1 ) }` ).join( ' L ' );
	const end = hit + 1;

	d.add(
		depth.map( ( z, i ) => rect( px( i ), py( z ), W + 0.5, FAR - py( z ), { fill: C.edge } ) ),
		path( tops, { stroke: C.ink, sw: 5 } ),
		text( px( 0 ) + 16, FAR - 16, 'depth buffer', { size: 38, weight: 700 } ),
	);

	// the chain, a level at a time
	const roof = ( k ) => path( levels[ k ].map( ( z, i ) => `M ${ px( i * 2 ** k ) + 4 } ${ py( z ).toFixed( 1 ) } H ${ px( ( i + 1 ) * 2 ** k ) - 4 }` ).join( ' ' ), { id: `roof${ k }`, cls: 'roof', stroke: C.bounce, sw: 8 } );

	d.add( levels.slice( 1 ).map( ( _, k ) => roof( k + 1 ) ) );

	// one coarser texel keeps the nearest of its two: the pair at the edge of the box
	const PAIR = 4, pair = [ depth[ 2 * PAIR ], depth[ 2 * PAIR + 1 ] ];

	if ( Math.abs( pair[ 0 ] - pair[ 1 ] ) < 0.1 ) throw new Error( 'hi-z: the pair that is shown is not at an edge.' );

	d.add( group( 'pair', [
		rect( px( 2 * PAIR ) - 6, py( levels[ 1 ][ PAIR ] ) - 16, 2 * W + 12, FAR - py( levels[ 1 ][ PAIR ] ) + 22, { stroke: C.warn, sw: 6, rx: 6 } ),
		rect( AREA.x + 10, 800, 330, 70, { fill: C.ground, rx: 10 } ),
		text( AREA.x + 30, 850, 'nearest wins', { size: 46, weight: 700, fill: C.warn } ),
	] ) );

	// what a coarse texel says of its block
	const SAY = 3, block = 1, claim = levels[ SAY ][ block ], bx = px( block * 2 ** SAY ), bw = 2 ** SAY * W;

	d.add( group( 'claim', [
		rect( bx, NEAR, bw, py( claim ) - NEAR, { fill: C.good, 'fill-opacity': 0.3, stroke: C.good, sw: 6 } ),
		rect( bx + bw + 20, NEAR + 60, 400, 70, { fill: C.ground, rx: 10 } ),
		text( bx + bw + 40, NEAR + 110, 'nothing closer', { size: 46, weight: 700, fill: C.good } ),
	] ) );

	// the looks through the chain: a block that is skipped stays, one that stops the ray flashes
	d.add( looks.map( ( look, k ) => rect( px( look.from ) + 3, NEAR, ( look.to - look.from ) * W - 6, py( look.z ) - NEAR, look.skip ? { id: `look${ k }`, cls: 'skip', fill: C.good, 'fill-opacity': 0.25, stroke: C.good, sw: 5 } : { id: `look${ k }`, cls: 'stop', stroke: C.warn, sw: 6 } ) ) );

	d.add(
		line( px( 0 ), py( rayZ( 0 ) ), px( end ), py( rayZ( end ) ), { stroke: C.sun, sw: 7 } ),
		circle( px( end ), py( rayZ( end ) ), 16, { fill: 'none', stroke: C.sun, sw: 7 } ),

		// a step of the linear march in every pixel
		Array.from( { length: linearSteps }, ( _, i ) => circle( px( i + 0.5 ), py( rayZ( i + 0.5 ) ), 9, { fill: C.ink, cls: depth[ i ] - rayZ( i + 0.5 ) > 0.15 ? 'step far' : 'step' } ) ),

		// where the ray lands after each skip
		skips.map( ( look, k ) => circle( px( look.to ), py( rayZ( look.to ) ), 12, { id: `land${ k }`, cls: 'land', fill: C.good } ) ),
		circle( px( 0 ), py( rayZ( 0 ) ), 12, { fill: C.sun } ),

		group( 'empty', [
			rect( px( 13 ), py( 0.62 ) - 4, 330, 70, { fill: C.ground, rx: 10 } ),
			text( px( 13 ) + 20, py( 0.62 ) + 46, 'empty space', { size: 46, weight: 700, fill: C.warn } ),
		] ),
	);

	// the two counts
	const count = ( id, x, name, value, fill ) => group( id, [
		rect( x, 1100, 430, 92, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		text( x + 24, 1164, name, { size: 44, weight: 700 } ),
		text( x + 406, 1166, value, { id: id + '-n', size: 60, weight: 700, anchor: 'end', fill } ),
	] );

	d.add( count( 'linear', AREA.x, 'per pixel', linearSteps, C.warn ), count( 'hiz', AREA.x + 470, 'Hi-Z', looks.length, C.good ) );

	const most = d.cue( 'Most of those' ), build = d.cue( 'Build a mip chain' ), keeps = d.cue( 'keeps the nearest' ), now = d.cue( 'Now one coarse' ), nothing = d.cue( 'nothing in this' ), march = d.cue( 'If the ray is still' ), big = d.cue( 'Big steps' );

	tl.set( '.roof, #pair, #claim, .stop, .step, #empty', { opacity: 0 }, 0 );

	// one pixel at a time
	tl.to( '.skip, .land, #hiz', { opacity: 0, duration: 0.3 }, 0.5 );
	tl.set( '#linear-n', { textContent: 0 }, 0.8 );
	tl.to( '.step', { opacity: 1, duration: 0.1, stagger: 2.2 / linearSteps }, 0.9 );
	tl.to( '#linear-n', { textContent: linearSteps, duration: 2.2, ease: 'none', snap: { textContent: 1 } }, 0.9 );
	tl.to( '.step.far', { fill: C.warn, duration: 0.3 }, most );
	tl.to( '#empty', { opacity: 1, duration: 0.3 }, d.cue( 'empty space' ) );
	tl.to( '.step, #empty', { opacity: 0, duration: 0.3 }, d.cue( 'The hierarchical' ) );

	// the chain: a level comes as the one before it dims
	const each = ( keeps - 0.3 - build ) / TOP;

	for ( let k = 1; k <= TOP; k ++ ) {

		tl.to( `#roof${ k }`, { opacity: 1, duration: 0.25 }, build + ( k - 1 ) * each );
		if ( k > 1 ) tl.to( `#roof${ k - 1 }`, { opacity: 0, duration: 0.25 }, build + ( k - 1 ) * each );

	}

	tl.to( `#roof${ TOP }`, { opacity: 0, duration: 0.25 }, keeps - 0.2 );
	tl.to( '#roof1, #pair', { opacity: 1, duration: 0.3 }, keeps );

	// what one coarse texel says
	tl.to( '#roof1, #pair', { opacity: 0, duration: 0.3 }, now - 0.2 );
	tl.to( `#roof${ SAY }`, { opacity: 1, duration: 0.3 }, now );
	tl.to( '#claim', { opacity: 1, duration: 0.3 }, nothing );
	tl.to( `#roof${ SAY }, #claim`, { opacity: 0, duration: 0.3 }, march - 0.3 );

	// the march through the chain, a look at a time
	const beat = ( big - 0.5 - march ) / looks.length;
	let landed = 0;

	tl.set( '#hiz-n', { textContent: 0 }, march - 0.3 );
	tl.to( '#hiz', { opacity: 1, duration: 0.3 }, march - 0.2 );

	looks.forEach( ( look, k ) => {

		const at = march + 0.1 + k * beat;

		tl.to( `#look${ k }`, { opacity: 1, duration: 0.15 }, at );
		tl.set( '#hiz-n', { textContent: k + 1 }, at );

		if ( look.skip ) tl.to( `#land${ landed ++ }`, { opacity: 1, duration: 0.15 }, at + 0.15 );
		else tl.to( `#look${ k }`, { opacity: 0, duration: 0.2 }, at + Math.max( 0.25, beat * 0.8 ) );

	} );

}
