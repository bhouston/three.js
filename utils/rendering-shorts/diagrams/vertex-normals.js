// A low-polygon sphere shaded with the normals of its vertices blended across each face, beside a cube with one normal
// a face. Then a cross-section of the sphere: the normal of a vertex is the average of the normals of its two faces,
// and the lighting is computed from the normal blended along each face (smooth) or from the normal of the face (faceted).
// Then the cube, with a copy of each corner for each face that meets there. The lighting is Lambert's, computed.

import { C, arrow, circle, group, line, path, polygon, text } from '../shared/draw.js';

const SEGS = 10, RINGS = 6, PATCH = 9; // the sphere, and the pieces a face is shaded in
const TILT = 0.45, YAW = 0.56, PITCH = 0.42; // the views of the sphere and of the cube, in radians
const LIGHT = [ - 0.55, 0.65, 0.6 ]; // toward the light: x right, y up, z toward the viewer
const BASE = [ 240, 230, 212 ]; // the surface, fully lit
const DOME = { cx: 540, cy: 1030, r: 340, thick: 74, steps: 6 }; // the cross-section: half of a polygon of twelve sides
const SUN = 135 * Math.PI / 180; // where the light of the cross-section is

const dot = ( a, b ) => a.reduce( ( sum, v, i ) => sum + v * b[ i ], 0 );
const unit = ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) );
const mix = ( a, b, t ) => a.map( ( v, i ) => v + ( b[ i ] - v ) * t );
const f = ( v ) => v.toFixed( 1 );

// Lambert's law, with a little ambient light, encoded for the screen.
const tone = ( normal, light ) => {

	const s = Math.pow( 0.14 + 0.86 * Math.max( 0, dot( normal, light ) ), 1 / 2.2 );
	return `rgb(${ BASE.map( ( c ) => Math.round( c * s ) ).join( ',' ) })`;

};

// The normal of a polygon, by Newell's method.
function newell( points ) {

	const n = [ 0, 0, 0 ];

	points.forEach( ( p, i ) => {

		const q = points[ ( i + 1 ) % points.length ];
		n[ 0 ] += ( p[ 1 ] - q[ 1 ] ) * ( p[ 2 ] + q[ 2 ] ); n[ 1 ] += ( p[ 2 ] - q[ 2 ] ) * ( p[ 0 ] + q[ 0 ] ); n[ 2 ] += ( p[ 0 ] - q[ 0 ] ) * ( p[ 1 ] + q[ 1 ] );

	} );

	return unit( n );

}

// A sphere of quads, with a fan of triangles at each pole. The normal of a vertex is the average of those of its faces.
function sphere() {

	const index = ( i, j ) => i === 0 ? 0 : i === RINGS ? 1 + ( RINGS - 1 ) * SEGS : 1 + ( i - 1 ) * SEGS + j % SEGS;
	const points = [], faces = [];

	for ( let i = 0; i <= RINGS; i ++ ) for ( let j = 0; j < SEGS; j ++ ) {

		const phi = Math.PI * i / RINGS, theta = 2 * Math.PI * ( j + 0.5 ) / SEGS, [ x, y, z ] = [ Math.sin( phi ) * Math.cos( theta ), Math.cos( phi ), Math.sin( phi ) * Math.sin( theta ) ];

		points[ index( i, j ) ] = [ x, y * Math.cos( TILT ) - z * Math.sin( TILT ), y * Math.sin( TILT ) + z * Math.cos( TILT ) ]; // tilted toward the viewer

	}

	for ( let i = 0; i < RINGS; i ++ ) for ( let j = 0; j < SEGS; j ++ ) {

		let ids = [ index( i, j ), index( i, j + 1 ), index( i + 1, j + 1 ), index( i + 1, j ) ], normal = newell( ids.map( ( id ) => points[ id ] ) );

		if ( dot( normal, mix( points[ ids[ 0 ] ], points[ ids[ 2 ] ], 0.5 ) ) < 0 ) { // outward

			ids = [ ids[ 1 ], ids[ 0 ], ids[ 3 ], ids[ 2 ] ]; normal = normal.map( ( v ) => - v );

		}

		faces.push( { ids, normal } );

	}

	const normals = points.map( ( p, id ) => unit( faces.filter( ( face ) => face.ids.includes( id ) ).reduce( ( sum, face ) => sum.map( ( v, k ) => v + face.normal[ k ] ), [ 0, 0, 0 ] ) ) );

	// on a sphere the average of the faces is close to the true normal, which is the point itself
	if ( normals.some( ( n, id ) => dot( n, points[ id ] ) < Math.cos( 0.1 ) ) ) throw new Error( 'vertex-normals: an averaged normal is not close to the normal of the sphere.' );

	return { points, faces, normals };

}

// The sphere, drawn: each face in pieces lit by the normal blended from its vertices, and the edges of its triangles.
function drawSphere( cx, cy, r ) {

	const { points, faces, normals } = sphere(), light = unit( LIGHT ), on = ( [ x, y ] ) => [ cx + r * x, cy - r * y ], pieces = [], wire = [];
	const blend = ( corners, u, v ) => mix( mix( corners[ 0 ], corners[ 1 ], u ), mix( corners[ 3 ], corners[ 2 ], u ), v );

	for ( const face of faces.filter( ( face ) => face.normal[ 2 ] > 0 ) ) {

		const p = face.ids.map( ( id ) => points[ id ] ), n = face.ids.map( ( id ) => normals[ id ] );

		for ( let a = 0; a < PATCH; a ++ ) for ( let b = 0; b < PATCH; b ++ ) {

			const fill = tone( unit( blend( n, ( a + 0.5 ) / PATCH, ( b + 0.5 ) / PATCH ) ), light );

			pieces.push( polygon( [[ a, b ], [ a + 1, b ], [ a + 1, b + 1 ], [ a, b + 1 ]].map( ( [ u, v ] ) => on( blend( p, u / PATCH, v / PATCH ) ) ), { fill, stroke: fill, sw: 1.5 } ) );

		}

		wire.push( polygon( p.map( on ), { fill: 'none', stroke: C.ground, sw: 4, 'stroke-linejoin': 'round' } ) );
		if ( new Set( face.ids ).size === 4 ) wire.push( line( ...on( p[ 0 ] ), ...on( p[ 2 ] ), { stroke: C.ground, sw: 4 } ) );

	}

	return { pieces, wire };

}

// A cube with one normal a face, so that each corner is a vertex of three faces.
function cube() {

	const turn = ( [ x, y, z ] ) => {

		const x1 = x * Math.cos( YAW ) + z * Math.sin( YAW ), z1 = - x * Math.sin( YAW ) + z * Math.cos( YAW );
		return [ x1, y * Math.cos( PITCH ) - z1 * Math.sin( PITCH ), y * Math.sin( PITCH ) + z1 * Math.cos( PITCH ) ];

	};

	const faces = [], vertices = new Set(), corners = new Set();

	for ( let axis = 0; axis < 3; axis ++ ) for ( const side of [ - 1, 1 ] ) {

		const normal = [ 0, 0, 0 ], u = ( axis + 1 ) % 3, v = ( axis + 2 ) % 3;

		normal[ axis ] = side;

		const points = [[ - 1, - 1 ], [ 1, - 1 ], [ 1, 1 ], [ - 1, 1 ]].map( ( [ a, b ] ) => {

			const p = [ 0, 0, 0 ]; p[ axis ] = side; p[ u ] = a; p[ v ] = b;
			corners.add( p.join() ); vertices.add( p.join() + '|' + normal.join() );
			return p;

		} );

		faces.push( { normal: turn( normal ), points: points.map( turn ) } );

	}

	if ( corners.size !== 8 || vertices.size !== 24 ) throw new Error( 'vertex-normals: the cube has not eight corners and twenty-four vertices.' );

	return faces.filter( ( face ) => face.normal[ 2 ] > 0 );

}

function drawCube( cx, cy, half ) {

	const light = unit( LIGHT ), on = ( [ x, y ] ) => [ cx + half * x, cy - half * y ], faces = cube(), shades = faces.map( ( face ) => dot( face.normal, light ) );

	if ( faces.length !== 3 || shades.some( ( a, i ) => shades.some( ( b, j ) => i < j && Math.abs( a - b ) < 0.08 ) ) ) throw new Error( 'vertex-normals: the faces of the cube are not told apart by their lighting.' );

	const near = faces[ 0 ].points.find( ( p ) => faces.every( ( face ) => face.points.includes( p ) || face.points.some( ( q ) => Math.hypot( q[ 0 ] - p[ 0 ], q[ 1 ] - p[ 1 ], q[ 2 ] - p[ 2 ] ) < 1e-9 ) ) ); // the corner of the three faces
	const seen = [];

	for ( const face of faces ) for ( const p of face.points ) if ( ! seen.some( ( q ) => Math.hypot( q[ 0 ] - p[ 0 ], q[ 1 ] - p[ 1 ] ) < 1e-9 ) ) seen.push( p );

	return {
		faces: faces.map( ( face ) => polygon( face.points.map( on ), { fill: tone( face.normal, light ), stroke: C.ground, sw: 5, 'stroke-linejoin': 'round' } ) ),
		wire: faces.map( ( face ) => line( ...on( face.points[ 0 ] ), ...on( face.points[ 2 ] ), { stroke: C.ground, sw: 4 } ) ),
		corners: seen.map( ( p ) => circle( ...on( p ), 15, { fill: C.sun, stroke: C.ground, sw: 4 } ) ),
		// a copy of each corner for each face, drawn a little inside the face, and the normals of the three copies of the nearest corner
		copies: faces.flatMap( ( face ) => face.points.map( ( p ) => circle( ...on( mix( p, mix( face.points[ 0 ], face.points[ 2 ], 0.5 ), 0.2 ) ), 13, { fill: C.bounce, stroke: C.ground, sw: 4 } ) ) ),
		normals: faces.map( ( face ) => {

			const from = on( mix( face.points.find( ( p ) => Math.hypot( p[ 0 ] - near[ 0 ], p[ 1 ] - near[ 1 ], p[ 2 ] - near[ 2 ] ) < 1e-9 ), mix( face.points[ 0 ], face.points[ 2 ], 0.5 ), 0.2 ) );
			return arrow( ...from, from[ 0 ] + face.normal[ 0 ] * 150, from[ 1 ] - face.normal[ 1 ] * 150, { stroke: C.bounce, sw: 8, head: 22 } );

		} ),
	};

}

export default function ( d ) {

	const { tl } = d;

	// the first picture: the sphere and the cube
	const ball = drawSphere( 300, 800, 205 ), box = drawCube( 775, 812, 118 ), label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 44, weight: 700, anchor: 'middle', ...opts } );

	d.add(
		group( 'first', [
			ball.pieces, box.faces,
			group( 'wire', [ ball.wire, box.wire ] ),
			label( 300, 1100, 'smooth', { fill: C.sun, cls: 'word' } ), label( 775, 1100, 'hard edges', { fill: C.bounce, cls: 'word' } ),
			label( 540, 1180, 'flat triangles', { id: 'both' } ),
		] ),
	);

	// the cross-section: the vertices, the normals of the faces, and the normals of the vertices, which are their averages
	const { cx, cy, r, thick, steps } = DOME, sun = [ Math.cos( SUN ), Math.sin( SUN ) ], at = ( p, k = 1 ) => [ cx + p[ 0 ] * r * k, cy - p[ 1 ] * r * k ];
	const corners = Array.from( { length: steps + 1 }, ( _, i ) => [ Math.cos( i * Math.PI / steps ), Math.sin( i * Math.PI / steps ) ] );
	const facing = corners.slice( 1 ).map( ( b, i ) => unit( [ b[ 1 ] - corners[ i ][ 1 ], corners[ i ][ 0 ] - b[ 0 ] ] ) ); // outward
	const averaged = corners.map( ( _, i ) => unit( [ facing[ i - 1 ], facing[ i ] ].filter( Boolean ).reduce( ( sum, n ) => [ sum[ 0 ] + n[ 0 ], sum[ 1 ] + n[ 1 ] ], [ 0, 0 ] ) ) );

	if ( facing.some( ( n, i ) => dot( n, mix( corners[ i ], corners[ i + 1 ], 0.5 ) ) <= 0 ) ) throw new Error( 'vertex-normals: a normal of the cross-section points inward.' );
	if ( averaged.slice( 1, - 1 ).some( ( n, i ) => dot( n, corners[ i + 1 ] ) < 1 - 1e-9 ) ) throw new Error( 'vertex-normals: the average of two faces is not the normal of the circle.' );

	// with one normal a face the lighting jumps at a vertex, and with blended normals it does not
	const jump = ( i ) => Math.abs( Math.max( 0, dot( facing[ i - 1 ], sun ) ) - Math.max( 0, dot( facing[ i ], sun ) ) );
	const PICK = 4; // the vertex that is looked at

	if ( jump( PICK ) < 0.1 ) throw new Error( 'vertex-normals: the faceted lighting does not jump at the vertex.' );

	const band = ( i ) => [ at( corners[ i ] ), at( corners[ i + 1 ] ), at( corners[ i + 1 ], 1 - thick / r ), at( corners[ i ], 1 - thick / r ) ];
	const STOPS = 8;
	const gradients = facing.map( ( _, i ) => {

		const [ a, b ] = band( i ), stops = Array.from( { length: STOPS + 1 }, ( _, k ) => `<stop offset="${ k / STOPS }" stop-color="${ tone( unit( mix( averaged[ i ], averaged[ i + 1 ], k / STOPS ) ), sun ) }" />` ).join( '' );
		return `<linearGradient id="blend${ i }" gradientUnits="userSpaceOnUse" x1="${ f( a[ 0 ] ) }" y1="${ f( a[ 1 ] ) }" x2="${ f( b[ 0 ] ) }" y2="${ f( b[ 1 ] ) }">${ stops }</linearGradient>`;

	} );

	const shaft = ( from, n, length, opts ) => arrow( ...from, from[ 0 ] + n[ 0 ] * length, from[ 1 ] - n[ 1 ] * length, opts );
	const along = ( i, side ) => mix( at( corners[ i ] ), at( corners[ i + side ] ), 0.1 ); // a copy of a vertex, a little along its face
	const pick = at( corners[ PICK ] ), lamp = [ cx + Math.cos( SUN ) * 520, cy - Math.sin( SUN ) * 520 ];

	d.add(
		`<defs>${ gradients.join( '' ) }</defs>`,
		group( 'dome', [
			group( 'lamp', [
				...Array.from( { length: 8 }, ( _, i ) => line( lamp[ 0 ] + Math.cos( i * Math.PI / 4 ) * 40, lamp[ 1 ] + Math.sin( i * Math.PI / 4 ) * 40, lamp[ 0 ] + Math.cos( i * Math.PI / 4 ) * 58, lamp[ 1 ] + Math.sin( i * Math.PI / 4 ) * 58, { stroke: C.ink, sw: 6 } ) ),
				circle( ...lamp, 28, { fill: C.ink } ),
			] ),
			path( `M ${ f( cx + r ) } ${ cy } A ${ r } ${ r } 0 0 0 ${ f( cx - r ) } ${ cy }`, { id: 'curve', stroke: C.good, sw: 6, dash: '6 18' } ),
			group( 'faceted', facing.map( ( n, i ) => polygon( band( i ), { fill: tone( n, sun ), stroke: C.ground, sw: 4, 'stroke-linejoin': 'round' } ) ) ),
			group( 'blended', facing.map( ( _, i ) => polygon( band( i ), { fill: `url(#blend${ i })`, stroke: C.ground, sw: 4, 'stroke-linejoin': 'round' } ) ) ),
			group( 'fan', facing.flatMap( ( _, i ) => [ 0.25, 0.5, 0.75 ].map( ( t ) => shaft( mix( at( corners[ i ] ), at( corners[ i + 1 ] ), t ), unit( mix( averaged[ i ], averaged[ i + 1 ], t ) ), 70, { stroke: C.sun, sw: 4, head: 14, opacity: 0.7 } ) ) ) ),
			group( 'own', [
				corners.flatMap( ( _, i ) => [ - 1, 1 ].filter( ( side ) => facing[ i + ( side - 1 ) / 2 ] !== undefined ).map( ( side ) => [
					shaft( along( i, side ), facing[ i + ( side - 1 ) / 2 ], 110, { stroke: C.bounce, sw: 7, head: 20 } ),
					circle( ...along( i, side ), 12, { fill: C.bounce, stroke: C.ground, sw: 4 } ),
				] ) ),
			] ),
			group( 'two', [ - 1, 0 ].map( ( k ) => shaft( pick, facing[ PICK + k ], 150, { stroke: C.bounce, sw: 7, head: 20 } ) ) ),
			group( 'shared', corners.map( ( p, i ) => [ shaft( at( p ), averaged[ i ], 110, { stroke: C.sun, sw: 8, head: 22 } ), circle( ...at( p ), 13, { fill: C.sun, stroke: C.ground, sw: 4 } ) ] ) ),
			circle( ...at( corners[ PICK ], 1 - thick / r / 2 ), 62, { id: 'ring', fill: 'none', stroke: C.ink, sw: 6 } ),
			label( cx, 1150, 'blended', { id: 'say-blended', fill: C.sun } ),
			label( cx, 1150, 'average of two faces', { id: 'say-average', fill: C.sun } ),
			label( cx, 1150, 'one copy per face', { id: 'say-own', fill: C.bounce } ),
		] ),
	);

	// the cube again, larger: its corners, and then its vertices
	const big = drawCube( 540, 800, 168 );

	d.add( group( 'cube', [
		big.faces,
		group( 'corners', big.corners ), group( 'copies', [ big.copies, big.normals ] ),
		label( 300, 1170, '8 corners', { id: 'eight', fill: C.sun, size: 52 } ), label( 760, 1170, '24 vertices', { id: 'twentyfour', fill: C.bounce, size: 52 } ),
	] ) );

	const triangles = d.cue( 'Both are flat' ), difference = d.cue( 'The difference' ), stores = d.cue( 'Every vertex stores' ), across = d.cue( 'across each triangle' ), smoothly = d.cue( 'so the lighting' );
	const average = d.cue( 'Average the normals' ), own = d.cue( 'Give each face' ), why = d.cue( 'That is why' );
	const fade = { duration: 0.35 };

	tl.set( '#wire, #both, #dome, #blended, #curve, #fan, #own, #two, #shared, #ring, #say-blended, #say-average, #say-own, #cube, #corners, #copies, #eight, #twentyfour', { opacity: 0 }, 0 );

	tl.to( '#wire, #both', { opacity: 1, ...fade }, triangles );
	tl.to( '.word', { opacity: 0, ...fade }, triangles );

	// the cross-section, faceted, and a direction at each vertex
	tl.to( '#first', { opacity: 0, ...fade }, difference );
	tl.to( '#dome', { opacity: 1, ...fade }, difference + 0.3 );
	tl.to( '#shared', { opacity: 1, ...fade }, stores );
	tl.to( '#fan, #say-blended', { opacity: 1, ...fade }, across );
	tl.to( '#blended', { opacity: 1, duration: 0.8 }, smoothly );
	tl.to( '#curve', { opacity: 1, ...fade }, d.cue( 'as if the surface' ) );

	// one vertex: its normal is the average of those of its two faces
	tl.to( '#fan, #curve, #say-blended', { opacity: 0, ...fade }, average - 0.3 );
	tl.to( '#two, #say-average', { opacity: 1, ...fade }, average );
	tl.to( '#ring', { opacity: 1, ...fade }, d.cue( 'and the edge disappears' ) );

	// a copy of each vertex for each face
	tl.to( '#two, #shared, #say-average, #ring', { opacity: 0, ...fade }, own - 0.2 );
	tl.to( '#own, #say-own', { opacity: 1, ...fade }, own );
	tl.to( '#blended', { opacity: 0, duration: 0.8 }, d.cue( 'with its own normal' ) );
	tl.to( '#ring', { opacity: 1, ...fade }, d.cue( 'and the edge stays sharp' ) );

	// the cube
	tl.to( '#dome', { opacity: 0, ...fade }, why - 0.3 );
	tl.to( '#cube', { opacity: 1, ...fade }, why );
	tl.to( '#corners, #eight', { opacity: 1, ...fade }, d.cue( 'eight corners' ) );
	tl.to( '#corners', { opacity: 0, ...fade }, d.cue( 'but twenty-four' ) );
	tl.to( '#copies, #twentyfour', { opacity: 1, ...fade }, d.cue( 'but twenty-four' ) );

	// back to the first picture
	tl.to( '#cube', { opacity: 0, ...fade }, d.end );
	tl.set( '#wire, #both', { opacity: 0 }, d.end );
	tl.set( '.word', { opacity: 1 }, d.end );
	tl.to( '#first', { opacity: 1, ...fade }, d.end + 0.2 );

}
