// The edge shared by two triangles, over a grid of large pixels. With one sample at the centre of each pixel the edge
// is a staircase. With four sample points per pixel (the rotated grid pattern), coverage is tested at each sample, each
// triangle is shaded once per pixel and its colour is written to the samples it covers, and the samples are averaged
// (in linear light): a pixel on the edge is a blend in quarters. Coverage and the blends are computed.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const COLS = 6, ROWS = 5, CELL = 138, LEFT = 126, TOP = 500, W = COLS * CELL, H = ROWS * CELL;
const EDGE = [[ 0, 4.3 ], [ 6, 0.9 ]]; // in pixels of the grid: the first triangle is below it, the second above
const SAMPLES = [[ 0.375, 0.125 ], [ 0.875, 0.375 ], [ 0.125, 0.625 ], [ 0.625, 0.875 ]];

const below = ( [ x, y ] ) => ( EDGE[ 1 ][ 0 ] - EDGE[ 0 ][ 0 ] ) * ( y - EDGE[ 0 ][ 1 ] ) - ( EDGE[ 1 ][ 1 ] - EDGE[ 0 ][ 1 ] ) * ( x - EDGE[ 0 ][ 0 ] ) > 0;
const px = ( [ x, y ] ) => [ LEFT + x * CELL, TOP + y * CELL ];

// colours are averaged in linear light
const decode = ( hex ) => [ 1, 3, 5 ].map( ( k ) => ( parseInt( hex.slice( k, k + 2 ), 16 ) / 255 ) ** 2.2 );
const mix = ( a, b, t ) => `rgb(${ decode( a ).map( ( v, k ) => Math.round( ( v * t + decode( b )[ k ] * ( 1 - t ) ) ** ( 1 / 2.2 ) * 255 ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d, ONE = C.sun, TWO = C.bounce;
	const single = [], resolved = [], centres = [], rings = [], first = [], second = [], shadeOne = [], shadeTwo = [], levels = new Set();
	let onEdge = null, within = null;

	const diamond = ( [ x, y ], fill, cls ) => polygon( [[ x, y - 26 ], [ x + 26, y ], [ x, y + 26 ], [ x - 26, y ]], { fill, stroke: C.ground, sw: 5, cls } );

	for ( let j = 0; j < ROWS; j ++ ) for ( let i = 0; i < COLS; i ++ ) {

		const covered = SAMPLES.map( ( [ sx, sy ] ) => below( [ i + sx, j + sy ] ) ), count = covered.filter( Boolean ).length, centre = px( [ i + 0.5, j + 0.5 ] );
		const cell = ( fill, cls ) => rect( LEFT + i * CELL + 3, TOP + j * CELL + 3, CELL - 6, CELL - 6, { fill, cls, rx: 8 } );

		levels.add( count );
		single.push( cell( below( [ i + 0.5, j + 0.5 ] ) ? ONE : TWO, 'c1' ) );
		resolved.push( cell( mix( ONE, TWO, count / SAMPLES.length ), 'cr' ) );
		centres.push( circle( ...centre, 13, { fill: C.ink, stroke: C.ground, sw: 5, cls: 'ctr' } ) );

		SAMPLES.forEach( ( [ sx, sy ], k ) => {

			const at = px( [ i + sx, j + sy ] );
			rings.push( circle( ...at, 14, { fill: C.ground, stroke: C.ink, sw: 4, cls: 'sr' } ) );
			( covered[ k ] ? first : second ).push( circle( ...at, 14, { fill: covered[ k ] ? ONE : TWO, stroke: C.ground, sw: 4, cls: covered[ k ] ? 's1' : 's2' } ) );

		} );

		// a triangle is shaded once in every pixel where it covers a sample
		if ( count > 0 ) shadeOne.push( diamond( centre, ONE, 'sh1' ) );
		if ( count < SAMPLES.length ) shadeTwo.push( diamond( centre, TWO, 'sh2' ) );

		if ( count === 3 && onEdge === null ) onEdge = { i, j, count };
		if ( count === SAMPLES.length && i === 4 && j === 3 ) within = { i, j };

	}

	if ( ! [ 0, 1, 2, 3, 4 ].every( ( k ) => levels.has( k ) ) ) throw new Error( 'msaa: the edge should give every share of coverage.' );
	if ( onEdge === null || within === null ) throw new Error( 'msaa: the two example pixels are not where the edge is.' );

	const corners = [[ 0, 0 ], [ COLS, 0 ], [ COLS, ROWS ], [ 0, ROWS ]], side = ( inside ) => [ ...EDGE, ...corners.filter( ( p ) => below( p ) === inside ) ];
	const region = ( id, inside, fill ) => polygon( ( inside ? [ EDGE[ 0 ], EDGE[ 1 ], [ COLS, ROWS ], [ 0, ROWS ]] : [ EDGE[ 0 ], EDGE[ 1 ], [ COLS, 0 ], [ 0, 0 ]] ).map( px ), { id, fill, 'fill-opacity': 0.25, stroke: fill, sw: 6, 'clip-path': 'url(#pixels)' } );

	if ( side( true ).length !== 4 || side( false ).length !== 4 ) throw new Error( 'msaa: the edge should cross the grid from left to right.' );

	const label = ( id, words, fill = C.ink ) => text( 540, 474, words, { id, size: 44, weight: 700, anchor: 'middle', fill } );
	const pick = ( id, { i, j }, words ) => {

		const [ x, y ] = px( [ i + 0.5, j + 0.5 ] ), w = words.length * 26.4 + 40, left = Math.min( LEFT + W - w - 8, Math.max( LEFT + 8, x - w / 2 ) ); return group( id, [ rect( x - CELL / 2, y - CELL / 2, CELL, CELL, { stroke: C.ink, sw: 9, rx: 8 } ), rect( left, y - CELL / 2 - 82, w, 68, { fill: C.ground, stroke: C.ink, sw: 4, rx: 10 } ), text( left + w / 2, y - CELL / 2 - 33, words, { size: 44, weight: 700, anchor: 'middle' } ) ] );

	};

	d.add(
		`<defs><clipPath id="pixels"><rect x="${ LEFT }" y="${ TOP }" width="${ W }" height="${ H }" /></clipPath></defs>`,
		rect( LEFT - 6, TOP - 6, W + 12, H + 12, { fill: C.panel, stroke: C.edge, sw: 4, rx: 10 } ),
		single, resolved,
		region( 'one', true, ONE ), region( 'two', false, TWO ),
		line( ...px( EDGE[ 0 ] ), ...px( EDGE[ 1 ] ), { stroke: C.ink, sw: 7 } ),
		centres, rings, first, second, shadeOne, shadeTwo,
		label( 'l0', 'ONE SAMPLE: IN OR OUT' ), label( 'l1', 'SHADE EVERY SAMPLE', C.warn ), label( 'l2', 'COVERAGE + DEPTH SAMPLES' ), label( 'l3', 'ONE SHADE PER TRIANGLE' ), label( 'l4', 'AVERAGE THE SAMPLES' ),
		pick( 'edge', onEdge, `${ onEdge.count }/4 + ${ SAMPLES.length - onEdge.count }/4` ), pick( 'inside', within, 'ONE SHADE' ),
	);

	const start = 1.9, several = d.cue( 'Shading several' ), middle = d.cue( 'Multisample' ), each = d.cue( 'Each pixel gets' ), once = d.cue( 'but the colour' ), written = d.cue( 'That colour is written' ), covers = d.cue( 'the triangle covers' ), end = d.cue( 'At the end' ), along = d.cue( 'Along an edge' ), inside = d.cue( 'Inside a triangle' );
	const on = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 1, duration: 0.3, ...vars }, at ), off = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 0, duration: 0.3, ...vars }, at );

	tl.set( '.ctr, .sr, .s1, .s2, .sh1, .sh2, #one, #two, #l0, #l1, #l2, #l3, #l4, #edge, #inside', { opacity: 0 }, 0 );

	// one sample: a staircase
	off( '.cr', start );
	on( '.ctr, #l0', start + 0.2 );

	// every sample shaded
	off( '.ctr, #l0', several );
	on( '.sr', several );
	on( '.s1, .s2, #l1', several + 0.3, { stagger: 0.004 } );
	on( '.cr', d.cue( 'would fix it' ) );

	// multisampling: samples of coverage, one shade
	off( '.s1, .s2, #l1, .cr, .c1', middle );
	on( '#l2', each );
	tl.pulse( '.sr', d.cue( 'several sample points' ), { amount: 1.3 } );
	off( '#l2', once );
	on( '#l3, #one, .sh1', once + 0.2 );
	on( '.s1', written + 0.4, { duration: 0.15, stagger: 0.01 } );
	off( '#one, .sh1', covers );
	on( '#two, .sh2', covers + 0.2 );
	on( '.s2', covers + 0.5, { duration: 0.15, stagger: 0.006 } );

	// resolved
	off( '#two, .sh2, #l3', end );
	on( '#l4', end + 0.2 );
	on( '.cr', d.cue( 'averaged' ) - 0.2, { duration: 0.5 } );
	off( '#l4', along );
	on( '#edge', along + 0.2 );
	off( '.sr, .s1, .s2', d.cue( 'a smooth blend' ) );
	off( '#edge', inside );
	on( '#inside', inside + 0.2 );
	off( '#inside', d.end - 0.2 );
	tl.set( '.c1', { opacity: 1 }, d.end );

}
