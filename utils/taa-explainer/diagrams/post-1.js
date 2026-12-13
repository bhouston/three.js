// Deferred shading: the material data of the frame in a stack of screen-sized buffers, lit afterwards. With MSAA every buffer is several times its size.

import { C, SAFE, arrow, circle, group, polygon, text } from '../shared/draw.js';
import { render, view } from '../shared/taa2d.js';

const W = 32, H = 18, S = 2; // pixels, and pixels per unit of the scene

// a floor, a box, a roof and a ball, each with what a G-buffer holds: [ albedo, normal (as a colour), depth, roughness ]
const shapes = [
	{ points: [[ - 1, 6.2 ], [ 17, 6.2 ], [ 17, 10 ], [ - 1, 10 ]], layers: [[ 0.36, 0.4, 0.46 ], [ 0.5, 1, 0.5 ], 0.5, 0.85 ] },
	{ points: [[ 1.6, 3.2 ], [ 6.4, 3.2 ], [ 6.4, 7.4 ], [ 1.6, 7.4 ]], layers: [[ 0.3, 0.75, 0.9 ], [ 0.5, 0.5, 1 ], 0.3, 0.35 ] },
	{ points: [[ 0.8, 3.2 ], [ 4, 0.9 ], [ 7.2, 3.2 ]], layers: [[ 0.95, 0.42, 0.37 ], [ 0.5, 0.85, 0.85 ], 0.34, 0.6 ] },
	{ points: Array.from( { length: 12 }, ( _, i ) => [ 11.4 + 2.3 * Math.cos( i * Math.PI / 6 ), 5.4 + 2.3 * Math.sin( i * Math.PI / 6 ) ] ), layers: [[ 1, 0.72, 0.25 ], [ 0.85, 0.5, 0.85 ], 0.18, 0.15 ] },
];
const sky = [[ 0.1, 0.12, 0.16 ], [ 0.16, 0.16, 0.22 ], 0.95, 1 ];
const grey = ( value ) => Array.isArray( value ) ? value : [ value, value, value ];

// one buffer of the G-buffer: the scene rendered with that property as its colour, one sample at the centre of each pixel
const buffer = ( k ) => render( { background: grey( sky[ k ] ), shapes: shapes.map( ( shape ) => ( { points: shape.points.map( ( [ x, y ] ) => [ x * S, y * S ] ), color: grey( shape.layers[ k ] ) } ) ) }, W, H );
const names = [ 'albedo', 'normals', 'depth', 'roughness' ], buffers = names.map( ( _, k ) => buffer( k ) );

// the lights, in pixels and a little in front of the picture, and the frame lit from the buffers alone
const lights = [[ 8.6, 1.6 ], [ 2.2, 8.2 ], [ 14.6, 2.6 ], [ 6.8, 5.2 ], [ 13.8, 8.3 ]];

const lit = ( list ) => buffers[ 0 ].map( ( row, j ) => row.map( ( albedo, i ) => {

	const n = buffers[ 1 ][ j ][ i ].map( ( v ) => v * 2 - 1 );
	let sum = 0.1;

	for ( const [ lx, ly ] of list ) {

		const l = [ lx - ( i + 0.5 ) / S, - ( ly - ( j + 0.5 ) / S ), 1.5 ], distance = Math.hypot( ...l );
		sum += Math.max( 0, ( n[ 0 ] * l[ 0 ] + n[ 1 ] * l[ 1 ] + n[ 2 ] * l[ 2 ] ) / distance ) * 3.2 / ( 1 + distance * distance / 4 );

	}

	return albedo.map( ( v ) => v * sum );

} ) );

export default function ( d ) {

	const { tl } = d;

	// the stack: each buffer is a sheet seen from above, and behind each are the copies MSAA would add

	const cell = 13, left = 290, top = 300, step = 140, w = W * cell, h = H * cell, v = view( 0, 0, cell );
	const at = ( x, y, k, lift = 0 ) => [ left + x - 0.5 * ( y - h ), top + k * step + 0.45 * y - lift ];
	const sheet = ( k, lift, opts ) => polygon( [ at( 0, 0, k, lift ), at( w, 0, k, lift ), at( w, h, k, lift ), at( 0, h, k, lift ) ], opts );

	d.add( names.map( ( name, k ) => [
		[ 3, 2, 1 ].map( ( i ) => sheet( k, i * 11, { fill: '#4a2420', stroke: C.warn, 'stroke-width': 2.5, class: 'more' } ) ),
		group( null, [
			group( null, v.image( buffers[ k ] ), { transform: `matrix(1,0,-0.5,0.45,${ at( 0, 0, k )[ 0 ] },${ at( 0, 0, k )[ 1 ] })` } ),
			sheet( k, 0, { fill: 'none', stroke: C.dim, 'stroke-width': 2 } ),
			text( SAFE.x, top + k * step + 70, name, { size: 30, weight: 700 } ),
		], { cls: 'layer' } ),
	] ) );

	const note = top + 3 * step + 0.45 * h + 52;

	d.add( text( left, note, [ 'MSAA  ', [ '× samples per pixel', C.warn ]], { id: 'times', size: 36, weight: 900 } ) );

	// the lighting pass reads the stack

	const lc = 20, lx = SAFE.right - W * lc, ly = 330, out = view( lx, ly, lc );

	d.add( group( 'pass', [
		arrow( left + w + 150, ly + H * lc / 2, lx - 40, ly + H * lc / 2, { id: 'then', stroke: C.dim, sw: 4, head: 20 } ),
		out.image( lit( lights.slice( 0, 1 ) ), { id: 'one' } ), out.image( lit( lights ), { id: 'many' } ),
		lights.map( ( [ x, y ], i ) => circle( out.X( x * S ), out.Y( y * S ), 11, { fill: C.sun, stroke: C.ground, sw: 3, cls: i === 0 ? 'first' : 'light' } ) ),
		text( lx, ly + H * lc + 44, 'lit afterwards', { id: 'pass-name', size: 30, fill: C.dim } ),
	] ) );

	d.add( group( 'consoles', [
		text( lx + W * lc / 2, 820, 'PlayStation 3 · Xbox 360', { size: 44, weight: 900, anchor: 'middle' } ),
		text( lx + W * lc / 2, 872, 'mostly without MSAA', { id: 'verdict', size: 34, weight: 700, fill: C.warn, anchor: 'middle' } ),
	] ) );

	d.add( text( SAFE.x, 230, 'Deferred shading', { id: 'head', size: 52, weight: 900 } ) );

	// the timeline

	tl.show( '#head', d.cue( 'deferred shading' ), { x: - 24 } );
	tl.show( '.layer', d.cue( 'write all the material data' ), { stagger: 0.35, y: - 20 } );

	const light = d.cue( 'light it afterwards' );

	tl.show( '#then, #one, .first, #pass-name', light ).set( '#many', { opacity: 0 }, 0 );
	tl.show( '.light', d.cue( 'many lights' ), { stagger: 0.15, scale: 0.3 } ).to( '#many', { opacity: 1, duration: 0.8 }, d.cue( 'many lights' ) );

	const bad = d.cue( 'terrible for MSAA' );

	tl.to( '#pass', { opacity: 0.35, duration: 0.4 }, bad );
	tl.show( '.more', d.cue( 'every one of those buffers' ), { stagger: 0.06, y: 10 } ).show( '#times', d.cue( 'several samples per pixel' ), { x: - 16 } );
	tl.show( '#consoles', d.cue( 'PlayStation 3' ) ).set( '#verdict', { opacity: 0 }, 0 ).to( '#verdict', { opacity: 1, duration: 0.4 }, d.cue( 'went without it' ) );

}
