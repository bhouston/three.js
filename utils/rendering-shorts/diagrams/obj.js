// A pyramid of four triangles in an oblique view, and the OBJ file that holds it as blocks: a list of positions (v),
// a list of texture coordinates (vt), a list of normals (vn), and the faces (f), each corner of which is three indices,
// one into each list, counted from one. The lists are found by removing the duplicates of the corners of the triangles,
// so they are of different lengths. Then what the format has no place for, crossed out.

import { C, arrow, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const sub = ( a, b ) => a.map( ( v, k ) => v - b[ k ] ), dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const unit = ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) ), mix = ( a, b, t ) => a.map( ( v, k ) => v + ( b[ k ] - v ) * t );

// the sides of a pyramid, each with the texture laid on it upright: the corners of every triangle, whole
const BASE = [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 0, 1 ], [ 0, 0, 1 ]], APEX = [ 0.5, 1, 0.5 ], CENTRE = [ 0.5, 0.3, 0.5 ];
const SOUP = BASE.map( ( a, k ) => {

	let pair = [ a, BASE[ ( k + 1 ) % 4 ] ];
	if ( dot( cross( sub( pair[ 1 ], pair[ 0 ] ), sub( APEX, pair[ 0 ] ) ), sub( pair[ 0 ], CENTRE ) ) < 0 ) pair = pair.reverse(); // counter-clockwise seen from outside
	const n = unit( cross( sub( pair[ 1 ], pair[ 0 ] ), sub( APEX, pair[ 0 ] ) ) );
	return [ { p: pair[ 0 ], t: [ 0, 0 ], n }, { p: pair[ 1 ], t: [ 1, 0 ], n }, { p: APEX, t: [ 0.5, 1 ], n } ];

} );

// the three lists, without duplicates, and the faces as indices into them, from one
const LISTS = { p: [ ...BASE, APEX ], t: [], n: [] }, key = ( v ) => v.map( ( x ) => x.toFixed( 4 ) ).join( ' ' );
const FACES = SOUP.map( ( corners ) => corners.map( ( corner ) => [ 'p', 't', 'n' ].map( ( name ) => {

	let index = LISTS[ name ].findIndex( ( v ) => key( v ) === key( corner[ name ] ) );
	if ( index === - 1 ) index = LISTS[ name ].push( corner[ name ] ) - 1;
	return index + 1;

} ) ) );

if ( LISTS.p.length !== 5 || LISTS.t.length !== 3 || LISTS.n.length !== 4 ) throw new Error( 'obj: the pyramid is not five positions, three texture coordinates and four normals.' );

const KX = 0.45, KY = 0.3, VIEW = [ KX, KY, - 1 ]; // an oblique view: z runs away, up and to the right
const NORMAL = '#c9781a';

export default function ( d ) {

	const { tl } = d, S = 215, screen = ( [ x, y, z ] ) => [ 115 + S * ( x + KX * z ), 872 - S * ( y + KY * z ) ], at = LISTS.p.map( screen );
	const COLORS = [ C.sun, C.bounce, NORMAL ];
	const seen = SOUP.map( ( corners ) => dot( corners[ 0 ].n, VIEW ) > 0 ), SHOWN = seen.indexOf( true );
	const digit = ( x, y, i, size = 34 ) => text( x, y + size * 0.36, i, { size, weight: 700, mono: true, anchor: 'middle', fill: C.ground } );

	if ( seen.filter( Boolean ).length !== 2 ) throw new Error( 'obj: two sides of the pyramid are not toward the viewer.' );

	// the pyramid: the edges behind it, its near sides, the texture on them as lines of equal height, their normals
	const edges = new Map();
	FACES.forEach( ( face, f ) => face.forEach( ( corner, k ) => {

		const a = corner[ 0 ], b = face[ ( k + 1 ) % 3 ][ 0 ], name = Math.min( a, b ) + ' ' + Math.max( a, b );
		edges.set( name, { a, b, seen: seen[ f ] || ( edges.get( name )?.seen ?? false ) } );

	} ) );

	d.add(
		[ ...edges.values() ].filter( ( edge ) => ! edge.seen ).map( ( { a, b } ) => line( ...at[ a - 1 ], ...at[ b - 1 ], { stroke: C.faint, sw: 4, dash: '10 10' } ) ),
		SOUP.map( ( corners, f ) => seen[ f ] ? polygon( corners.map( ( corner ) => screen( corner.p ) ), { fill: C.panel, stroke: C.ink, sw: 5, 'stroke-linejoin': 'round' } ) : '' ),
		polygon( SOUP[ SHOWN ].map( ( corner ) => screen( corner.p ) ), { id: 'hl', fill: C.sun, 'fill-opacity': 0.35, stroke: C.sun, sw: 8, 'stroke-linejoin': 'round' } ),
		group( 'stripes', SOUP.map( ( [ a, b, top ], f ) => seen[ f ] ? [ 0.25, 0.5, 0.75 ].map( ( v ) => line( ...screen( mix( a.p, top.p, v ) ), ...screen( mix( b.p, top.p, v ) ), { stroke: C.bounce, sw: 6 } ) ) : '' ) ),
		group( 'normals', SOUP.map( ( corners, f ) => {

			if ( ! seen[ f ] ) return '';
			const from = screen( corners.reduce( ( sum, corner ) => sum.map( ( v, k ) => v + corner.p[ k ] / 3 ), [ 0, 0, 0 ] ) ), [ nx, ny, nz ] = corners[ 0 ].n;
			return arrow( ...from, from[ 0 ] + 105 * ( nx + KX * nz ), from[ 1 ] - 105 * ( ny + KY * nz ), { stroke: NORMAL, sw: 8, head: 26 } );

		} ) ),
		LISTS.p.map( ( _, i ) => group( null, [ circle( ...at[ i ], 24, { fill: C.sun, stroke: C.ground, sw: 4 } ), digit( ...at[ i ], i + 1 ) ], { cls: 'dot' + ( FACES[ SHOWN ].some( ( corner ) => corner[ 0 ] === i + 1 ) ? ' joined' : '' ) } ) ),
	);

	// the three lists
	const LX = 500, rowY = ( k ) => 612 + k * 88, COUNTS = [ LISTS.p.length, LISTS.t.length, LISTS.n.length ];

	d.add(
		rect( 480, 595, 510, 278, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		[ 'v', 'vt', 'vn' ].map( ( token, k ) => [
			text( LX, rowY( k ) + 48, token, { id: 'tok' + k, size: 48, weight: 700, mono: true, fill: COLORS[ k ] } ),
			Array.from( { length: COUNTS[ k ] }, ( _, i ) => group( null, [ rect( LX + 85 + i * 78, rowY( k ), 72, 66, { fill: COLORS[ k ], rx: 8 } ), digit( LX + 121 + i * 78, rowY( k ) + 33, i + 1, 38 ) ], { cls: 'list' + k } ) ),
		] ),
	);

	// the faces: three corners each, a corner three indices
	const FX = ( f ) => 190 + ( f % 2 ) * 414, FY = ( f ) => 925 + Math.floor( f / 2 ) * 138;

	d.add( group( 'faces', [
		text( 100, 1085, 'f', { id: 'tokf', size: 64, weight: 700, mono: true } ),
		rect( FX( SHOWN ) - 12, FY( SHOWN ) - 12, 384 + 24, 110 + 24, { id: 'hlrow', stroke: C.sun, sw: 6, rx: 14 } ),
		FACES.map( ( face, f ) => face.map( ( corner, k ) => [
			rect( FX( f ) + k * 132, FY( f ), 120, 110, { fill: C.panel, stroke: C.edge, sw: 4, rx: 10 } ),
			corner.map( ( index, n ) => [ rect( FX( f ) + k * 132 + 3 + n * 38, FY( f ) + 30, 38, 50, { fill: COLORS[ n ], stroke: C.panel, sw: 4, rx: 6 } ), digit( FX( f ) + k * 132 + 22 + n * 38, FY( f ) + 55, index, 34 ) ] ),
		] ) ),
	] ) );

	// what there is no place for
	const MX = ( k ) => 110 + ( k % 2 ) * 450, MY = ( k ) => 950 + Math.floor( k / 2 ) * 125;

	d.add( [ 'animation', 'skeleton', 'hierarchy' ].map( ( name, k ) => group( 'no' + k, [
		rect( MX( k ), MY( k ), 410, 96, { fill: C.panel, stroke: C.edge, sw: 4, rx: 12 } ),
		text( MX( k ) + 205, MY( k ) + 64, name, { size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
		line( MX( k ) + 30, MY( k ) + 48, MX( k ) + 380, MY( k ) + 48, { id: 'x' + k, stroke: C.warn, sw: 9 } ),
	] ) ), group( 'no3', [
		rect( MX( 3 ), MY( 3 ), 410, 96, { fill: C.panel, stroke: C.dim, sw: 4, rx: 12, dash: '14 10' } ),
		text( MX( 3 ) + 205, MY( 3 ) + 64, 'basic material', { size: 42, weight: 700, anchor: 'middle' } ),
	] ) );

	const on = ( selector, at, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const plain = d.cue( 'It is plain text' ), face = d.cue( 'A line starting with f' ), out = d.cue( 'What it leaves' ), moving = d.cue( 'But for moving' );
	const lists = [ d.cue( 'A line starting with v' ), d.cue( 'v t is' ), d.cue( 'v n is' ) ];

	tl.set( '#hl, #hlrow, #no0, #no1, #no2, #no3', { opacity: 0 }, 0 );
	tl.pulse( '.dot', d.cue( 'almost every' ), { amount: 1.2 } );

	// the lists, one at a time
	off( '.list0, .list1, .list2, #faces, #stripes, #normals', plain - 0.3 );
	tl.to( '#tok0, #tok1, #tok2', { keyframes: [ { scale: 1.3 }, { scale: 1 } ], transformOrigin: '50% 50%', duration: 0.5, stagger: 0.2 }, plain + 0.2 );
	lists.forEach( ( at, k ) => tl.to( '.list' + k, { opacity: 1, duration: 0.2, stagger: 0.1 }, at + 0.3 ) );
	tl.pulse( '.dot', lists[ 0 ] + 0.3, { amount: 1.25 } );
	on( '#stripes', lists[ 1 ] + 0.3 );
	on( '#normals', lists[ 2 ] + 0.3 );

	// the faces, and one of them on the pyramid
	on( '#faces', face );
	on( '#hl, #hlrow', face + 0.6 );
	tl.pulse( '.joined', d.cue( 'listing which' ) + 0.3, { amount: 1.35 } );
	off( '#hl, #hlrow', d.cue( 'That is nearly' ) );

	// what is left out
	off( '#faces', out - 0.3 );
	[ 'no animation', 'no skeleton', 'no hierarchy' ].forEach( ( phrase, k ) => {

		tl.set( '#x' + k, { opacity: 0 }, out );
		on( '#no' + k, d.cue( phrase ) - 0.1 );
		on( '#x' + k, d.cue( phrase ) + 0.3 );

	} );
	on( '#no3', d.cue( 'only a basic' ) );

	// back to the first picture
	off( '#no0, #no1, #no2, #no3', moving - 0.3 );
	on( '#faces', moving );
	tl.pulse( '.dot', d.cue( 'it always works' ), { amount: 1.2 } );

}
