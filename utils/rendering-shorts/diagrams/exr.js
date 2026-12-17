// An EXR file, computed on a small rendered scene (a lit sphere in front of a sky with a sun; orthographic, one ray
// through each pixel). Every value is rounded to a 16-bit half float, and the sun stays thousands of times above
// white. The channels are fanned out as layers: colour, alpha (the coverage of the sphere), depth and normals. Then
// the file as a container: compression methods of OpenEXR, each marked lossless or lossy (PXR24 is lossless only for
// half floats and integers), and two tools, one of which does not read them all. The last bars, against Ultra HDR and
// JPEG XL, are illustrative, not measured. Below, the spec card of the image-format shorts.

import { C, AREA, group, path, rect, text } from '../shared/draw.js';

const N = 8, CELL = 30, SIDE = N * CELL, FX = 100, FY = 760, DX = 165, DY = - 45; // the layers, the first in front
const SUN = [ 6, 1 ], BALL = { x: 4, y: 5, r: 2.6 }, FAR = 10;
const LIGHT = [ 0.55, 0.6, 0.58 ].map( ( v, _, a ) => v / Math.hypot( ...a ) );

// the methods: 1 is lossless, 0 is lossy, 0.5 is lossless for some pixel types only; and whether the second tool reads it
const METHODS = [[ 'none', 1, true ], [ 'RLE', 1, true ], [ 'ZIP', 1, true ], [ 'PIZ', 1, true ], [ 'PXR24', 0.5, true ], [ 'B44', 0, false ], [ 'DWAA', 0, false ]];
const SIZES = [[ 'EXR', 1 ], [ 'Ultra HDR', 0.16 ], [ 'JPEG XL', 0.12 ]]; // illustrative

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( encode( Math.min( 1, Math.max( 0, v ) ) ) * 255 ) ).join( ',' ) })`;

// the nearest half float: eleven bits of precision, down to 2^-14, up to 65504
function half( v ) {

	if ( v === 0 ) return 0;

	const step = 2 ** ( Math.max( - 14, Math.floor( Math.log2( Math.abs( v ) ) ) ) - 10 );

	return Math.max( - 65504, Math.min( 65504, Math.round( v / step ) * step ) );

}

// The spec card of the image-format shorts: four chips, each a label and its value.
function card( chips ) {

	const W = 213, Y = 1080, H = 120;

	return chips.map( ( [ key, label, value, ok ], i ) => {

		const x = AREA.x + i * ( W + 16 );

		return [
			rect( x, Y, W, H, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
			text( x + W / 2, Y + 46, label, { size: 34, weight: 700, anchor: 'middle', fill: C.dim } ),
			text( x + W / 2, Y + 98, value, { id: 'v-' + key, size: 38, weight: 700, anchor: 'middle', fill: ok ? C.good : C.warn } ),
		];

	} );

}

export default function ( d ) {

	const { tl } = d;

	// the render: for each pixel its colour in linear light, its alpha, its depth and its normal, as half floats
	const pixels = Array.from( { length: N * N }, ( _, i ) => {

		const x = i % N, y = Math.floor( i / N ), dx = ( x + 0.5 - BALL.x ) / BALL.r, dy = ( BALL.y - y - 0.5 ) / BALL.r, d2 = dx * dx + dy * dy;

		if ( d2 < 1 ) {

			const normal = [ dx, dy, Math.sqrt( 1 - d2 ) ], lit = 0.12 + 0.88 * Math.max( 0, normal[ 0 ] * LIGHT[ 0 ] + normal[ 1 ] * LIGHT[ 1 ] + normal[ 2 ] * LIGHT[ 2 ] );
			return { colour: [ 0.85, 0.3, 0.2 ].map( ( v ) => half( v * lit ) ), alpha: 1, depth: half( FAR - normal[ 2 ] * BALL.r ), normal: normal.map( half ) };

		}

		const sky = x === SUN[ 0 ] && y === SUN[ 1 ] ? [ 4200, 3900, 3200 ] : [ 0.1 + 0.064 * y, 0.25 + 0.064 * y, 0.75 + 0.02 * y ];
		return { colour: sky.map( half ), alpha: 0, depth: half( FAR ), normal: [ 0, 0, 0 ] };

	} );

	const sun = pixels[ SUN[ 1 ] * N + SUN[ 0 ] ].colour, most = Math.max( ...sun );

	if ( most < 2000 || most > 65504 || pixels.filter( ( p ) => Math.max( ...p.colour ) > 1 ).length !== 1 ) throw new Error( 'exr: the sun is not thousands of times brighter than white.' );
	if ( pixels.some( ( p ) => p.alpha === 1 && Math.abs( Math.hypot( ...p.normal ) - 1 ) > 1e-3 ) ) throw new Error( 'exr: a normal does not survive a half float.' );

	// the layers, the last drawn in front
	const grey = ( v ) => [ v, v, v ];
	const LAYERS = [
		[ 'colour', ( p ) => css( p.colour ) ],
		[ 'alpha', ( p ) => css( grey( p.alpha ) ) ],
		[ 'depth', ( p ) => css( grey( p.alpha * ( 0.08 + 0.92 * ( FAR - p.depth ) / BALL.r ) ** 2 ) ) ],
		[ 'normals', ( p ) => css( p.normal.map( ( v ) => p.alpha * ( v * 0.5 + 0.5 ) ** 2.2 ) ) ],
	];
	const lx = ( k ) => FX + k * DX, ly = ( k ) => FY + k * DY;

	d.add(
		LAYERS.map( ( [ , fill ], k ) => group( 'L' + k, [
			rect( lx( k ), ly( k ), SIDE, SIDE, { fill: C.ground } ),
			pixels.map( ( p, i ) => rect( lx( k ) + i % N * CELL, ly( k ) + Math.floor( i / N ) * CELL, CELL + 0.6, CELL + 0.6, { fill: fill( p ) } ) ),
			rect( lx( k ), ly( k ), SIDE, SIDE, { stroke: C.ink, sw: 4 } ),
			k === 0 ? rect( lx( 0 ) + SUN[ 0 ] * CELL, ly( 0 ) + SUN[ 1 ] * CELL, CELL, CELL, { stroke: C.sun, sw: 5 } ) : '',
		] ) ).reverse(),
		LAYERS.map( ( [ name ], k ) => text( lx( k ) + ( k === 0 ? 120 : 165 ), ly( k ) + SIDE + 46, name, { id: 'n' + k, size: 38, weight: 700, anchor: 'middle', fill: k === 0 ? C.ink : C.bounce } ) ),
		text( 915, 800, '+ …', { id: 'more', size: 64, weight: 700, anchor: 'middle', fill: C.bounce } ),
	);

	// the sun, as the numbers of the file
	const PX = 490, LETTERS = [ '#ff7a6b', '#7dfc8a', '#7ab0ff' ];

	d.add( group( 'floats', [
		group( 'fbox', sun.map( ( v, k ) => [
			rect( PX + k * 172, 660, 155, 130, { fill: C.panel, stroke: C.edge, sw: 5, rx: 12 } ),
			text( PX + k * 172 + 77, 706, 'RGB'[ k ], { size: 38, weight: 700, anchor: 'middle', fill: LETTERS[ k ] } ),
			text( PX + k * 172 + 77, 766, v, { size: 40, weight: 700, mono: true, anchor: 'middle' } ),
		] ) ),
		group( 'read', [
			text( PX + 230, 900, 1, { id: 'times', size: 60, weight: 700, anchor: 'end', fill: C.sun } ),
			text( PX + 248, 900, '× white', { size: 60, weight: 700, fill: C.sun } ),
			text( PX + 250, 972, 'white = 1', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
		] ),
	] ) );

	// the container: the methods, and what two tools read of them
	const CX = 98, CW = 124, STEP = 127, mid = ( k ) => CX + k * STEP + CW / 2;
	const tick = ( x, y ) => path( `M ${ x - 22 } ${ y } L ${ x - 6 } ${ y + 18 } L ${ x + 24 } ${ y - 20 }`, { stroke: C.good, sw: 9 } );
	const cross = ( x, y ) => path( `M ${ x - 20 } ${ y - 20 } L ${ x + 20 } ${ y + 20 } M ${ x + 20 } ${ y - 20 } L ${ x - 20 } ${ y + 20 }`, { stroke: C.warn, sw: 9, cls: 'miss' } );
	const tool = ( id, y, name, reads ) => group( id, [
		text( AREA.x + 8, y - 54, name, { size: 38, weight: 700, fill: C.dim } ),
		rect( AREA.x, y - 40, AREA.w, 80, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		METHODS.map( ( method, k ) => reads( method ) ? tick( mid( k ), y ) : cross( mid( k ), y ) ),
	] );
	const key = ( id, x, fill, label ) => group( id, [ rect( x, 724, 40, 40, { fill, rx: 6 } ), text( x + 56, 758, label, { size: 38, weight: 700, fill } ) ] );

	d.add(
		group( 'box', [
			rect( AREA.x, 470, AREA.w, 320, { fill: C.ground, stroke: C.sun, sw: 6, rx: 20 } ),
			rect( AREA.x + 24, 464, 150, 62, { fill: C.sun, rx: 10 } ), text( AREA.x + 99, 510, 'EXR', { size: 42, weight: 700, anchor: 'middle', fill: C.ground } ),
			text( AREA.right - 30, 546, 'compression', { id: 'word', size: 40, weight: 700, anchor: 'end', fill: C.dim } ),
			METHODS.map( ( [ name ], k ) => group( 'c' + k, [
				rect( CX + k * STEP, 590, CW, 84, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ),
				text( mid( k ), 644, name, { size: 34, weight: 700, anchor: 'middle' } ),
			] ) ),
			group( 'lossless', [ METHODS.map( ( [ , kind ], k ) => kind > 0 ? rect( CX + k * STEP, 684, CW * kind, 18, { fill: C.good } ) : '' ), key( null, CX, C.good, 'lossless' ) ] ),
			group( 'lossy', [ METHODS.map( ( [ , kind ], k ) => kind < 1 ? rect( CX + k * STEP + CW * kind, 684, CW * ( 1 - kind ), 18, { fill: C.warn } ) : '' ), key( null, CX + 4 * STEP, C.warn, 'lossy' ) ] ),
		] ),
		tool( 'tool0', 888, 'one tool', () => true ), tool( 'tool1', 1020, 'another tool', ( method ) => method[ 2 ] ),
	);

	// the master, and what is delivered
	const BW = AREA.w - 40;

	d.add( group( 'sizes', SIZES.map( ( [ name, part ], k ) => group( 'sz' + k, [
		text( AREA.x + 20, 600 + k * 170, name, { size: 46, weight: 700 } ),
		rect( AREA.x + 20, 622 + k * 170, BW * part, 80, { fill: k === 0 ? C.sun : C.good, rx: 8 } ),
	] ) ) ) );

	d.add( card( [[ 'alpha', 'ALPHA', 'yes', true ], [ 'bits', 'BITS', '16 or 32', true ], [ 'hdr', 'HDR', 'linear', true ], [ 'use', 'USED FOR', 'masters', true ]] ) );

	const stored = d.cue( 'Pixels are stored' ), bright = d.cue( 'so a sun' ), alpha = d.cue( 'It has alpha' ), really = d.cue( 'But EXR is really' ), inside = d.cue( 'Inside' ), tools = d.cue( 'not every tool' ), master = d.cue( 'So master in EXR' );
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );
	const chip = ( key, at ) => {

		fade( '#v-' + key, 1, at );
		tl.pulse( '#v-' + key, at, { amount: 1.3 } );

	};

	const FAN = '#L0, #L1, #L2, #L3, #n0, #n1, #n2, #n3, #more';

	tl.set( '#L0', { svgOrigin: `${ FX } ${ FY + SIDE }` }, 0 );
	tl.set( '#floats, #box, #tool0, #tool1, #sizes', { opacity: 0 }, 0 );
	fade( '#v-alpha, #v-bits, #v-hdr, #v-use', 0, 1.8 );

	// floats in linear light: the sun
	fade( '#L1, #L2, #L3, #n0, #n1, #n2, #n3, #more', 0, stored - 0.3 );
	tl.to( '#L0', { scale: 1.5, duration: 0.5, ease: 'power2.inOut' }, stored - 0.1 );
	tl.set( '#read', { opacity: 0 }, stored );
	fade( '#floats', 1, d.cue( 'floating point numbers' ) );
	chip( 'bits', d.cue( 'floating point numbers' ) + 0.3 );
	chip( 'hdr', d.cue( 'in linear light' ) + 0.3 );
	fade( '#read', 1, bright );
	tl.count( '#times', bright + 0.2, 1, most, { duration: 1.4 } );

	// alpha, and more channels
	fade( '#floats', 0, alpha - 0.4 );
	tl.to( '#L0', { scale: 1, duration: 0.4, ease: 'power2.inOut' }, alpha - 0.4 );
	fade( '#n0', 1, alpha );
	fade( '#L1, #n1', 1, alpha );
	chip( 'alpha', alpha + 0.3 );
	fade( '#L2, #n2', 1, d.cue( 'depth' ) );
	fade( '#L3, #n3', 1, d.cue( 'normals' ) );
	fade( '#more', 1, d.cue( 'render passes' ) );

	// a container of compression methods
	fade( FAN, 0, really - 0.3 );
	tl.set( '#word, #c0, #c1, #c2, #c3, #c4, #c5, #c6, #lossless, #lossy', { opacity: 0 }, really - 0.1 );
	fade( '#box', 1, really );
	fade( '#word', 1, inside );
	tl.to( '#c0, #c1, #c2, #c3, #c4, #c5, #c6', { opacity: 1, duration: 0.25, stagger: 0.15 }, d.cue( 'many different' ) );
	fade( '#lossless', 1, d.cue( 'some lossless' ) );
	fade( '#lossy', 1, d.cue( 'some lossy' ) );
	fade( '#tool0', 1, tools );
	fade( '#tool1', 1, tools + 0.5 );
	tl.pulse( '.miss', d.cue( 'reads every one' ) + 0.3, { amount: 1.3 } );

	// master in EXR, deliver something smaller
	fade( '#box, #tool0, #tool1', 0, master - 0.3 );
	tl.set( '#sz1, #sz2', { opacity: 0 }, master - 0.1 );
	fade( '#sizes', 1, master );
	chip( 'use', master + 0.4 );
	fade( '#sz1', 1, d.cue( 'Ultra HDR' ) );
	fade( '#sz2', 1, d.cue( 'JPEG XL' ) );

	// back to the first picture
	fade( '#sizes', 0, d.end - 0.2 );
	fade( FAN, 1, d.end + 0.1 );

}
