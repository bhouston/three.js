// A small scene (a house of two meshes, in an oblique view that is computed and flat shaded) in a viewer, and the glTF
// file behind it as blocks: a JSON block of what the scene is made of, and a binary block of vertex and index buffers,
// whose cells are copied as they are into a GPU block. The cells are counted from the roof of the house. Then the same
// picture in three viewers, and the two blocks packed into one GLB.

import { C, circle, group, polygon, rect, text } from '../shared/draw.js';

const sub = ( a, b ) => a.map( ( v, k ) => v - b[ k ] ), dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const unit = ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) );

// the house: a box and a pyramid on it, as triangles that wind counter-clockwise seen from outside
const H = 0.75, APEX = [ 0.5, H + 0.55, 0.5 ];
const BOX = Array.from( { length: 8 }, ( _, i ) => [ i & 1, ( i >> 1 & 1 ) * H, i >> 2 & 1 ] );
const quad = ( a, b, c, e ) => [[ a, b, c ], [ a, c, e ]];
const BODY = [ quad( 0, 2, 3, 1 ), quad( 1, 3, 7, 5 ), quad( 5, 7, 6, 4 ), quad( 4, 6, 2, 0 ), quad( 0, 1, 5, 4 ) ].flat().map( ( t ) => t.map( ( i ) => BOX[ i ] ) );
const ROOF = [[ 2, 3 ], [ 3, 7 ], [ 7, 6 ], [ 6, 2 ]].map( ( [ a, b ] ) => [ BOX[ a ], APEX, BOX[ b ] ] );
const MESHES = [ { triangles: BODY, color: [ 232, 214, 180 ] }, { triangles: ROOF, color: [ 214, 96, 72 ] } ];

// an oblique view: z runs away from the viewer, up and to the right
const KX = 0.45, KY = 0.3, VIEW = [ KX, KY, - 1 ], LIGHT = unit( [ 0.5, 0.9, - 0.6 ] );
const normal = ( [ a, b, c ] ) => unit( cross( sub( b, a ), sub( c, a ) ) );

// flat shading: a vertex for every corner of every triangle, and an index for each
const ROOF_VERTICES = ROOF.length * 3, ROOF_INDICES = ROOF.length * 3;

if ( ROOF.some( ( t ) => normal( t )[ 1 ] <= 0 ) || BODY.some( ( t ) => Math.abs( normal( t )[ 1 ] ) > 1e-9 && normal( t )[ 1 ] > 0 ) ) throw new Error( 'gltf: a triangle of the house winds the wrong way.' );
if ( ROOF_VERTICES !== 12 ) throw new Error( 'gltf: the roof is not twelve vertices.' );

export default function ( d ) {

	const { tl } = d;

	const house = ( ox, oy, S ) => MESHES.map( ( { triangles, color } ) => triangles.filter( ( t ) => dot( normal( t ), VIEW ) > 0 ).map( ( t ) => {

		const shade = 0.4 + 0.6 * Math.max( 0, dot( normal( t ), LIGHT ) ), fill = `rgb(${ color.map( ( v ) => Math.round( v * shade ) ).join( ',' ) })`;
		return polygon( t.map( ( [ x, y, z ] ) => [ ox + S * ( x + KX * z ), oy - S * ( y + KY * z ) ] ), { fill, stroke: fill, sw: 2, 'stroke-linejoin': 'round' } );

	} ) );

	// a viewer: a window with the house in it
	const viewer = ( id, x ) => group( id, [
		rect( x, 600, 280, 250, { fill: C.panel, stroke: C.ink, sw: 5, rx: 14 } ),
		rect( x, 600, 280, 46, { fill: C.edge, stroke: C.ink, sw: 5, rx: 14 } ),
		[ 0, 1, 2 ].map( ( k ) => circle( x + 30 + k * 30, 623, 8, { fill: C.dim } ) ),
		house( x + 55, 830, 118 ),
	] );

	const chip = ( id, x, y, w, h, label, { stroke = C.edge, fill = C.panel, ink = C.ink, size = 36 } = {} ) => group( id, [
		rect( x, y, w, h, { fill, stroke, sw: 5, rx: 10 } ),
		text( x + w / 2, y + h / 2 + size * 0.35, label, { size, weight: 700, anchor: 'middle', fill: ink } ),
	] );

	d.add( viewer( 'view0', 90 ), viewer( 'view1', 400 ), viewer( 'view2', 710 ) );

	// every tool has its own format
	d.add( group( 'tools', [
		[ '.blend', '.max', '.ma' ].map( ( name, k ) => chip( null, 440, 610 + k * 82, 260, 68, name, { ink: C.dim } ) ),
		text( 730, 738, 'editing', { size: 44, weight: 700, fill: C.dim } ),
	] ) );

	// the JPEG of 3D: a chip for each, over what it carries
	const rgb = ( i, j ) => `rgb(${ [ 90 + 40 * i, 200 - 35 * j, 120 + 25 * ( i + j ) ].join( ',' ) })`; // a small picture: a gradient
	d.add(
		chip( 'gltf', 600, 930, 260, 100, 'glTF', { stroke: C.sun, ink: C.sun, size: 52 } ),
		text( 730, 1120, 'delivery', { id: 'delivery', size: 56, weight: 700, anchor: 'middle', fill: C.sun } ),
		group( 'jpeg', [
			chip( null, 220, 930, 260, 100, 'JPEG', { size: 52 } ),
			[ 0, 1, 2, 3 ].map( ( j ) => [ 0, 1, 2, 3 ].map( ( i ) => rect( 278 + i * 36, 1052 + j * 36, 36, 36, { fill: rgb( i, j ) } ) ) ),
			house( 672, 1190, 76 ),
		] ),
	);

	// the file: a JSON block and a binary block
	const BX = 400, BW = 575, CELL = 40, CX = BX + 85, ROWS = [[ 'pos', C.sun, ROOF_VERTICES ], [ 'nor', C.bounce, ROOF_VERTICES ], [ 'idx', C.ink, ROOF_INDICES ]], rowY = ( k ) => 962 + k * 68;
	const cells = ( id ) => group( id, ROWS.map( ( [ , fill, count ], k ) => Array.from( { length: count }, ( _, i ) => rect( CX + i * CELL + 3, rowY( k ) + 3, CELL - 6, 50, { fill, rx: 5, cls: 'cell' } ) ) ) );
	const block = ( x, y, w, h, title ) => [ rect( x, y, w, h, { fill: C.panel, stroke: C.edge, sw: 5, rx: 14 } ), text( x + 20, y + 42, title, { size: 38, weight: 700, fill: C.dim } ) ];
	const LIFT = - 312; // from the binary block to the GPU block

	d.add(
		group( 'glb', [ rect( 90, 890, 900, 310, { stroke: C.sun, sw: 6, rx: 20 } ), rect( 780, 862, 170, 60, { fill: C.sun, rx: 10 } ), text( 865, 906, 'GLB', { size: 42, weight: 700, anchor: 'middle', fill: C.ground } ) ] ),
		group( 'json', [
			block( 105, 908, 280, 278, 'JSON' ),
			[ 'nodes', 'meshes', 'animations', 'materials' ].map( ( name, k ) => chip( 'c-' + name, 120, 962 + k * 55, 250, 48, name, { stroke: C.faint, fill: C.ground, size: 34 } ) ),
		] ),
		group( 'bin', [
			block( BX, 908, BW, 278, 'binary' ),
			ROWS.map( ( [ name ], k ) => text( BX + 72, rowY( k ) + 40, name, { size: 34, weight: 700, anchor: 'end', fill: C.dim } ) ),
			cells( null ),
		] ),
		group( 'gpu', block( BX, 908 + LIFT, BW, 254, 'GPU' ) ),
		cells( 'copy' ),
	);

	const on = ( selector, at, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const opposite = d.cue( 'glTF is built' ), jpeg = d.cue( 'It is often' ), small = d.cue( 'A small JSON' ), next = d.cue( 'Next to it' ), gpu = d.cue( 'exactly as the GPU' );
	const copy = d.cue( 'a straight copy' ), materials = d.cue( 'Materials' ), same = d.cue( 'look the same' ), pack = d.cue( 'Pack it all' ), web = d.cue( 'It is the standard' );

	tl.set( '#copy', { y: LIFT }, 0 );
	tl.set( '#view1, #view2, #tools, #gltf, #delivery, #jpeg', { opacity: 0 }, 0 );

	// formats for editing, and one for delivery
	off( '#glb, #json, #bin, #gpu, #copy', 0.4 );
	on( '#tools', 0.6 );
	on( '#tools', opposite, 0.3 );
	on( '#gltf', opposite );
	on( '#delivery', d.cue( 'delivery' ) );
	off( '#tools, #delivery', jpeg - 0.3 );
	on( '#jpeg', jpeg );

	// the JSON block, a chip at a time
	off( '#gltf, #jpeg', small - 0.3 );
	tl.set( '#c-nodes, #c-meshes, #c-animations, #c-materials', { opacity: 0 }, small - 0.1 );
	on( '#json', small );
	[ 'nodes', 'meshes', 'animations' ].forEach( ( name ) => on( '#c-' + name, d.cue( name ) ) );

	// the binary block, copied to the GPU as it is
	on( '#bin', next );
	on( '#gpu', gpu );
	tl.set( '#copy', { y: 0 }, copy - 0.6 );
	on( '#copy', copy - 0.5 );
	tl.to( '#copy', { y: LIFT, duration: 0.9, ease: 'power2.inOut' }, copy - 0.2 );
	tl.pulse( '#view0', copy + 0.8, { amount: 1.05 } );

	// the same materials in every viewer
	off( '#gpu, #copy', materials - 0.3 );
	on( '#bin', materials - 0.3, 0.3 );
	on( '#c-materials', materials );
	tl.pulse( '#c-materials', materials + 0.2, { amount: 1.1 } );
	on( '#view1', same );
	on( '#view2', same + 0.3 );

	// one file, and back to the first picture
	off( '#view1, #view2', pack - 0.3 );
	on( '#bin', pack - 0.3 );
	on( '#glb', pack + 0.3 );
	tl.pulse( '#glb', d.cue( 'a GLB' ), { amount: 1.03 } );
	on( '#gpu, #copy', web );

}
