// A material as a graph of nodes (a texture and a noise, multiplied, wired into a surface shader) stored in a file,
// and two renderers that each generate their own shader from it (drawn as abstract blocks) and render the same sphere.
// The graph is evaluated once, patch by patch of a sphere in an orthographic view (a checker texture, value noise, a
// diffuse lobe and a GGX highlight), and both renderers draw that result. The opening is the same inputs read by a
// tool with other conventions (a second decode of the texture, its own noise, a Blinn-Phong highlight): the spheres
// are checked to differ.

import { C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const LON = 12, LAT = 10, R = 95, CY = 990, XA = 410, XB = 880; // the patches of a sphere, and where the two are drawn
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ], unit = ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) );
const LIGHT = unit( [ - 0.5, 0.6, 0.62 ] ), VIEW = [ 0, 0, 1 ], HALF = unit( LIGHT.map( ( v, k ) => v + VIEW[ k ] ) );
const ROUGHNESS = 0.35;

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const point = ( i, j ) => {

	const lon = ( i / LON - 0.5 ) * Math.PI, lat = ( j / LAT - 0.5 ) * Math.PI;
	return [ Math.sin( lon ) * Math.cos( lat ), Math.sin( lat ), Math.cos( lon ) * Math.cos( lat ) ];

};

// the nodes
const texture = ( u, v ) => ( Math.floor( u * 6 ) + Math.floor( v * 5 ) ) % 2 === 0 ? [ 0.8, 0.22, 0.12 ] : [ 0.92, 0.7, 0.38 ];
const multiply = ( colour, factor ) => colour.map( ( v ) => v * factor );

function valueNoise( seed ) {

	const random = mulberry32( seed ), lattice = Array.from( { length: 49 }, random ), smooth = ( t ) => t * t * ( 3 - 2 * t );

	return ( u, v ) => {

		const x = u * 5, y = v * 5, i = Math.floor( x ), j = Math.floor( y ), s = smooth( x - i ), t = smooth( y - j ), at = ( a, b ) => lattice[ b * 7 + a ];
		return ( at( i, j ) * ( 1 - s ) + at( i + 1, j ) * s ) * ( 1 - t ) + ( at( i, j + 1 ) * ( 1 - s ) + at( i + 1, j + 1 ) * s ) * t;

	};

}

// the surface shader: a diffuse lobe and a GGX highlight
function surface( base, normal ) {

	const nl = Math.max( 0, dot( normal, LIGHT ) ), nh = Math.max( 0, dot( normal, HALF ) ), a2 = ROUGHNESS ** 4;
	const highlight = 0.04 * nl * a2 / ( Math.PI * ( nh * nh * ( a2 - 1 ) + 1 ) ** 2 );

	return base.map( ( v ) => v * ( 0.1 + 0.9 * nl ) + highlight );

}

// the same inputs, by the conventions of another tool
function other( base, normal ) {

	const nl = Math.max( 0, dot( normal, LIGHT ) ), nh = Math.max( 0, dot( normal, HALF ) );

	return base.map( ( v ) => v ** 2.2 * ( 0.1 + 0.9 * nl ) + 0.5 * nh ** 6 );

}

// a sphere of patches, each the colour a graph gives at its middle
function evaluate( noise, shader ) {

	const colours = [];

	for ( let j = 0; j < LAT; j ++ ) for ( let i = 0; i < LON; i ++ ) {

		const u = ( i + 0.5 ) / LON, v = ( j + 0.5 ) / LAT;
		colours.push( shader( multiply( texture( u, v ), 0.45 + 0.55 * noise( u, v ) ), point( i + 0.5, j + 0.5 ) ).map( ( c ) => encode( Math.min( 1, c ) ) ) );

	}

	return colours;

}

export default function ( d ) {

	const { tl } = d;

	const graph = evaluate( valueNoise( 5 ), surface ), mismatch = evaluate( valueNoise( 23 ), other );
	const apart = graph.reduce( ( sum, c, i ) => sum + c.reduce( ( s, v, k ) => s + Math.abs( v - mismatch[ i ][ k ] ), 0 ), 0 ) / ( 3 * graph.length );

	if ( apart < 0.08 ) throw new Error( `materialx: the two tools are only ${ apart.toFixed( 3 ) } apart.` );

	const sphere = ( id, cx, colours ) => group( id, [
		colours.map( ( c, n ) => {

			const i = n % LON, j = Math.floor( n / LON ), fill = `rgb(${ c.map( ( v ) => Math.round( v * 255 ) ).join( ',' ) })`;
			return polygon( [ point( i, j ), point( i + 1, j ), point( i + 1, j + 1 ), point( i, j + 1 ) ].map( ( [ x, y ] ) => [ cx + R * x, CY - R * y ] ), { fill, stroke: fill, sw: 1.5, 'stroke-linejoin': 'round' } );

		} ),
		circle( cx, CY, R, { fill: 'none', stroke: C.ink, sw: 4 } ),
	] );

	// the file, and the graph in it
	const node = ( id, x, y, w, h, lines, stroke ) => group( id, [
		rect( x, y, w, h, { fill: C.panel, stroke, sw: 5, rx: 12 } ),
		lines.map( ( label, k ) => text( x + w / 2, y + h / 2 + 13 + ( k - ( lines.length - 1 ) / 2 ) * 44, label, { size: 36, weight: 700, anchor: 'middle' } ) ),
	] );
	const wire = ( id, x1, y1, x2, y2 ) => group( id, [
		path( `M ${ x1 } ${ y1 } C ${ ( x1 + x2 ) / 2 } ${ y1 } ${ ( x1 + x2 ) / 2 } ${ y2 } ${ x2 } ${ y2 }`, { stroke: C.ink, sw: 5 } ),
		circle( x1, y1, 9, { fill: C.ink } ), circle( x2, y2, 9, { fill: C.ink } ),
	] );

	d.add( group( 'file', [
		rect( 90, 600, 900, 252, { fill: C.ground, 'fill-opacity': 0.6, stroke: C.sun, sw: 6, rx: 20 } ),
		group( 'tag', [ rect( 114, 594, 170, 62, { fill: C.sun, rx: 10 } ), text( 199, 640, '.mtlx', { size: 42, weight: 700, anchor: 'middle', fill: C.ground } ) ] ),
		wire( 'w0', 295, 707, 375, 738 ), wire( 'w1', 295, 797, 375, 768 ), wire( 'w2', 565, 753, 650, 753 ),
		node( 'n-tex', 115, 672, 180, 70, [ 'texture' ], C.bounce ),
		node( 'n-noise', 115, 762, 180, 70, [ 'noise' ], C.bounce ),
		node( 'n-mul', 375, 718, 190, 70, [ 'multiply' ], C.dim ),
		node( 'n-surf', 650, 683, 200, 140, [ 'surface', 'shader' ], C.sun ),
		group( 'code', [
			rect( 872, 690, 96, 126, { fill: C.panel, stroke: C.edge, sw: 5, rx: 10 } ),
			[ 56, 40, 60, 34 ].map( ( w, k ) => rect( 886, 706 + k * 26, w, 12, { fill: C.dim, rx: 4 } ) ),
			line( 866, 822, 974, 684, { stroke: C.warn, sw: 9 } ),
		] ),
	] ) );

	// the shader each renderer generates, as a block that is its own, and what it renders
	const block = ( x, fill, bars ) => [
		rect( x, 920, 140, 140, { fill: C.panel, stroke: fill, sw: 5, rx: 12 } ),
		bars.map( ( [ indent, w ], k ) => rect( x + 18 + indent, 940 + k * 26, w, 14, { fill, rx: 5 } ) ),
	];

	d.add(
		group( 'down', [ arrow( 170, 858, 170, 912, { stroke: C.ink, sw: 6, head: 20 } ), arrow( 640, 858, 640, 912, { stroke: C.ink, sw: 6, head: 20 } ) ] ),
		group( 'blocks', [
			block( 100, C.sun, [[ 0, 70 ], [ 16, 80 ], [ 16, 50 ], [ 0, 96 ], [ 0, 40 ]] ),
			block( 570, C.bounce, [[ 0, 100 ], [ 0, 44 ], [ 30, 60 ], [ 30, 74 ], [ 0, 64 ]] ),
		] ),
		group( 'flow', [ arrow( 252, CY, 304, CY, { stroke: C.ink, sw: 6, head: 20 } ), arrow( 722, CY, 774, CY, { stroke: C.ink, sw: 6, head: 20 } ) ] ),
		sphere( 'sph-a', XA, graph ), sphere( 'sph-b', XB, graph ), sphere( 'bad', XB, mismatch ),
		group( 'look', [ arrow( 540, 858, 540, 884, { stroke: C.ink, sw: 6, head: 20 } ), sphere( null, 540, graph ) ] ),
		text( 538, CY + 24, '=', { id: 'eq', size: 72, weight: 900, anchor: 'middle', fill: C.good } ),
		text( 538, CY + 24, '≠', { id: 'ne', size: 72, weight: 900, anchor: 'middle', fill: C.warn } ),
		text( 300, 1150, 'path tracer', { id: 'lab-a', size: 40, weight: 700, anchor: 'middle', fill: C.sun } ),
		text( 770, 1150, 'real time', { id: 'lab-b', size: 40, weight: 700, anchor: 'middle', fill: C.bounce } ),
	);

	// the opening: one material, and two tools
	d.add(
		group( 'src', [ rect( 340, 640, 400, 110, { fill: C.panel, stroke: C.ink, sw: 5, rx: 14 } ), text( 540, 710, 'one material', { size: 46, weight: 700, anchor: 'middle' } ) ] ),
		group( 'split', [ arrow( 440, 756, 180, 910, { stroke: C.ink, sw: 6, head: 20 } ), arrow( 640, 756, 640, 912, { stroke: C.ink, sw: 6, head: 20 } ) ] ),
	);

	const on = ( selector, at, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const because = d.cue( 'because every renderer' ), standard = d.cue( 'MaterialX is' ), stores = d.cue( 'The file stores' ), each = d.cue( 'Each renderer' ), also = d.cue( 'It also defines' );

	tl.set( '#src, #split, #bad, #ne, #code, #look', { opacity: 0 }, 0 );

	// one material, two looks, two shader languages
	off( '#file, #down, #blocks, #flow, #sph-b, #eq, #lab-a, #lab-b', 0.4 );
	on( '#src, #bad, #ne', 0.6 );
	on( '#split, #blocks, #flow', because );

	// the standard, and the graph it describes
	off( '#src, #split, #bad, #ne, #blocks, #flow, #sph-a', standard - 0.3 );
	tl.set( '#n-tex, #n-noise, #n-mul, #n-surf, #w0, #w1, #w2', { opacity: 0 }, standard - 0.1 );
	on( '#file', standard );
	on( '#n-tex', d.cue( 'textures' ) );
	on( '#n-mul', d.cue( 'math' ) );
	on( '#n-noise', d.cue( 'noise' ) );
	on( '#w0, #w1, #w2', d.cue( 'wired into' ) );
	on( '#n-surf', d.cue( 'surface shader' ) );
	on( '#look', d.cue( 'surface shader' ) + 0.4 );

	// the graph, not code
	tl.pulse( '#tag', stores + 0.2, { amount: 1.15 } );
	on( '#code', d.cue( 'not code' ) );

	// each renderer generates its own shader, and the pictures agree
	off( '#look', each - 0.3 );
	off( '#code', each + 0.8 );
	on( '#down, #blocks', each );
	tl.pulse( '#blocks', d.cue( 'its own shader from' ), { amount: 1.05 } );
	on( '#flow, #sph-a, #lab-a', d.cue( 'an offline path tracer' ) );
	on( '#sph-b, #lab-b', d.cue( 'a real time engine' ) );

	// standard surface models: the same inputs, the same picture
	tl.pulse( '#n-surf', also + 0.6, { amount: 1.08 } );
	on( '#eq', d.cue( 'the same inputs' ) );

}
