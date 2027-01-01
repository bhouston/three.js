// An environment stored as a cube map: six faces of six by six texels, each texel the colour of the world in its
// direction, laid out as a cross and folded into a cube in an oblique projection. A direction from the centre is looked
// up: its largest component picks the face, the other two divided by it give the place on the face. Last, one face with
// the solid angle of each texel as a disc: the corners cover less of the sphere. The lookup and the solid angles are computed.

import { C, AREA, arrow, circle, group, polygon, rect, text } from '../shared/draw.js';

const N = 6; // texels across a face

const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const unit = ( v ) => v.map( ( x ) => x / Math.hypot( ...v ) );
const mix = ( a, b, t ) => a.map( ( v, i ) => v + ( b[ i ] - v ) * t );
const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( Math.min( 1, Math.max( 0, v ) ) * 255 ) ).join( ',' ) })`;

// The faces, as a camera at the centre sees them: where each looks, its right and its up, and its cell of the cross.
// x is right, y is up, and the camera looks down -z.
const FACES = {
	left: { f: [ - 1, 0, 0 ], r: [ 0, 0, - 1 ], u: [ 0, 1, 0 ], cell: [ 0, 1 ] },
	right: { f: [ 1, 0, 0 ], r: [ 0, 0, 1 ], u: [ 0, 1, 0 ], cell: [ 2, 1 ] },
	up: { f: [ 0, 1, 0 ], r: [ 1, 0, 0 ], u: [ 0, 0, 1 ], cell: [ 1, 0 ] },
	down: { f: [ 0, - 1, 0 ], r: [ 1, 0, 0 ], u: [ 0, 0, - 1 ], cell: [ 1, 2 ] },
	front: { f: [ 0, 0, - 1 ], r: [ 1, 0, 0 ], u: [ 0, 1, 0 ], cell: [ 1, 1 ] },
	back: { f: [ 0, 0, 1 ], r: [ - 1, 0, 0 ], u: [ 0, 1, 0 ], cell: [ 3, 1 ] },
};

const toward = ( face, s, t ) => face.f.map( ( v, k ) => v + s * face.r[ k ] + t * face.u[ k ] ); // the point ( s, t ) of a face, each from -1 to 1

// The world: a sky with a low sun, a ridge on the horizon and a tiled ground.
const SUN = unit( [ 0.4, 0.32, - 1 ] );

function world( direction ) {

	const d = unit( direction ), [ x, y, z ] = d;

	if ( y < 0 ) {

		const tile = ( Math.floor( x / - y * 1.3 ) + Math.floor( z / - y * 1.3 ) ) % 2 === 0 ? 1 : 0.55;
		return mix( [ 0.85, 0.25, 0.7 ], [ 0.14, 0.1, 0.42 ], ( - y ) ** 0.5 ).map( ( v ) => v * tile );

	}

	const turn = Math.atan2( x, - z );

	if ( y < 0.12 + 0.08 * Math.sin( 3 * turn + 0.5 ) + 0.05 * Math.sin( 7 * turn ) ) return [ 0.08, 0.03, 0.2 ];
	if ( dot( d, SUN ) > 0.94 ) return [ 1, 0.95, 0.55 ];

	return mix( [ 1, 0.45, 0.5 ], [ 0.16, 0.14, 0.62 ], y ** 0.6 ).map( ( v ) => v + 0.5 * Math.max( 0, dot( d, SUN ) ) ** 10 );

}

// the cross
const T = 37, X0 = 540 - 2 * N * T, Y0 = 512;

// the cube, seen from behind the camera: a unit of depth goes down and to the left
const S = 192, DEPTH = 0.35, CX = 540, CY = 702;
const project = ( [ x, y, z ] ) => [ CX + S * ( x - z * DEPTH ), CY - S * ( y - z * DEPTH ) ];

// the direction that is looked up
const D = [ 0.8, 0.36, - 0.48 ];

export default function ( d ) {

	const { tl } = d, names = Object.keys( FACES ), span = ( i ) => i / N * 2 - 1;

	// the faces join along the folds of the cross
	const joined = ( a, b ) => a.every( ( v, k ) => Math.abs( v - b[ k ] ) < 1e-9 );

	if ( ! joined( toward( FACES.front, 1, 0.3 ), toward( FACES.right, - 1, 0.3 ) ) || ! joined( toward( FACES.front, 0.3, 1 ), toward( FACES.up, 0.3, - 1 ) ) || ! joined( toward( FACES.front, 0.3, - 1 ), toward( FACES.down, 0.3, 1 ) ) || ! joined( toward( FACES.left, 1, 0.3 ), toward( FACES.front, - 1, 0.3 ) ) || ! joined( toward( FACES.right, 1, 0.3 ), toward( FACES.back, - 1, 0.3 ) ) ) throw new Error( 'cube-maps: the faces of the cross do not join.' );

	// the texels: the world in the direction of the middle of each
	const texels = ( face ) => Array.from( { length: N * N }, ( _, q ) => ( { i: q % N, j: Math.floor( q / N ), fill: css( world( toward( face, span( q % N + 0.5 ), - span( Math.floor( q / N ) + 0.5 ) ) ) ) } ) );

	const flat = ( name ) => {

		const face = FACES[ name ], x = X0 + face.cell[ 0 ] * N * T, y = Y0 + face.cell[ 1 ] * N * T, w = name.length * 21 + 36;

		return [
			group( 'f-' + name, texels( face ).map( ( { i, j, fill } ) => rect( x + i * T, y + j * T, T + 0.5, T + 0.5, { fill } ) ) ),
			group( 'n-' + name, [
				rect( x + N * T / 2 - w / 2, y + N * T / 2 - 32, w, 64, { fill: C.ground, 'fill-opacity': 0.85, rx: 10 } ),
				text( x + N * T / 2, y + N * T / 2 + 14, name, { size: 40, weight: 700, anchor: 'middle' } ),
			] ),
		];

	};

	d.add( group( 'cross', names.map( flat ) ), circle( X0 + 1.5 * N * T, Y0 + 1.5 * N * T, 20, { id: 'cam', fill: C.ink, stroke: C.sun, sw: 8 } ) );

	// the cube: the three faces turned to the viewer, each texel where its direction meets the cube
	const quad = ( face, s0, t0, s1, t1, opts ) => polygon( [[ s0, t0 ], [ s1, t0 ], [ s1, t1 ], [ s0, t1 ]].map( ( [ s, t ] ) => project( toward( face, s, t ) ) ), { 'stroke-linejoin': 'round', ...opts } );
	const folded = ( name ) => group( 'c-' + name, [
		texels( FACES[ name ] ).map( ( { i, j, fill } ) => quad( FACES[ name ], span( i ), - span( j ), span( i + 1 ), - span( j + 1 ), { fill, stroke: fill, sw: 1 } ) ),
		quad( FACES[ name ], - 1, - 1, 1, 1, { fill: 'none', stroke: C.ground, sw: 5 } ),
	] );

	// the lookup: the face the direction points into most, and the other two components over that one
	const picked = names.reduce( ( best, name ) => dot( D, FACES[ name ].f ) > dot( D, FACES[ best ].f ) ? name : best ), face = FACES[ picked ];
	const major = dot( D, face.f ), st = [ dot( D, face.r ) / major, dot( D, face.u ) / major ], hit = toward( face, ...st );
	const axis = face.f.findIndex( ( v ) => v !== 0 ), others = [ 0, 1, 2 ].filter( ( k ) => k !== axis );

	if ( picked !== 'right' || Math.abs( D[ axis ] ) !== Math.max( ...D.map( Math.abs ) ) || ! joined( hit.map( ( v ) => v * major ), D ) || st.some( ( v ) => Math.abs( v ) > 1 ) ) throw new Error( 'cube-maps: the direction does not land on the face of its largest component.' );

	const two = ( v ) => v.toFixed( 2 ).replace( '-', '−' ), cell = st.map( ( v ) => Math.floor( ( v + 1 ) / 2 * N ) ), tip = project( hit ), LETTERS = [ 'x', 'y', 'z' ];

	d.add(
		group( 'cube', [ folded( 'up' ), folded( 'right' ), folded( 'back' ) ] ),
		quad( face, - 1, - 1, 1, 1, { id: 'face', fill: 'none', stroke: C.bounce, sw: 10 } ),
		group( 'ray', [
			arrow( CX, CY, ...tip, { stroke: C.ink, sw: 9, head: 30 } ),
			circle( CX, CY, 15, { fill: C.ink, stroke: C.ground, sw: 5 } ),
		] ),
		quad( face, span( cell[ 0 ] ), span( cell[ 1 ] ), span( cell[ 0 ] + 1 ), span( cell[ 1 ] + 1 ), { id: 'texel', fill: 'none', stroke: C.ink, sw: 7 } ),
		text( AREA.cx, 1050, [ 'd = ( ', ...D.flatMap( ( v, k ) => [ k === axis ? [ two( v ), C.bounce ] : two( v ), k < 2 ? ', ' : '' ] ), ' )' ], { id: 'r1', size: 48, weight: 700, mono: true, anchor: 'middle' } ),
		text( AREA.cx, 1120, [ 'largest: ', [ LETTERS[ axis ], C.bounce ], ' → ', [ picked + ' face', C.bounce ]], { id: 'r2', size: 46, weight: 700, anchor: 'middle' } ),
		text( AREA.cx, 1188, others.map( ( k, n ) => `${ two( D[ k ] ) } ÷ ${ two( D[ axis ] ) } = ${ two( st[ 1 - n ] ) }` ).join( '   ' ), { id: 'r3', size: 36, weight: 700, mono: true, anchor: 'middle' } ),
		[ 'skies', 'reflections', 'shadows' ].map( ( word, k ) => text( [ 190, 540, 870 ][ k ], 1120, word, { id: 'use' + k, size: 50, weight: 700, anchor: 'middle', fill: C.good } ) ),
	);

	// the two quotients are the other two components over the largest, in the order of the readout
	if ( Math.abs( D[ others[ 0 ] ] / D[ axis ] - st[ 1 ] ) > 1e-9 || Math.abs( D[ others[ 1 ] ] / D[ axis ] - st[ 0 ] ) > 1e-9 ) throw new Error( 'cube-maps: the readout is not the lookup.' );

	// the part of the sphere that each texel of a face covers: the solid angle of a rectangle on the plane at distance one
	const corner = ( x, y ) => Math.atan( x * y / Math.sqrt( 1 + x * x + y * y ) );
	const angle = ( i, j ) => corner( span( i + 1 ), span( j + 1 ) ) - corner( span( i ), span( j + 1 ) ) - corner( span( i + 1 ), span( j ) ) + corner( span( i ), span( j ) );
	const angles = Array.from( { length: N * N }, ( _, q ) => angle( q % N, Math.floor( q / N ) ) ), most = Math.max( ...angles ), least = Math.min( ...angles );

	if ( Math.abs( angles.reduce( ( a, b ) => a + b ) - 4 * Math.PI / 6 ) > 1e-9 || angles[ 0 ] !== least || Math.abs( angle( N / 2, N / 2 ) - most ) > 1e-12 || least / most > 0.5 ) throw new Error( 'cube-maps: the corner texels do not cover less than the middle ones.' );

	const U = 100, UX = 540 - N * U / 2, UY = 460;

	d.add( group( 'angles', [
		rect( UX - 5, UY - 5, N * U + 10, N * U + 10, { fill: C.edge, stroke: C.ink, sw: 4, rx: 4 } ),
		angles.map( ( value, q ) => [
			rect( UX + q % N * U + 3, UY + Math.floor( q / N ) * U + 3, U - 6, U - 6, { fill: C.panel } ),
			circle( UX + ( q % N + 0.5 ) * U, UY + ( Math.floor( q / N ) + 0.5 ) * U, 44 * Math.sqrt( value / most ), { fill: value === least ? C.warn : C.bounce } ),
		] ),
		text( AREA.cx, 1140, [[ 'corner', C.warn ], ` = ${ ( least / most ).toFixed( 2 ) } × `, [ 'centre', C.bounce ]], { id: 'less', size: 52, weight: 700, anchor: 'middle' } ),
	] ) );

	const camera = Math.max( 1.9, d.cue( 'Put a camera' ) ), fold = d.cue( 'Fold them' ), read = d.cue( 'To read it' ), uses = d.cue( 'It is how' ), mild = d.cue( 'The distortion' );
	const cues = { left: 'left, right', right: 'right, up', up: 'up, down', down: 'down, front', front: 'front and back', back: 'back. Fold' };

	tl.set( '#cam, #cube, #face, #ray, #texel, #r1, #r2, #r3, #use0, #use1, #use2, #angles, #less', { opacity: 0 }, 0 );
	tl.set( names.map( ( name ) => '#n-' + name ).join( ', ' ), { opacity: 0 }, 0 );

	// six pictures from one point
	tl.to( names.map( ( name ) => '#f-' + name ).join( ', ' ), { opacity: 0.2, duration: 0.3 }, camera );
	tl.to( '#cam', { opacity: 1, duration: 0.3 }, camera );
	tl.to( '#cam', { opacity: 0, duration: 0.3 }, d.cue( cues.left ) - 0.2 );
	for ( const name of names ) tl.to( `#f-${ name }, #n-${ name }`, { opacity: 1, duration: 0.25 }, d.cue( cues[ name ] ) );

	// folded
	tl.to( '#cross', { opacity: 0, duration: 0.3 }, fold );
	tl.to( '#cube', { opacity: 1, duration: 0.4 }, fold + 0.3 );

	// read by a direction, from the centre: the near face is cleared to see in
	tl.to( '#c-back', { opacity: 0.18, duration: 0.3 }, read );
	tl.to( '#ray, #r1', { opacity: 1, duration: 0.3 }, d.cue( 'only a direction' ) );
	tl.to( '#face, #r2', { opacity: 1, duration: 0.3 }, d.cue( 'The largest component' ) );
	tl.to( '#texel, #r3', { opacity: 1, duration: 0.3 }, d.cue( 'and the other two' ) );

	// what is stored this way
	tl.to( '#ray, #face, #texel, #r1, #r2, #r3', { opacity: 0, duration: 0.3 }, uses - 0.3 );
	tl.to( '#c-back', { opacity: 1, duration: 0.3 }, uses - 0.3 );
	[ 'skies', 'reflections', 'point light shadows' ].forEach( ( phrase, k ) => tl.to( '#use' + k, { opacity: 1, duration: 0.25 }, d.cue( phrase ) ) );

	// the texels do not cover equal parts of the sphere
	tl.to( '#cube, #use0, #use1, #use2', { opacity: 0, duration: 0.3 }, mild - 0.3 );
	tl.to( '#angles', { opacity: 1, duration: 0.3 }, mild );
	tl.to( '#less', { opacity: 1, duration: 0.3 }, d.cue( 'texels at the corners' ) );

	// back to the first picture
	tl.to( '#angles', { opacity: 0, duration: 0.3 }, d.end - 0.2 );
	tl.set( names.map( ( name ) => '#n-' + name ).join( ', ' ), { opacity: 0 }, d.end - 0.2 );
	tl.to( '#cross', { opacity: 1, duration: 0.4 }, d.end + 0.1 );

}
