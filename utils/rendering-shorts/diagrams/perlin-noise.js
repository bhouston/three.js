// Perlin's gradient noise as an image of big pixels. First white noise, a random number a pixel; then the lattice, a
// random unit gradient at each corner, and one point: the dot product of each of its four corners' gradients with the
// offset from that corner, blended with the curve 3t² - 2t³. Then octaves: the same noise at twice the frequency and
// half the amplitude, summed. Every image, number and the curve are computed from the one noise function.

import { C, arrow, circle, group, line, path, rect, text, textWidth } from '../shared/draw.js';

const PX = 30, COLS = 27, ROWS = 18, X0 = 135, Y0 = 620, CELL = 270; // the pixels, and the pixels of one cell of the lattice
const OCTAVES = 4;
const LIGHT = [ 247, 243, 234 ], DARK = [ 18, 44, 84 ];

const f = ( v ) => v.toFixed( 1 );

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const fade = ( t ) => t * t * ( 3 - 2 * t );
const mix = ( a, b, t ) => a + ( b - a ) * t;
const shade = ( v ) => `rgb(${ LIGHT.map( ( c, i ) => Math.round( mix( c, DARK[ i ], Math.min( 1, Math.max( 0, v ) ) ) ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d, random = mulberry32( 12 );

	// a shuffled table, and a random unit gradient for each of its entries
	const table = Array.from( { length: 256 }, ( _, i ) => i );

	for ( let i = 255; i > 0; i -- ) {

		const j = Math.floor( random() * ( i + 1 ) );
		[ table[ i ], table[ j ] ] = [ table[ j ], table[ i ] ];

	}

	const gradients = table.map( () => {

		const angle = random() * 2 * Math.PI; return [ Math.cos( angle ), Math.sin( angle ) ];

	} );

	const gradient = ( i, j ) => gradients[ table[ ( i + table[ j & 255 ] ) & 255 ] ];

	// the four dot products of a point, and their blend
	function parts( x, y ) {

		const i = Math.floor( x ), j = Math.floor( y ), u = x - i, v = y - j;
		const dots = [[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ]].map( ( [ a, b ] ) => {

			const g = gradient( i + a, j + b ); return g[ 0 ] * ( u - a ) + g[ 1 ] * ( v - b );

		} );

		return { dots, value: mix( mix( dots[ 0 ], dots[ 1 ], fade( u ) ), mix( dots[ 2 ], dots[ 3 ], fade( u ) ), fade( v ) ) };

	}

	const noise = ( x, y ) => parts( x, y ).value;
	const layered = ( x, y, octaves ) => Array.from( { length: octaves }, ( _, o ) => noise( x * 2 ** o, y * 2 ** o ) / 2 ** o ).reduce( ( a, b ) => a + b );

	// the images
	const at = ( k ) => [ ( k % COLS + 0.5 ) * PX / CELL, ( Math.floor( k / COLS ) + 0.5 ) * PX / CELL ];
	const count = COLS * ROWS, stat = Array.from( { length: count }, () => random() );
	const raw = Array.from( { length: OCTAVES }, ( _, o ) => Array.from( { length: count }, ( _, k ) => layered( ...at( k ), o + 1 ) ) );
	const GAIN = 0.5 / Math.max( ...raw.flat().map( Math.abs ) ); // the images use the whole range of the ramp
	const sums = raw.map( ( values ) => values.map( ( v ) => 0.5 + v * GAIN ) );
	const image = ( id, values ) => group( id, values.map( ( v, k ) => rect( X0 + k % COLS * PX, Y0 + Math.floor( k / COLS ) * PX, PX + 0.5, PX + 0.5, { fill: shade( v ) } ) ) );

	// what the narration says of them
	const rough = ( values ) => values.reduce( ( sum, v, k ) => sum + ( k % COLS ? Math.abs( v - values[ k - 1 ] ) : 0 ), 0 ) / count;

	if ( rough( sums[ 0 ] ) * 3 > rough( stat ) ) throw new Error( 'perlin-noise: the noise is not smoother than static.' );
	if ( ! ( rough( sums[ 0 ] ) < rough( sums[ 1 ] ) && rough( sums[ 1 ] ) < rough( sums[ 2 ] ) && rough( sums[ 2 ] ) < rough( sums[ 3 ] ) ) ) throw new Error( 'perlin-noise: an octave does not add detail.' );
	for ( let i = 0; i < 4; i ++ ) for ( let j = 0; j < 3; j ++ ) if ( Math.abs( noise( i, j ) ) > 1e-12 ) throw new Error( 'perlin-noise: the noise is not zero at a corner.' );
	if ( sums.flat().some( ( v ) => v < 0 || v > 1 ) ) throw new Error( 'perlin-noise: an image is clipped.' );

	// the lattice, and the point that is worked out
	const corner = ( i, j ) => [ X0 + i * CELL, Y0 + j * CELL ], POINT = [ 1.6, 0.42 ], point = [ X0 + POINT[ 0 ] * CELL, Y0 + POINT[ 1 ] * CELL ], here = parts( ...POINT );
	const near = [[ 1, 0 ], [ 2, 0 ], [ 1, 1 ], [ 2, 1 ]], isNear = ( i, j ) => near.some( ( [ a, b ] ) => a === i && b === j );
	const arrows = [];

	for ( let j = 0; j <= 2; j ++ ) for ( let i = 0; i <= 3; i ++ ) {

		const [ x, y ] = corner( i, j ), g = gradient( i, j );
		arrows.push( group( null, [ arrow( x - g[ 0 ] * 40, y - g[ 1 ] * 40, x + g[ 0 ] * 40, y + g[ 1 ] * 40, { stroke: C.bounce, sw: 8, head: 22 } ), circle( x, y, 9, { fill: C.bounce } ) ], { cls: isNear( i, j ) ? 'grad near' : 'grad far' } ) );

	}

	const number = ( v ) => ( v < 0 ? '−' : '+' ) + Math.abs( v ).toFixed( 2 );
	const plate = ( x, y, label, fill, cls ) => {

		const w = textWidth( label, 40 ) + 44;
		return group( null, [ rect( x - w / 2, y - 44, w, 60, { fill: C.ground, stroke: fill, sw: 4, rx: 10 } ), text( x, y, label, { size: 40, weight: 700, anchor: 'middle', fill } ) ], { cls } );

	};

	// the curve of the blend, in the cell beside the point
	const PLOT = { x: X0 + 40, y: Y0 + 50, s: 170 };
	const curve = 'M ' + Array.from( { length: 41 }, ( _, i ) => `${ f( PLOT.x + i / 40 * PLOT.s ) } ${ f( PLOT.y + PLOT.s - fade( i / 40 ) * PLOT.s ) }` ).join( ' L ' );

	d.add(
		image( 'sum4', sums[ 3 ] ), image( 'sum3', sums[ 2 ] ), image( 'sum2', sums[ 1 ] ), image( 'sum1', sums[ 0 ] ), image( 'static', stat ),
		rect( X0, Y0, COLS * PX, ROWS * PX, { id: 'veil', fill: C.ground } ),
		rect( X0, Y0, COLS * PX, ROWS * PX, { stroke: C.ink, sw: 5 } ),

		text( X0, Y0 - 60, 'white noise', { id: 'name-static', cls: 'name', size: 46, weight: 700 } ),
		text( X0, Y0 - 60, '1 octave', { id: 'name-octaves', cls: 'name', size: 46, weight: 700 } ),

		group( 'grid', [
			[ 1, 2 ].map( ( i ) => line( X0 + i * CELL, Y0, X0 + i * CELL, Y0 + ROWS * PX, { stroke: C.bounce, sw: 4 } ) ),
			line( X0, Y0 + CELL, X0 + COLS * PX, Y0 + CELL, { stroke: C.bounce, sw: 4 } ),
		] ),
		arrows,

		group( 'work', [
			rect( ...corner( 1, 0 ), CELL, CELL, { stroke: C.bounce, sw: 7 } ),
			near.map( ( [ i, j ] ) => line( ...corner( i, j ), ...point, { stroke: C.sun, sw: 6, cls: 'offset' } ) ),
			near.map( ( [ i, j ], k ) => plate( corner( i, j )[ 0 ] + ( i === 1 ? - 70 : 70 ), corner( i, j )[ 1 ] + ( j === 0 ? - 58 : 92 ), number( here.dots[ k ] ), C.ink, 'dot' ) ),
			circle( ...point, 22, { id: 'point', fill: shade( 0.5 + here.value * GAIN ), stroke: C.ink, sw: 5 } ),
			group( 'value', plate( point[ 0 ], point[ 1 ] + 82, number( here.value ), C.sun ) ),
		] ),

		group( 'curve', [
			rect( PLOT.x - 24, PLOT.y - 24, PLOT.s + 48, PLOT.s + 48, { fill: C.ground, stroke: C.ink, sw: 4, rx: 12 } ),
			path( `M ${ PLOT.x } ${ PLOT.y } V ${ PLOT.y + PLOT.s } H ${ PLOT.x + PLOT.s }`, { stroke: C.faint, sw: 4 } ),
			path( curve, { stroke: C.sun, sw: 8 } ),
		] ),

		group( 'feature', [
			path( `M ${ X0 } ${ Y0 - 54 } V ${ Y0 - 22 } M ${ X0 + CELL } ${ Y0 - 54 } V ${ Y0 - 22 } M ${ X0 } ${ Y0 - 38 } H ${ X0 + CELL }`, { stroke: C.sun, sw: 6 } ),
			text( X0 + CELL + 24, Y0 - 24, 'one cell', { size: 46, weight: 700, fill: C.sun } ),
		] ),
	);

	const clouds = d.cue( 'Clouds, marble' ), builds = d.cue( 'Perlin noise builds' ), corners = d.cue( 'At each grid corner' ), any = d.cue( 'For any point' ), dot = d.cue( 'dot it with' ), blend = d.cue( 'blend the results' );
	const result = d.cue( 'The result is' ), feature = d.cue( 'known feature size' ), layer = d.cue( 'Then layer it' ), add = d.cue( 'add the same noise' ), several = d.cue( 'several times' ), those = d.cue( 'Those octaves' );

	tl.set( '#veil, #sum3, #sum2, #sum1, #static, .name, #grid, .grad, #work, .offset, .dot, #value, #curve, #feature', { opacity: 0 }, 0 );

	// a random number a pixel, and then smooth noise
	tl.to( '#static', { opacity: 1, duration: 0.3 }, 0.5 );
	tl.to( '#name-static', { opacity: 1, duration: 0.3 }, 1.8 );
	tl.set( '#sum1', { opacity: 1 }, clouds - 0.1 );
	tl.to( '#static, #name-static', { opacity: 0, duration: 0.6 }, clouds );

	// the lattice and its gradients
	tl.to( '#grid', { opacity: 1, duration: 0.3 }, builds + 0.6 );
	tl.to( '#veil', { opacity: 0.6, duration: 0.3 }, corners );
	tl.to( '.grad', { opacity: 1, duration: 0.2, stagger: 0.12 }, corners + 0.4 );

	// one point
	tl.to( '.far', { opacity: 0.2, duration: 0.3 }, any );
	tl.to( '#work', { opacity: 1, duration: 0.3 }, any );
	tl.pulse( '.near', d.cue( 'each nearby' ), { amount: 1.2 } );
	tl.to( '.offset', { opacity: 1, duration: 0.3 }, d.cue( 'the offset' ) - 0.4 );
	tl.to( '.dot', { opacity: 1, duration: 0.2, stagger: 0.12 }, dot + 0.5 );
	tl.to( '#curve', { opacity: 1, duration: 0.3 }, d.cue( 'smooth curve' ) - 0.3 );
	tl.to( '#value', { opacity: 1, duration: 0.3 }, blend + 0.3 );

	// the image again, and the size of its features
	tl.to( '#work, .grad, #curve', { opacity: 0, duration: 0.3 }, result - 0.2 );
	tl.to( '#veil', { opacity: 0, duration: 0.4 }, result );
	tl.to( '#feature', { opacity: 1, duration: 0.3 }, feature - 0.3 );

	// octaves
	tl.to( '#feature, #grid', { opacity: 0, duration: 0.3 }, layer - 0.2 );
	tl.set( '#sum2, #sum3', { opacity: 1 }, layer );
	tl.to( '#name-octaves', { opacity: 1, duration: 0.3 }, layer );

	[ add + 1.2, several, those - 0.3 ].forEach( ( t, i ) => {

		tl.to( `#sum${ i + 1 }`, { opacity: 0, duration: 0.4 }, t );
		tl.set( '#name-octaves', { textContent: `${ i + 2 } octaves` }, t + 0.1 );

	} );

	// back to the first picture
	tl.to( '#name-octaves', { opacity: 0, duration: 0.3 }, d.end );

}
