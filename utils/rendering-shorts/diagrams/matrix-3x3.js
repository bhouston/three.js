// A three by three matrix as a grid of nine cells, and beside it what it does: its columns drawn as three arrows from the
// origin, and a unit cube carried by them, in an oblique projection. The matrix is a real one at every stage (a rotation
// about the vertical, the same with its columns stretched, the same with one column tilted toward another), the numbers in
// the cells are its entries, and the kinds the narration names are checked from the columns.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const O = [ 690, 1000 ], L = 250; // the origin, and a unit in pixels
const DEPTH = [ - 0.5, 0.42 ]; // where a unit toward the viewer goes on the screen
const HOME = - 25, TURNED = 10, STEP = 5; // the turn about the vertical in degrees, and the pieces a turn is tweened in
const STRETCH = [ 1.2, 1.5, 1 ], TILT = 0.6; // how far each column is stretched, and how far y is tilted toward x
const GRID = { x: 90, y: 650, w: 120, h: 110 };

const rad = ( deg ) => deg * Math.PI / 180;
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const add = ( a, b, k = 1 ) => a.map( ( v, i ) => v + k * b[ i ] );
const screen = ( [ x, y, z ] ) => [ O[ 0 ] + L * ( x + z * DEPTH[ 0 ] ), O[ 1 ] + L * ( - y + z * DEPTH[ 1 ] ) ]; // y is up in the world
const f = ( v ) => v.toFixed( 1 );
const two = ( v ) => + v.toFixed( 2 ) + 0; // no minus zero

// The matrices, as their three columns.
const turn = ( deg ) => [[ Math.cos( rad( deg ) ), 0, - Math.sin( rad( deg ) ) ], [ 0, 1, 0 ], [ Math.sin( rad( deg ) ), 0, Math.cos( rad( deg ) ) ]];
const ROTATION = turn( HOME );
const SCALE = ROTATION.map( ( column, j ) => column.map( ( v ) => v * STRETCH[ j ] ) );
const SHEAR = [ ROTATION[ 0 ], add( ROTATION[ 1 ], ROTATION[ 0 ], TILT ), ROTATION[ 2 ] ];

const multiply = ( m, p ) => [ 0, 1, 2 ].map( ( i ) => m[ 0 ][ i ] * p[ 0 ] + m[ 1 ][ i ] * p[ 1 ] + m[ 2 ][ i ] * p[ 2 ] );
const perpendicular = ( m ) => [[ 0, 1 ], [ 0, 2 ], [ 1, 2 ]].every( ( [ a, b ] ) => Math.abs( dot( m[ a ], m[ b ] ) ) < 1e-12 );
const unit = ( m ) => m.every( ( column ) => Math.abs( dot( column, column ) - 1 ) < 1e-12 );

// Everything that moves, for one matrix.
function pose( m ) {

	const tips = m.map( screen ), corners = [];

	for ( let i = 0; i < 8; i ++ ) corners.push( screen( multiply( m, [ i & 1, i >> 1 & 1, i >> 2 ] ) ) );

	const edges = [];

	for ( let i = 0; i < 8; i ++ ) for ( const bit of [ 1, 2, 4 ] ) if ( ( i & bit ) === 0 ) edges.push( `M ${ f( corners[ i ][ 0 ] ) } ${ f( corners[ i ][ 1 ] ) } L ${ f( corners[ i | bit ][ 0 ] ) } ${ f( corners[ i | bit ][ 1 ] ) }` );

	return {
		m, tips, cube: edges.join( ' ' ),
		labels: tips.map( ( [ x, y ] ) => {

			const length = Math.hypot( x - O[ 0 ], y - O[ 1 ] ); return [ x + 44 * ( x - O[ 0 ] ) / length, y + 44 * ( y - O[ 1 ] ) / length + 16 ];

		} ),
	};

}

export default function ( d ) {

	const { tl } = d, home = pose( ROTATION ), colors = [ C.warn, C.good, C.bounce ], names = [ 'x', 'y', 'z' ], P = [ 1, 1, 1 ];

	if ( ! unit( ROTATION ) || ! perpendicular( ROTATION ) || ! unit( turn( TURNED ) ) || ! perpendicular( turn( TURNED ) ) ) throw new Error( 'matrix-3x3: the rotation does not keep the axes unit length and perpendicular.' );
	if ( ! perpendicular( SCALE ) || unit( SCALE ) ) throw new Error( 'matrix-3x3: the scale does not only stretch the axes.' );
	if ( perpendicular( SHEAR ) || Math.abs( dot( SHEAR[ 1 ], SHEAR[ 0 ] ) - TILT ) > 1e-12 ) throw new Error( 'matrix-3x3: the shear does not tilt one axis toward another.' );

	// the point, as so much of each column: the legs end where the matrix puts it
	const legs = [ O, screen( ROTATION[ 0 ] ), screen( add( ROTATION[ 0 ], ROTATION[ 1 ] ) ), screen( add( add( ROTATION[ 0 ], ROTATION[ 1 ] ), ROTATION[ 2 ] ) ) ], moved = screen( multiply( ROTATION, P ) );

	if ( Math.hypot( legs[ 3 ][ 0 ] - moved[ 0 ], legs[ 3 ][ 1 ] - moved[ 1 ] ) > 1e-9 ) throw new Error( 'matrix-3x3: the point is not rebuilt out of the columns.' );

	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 48, weight: 700, mono: true, anchor: 'middle', ...opts } );
	const marker = ( id, fill ) => `<marker id="${ id }" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ fill }" /></marker>`;

	d.add(
		`<defs>${ colors.map( ( fill, j ) => marker( 'm' + j, fill ) ).join( '' ) }</defs>`,
		path( home.cube, { id: 'cube', stroke: C.dim, sw: 5 } ),
		legs.slice( 1 ).map( ( to, j ) => line( ...legs[ j ], ...legs[ j ], { id: 'leg' + j, stroke: colors[ j ], sw: 14, cls: 'leg' } ) ),
	);

	// the columns: in the grid, and as arrows
	d.add( names.map( ( name, j ) => [
		group( 'col' + j, [
			label( GRID.x + ( j + 0.5 ) * GRID.w, GRID.y - 24, name, { fill: colors[ j ] } ),
			[ 0, 1, 2 ].map( ( i ) => rect( GRID.x + j * GRID.w + 5, GRID.y + i * GRID.h + 5, GRID.w - 10, GRID.h - 10, { fill: C.panel, stroke: C.edge, sw: 4, rx: 10 } ) ),
			rect( GRID.x + j * GRID.w + 5, GRID.y + 5, GRID.w - 10, GRID.h * 3 - 10, { stroke: colors[ j ], sw: 6, rx: 10 } ),
			[ 0, 1, 2 ].map( ( i ) => label( GRID.x + ( j + 0.5 ) * GRID.w, GRID.y + ( i + 0.5 ) * GRID.h + 13, two( ROTATION[ j ][ i ] ), { id: `c${ i }${ j }`, size: 34, fill: colors[ j ] } ) ),
		], { cls: 'col' } ),
		group( 'axis' + j, [
			`<line id="a${ j }" x1="${ O[ 0 ] }" y1="${ O[ 1 ] }" x2="${ f( home.tips[ j ][ 0 ] ) }" y2="${ f( home.tips[ j ][ 1 ] ) }" stroke="${ colors[ j ] }" stroke-width="10" stroke-linecap="round" marker-end="url(#m${ j })" />`,
			label( ...home.labels[ j ], name, { id: 'l' + j, fill: colors[ j ] } ),
		], { cls: 'axis' } ),
	] ) );

	d.add(
		circle( ...O, 12, { fill: C.ink } ),
		circle( ...moved, 16, { id: 'p', fill: C.sun, stroke: C.ground, sw: 5 } ),
		label( 800, 650, [ '(', [ P[ 0 ], colors[ 0 ] ], ', ', [ P[ 1 ], colors[ 1 ] ], ', ', [ P[ 2 ], colors[ 2 ] ], ')' ], { id: 'pt' } ),
		[ 'rotation', 'scale', 'shear' ].map( ( kind, i ) => text( GRID.x + GRID.w * 1.5, GRID.y + GRID.h * 3 + 84, kind, { id: 'kind' + i, size: 58, weight: 700, anchor: 'middle', fill: C.sun } ) ),
	);

	// From one matrix to another. The screen is linear in the entries, so one tween of each is the straight path between them.
	function morph( from, to, at, duration, ease = 'power2.inOut' ) {

		const p = pose( to ), go = { duration, ease };

		tl.to( '#cube', { attr: { d: p.cube }, ...go }, at );

		for ( let j = 0; j < 3; j ++ ) {

			tl.to( '#a' + j, { attr: { x2: p.tips[ j ][ 0 ], y2: p.tips[ j ][ 1 ] }, ...go }, at );
			tl.to( '#l' + j, { attr: { x: p.labels[ j ][ 0 ], y: p.labels[ j ][ 1 ] }, ...go }, at );

			for ( let i = 0; i < 3; i ++ ) if ( two( from[ j ][ i ] ) !== two( to[ j ][ i ] ) ) tl.count( `#c${ i }${ j }`, at, two( from[ j ][ i ] ), two( to[ j ][ i ] ), { duration, step: 0.01, ease } );

		}

	}

	// a turn is not a straight path: it goes through the rotations between
	function sweep( from, to, at, until ) {

		const pieces = Math.ceil( Math.abs( to - from ) / STEP ), duration = ( until - at ) / pieces;

		for ( let i = 0; i < pieces; i ++ ) morph( turn( from + ( to - from ) * i / pieces ), turn( from + ( to - from ) * ( i + 1 ) / pieces ), at + i * duration, duration, 'none' );

	}

	const columns = [ d.cue( 'the first column' ), d.cue( 'the second' ), d.cue( 'the third' ) ], point = d.cue( 'Multiplying a point' ), keep = d.cue( 'Keep the axes' );
	const stretch = d.cue( 'Stretch them' ), tilt = d.cue( 'Tilt one' ), nine = d.cue( 'Nine numbers' ), where = d.cue( 'where do the axes' );

	tl.set( '#p, #pt, #kind0, #kind1, #kind2, .leg', { opacity: 0 }, 0 );

	tl.pulse( '#l0, #l1, #l2', d.cue( 'Three arrows' ), { amount: 1.5 } );

	// a column at a time
	columns.forEach( ( at, j ) => {

		tl.to( '.col, .axis', { opacity: 0.2, duration: 0.25 }, at - 0.05 );
		tl.to( `#col${ j }, #axis${ j }`, { opacity: 1, duration: 0.25 }, at );

	} );

	tl.to( '.col, .axis', { opacity: 1, duration: 0.3 }, point - 0.2 );

	// a point, out of the columns
	tl.to( '#pt', { opacity: 1, duration: 0.3 }, d.cue( 'a point by' ) );
	legs.slice( 1 ).forEach( ( to, j ) => {

		tl.set( '#leg' + j, { opacity: 1 }, d.cue( 'rebuilds' ) + j * 0.4 );
		tl.to( '#leg' + j, { attr: { d: `M ${ f( legs[ j ][ 0 ] ) } ${ f( legs[ j ][ 1 ] ) } L ${ f( to[ 0 ] ) } ${ f( to[ 1 ] ) }` }, duration: 0.4, ease: 'power1.inOut' }, d.cue( 'rebuilds' ) + j * 0.4 );

	} );
	tl.to( '#p', { opacity: 1, duration: 0.3 }, d.cue( 'out of the new' ) );
	tl.to( '#p, #pt, .leg', { opacity: 0, duration: 0.3 }, keep - 0.3 );

	// the three kinds
	sweep( HOME, TURNED, keep + 0.2, keep + 1.5 );
	sweep( TURNED, HOME, keep + 1.6, stretch - 0.2 );
	tl.to( '#kind0', { opacity: 1, duration: 0.3 }, d.cue( 'rotation.' ) - 0.3 );
	tl.to( '#kind0', { opacity: 0, duration: 0.2 }, stretch );
	morph( ROTATION, SCALE, stretch, 0.7 );
	tl.to( '#kind1', { opacity: 1, duration: 0.3 }, d.cue( 'scale.' ) - 0.3 );
	tl.to( '#kind1', { opacity: 0, duration: 0.2 }, tilt );
	morph( SCALE, SHEAR, tilt, 0.9 );
	tl.to( '#kind2', { opacity: 1, duration: 0.3 }, d.cue( 'shear.' ) - 0.3 );

	// back to the first picture
	tl.pulse( '.col', nine, { amount: 1.06 } );
	tl.to( '#kind2', { opacity: 0, duration: 0.3 }, where - 0.2 );
	morph( SHEAR, ROTATION, where, 0.8 );

}
