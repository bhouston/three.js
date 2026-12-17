// An octahedron in an orthographic view that is computed, pulled apart into its eight triangles, and the STL file
// that holds it: a cell for each triangle, of a normal and three corner positions. The corners are coloured by which
// of the six points of the solid they are, so the copies of one point can be counted. Then what the format leaves out,
// a millimetre beside an inch to scale, and the test of a watertight surface: every edge joins two triangles, and
// taking one triangle away leaves three edges open.

import { C, arrow, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const PALETTE = [ '#ff5d5d', '#ffa53e', '#ffe14a', '#6dff7a', '#4fd8ff', '#b98cff' ], DARK = '#08060f';
const sub = ( a, b ) => a.map( ( v, k ) => v - b[ k ] ), dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const unit = ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) );

// the view: the solid turned about y and then about x, seen along z (a larger z is farther away)
const YAW = 16 * Math.PI / 180, PITCH = 16 * Math.PI / 180;
const turn = ( [ x, y, z ] ) => {

	const x1 = x * Math.cos( YAW ) + z * Math.sin( YAW ), z1 = - x * Math.sin( YAW ) + z * Math.cos( YAW );
	return [ x1, y * Math.cos( PITCH ) - z1 * Math.sin( PITCH ), y * Math.sin( PITCH ) + z1 * Math.cos( PITCH ) ];

};

const POINTS = [[ 1, 0, 0 ], [ - 1, 0, 0 ], [ 0, 1, 0 ], [ 0, - 1, 0 ], [ 0, 0, 1 ], [ 0, 0, - 1 ]].map( turn );
const LIGHT = unit( [ - 0.4, 0.6, - 0.7 ] );

// the eight triangles, each three of the six points, wound counter-clockwise seen from outside
const TRIANGLES = [ 0, 1 ].flatMap( ( x ) => [ 2, 3 ].flatMap( ( y ) => [ 4, 5 ].map( ( z ) => {

	const corners = [ x, y, z ], n = cross( sub( POINTS[ y ], POINTS[ x ] ), sub( POINTS[ z ], POINTS[ x ] ) );
	if ( dot( n, POINTS[ x ] ) < 0 ) corners.reverse();
	const normal = unit( cross( sub( POINTS[ corners[ 1 ] ], POINTS[ corners[ 0 ] ] ), sub( POINTS[ corners[ 2 ] ], POINTS[ corners[ 0 ] ] ) ) );
	return { corners, normal, front: normal[ 2 ] < 0, depth: corners.reduce( ( sum, i ) => sum + POINTS[ i ][ 2 ] / 3, 0 ) };

} ) ) );

const STORED = TRIANGLES.length * 3, USES = POINTS.map( ( _, i ) => TRIANGLES.filter( ( t ) => t.corners.includes( i ) ).length );

// the edges, and how many triangles each joins
const edgesOf = ( triangles ) => {

	const edges = new Map();
	for ( const { corners } of triangles ) corners.forEach( ( a, k ) => {

		const b = corners[ ( k + 1 ) % 3 ], name = Math.min( a, b ) + ' ' + Math.max( a, b );
		edges.set( name, { a, b, count: ( edges.get( name )?.count ?? 0 ) + 1 } );

	} );
	return [ ...edges.values() ];

};

const EDGES = edgesOf( TRIANGLES );
const K = POINTS.reduce( ( best, p, i ) => p[ 2 ] < POINTS[ best ][ 2 ] ? i : best, 0 ); // the point toward the viewer
const fronts = TRIANGLES.map( ( t, k ) => k ).filter( ( k ) => TRIANGLES[ k ].front );
const clear = ( k ) => - TRIANGLES[ k ].normal[ 2 ] * Math.hypot( TRIANGLES[ k ].normal[ 0 ], TRIANGLES[ k ].normal[ 1 ] ); // large when both the triangle and its normal are well seen
const WHOLE = fronts.reduce( ( best, k ) => clear( k ) > clear( best ) ? k : best );
const HOLE = fronts.reduce( ( best, k ) => TRIANGLES[ k ].normal[ 2 ] < TRIANGLES[ best ].normal[ 2 ] ? k : best ); // the one that faces the viewer most
const OPEN = edgesOf( TRIANGLES.filter( ( _, k ) => k !== HOLE ) ).filter( ( edge ) => edge.count === 1 );

if ( TRIANGLES.length !== 8 || STORED !== 24 || USES.some( ( uses ) => uses !== 4 ) ) throw new Error( 'stl: the octahedron is not eight triangles with every point in four of them.' );
if ( EDGES.length !== 12 || EDGES.some( ( edge ) => edge.count !== 2 ) ) throw new Error( 'stl: the octahedron is not watertight.' );
if ( OPEN.length !== 3 ) throw new Error( 'stl: a missing triangle does not leave three open edges.' );
if ( fronts.length !== 4 || fronts.some( ( k ) => ! TRIANGLES[ k ].corners.includes( K ) ) ) throw new Error( 'stl: the four near triangles do not meet at the near point.' );

const INCH = 25.4; // millimetres

export default function ( d ) {

	const { tl } = d, CX = 300, CY = 790, R = 175, E = 45, screen = ( [ x, y ] ) => [ CX + R * x, CY - R * y ], at = POINTS.map( screen );
	const offset = ( { normal } ) => [ E * normal[ 0 ], - E * normal[ 1 ] ], order = TRIANGLES.map( ( t, k ) => k ).sort( ( a, b ) => TRIANGLES[ b ].depth - TRIANGLES[ a ].depth );

	// printed layers: level lines across the outline of the solid
	const slices = Array.from( { length: 7 }, ( _, i ) => {

		const y = CY - R * 0.82 + i * R * 1.64 / 6, xs = EDGES.flatMap( ( { a, b } ) => ( at[ a ][ 1 ] - y ) * ( at[ b ][ 1 ] - y ) <= 0 && at[ a ][ 1 ] !== at[ b ][ 1 ] ? [ at[ a ][ 0 ] + ( at[ b ][ 0 ] - at[ a ][ 0 ] ) * ( y - at[ a ][ 1 ] ) / ( at[ b ][ 1 ] - at[ a ][ 1 ] ) ] : [] );
		return line( Math.min( ...xs ), y, Math.max( ...xs ), y, { stroke: C.good, sw: 5 } );

	} );

	// the triangles, the far ones first; a near one has a dot at each corner, in the colour of the point it is
	d.add( order.map( ( k ) => {

		const t = TRIANGLES[ k ], points = t.corners.map( ( i ) => at[ i ] ), centre = [ 0, 1 ].map( ( c ) => ( points[ 0 ][ c ] + points[ 1 ][ c ] + points[ 2 ][ c ] ) / 3 );
		return group( 't' + k, [
			t.front ? '' : polygon( points, { fill: 'none', stroke: C.faint, sw: 4, dash: '10 10', 'stroke-linejoin': 'round', cls: 'ghost' } ),
			group( null, [
				polygon( points, { fill: C.ground, stroke: C.ink, sw: 5, 'stroke-linejoin': 'round' } ),
				polygon( points, { fill: C.sun, 'fill-opacity': 0.2 + 0.65 * Math.max( 0, dot( t.normal, LIGHT ) ), stroke: C.ink, sw: 5, 'stroke-linejoin': 'round' } ),
			], { cls: t.front ? 'near' : 'far' } ),
			t.front ? t.corners.map( ( i, c ) => circle( points[ c ][ 0 ] + ( centre[ 0 ] - points[ c ][ 0 ] ) * 0.24, points[ c ][ 1 ] + ( centre[ 1 ] - points[ c ][ 1 ] ) * 0.24, 13, { fill: PALETTE[ i ], stroke: DARK, sw: 4, cls: `dot p${ i } d${ k }` } ) ) : '',
		], { cls: 'tri' } );

	} ) );

	const whole = TRIANGLES[ WHOLE ], from = [ 0, 1 ].map( ( c ) => whole.corners.reduce( ( sum, i ) => sum + at[ i ][ c ] / 3, 0 ) + offset( whole )[ c ] );
	const plate = ( id, x, y, label, fill ) => group( id, [ rect( x - 80, y - 44, 160, 60, { fill: C.ground, stroke: fill, sw: 4, rx: 10 } ), text( x, y, label, { size: 40, weight: 700, anchor: 'middle', fill } ) ] );

	d.add(
		group( 'slices', slices ),
		group( 'normal', arrow( ...from, from[ 0 ] + 120 * whole.normal[ 0 ], from[ 1 ] - 120 * whole.normal[ 1 ], { stroke: C.bounce, sw: 8, head: 26 } ) ),
		polygon( TRIANGLES[ HOLE ].corners.map( ( i ) => at[ i ] ), { id: 'hole', fill: 'none', stroke: C.warn, sw: 9, 'stroke-linejoin': 'round' } ),
		plate( 'solid', CX - 20, CY + 70, 'solid', C.ink ), plate( 'air', 470, 950, 'air', C.dim ),
	);

	// the file: a cell for each triangle
	const LX = ( k ) => 96 + ( k % 4 ) * 222, LY = ( k ) => 1000 + Math.floor( k / 4 ) * 104;
	const letter = ( x, y, label ) => text( x, y + 13, label, { size: 36, weight: 700, mono: true, anchor: 'middle', fill: DARK } );

	d.add( TRIANGLES.map( ( t, k ) => group( 'cell' + k, [
		rect( LX( k ), LY( k ), 204, 92, { fill: C.panel, stroke: C.edge, sw: 4, rx: 10 } ),
		group( null, [ rect( LX( k ) + 8, LY( k ) + 8, 44, 76, { fill: C.bounce, rx: 6 } ), letter( LX( k ) + 30, LY( k ) + 46, 'n' ) ], { cls: 'nc' } ),
		t.corners.map( ( i, c ) => rect( LX( k ) + 56 + c * 48, LY( k ) + 8, 44, 76, { fill: PALETTE[ i ], rx: 6, cls: 'cc p' + i } ) ),
	], { cls: 'cell' } ) ) );

	// what is read out beside the solid
	const X = 560, say = ( id, y, content, opts = {} ) => text( X, y, content, { id, size: 52, weight: 700, ...opts } ), BAR = 400;

	d.add(
		say( 'r0', 690, `${ TRIANGLES.length } triangles` ), say( 'r1', 770, `${ STORED } corners`, { fill: C.sun } ), say( 'r2', 850, `one point, ${ USES[ K ] } copies`, { size: 40, fill: C.warn } ),
		[ 'colour', 'UVs', 'material' ].map( ( name, k ) => group( 'no' + k, [
			rect( X, 620 + k * 104, 420, 84, { fill: C.panel, stroke: C.edge, sw: 4, rx: 12 } ),
			text( X + 210, 678 + k * 104, name, { size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
			line( X + 40, 662 + k * 104, X + 380, 662 + k * 104, { id: 'x' + k, stroke: C.warn, sw: 9 } ),
		] ) ),
		group( 'units', [
			say( null, 680, '1 = ?', { size: 76 } ),
			rect( X, 720, BAR / INCH, 56, { fill: C.bounce, rx: 3 } ), text( X + 40, 764, 'mm', { size: 44, weight: 700, fill: C.bounce } ),
			rect( X, 810, BAR, 56, { fill: C.sun, rx: 6 } ), say( null, 920, 'inch', { size: 44, fill: C.sun } ),
		] ),
		say( 'w0', 690, `${ EDGES.length } edges`, { fill: C.good } ), say( 'w1', 770, '2 triangles each', { fill: C.good, size: 46 } ), say( 'w2', 860, `${ OPEN.length } open edges`, { fill: C.warn } ),
	);

	const on = ( selector, at, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const apart = ( at, duration = 0.7 ) => TRIANGLES.forEach( ( t, k ) => tl.to( '#t' + k, { x: offset( t )[ 0 ], y: offset( t )[ 1 ], duration, ease: 'power2.inOut' }, at ) );
	const together = ( at ) => tl.to( '.tri', { x: 0, y: 0, duration: 0.6, ease: 'power2.inOut' }, at );
	const printing = d.cue( 'and the language' ), list = d.cue( 'It is a list' ), each = d.cue( 'Each triangle' ), shared = d.cue( 'There are no shared' ), repeated = d.cue( 'so every corner' );
	const colour = d.cue( 'There is no colour' ), units = d.cue( 'and not even units' ), printer = d.cue( 'A printer only' ), tight = d.cue( 'so the surface' ), holes = d.cue( 'no holes' );
	const others = `:not(.p${ K })`;

	TRIANGLES.forEach( ( t, k ) => tl.set( '#t' + k, { x: offset( t )[ 0 ], y: offset( t )[ 1 ] }, 0 ) );
	tl.set( '.far, #slices, #normal, #hole, #solid, #air, #r2, #no0, #no1, #no2, #units, #w0, #w1, #w2', { opacity: 0 }, 0 );

	// one solid, printed in layers
	together( 0.5 );
	off( '.cell, #r0, #r1, .dot', 0.5 );
	on( '#slices', printing );

	// a list of triangles
	off( '#slices', list - 0.3 );
	apart( list - 0.1 );
	on( '.dot', list + 0.3 );
	tl.to( '.cell', { opacity: 1, duration: 0.2, stagger: 0.08 }, list + 0.3 );
	on( '#r0', list + 0.3 );

	// one of them: a normal and three corners
	on( `.cell:not(#cell${ WHOLE }), .tri:not(#t${ WHOLE })`, each, 0.25 );
	on( '#normal', d.cue( 'a normal' ) );
	tl.pulse( `#cell${ WHOLE } .nc`, d.cue( 'a normal' ), { amount: 1.25 } );
	tl.pulse( `#cell${ WHOLE } .cc, .d${ WHOLE }`, d.cue( 'then three corner' ) + 0.2, { amount: 1.25 } );

	// no shared vertices: a point is stored once for each triangle at it
	off( '#normal', shared - 0.3 );
	on( '.cell, .tri', shared - 0.3 );
	on( '#r1', shared );
	on( '.cc' + others + ', .nc, .dot' + others, repeated, 0.2 );
	on( '#r2', repeated + 0.4 );
	tl.pulse( '.dot.p' + K, repeated + 0.6, { amount: 1.5 } );

	// nothing else, and no units
	off( '#r0, #r1, #r2', colour - 0.3 );
	on( '.cc, .nc, .dot', colour - 0.3 );
	[ 'There is no colour', 'no texture', 'no material' ].forEach( ( phrase, k ) => {

		tl.set( '#x' + k, { opacity: 0 }, colour - 0.2 );
		on( '#no' + k, d.cue( phrase ) - 0.1 );
		on( '#x' + k, d.cue( phrase ) + 0.3 );

	} );
	off( '#no0, #no1, #no2', units - 0.3 );
	on( '#units', units );

	// a closed surface between solid and air, and a hole in it
	off( '#units, .dot', printer - 0.3 );
	on( '.cell', printer - 0.3, 0.25 );
	together( printer - 0.2 );
	on( '#solid, #air', printer + 0.8 );
	on( '#w0, #w1', tight );
	off( '#solid, #air', holes - 0.5 );
	on( '.far', holes - 0.5 );
	off( '.ghost', holes - 0.5 );
	off( '#t' + HOLE, holes - 0.3 );
	on( '#hole, #w2', holes - 0.3 );
	off( '#w0, #w1', holes - 0.3 );

	// back to the first picture
	off( '#hole, #w2, .far', d.end - 0.5 );
	on( '.ghost', d.end - 0.5 );
	on( '#t' + HOLE + ', .cell, .dot, #r0, #r1', d.end - 0.5 );
	apart( d.end - 0.5, 0.45 );

}
