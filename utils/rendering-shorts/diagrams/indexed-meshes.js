// A cube in an oblique view with its eight corners numbered, and how it is stored. First as thirty-six whole vertices,
// three a triangle, where every corner is stored again for each triangle that touches it. Then as two lists: eight
// vertices, each with a position, a normal and a texture coordinate, and thirty-six indices into them, three a triangle.
// The counts, the sizes in bytes and the number of vertices of a cube with flat faces are computed from the triangles.

import { C, arrow, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const PALETTE = [ '#ff6b5e', '#ffb84d', '#f6e05e', '#7adc6c', '#5ad1e6', '#7da2ff', '#c08cff', '#ff8ad1' ]; // a colour for each corner
const DARK = '#0d0f12';
const HIDDEN = 4; // the corner behind the three faces toward the viewer

// corner i of the cube is at the bits of i: x, y and z
const CORNERS = Array.from( { length: 8 }, ( _, i ) => [ i & 1, i >> 1 & 1, i >> 2 & 1 ] );
const sub = ( a, b ) => a.map( ( v, k ) => v - b[ k ] ), dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];

// The six faces, each a quad whose corners run counter-clockwise seen from outside, and its normal. The face toward the viewer is first.
const FACES = [[ 2, 0 ], [ 0, 1 ], [ 1, 1 ], [ 2, 1 ], [ 0, 0 ], [ 1, 0 ]].map( ( [ axis, side ] ) => {

	const b = ( axis + 1 ) % 3, c = ( axis + 2 ) % 3, normal = [ 0, 0, 0 ].map( ( _, k ) => k === axis ? side * 2 - 1 : 0 );
	const quad = [[ 0, 0 ], [ 1, 0 ], [ 1, 1 ], [ 0, 1 ]].map( ( [ u, v ] ) => side << axis | u << b | v << c );

	if ( dot( cross( sub( CORNERS[ quad[ 1 ] ], CORNERS[ quad[ 0 ] ] ), sub( CORNERS[ quad[ 2 ] ], CORNERS[ quad[ 0 ] ] ) ), normal ) < 0 ) quad.reverse();

	return { quad, normal };

} );

const TRIANGLES = FACES.flatMap( ( { quad }, face ) => [[ quad[ 0 ], quad[ 1 ], quad[ 2 ], face ], [ quad[ 0 ], quad[ 2 ], quad[ 3 ], face ]] );
const INDICES = TRIANGLES.flatMap( ( triangle ) => triangle.slice( 0, 3 ) );
const USES = CORNERS.map( ( _, i ) => TRIANGLES.filter( ( triangle ) => triangle.slice( 0, 3 ).includes( i ) ).length );
const FLAT = new Set( TRIANGLES.flatMap( ( [ a, b, c, face ] ) => [ a, b, c ].map( ( i ) => i + ' ' + face ) ) ).size; // vertices, when a corner has the normal of its face

// a vertex: three floats of position, three of normal, two of texture coordinate; an index: 16 bits
const VERTEX_BYTES = ( 3 + 3 + 2 ) * 4, INDEX_BYTES = 2;
const PLAIN = INDICES.length * VERTEX_BYTES, INDEXED = CORNERS.length * VERTEX_BYTES + INDICES.length * INDEX_BYTES, RATIO = PLAIN / INDEXED;

if ( CORNERS.length !== 8 || TRIANGLES.length !== 12 || INDICES.length !== 36 || new Set( INDICES ).size !== 8 ) throw new Error( 'indexed-meshes: the cube is not eight corners, twelve triangles and thirty-six indices.' );
if ( RATIO < 3 ) throw new Error( 'indexed-meshes: the indexed mesh is not several times smaller.' );
if ( FLAT !== 24 ) throw new Error( 'indexed-meshes: a cube with flat faces does not need 24 vertices.' );

// the corner that is followed: the one of the near face that the most triangles touch
const K = FACES[ 0 ].quad.reduce( ( best, i ) => USES[ i ] > USES[ best ] ? i : best ), SHOWN = 1; // and the triangle whose indices are followed

if ( USES[ K ] < 4 ) throw new Error( 'indexed-meshes: no corner is stored many times.' );

export default function ( d ) {

	const { tl } = d, S = 235, screen = ( [ x, y, z ] ) => [ 110 + S * x + 100 * z, 880 - S * y - 60 * z ], at = CORNERS.map( screen );
	const digit = ( x, y, i, size = 34 ) => text( x, y + size * 0.36, i, { size, weight: 700, mono: true, anchor: 'middle', fill: DARK } );

	// the cube: the three faces away from the viewer, then the three toward it
	const near = [ 0, 1, 2 ], far = [ 3, 4, 5 ], outline = ( face, opts ) => polygon( FACES[ face ].quad.map( ( i ) => at[ i ] ), { 'stroke-linejoin': 'round', ...opts } );
	const corner = ( i ) => group( null, [ circle( ...at[ i ], 24, { fill: PALETTE[ i ], stroke: C.ground, sw: 4 } ), digit( ...at[ i ], i ) ], { cls: 'corner' } );
	const diagonal = ( face, opts ) => line( ...at[ FACES[ face ].quad[ 0 ] ], ...at[ FACES[ face ].quad[ 2 ] ], opts );

	d.add(
		far.map( ( face ) => [ outline( face, { fill: 'none', stroke: C.faint, sw: 4, dash: '10 10' } ), diagonal( face, { stroke: C.faint, sw: 4, dash: '10 10' } ) ] ),
		near.map( ( face ) => outline( face, { fill: C.panel, 'fill-opacity': 0.75, stroke: C.ink, sw: 5 } ) ),
		group( null, corner( HIDDEN ), { opacity: 0.5 } ),
		polygon( TRIANGLES[ SHOWN ].slice( 0, 3 ).map( ( i ) => at[ i ] ), { id: 'tri', fill: C.sun, opacity: 0.6 } ),
		group( 'diagonals', near.map( ( face ) => diagonal( face, { stroke: C.ink, sw: 5 } ) ) ),
		circle( ...at[ K ], 40, { id: 'ring', fill: 'none', stroke: C.ink, sw: 7 } ),
		group( 'normals', FACES.filter( ( { quad } ) => quad.includes( 3 ) ).map( ( { normal } ) => {

			const [ x, y ] = screen( normal ), [ ox, oy ] = screen( [ 0, 0, 0 ] ), length = Math.hypot( x - ox, y - oy );
			return arrow( ...at[ 3 ], at[ 3 ][ 0 ] + ( x - ox ) / length * 110, at[ 3 ][ 1 ] + ( y - oy ) / length * 110, { stroke: C.bounce, sw: 8, head: 26 } );

		} ) ),
		CORNERS.map( ( _, i ) => i === HIDDEN ? '' : corner( i ) ),
	);

	// thirty-six whole vertices, three a triangle
	const stripes = ( x, y, w, h, pitch ) => [ 0, 1, 2 ].map( ( k ) => rect( x, y + k * pitch, w, h, { fill: C.edge, rx: 3, cls: 'row' + k } ) );

	d.add( group( 'plain', INDICES.map( ( i, n ) => {

		const x = 90 + ( n % 12 ) * 71 + Math.floor( n % 12 / 3 ) * 12, y = 915 + Math.floor( n / 12 ) * 96;
		return group( null, [ rect( x, y, 67, 44, { fill: PALETTE[ i ], rx: 6 } ), digit( x + 33.5, y + 22, i ), stripes( x, y + 48, 67, 10, 13 ) ], { cls: 'uc k' + i } );

	} ) ) );

	// the two lists
	const VX = ( i ) => 196 + i * 100, VY = 905, IX = ( n ) => 90 + ( n % 18 ) * 46 + Math.floor( n % 18 / 3 ) * 12, IY = ( n ) => 1100 + Math.floor( n / 18 ) * 52;

	d.add(
		group( 'vertices', [
			[ 'P', 'N', 'UV' ].map( ( name, k ) => text( 176, VY + 76 + k * 33, name, { id: 'name' + k, size: 34, weight: 700, mono: true, anchor: 'end', fill: C.dim } ) ),
			CORNERS.map( ( _, i ) => rect( VX( i ), VY, 94, 145, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ) ),
			CORNERS.map( ( _, i ) => group( null, [ rect( VX( i ) + 4, VY + 4, 86, 42, { fill: PALETTE[ i ], rx: 5 } ), digit( VX( i ) + 47, VY + 25, i ), stripes( VX( i ) + 4, VY + 50, 86, 28, 32 ) ], { cls: 'vc k' + i } ) ),
		] ),
		group( 'indices', [
			TRIANGLES.map( ( _, t ) => rect( IX( t * 3 ) - 3, IY( t * 3 ) - 3, 142, 50, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ) ),
			INDICES.map( ( i, n ) => group( null, [ rect( IX( n ) + 2, IY( n ) + 2, 40, 40, { fill: PALETTE[ i ], rx: 5 } ), digit( IX( n ) + 22, IY( n ) + 22, i ) ], { cls: `ic k${ i } t${ Math.floor( n / 3 ) }` } ) ),
		] ),
	);

	// what is read out beside the cube
	const X = 530, say = ( id, y, content, opts = {} ) => text( X, y, content, { id, size: 52, weight: 700, ...opts } ), bar = INDEXED / PLAIN * 440;

	d.add(
		say( 'a0', 650, `${ CORNERS.length } corners` ), say( 'a1', 722, `${ TRIANGLES.length } triangles` ), say( 'a2', 794, `${ INDICES.length } vertices`, { fill: C.warn } ),
		say( 'a3', 866, `one corner, ${ USES[ K ] } copies`, { size: 42 } ),
		say( 'd0', 700, `${ CORNERS.length } vertices` ), say( 'd1', 790, `${ INDICES.length } indices` ),
		group( 'sizes', [
			say( null, 636, 'unindexed', { size: 40, fill: C.dim } ), rect( X, 652, 440, 46, { fill: C.warn, rx: 6 } ),
			say( null, 752, 'indexed', { size: 40, fill: C.dim } ), rect( X, 768, bar, 46, { fill: C.good, rx: 6 } ),
			say( null, 880, `${ RATIO.toFixed( 1 ) }× smaller`, { size: 60, fill: C.good } ),
		] ),
		say( 'c0', 770, '3 normals, 3 vertices', { size: 40, fill: C.bounce } ),
		say( 'c1', 850, `cube: ${ FLAT }, not ${ CORNERS.length }`, { fill: C.warn } ),
	);

	const on = ( selector, at, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const again = d.cue( 'Storing a corner' ), two = d.cue( 'So meshes' ), one = d.cue( 'One holds' ), other = d.cue( 'The other holds' ), pointing = d.cue( 'pointing into' );
	const smaller = d.cue( 'The mesh gets' ), shared = d.cue( 'transform a shared' ), snag = d.cue( 'The catch' ), others = `:not(.k${ K })`;

	tl.set( '#tri, #ring, #normals, #a0, #a1, #a2, #a3, #d0, #d1, #c0, #c1', { opacity: 0 }, 0 );

	// every triangle with its own three vertices
	off( '#vertices, #indices, #sizes', 0.4 );
	on( '#a0', d.cue( 'eight corners' ) );
	tl.pulse( '.corner', d.cue( 'eight corners' ), { amount: 1.3 } );
	on( '#a1', d.cue( 'twelve triangles' ) );
	tl.pulse( '#diagonals', d.cue( 'twelve triangles' ), { amount: 1.05 } );
	on( '#a2', d.cue( 'thirty-six' ) - 0.2 );
	tl.show( '.uc', d.cue( 'thirty-six' ) - 0.3, { duration: 0.15, stagger: 0.02 } );
	on( '.uc' + others, again + 0.3, 0.2 );
	on( '#ring', again + 0.3 );
	on( '#a3', d.cue( 'every triangle that' ) );

	// two lists
	off( '.uc, #ring, #a0, #a1, #a2, #a3', two - 0.3 );
	tl.set( '.vc, .ic', { opacity: 0 }, two - 0.1 );
	on( '#vertices, #indices', two );
	tl.to( '.vc', { opacity: 1, duration: 0.2, stagger: 0.1 }, one );
	on( '#d0', one );
	[ 'position,', 'normal,', 'texture' ].forEach( ( word, k ) => {

		tl.to( '#name' + k, { fill: C.sun, duration: 0.2 }, d.cue( word ) );
		tl.to( '.vc .row' + k, { fill: C.sun, duration: 0.2 }, d.cue( word ) );
		tl.to( '#name' + k, { fill: C.dim, duration: 0.3 }, other - 0.3 );
		tl.to( '.vc .row' + k, { fill: C.edge, duration: 0.3 }, other - 0.3 );

	} );
	tl.to( '.ic', { opacity: 1, duration: 0.15, stagger: 0.04 }, other + 0.3 );
	on( '#d1', other + 0.3 );
	on( '#tri', pointing );
	on( `.ic:not(.t${ SHOWN }), .vc` + TRIANGLES[ SHOWN ].slice( 0, 3 ).map( ( i ) => `:not(.k${ i })` ).join( '' ), pointing, 0.2 );

	// smaller, and a shared vertex is transformed once
	off( '#tri, #d0, #d1', smaller - 0.3 );
	on( '.ic, .vc', smaller - 0.3 );
	on( '#sizes', smaller );
	on( '.ic' + others + ', .vc' + others, shared - 0.5, 0.2 );
	on( '#ring', shared - 0.5 );
	tl.pulse( '.vc.k' + K, shared, { amount: 1.2 } );

	// the catch: a corner of a cube has three normals
	on( '.ic, .vc', snag - 0.3 );
	off( '#ring, #sizes', snag - 0.3 );
	on( '#normals, #c0', snag );
	on( '#c1', d.cue( 'only if everything' ) );

	// back to the first picture
	off( '#normals, #c0, #c1', d.end - 0.5 );
	on( '#sizes', d.end - 0.3 );

}
