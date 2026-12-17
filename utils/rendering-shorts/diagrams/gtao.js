// Ground truth ambient occlusion in one slice: the depth buffer as a row of columns seen from the side, and a pixel in
// a valley. Marching outward over the columns on each side finds the steepest thing in view, the horizon of that side.
// The arc between the two horizons is open, and the slice integral of GTAO (cosine-weighted, in closed form) gives its
// share of the light. The same integral for every column shades the strip below. The tops of the columns face the
// camera, so the normal is the view direction. The horizons, the integral and the strip are computed.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const LEFT = 90, BASE = 1040, CELL = 30, REACH = 11; // columns marched each way
const HEIGHTS = [ 150, 150, 150, 260, 260, 260, 330, 330, 330, 330, 120, 120, 120, 120, 120, 120, 120, 120, 120, 190, 190, 190, 190, 260, 260, 260, 160, 160, 160, 160 ];
const PIXEL = 13, RADIUS = REACH * CELL;
const STRIP = { y: 1064, h: 60 };
const SCREEN = { x: 810, y: 440, size: 170 };

const top = ( i ) => [ LEFT + ( i + 0.5 ) * CELL, BASE - HEIGHTS[ i ] ];

// The horizon of column i on one side: the smallest angle from the view direction (straight up) to the near top
// corner of a column within reach, and that column. A side with nothing above the pixel is open down to 90 degrees.
function horizon( i, side ) {

	let angle = Math.PI / 2, column = null;

	for ( let k = 1; k <= REACH; k ++ ) {

		const j = i + side * k;
		if ( j < 0 || j >= HEIGHTS.length ) break;

		const a = Math.atan2( ( k - 0.5 ) * CELL, HEIGHTS[ j ] - HEIGHTS[ i ] );
		if ( a < angle ) [ angle, column ] = [ a, j ];

	}

	return { angle, column };

}

// The slice integral of GTAO: the cosine-weighted share of the arc from h1 (negative, left) to h2, for a normal at angle n.
const arc = ( h, n ) => 0.25 * ( - Math.cos( 2 * h - n ) + Math.cos( n ) + 2 * h * Math.sin( n ) );
const visibility = ( h1, h2, n = 0 ) => arc( h1, n ) + arc( h2, n );

function occlusion( i ) {

	const left = horizon( i, - 1 ), right = horizon( i, 1 );
	return { left, right, open: visibility( - left.angle, right.angle ) };

}

const grey = ( open ) => `rgb(${ Array( 3 ).fill( Math.round( 30 + 225 * open ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d;

	const P = top( PIXEL ), { left, right, open } = occlusion( PIXEL ), all = HEIGHTS.map( ( _, i ) => occlusion( i ).open );

	// the closed form is the integral of cos( a ) | sin( a ) | over the open arc
	let sum = 0;
	const STEPS = 20000;

	for ( let s = 0; s < STEPS; s ++ ) {

		const a = - left.angle + ( s + 0.5 ) / STEPS * ( left.angle + right.angle );
		sum += Math.cos( a ) * Math.abs( Math.sin( a ) ) * ( left.angle + right.angle ) / STEPS;

	}

	if ( Math.abs( sum - open ) > 1e-6 ) throw new Error( 'gtao: the closed form is not the integral over the open arc.' );
	if ( left.column === null || right.column === null || open < 0.3 || open > 0.7 ) throw new Error( 'gtao: the pixel should have a horizon on each side.' );
	if ( HEIGHTS[ all.indexOf( Math.min( ...all ) ) ] !== HEIGHTS[ PIXEL ] || Math.max( ...all ) !== 1 ) throw new Error( 'gtao: the valley should be the darkest of the strip, and a plateau fully open.' );

	const dir = ( a, r = RADIUS ) => [ P[ 0 ] + Math.sin( a ) * r, P[ 1 ] - Math.cos( a ) * r ];
	const sector = ( a0, a1 ) => [ P, ...Array.from( { length: 25 }, ( _, s ) => dir( a0 + ( a1 - a0 ) * s / 24 ) ) ];
	const corner = ( { column }, side ) => [ LEFT + ( column + ( side < 0 ? 1 : 0 ) ) * CELL, BASE - HEIGHTS[ column ] ];

	// the depth buffer
	const outline = HEIGHTS.map( ( h, i ) => `${ i === 0 ? 'M' : 'L' } ${ LEFT + i * CELL } ${ BASE - h } H ${ LEFT + ( i + 1 ) * CELL }` ).join( ' ' );

	d.add(
		HEIGHTS.map( ( h, i ) => rect( LEFT + i * CELL, BASE - h, CELL + 0.5, h, { fill: C.faint } ) ),
		path( outline, { stroke: C.ink, sw: 5 } ),
		all.map( ( v, i ) => rect( LEFT + i * CELL, STRIP.y, CELL + 0.5, STRIP.h, { fill: grey( v ), cls: 'cell' } ) ),
		rect( LEFT + PIXEL * CELL, STRIP.y, CELL, STRIP.h, { id: 'mine', stroke: C.sun, sw: 6 } ),
	);

	// the columns that are marched, outward
	const marched = ( side ) => Array.from( { length: REACH }, ( _, k ) => {

		const [ x, y ] = top( PIXEL + side * ( k + 1 ) );
		return line( x - CELL / 2 + 3, y, x + CELL / 2 - 3, y, { stroke: C.bounce, sw: 12, cls: side < 0 ? 'marchL' : 'marchR' } );

	} );

	const ends = [ dir( - left.angle ), dir( right.angle ) ], near = dir( ( Math.PI / 2 + right.angle ) / 2, RADIUS * 0.72 );

	d.add(
		marched( - 1 ), marched( 1 ),
		path( `M ${ P[ 0 ] - RADIUS } ${ P[ 1 ] } A ${ RADIUS } ${ RADIUS } 0 0 1 ${ P[ 0 ] + RADIUS } ${ P[ 1 ] }`, { id: 'reach', stroke: C.dim, sw: 4, dash: '6 14' } ),
		group( 'blocked', [
			polygon( sector( - Math.PI / 2, - left.angle ), { fill: C.warn, 'fill-opacity': 0.4 } ), polygon( sector( right.angle, Math.PI / 2 ), { fill: C.warn, 'fill-opacity': 0.4 } ),
			rect( near[ 0 ] - 88, near[ 1 ] - 30, 176, 58, { fill: C.ground, 'fill-opacity': 0.85, rx: 10 } ),
			text( near[ 0 ], near[ 1 ] + 12, 'blocked', { size: 38, weight: 700, anchor: 'middle', fill: C.warn } ),
		] ),
		polygon( sector( - left.angle, right.angle ), { id: 'open', fill: C.sun, 'fill-opacity': 0.55 } ),
		group( 'horizons', [
			line( ...P, ...ends[ 0 ], { stroke: C.bounce, sw: 7 } ), line( ...P, ...ends[ 1 ], { stroke: C.bounce, sw: 7 } ),
			circle( ...corner( left, - 1 ), 13, { fill: C.bounce, stroke: C.ground, sw: 4 } ), circle( ...corner( right, 1 ), 13, { fill: C.bounce, stroke: C.ground, sw: 4 } ),
			text( ends[ 0 ][ 0 ] - 14, ends[ 0 ][ 1 ] - 22, 'horizon', { size: 38, weight: 700, anchor: 'middle', fill: C.bounce } ),
			text( ends[ 1 ][ 0 ] + 16, ends[ 1 ][ 1 ] - 16, 'horizon', { size: 38, weight: 700, fill: C.bounce } ),
		] ),
		circle( ...P, 16, { id: 'pixel', fill: C.ink, stroke: C.ground, sw: 5 } ),
		text( LEFT, 520, [[ Math.round( open * 100 ) + '%', C.sun ], ' open' ], { id: 'readout', size: 72, weight: 900 } ),
	);

	// the screen from the front: the slices through the pixel
	const middle = [ SCREEN.x + SCREEN.size / 2, SCREEN.y + SCREEN.size / 2 ];
	const slice = ( degrees, opts ) => line( middle[ 0 ] - Math.cos( degrees * Math.PI / 180 ) * 70, middle[ 1 ] + Math.sin( degrees * Math.PI / 180 ) * 70, middle[ 0 ] + Math.cos( degrees * Math.PI / 180 ) * 70, middle[ 1 ] - Math.sin( degrees * Math.PI / 180 ) * 70, opts );

	d.add( group( 'screen', [
		rect( SCREEN.x, SCREEN.y, SCREEN.size, SCREEN.size, { fill: C.panel, stroke: C.edge, sw: 4, rx: 12 } ),
		[ 45, 90, 135 ].map( ( degrees ) => slice( degrees, { stroke: C.dim, sw: 6, cls: 'other' } ) ),
		slice( 0, { stroke: C.sun, sw: 8 } ),
		circle( ...middle, 11, { fill: C.ink } ),
		text( middle[ 0 ], SCREEN.y + SCREEN.size + 42, 'screen', { size: 36, anchor: 'middle', fill: C.dim } ),
	] ) );

	const take = Math.max( 2.2, d.cue( 'Take a pixel' ) ), march = d.cue( 'March outward' ), find = d.cue( 'find the highest' ), between = d.cue( 'Everything between' );
	const on = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 1, duration: 0.3, ...vars }, at );

	tl.set( '.marchL, .marchR', { opacity: 0 }, 0 );

	// the pixel and its slice
	tl.to( '#blocked, #open, #horizons, #readout, #screen, #reach, #mine, .cell, .other', { opacity: 0, duration: 0.3 }, take - 0.3 );
	tl.pulse( '#pixel', take, { amount: 1.5 } );
	on( '#screen', d.cue( 'cut a slice' ) );

	// the march and the horizons
	on( '#reach', march );
	on( '.marchL', march + 0.2, { duration: 0.2, stagger: ( find - march ) / REACH } );
	on( '.marchR', march + 0.2, { duration: 0.2, stagger: ( find - march ) / REACH } );
	on( '#horizons', find + 0.5 );
	tl.to( '.marchL, .marchR', { opacity: 0, duration: 0.3 }, between - 0.3 );
	on( '#open', between );
	on( '#blocked', d.cue( 'Everything below' ) );

	// the arc, the other slices and the strip
	on( '#readout', d.cue( 'The open arc' ) );
	tl.pulse( '#readout', d.cue( 'worked out exactly' ), { amount: 1.1 } );
	on( '.other', d.cue( 'Do a few slices' ), { stagger: 0.25 } );
	on( '.cell', d.cue( 'you have the occlusion' ), { duration: 0.2, stagger: 0.03 } );
	on( '#mine', d.cue( 'That is ground truth' ) );

}
