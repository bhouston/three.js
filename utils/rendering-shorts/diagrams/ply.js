// A scan of a torus as a point cloud: where the rays of a scanner in front of it, a grid of them with a seeded
// jitter, first meet the surface, each with a position, a colour (a pattern on the surface, shaded), a normal and a confidence (how squarely the
// scanner saw it). Under it the PLY file as a table: the header declares the elements (vertex, face), the properties
// of each as columns, and their types; the rows of data follow, three points of the cloud. Then the same points as
// splats, discs in the surface, and the numbers a point of the usual Gaussian splat file carries, counted.

import { C, circle, group, line, rect, text } from '../shared/draw.js';

function mulberry32( seed ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];

// a torus about the y axis, seen from in front and above: the view turns it about x
const MAJOR = 1, MINOR = 0.36, TILT = 38 * Math.PI / 180, COS = Math.cos( TILT ), SIN = Math.sin( TILT );
const toView = ( [ x, y, z ] ) => [ x, y * COS - z * SIN, y * SIN + z * COS ]; // a larger z is farther
const fromView = ( [ x, y, z ] ) => [ x, y * COS + z * SIN, - y * SIN + z * COS ];
const distance = ( [ x, y, z ] ) => Math.hypot( Math.hypot( x, z ) - MAJOR, y ) - MINOR;
const AWAY = fromView( [ 0, 0, 1 ] ), LIGHT = [ - 0.45, 0.75, - 0.5 ].map( ( v, _, a ) => v / Math.hypot( ...a ) );

// the scanner sends a ray for every cell of a grid, a little off its centre, and keeps where it first meets the surface
const random = mulberry32( 7 ), POINTS = [], PITCH = 0.132;

for ( let row = - 8; row <= 8; row ++ ) for ( let col = - 12; col <= 12; col ++ ) {

	const origin = fromView( [ ( col + ( row & 1 ) / 2 + ( random() - 0.5 ) * 0.3 ) * PITCH, ( row + ( random() - 0.5 ) * 0.3 ) * PITCH, - 4 ] );
	let t = 0, p = origin;

	for ( let step = 0; step < 80 && t < 8 && distance( p ) > 1e-4; step ++ ) {

		t += distance( p );
		p = origin.map( ( c, k ) => c + AWAY[ k ] * t );

	}

	if ( distance( p ) > 1e-3 ) continue; // the ray misses

	const ring = Math.hypot( p[ 0 ], p[ 2 ] ), q = ring - MAJOR, n = [ p[ 0 ] / ring * q / MINOR, p[ 1 ] / MINOR, p[ 2 ] / ring * q / MINOR ];
	const u = Math.atan2( p[ 2 ], p[ 0 ] ) + Math.PI, v = Math.atan2( p[ 1 ], q ) + Math.PI, confidence = - dot( n, AWAY ); // how squarely it is seen
	const band = ( Math.floor( u * 4 / Math.PI ) + Math.floor( v * 2 / Math.PI ) ) % 2, base = band ? [ 255, 170, 80 ] : [ 90, 205, 225 ];
	const view = toView( p ), nv = toView( n ), shade = 0.62 + 0.38 * Math.max( 0, dot( nv, LIGHT ) );

	POINTS.push( { view, nv, confidence, color: base.map( ( c ) => Math.round( c * shade ) ) } );

}

if ( POINTS.length < 120 || POINTS.some( ( p ) => p.confidence < 0 ) ) throw new Error( 'ply: the scan is too sparse, or it has a point the scanner cannot see.' );

POINTS.sort( ( a, b ) => a.view[ 0 ] - b.view[ 0 ] );

// the properties of a point of the usual Gaussian splat file
const SPLAT = [[ 'position', 3 ], [ 'normal', 3 ], [ 'colour', 3 + 45 ], [ 'opacity', 1 ], [ 'scale', 3 ], [ 'rotation', 4 ]], NUMBERS = SPLAT.reduce( ( sum, [ , count ] ) => sum + count, 0 );

if ( NUMBERS < 24 ) throw new Error( 'ply: a splat does not carry dozens of numbers.' );

export default function ( d ) {

	const { tl } = d, S = 150, screen = ( [ x, y ] ) => [ 540 + S * x, 722 - S * y ];
	const rgb = ( color ) => `rgb(${ color.join( ',' ) })`;

	// the cloud: plain, coloured, dimmed by confidence, with normals; and the same points as splats
	const at = POINTS.map( ( p ) => screen( p.view ) ), left = Math.min( ...at.map( ( p ) => p[ 0 ] ) ), right = Math.max( ...at.map( ( p ) => p[ 0 ] ) );
	const PICK = POINTS.reduce( ( best, p, i ) => p.view[ 2 ] < POINTS[ best ].view[ 2 ] ? i : best, 0 ); // the nearest point
	const ROWS = [ PICK, Math.floor( POINTS.length / 5 ), Math.floor( POINTS.length * 4 / 5 ) ];

	d.add(
		group( 'sticks', POINTS.map( ( p, i ) => i % 2 ? '' : line( ...at[ i ], at[ i ][ 0 ] + 30 * p.nv[ 0 ], at[ i ][ 1 ] - 30 * p.nv[ 1 ], { stroke: C.ink, sw: 4, opacity: 0.8 } ) ) ),
		POINTS.map( ( _, i ) => circle( ...at[ i ], 8, { fill: C.ink, cls: 'pt' } ) ),
		group( 'colour', POINTS.map( ( p, i ) => circle( ...at[ i ], 9, { fill: rgb( p.color ) } ) ) ),
		group( 'conf', POINTS.map( ( p, i ) => circle( ...at[ i ], 10, { fill: C.ground, opacity: 0.85 * ( 1 - p.confidence ) } ) ) ),
		group( 'splats', POINTS.filter( ( _, i ) => i % 3 === 0 ).map( ( p ) => {

			const [ x, y ] = screen( p.view ), angle = Math.atan2( - p.nv[ 1 ], p.nv[ 0 ] ) * 180 / Math.PI;
			return `<ellipse cx="${ x.toFixed( 1 ) }" cy="${ y.toFixed( 1 ) }" rx="${ ( 30 * Math.max( 0.3, - p.nv[ 2 ] ) ).toFixed( 1 ) }" ry="30" transform="rotate(${ angle.toFixed( 1 ) } ${ x.toFixed( 1 ) } ${ y.toFixed( 1 ) })" fill="${ rgb( p.color ) }" opacity="0.72" />`;

		} ) ),
		circle( ...at[ PICK ], 26, { id: 'ring', fill: 'none', stroke: C.sun, sw: 6 } ),
		line( left, 575, left, 868, { id: 'scan', stroke: C.sun, sw: 6 } ),
	);

	// the file: a header of elements, properties and types, and the rows of data under the properties
	const W = 60, VX = ( c ) => 102 + c * W, FX = 790, Y = { element: 880, property: 938, type: 996, row: ( k ) => 1056 + k * 47 };
	const chip = ( x, y, w, h, label, { fill = C.ground, stroke = C.faint, ink = C.ink, size = 34 } = {} ) => [ rect( x, y, w, h, { fill, stroke, sw: 4, rx: 8 } ), text( x + w / 2, y + h / 2 + size * 0.35, label, { size, weight: 700, anchor: 'middle', fill: ink } ) ];
	const cell = ( x, y, w, fill, opacity = 1 ) => [ rect( x + 3, y, w - 6, 40, { fill: C.panel, rx: 5 } ), rect( x + 3, y, w - 6, 40, { fill, rx: 5, opacity } ) ];
	const width = ( c ) => c === 9 ? 100 : W;

	// what a column holds, for a point: how full its cell is, and of what colour
	const COLUMNS = [
		...[ 0, 1, 2 ].map( ( k ) => ( { name: 'xyz'[ k ], set: 'v', value: ( p ) => [ C.sun, 0.3 + 0.7 * ( p.view[ k ] + 1.5 ) / 3 ] } ) ),
		...[ 0, 1, 2 ].map( ( k ) => ( { name: 'rgb'[ k ], set: 'c', value: ( p ) => [ rgb( [ 0, 0, 0 ].map( ( _, j ) => j === k ? p.color[ k ] : 0 ) ), 1 ] } ) ),
		...[ 0, 1, 2 ].map( ( k ) => ( { name: 'n' + 'xyz'[ k ], set: 'n', value: ( p ) => [ C.bounce, 0.25 + 0.75 * ( p.nv[ k ] + 1 ) / 2 ] } ) ),
		{ name: 'conf', set: 'k', value: ( p ) => [ C.good, 0.2 + 0.8 * p.confidence ] },
	];

	const column = ( c ) => [
		chip( VX( c ), Y.property, width( c ) - 4, 52, COLUMNS[ c ].name ),
		ROWS.map( ( i, k ) => cell( VX( c ), Y.row( k ), width( c ), ...COLUMNS[ c ].value( POINTS[ i ] ) ) ),
	];
	const type = ( x, w, label ) => chip( x, Y.type, w - 4, 46, label, { fill: C.panel, stroke: C.edge, ink: C.dim } );
	const columns = ( set ) => COLUMNS.map( ( _, c ) => c ).filter( ( c ) => COLUMNS[ c ].set === set );

	d.add( group( 'file', [
		rect( 90, 872, 900, 178, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		text( 540, 920, 'header', { size: 44, weight: 700, anchor: 'middle', fill: C.dim } ),
		group( 'elv', chip( VX( 0 ), Y.element, 3 * W - 4, 52, 'vertex', { stroke: C.sun, ink: C.sun } ) ),
		group( 'elf', chip( FX, Y.element, 188, 52, 'face', { stroke: C.sun, ink: C.sun } ) ),
		group( 'pv', columns( 'v' ).map( ( c ) => chip( VX( c ), Y.property, W - 4, 52, COLUMNS[ c ].name ) ) ),
		group( 'pf', chip( FX, Y.property, 188, 52, 'indices' ) ),
		group( 'tv', type( VX( 0 ), 3 * W, 'float' ) ),
		group( 'tf', type( FX, 192, 'list' ) ),
		group( 'dv', columns( 'v' ).map( ( c ) => ROWS.map( ( i, k ) => cell( VX( c ), Y.row( k ), W, ...COLUMNS[ c ].value( POINTS[ i ] ) ) ) ) ),
		group( 'df', ROWS.map( ( _, k ) => [ 0, 1, 2, 3 ].map( ( j ) => [ cell( FX + j * 47, Y.row( k ), 47, j === 0 ? C.dim : C.ink, j === 0 ? 1 : 0.85 ), j === 0 ? text( FX + 23.5, Y.row( k ) + 32, '3', { size: 34, weight: 700, anchor: 'middle', fill: C.ground } ) : '' ] ) ) ),
		group( 'xc', [ columns( 'c' ).map( column ), type( VX( 3 ), 3 * W, 'uchar' ) ] ),
		group( 'xn', [ columns( 'n' ).map( column ), type( VX( 6 ), 3 * W + 100, 'float' ) ] ),
		group( 'xk', columns( 'k' ).map( column ) ),
		rect( 96, Y.row( 0 ) - 5, 652, 50, { id: 'rowhl', stroke: C.sun, sw: 5, rx: 8 } ),
	] ) );

	// text or binary, while the middle of the table is still empty
	d.add( group( 'tb', [ group( 'as-text', chip( 320, 1085, 200, 72, 'text', { size: 40 } ) ), group( 'as-binary', chip( 550, 1085, 200, 72, 'binary', { size: 40 } ) ) ] ) );

	// the numbers of a splat, a cell each
	const FILL = { position: C.sun, normal: C.faint, colour: C.bounce, opacity: C.ink, scale: C.good, rotation: C.good };
	const cells = SPLAT.flatMap( ( [ name, count ] ) => Array.from( { length: count }, () => FILL[ name ] ) ), PER = 21, WIDE = 42;
	const LEGEND = [[ 'position', C.sun ], [ 'colour', C.bounce ], [ 'opacity', C.ink ], [ 'shape', C.good ]];
	let lx = 110;

	d.add( group( 'strip', [
		text( 540, 940, `${ NUMBERS } numbers a splat`, { size: 52, weight: 700, anchor: 'middle' } ),
		cells.map( ( fill, i ) => rect( 99 + ( i % PER ) * WIDE + 3, 972 + Math.floor( i / PER ) * 52, WIDE - 6, 44, { fill, rx: 5, cls: 'num' } ) ),
		LEGEND.map( ( [ name, fill ] ) => {

			const x = lx;
			lx += 62 + name.length * 20 + 40;
			return [ rect( x, 1146, 40, 40, { fill, rx: 6 } ), text( x + 52, 1180, name, { size: 38, weight: 700 } ) ];

		} ),
	] ) );

	const on = ( selector, at, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const scans = d.cue( 'to store 3D scans' ), header = d.cue( 'Its idea' ), data = d.cue( 'Then the data' ), any = d.cue( 'Because you can' ), needs = d.cue( 'whatever each point' );
	const clouds = d.cue( 'So it became' ), splats = d.cue( 'and now for Gaussian' ), dozens = d.cue( 'where every point' );
	const PARTS = '#elv, #elf, #pv, #pf, #tv, #tf, #dv, #df, #xc, #xn, #xk';

	tl.set( '#sticks, #conf, #splats, #ring, #scan, #rowhl, #tb, #strip', { opacity: 0 }, 0 );

	// a scan: the points, as the scanner sweeps across
	off( '#file, #colour, .pt', scans - 0.4 );
	on( '#scan', scans - 0.1 );
	tl.to( '#scan', { x: right - left, duration: 1.2, ease: 'none' }, scans );
	tl.to( '.pt', { opacity: 1, duration: 0.1, stagger: 1.15 / POINTS.length }, scans );
	off( '#scan', scans + 1.2 );
	tl.set( '#scan', { x: 0 }, scans + 1.6 );

	// the header: elements, their properties, the types
	tl.set( PARTS, { opacity: 0 }, header - 0.1 );
	on( '#file', header );
	on( '#elv', d.cue( 'such as vertices' ) );
	on( '#elf', d.cue( 'faces, and lists' ) );
	on( '#pv, #pf', d.cue( 'and lists the properties' ) + 0.3 );
	on( '#tv, #tf', d.cue( 'with their types' ) );

	// the data
	on( '#dv, #df', data );
	on( '#tb', d.cue( 'as text or' ) );
	tl.pulse( '#as-text', d.cue( 'as text or' ) + 0.2 );
	tl.pulse( '#as-binary', d.cue( 'compact binary' ) + 0.2 );

	// any property: colour, normal, confidence
	off( '#tb', any - 0.3 );
	on( '#elf, #pf, #tf, #df', any, 0.3 );
	on( '#ring, #rowhl', needs );
	tl.pulse( '#pv', d.cue( 'position, colour' ), { amount: 1.1 } );
	on( '#xc, #colour', d.cue( 'colour, normal' ) );
	on( '#xn, #sticks', d.cue( 'normal, confidence' ) );
	on( '#xk, #conf', d.cue( 'confidence.' ) );

	// point clouds, and splats
	off( '#ring, #rowhl, #sticks, #conf', clouds );
	off( '.pt, #colour', splats - 0.1 );
	on( '#splats', splats );
	off( '#file', dozens - 0.3 );
	on( '#strip', dozens );
	tl.fromTo( '.num', { opacity: 0 }, { opacity: 1, duration: 0.1, stagger: 0.012, immediateRender: false }, dozens );

	// back to the first picture
	off( '#strip, #splats', d.end - 0.5 );
	on( '#file, .pt, #colour, #elf, #pf, #tf, #df', d.end - 0.4 );

}
