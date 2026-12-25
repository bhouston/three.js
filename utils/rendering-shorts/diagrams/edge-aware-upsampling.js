// A character in front of a wall as two grids of pixels: ambient occlusion rendered at half resolution and enlarged
// with bilinear weights, where the dark of the wall leaks onto the character, and the same enlarged with the weights
// multiplied by how alike the depths are (a joint bilateral upsample), where it does not. One pixel of the character
// and its four half-resolution samples are shown with the depth of each. The scene, both filters and the leak are computed.

import { C, circle, group, path, rect, text } from '../shared/draw.js';

const N = 14, HALF = N / 2, CELL = 30, SIZE = N * CELL, TOP = 770, LEFT = [ 90, 570 ];
const NEAR = 0.3, FAR = 0.8, SIGMA = 0.1; // the depths of the character and the wall, and how alike two depths must be
const ZOOM = { y: 452, size: 120, x: [ 90, 330, 495, 660, 825 ] };

// The distance to the character, in pixels: a head on a body. Negative inside.
function character( x, y ) {

	const head = Math.hypot( x - 7, y - 4.3 ) - 2.4;
	const qx = Math.abs( x - 7 ) - 3.2, qy = Math.abs( y - 11 ) - 4.6;
	const body = Math.hypot( Math.max( qx, 0 ), Math.max( qy, 0 ) ) + Math.min( Math.max( qx, qy ), 0 );

	return Math.min( head, body );

}

// What is rendered at a point: its depth, and its ambient occlusion: the wall is darker the closer it is to the character.
function shade( x, y ) {

	const distance = character( x, y );
	return distance < 0 ? { depth: NEAR, ao: 1 } : { depth: FAR, ao: 0.8 - 0.62 * Math.exp( - distance / 1.8 ) };

}

const clamp = ( v, lo, hi ) => Math.min( hi, Math.max( lo, v ) );
const grey = ( ao ) => `rgb(${ Array( 3 ).fill( Math.round( 18 + ao * 232 ) ).join( ',' ) })`;
const depthColor = ( depth ) => depth < 0.5 ? '#ffd84d' : '#2a6cb0';

export default function ( d ) {

	const { tl } = d;
	const full = Array.from( { length: N * N }, ( _, k ) => shade( k % N + 0.5, Math.floor( k / N ) + 0.5 ) );
	const half = Array.from( { length: HALF * HALF }, ( _, k ) => shade( ( k % HALF ) * 2 + 1, Math.floor( k / HALF ) * 2 + 1 ) );

	// the four half-resolution samples around a full-size pixel, with their bilinear weights and their weights by depth
	const samples = ( i, j ) => {

		const u = ( i + 0.5 ) / 2 - 0.5, v = ( j + 0.5 ) / 2 - 0.5, i0 = Math.floor( u ), j0 = Math.floor( v ), fu = u - i0, fv = v - j0;

		return [[ 0, 0, ( 1 - fu ) * ( 1 - fv ) ], [ 1, 0, fu * ( 1 - fv ) ], [ 0, 1, ( 1 - fu ) * fv ], [ 1, 1, fu * fv ]].map( ( [ a, b, weight ] ) => {

			const I = clamp( i0 + a, 0, HALF - 1 ), J = clamp( j0 + b, 0, HALF - 1 ), sample = half[ J * HALF + I ];
			const alike = Math.exp( - ( ( ( sample.depth - full[ j * N + i ].depth ) / SIGMA ) ** 2 ) );

			return { I, J, ...sample, weight, alike };

		} );

	};

	const blend = ( taps, weight ) => taps.reduce( ( sum, tap ) => sum + weight( tap ) * tap.ao, 0 ) / taps.reduce( ( sum, tap ) => sum + weight( tap ), 0 );
	const taps = full.map( ( _, k ) => samples( k % N, Math.floor( k / N ) ) );
	const bilinear = taps.map( ( t ) => blend( t, ( tap ) => tap.weight ) ), bilateral = taps.map( ( t ) => blend( t, ( tap ) => tap.weight * tap.alike + 1e-6 ) );

	// the pixels of the character that the wall darkened
	const leaks = full.map( ( pixel, k ) => k ).filter( ( k ) => full[ k ].depth === NEAR && bilinear[ k ] < 0.9 );

	if ( leaks.length < 6 ) throw new Error( 'edge-aware-upsampling: bilinear does not leak the wall onto the character.' );
	if ( full.some( ( pixel, k ) => pixel.depth === NEAR && bilateral[ k ] < 0.98 ) ) throw new Error( 'edge-aware-upsampling: the joint bilateral upsample still leaks.' );

	// the worst of them that has samples of both surfaces
	const pick = leaks.filter( ( k ) => taps[ k ].some( ( tap ) => tap.depth === NEAR ) && new Set( taps[ k ].map( ( tap ) => tap.J * HALF + tap.I ) ).size === 4 ).sort( ( a, b ) => bilinear[ a ] - bilinear[ b ] )[ 0 ];

	if ( pick === undefined ) throw new Error( 'edge-aware-upsampling: no pixel has samples of both surfaces.' );

	const mine = taps[ pick ], pi = pick % N, pj = Math.floor( pick / N );

	if ( mine.some( ( tap ) => ( tap.depth === NEAR ) !== ( tap.alike > 0.5 ) ) ) throw new Error( 'edge-aware-upsampling: the weights do not follow the surfaces.' );

	const grid = ( id, left, n, colors ) => group( id, colors.map( ( fill, k ) => rect( left + ( k % n ) * SIZE / n + 1, TOP + Math.floor( k / n ) * SIZE / n + 1, SIZE / n - 2, SIZE / n - 2, { fill } ) ) );
	const board = ( left ) => rect( left - 6, TOP - 6, SIZE + 12, SIZE + 12, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } );
	const name = ( id, left, label, fill = C.ink ) => text( left + SIZE / 2, TOP - 28, label, { id, size: 40, weight: 700, anchor: 'middle', fill } );
	const cellAt = ( left, i, j ) => [ left + i * CELL, TOP + j * CELL ];

	d.add(
		board( LEFT[ 0 ] ), board( LEFT[ 1 ] ),
		grid( 'lo', LEFT[ 0 ], HALF, half.map( ( sample ) => grey( sample.ao ) ) ),
		grid( 'bil', LEFT[ 0 ], N, bilinear.map( grey ) ),
		group( 'leak', leaks.map( ( k ) => {

			const [ x, y ] = cellAt( LEFT[ 0 ], k % N, Math.floor( k / N ) ); return rect( x + 3, y + 3, CELL - 6, CELL - 6, { stroke: C.warn, sw: 4 } );

		} ) ),
		group( 'right', [
			grid( 'dep', LEFT[ 1 ], N, full.map( ( pixel ) => depthColor( pixel.depth ) ) ),
			grid( 'jbu', LEFT[ 1 ], N, bilateral.map( grey ) ),
		] ),
		name( 'n-lo', LEFT[ 0 ], 'HALF RES' ), name( 'n-bil', LEFT[ 0 ], 'BILINEAR', C.warn ),
		name( 'n-dep', LEFT[ 1 ], 'FULL-RES DEPTH' ), name( 'n-jbu', LEFT[ 1 ], 'JOINT BILATERAL', C.good ),
	);

	// the picked pixel in both grids, its samples over the depth, and the same five enlarged above
	const mark = ( x, y, good ) => [[ C.ground, 22 ], [ good ? C.good : C.warn, 12 ]].map( ( [ stroke, sw ] ) => path( good ? `M ${ x - 30 } ${ y } l 20 22 l 40 -46` : `M ${ x - 28 } ${ y - 28 } l 56 56 m 0 -56 l -56 56`, { stroke, sw } ) );
	const word = ( depth ) => depth === NEAR ? 'near' : 'far';

	d.add(
		group( 'pick', LEFT.map( ( left ) => {

			const [ x, y ] = cellAt( left, pi, pj ); return rect( x - 4, y - 4, CELL + 8, CELL + 8, { stroke: C.bounce, sw: 7, rx: 4 } );

		} ) ),
		mine.map( ( tap ) => circle( LEFT[ 1 ] + ( tap.I * 2 + 1 ) * CELL, TOP + ( tap.J * 2 + 1 ) * CELL, 11, { fill: tap.alike > 0.5 ? C.good : C.warn, stroke: C.ground, sw: 4, cls: 'tap' } ) ),
		group( 'zoom-pixel', [
			rect( ZOOM.x[ 0 ], ZOOM.y, ZOOM.size, ZOOM.size, { fill: depthColor( NEAR ), stroke: C.bounce, sw: 8, rx: 6 } ),
			text( ZOOM.x[ 0 ] + ZOOM.size / 2, ZOOM.y + ZOOM.size + 48, word( NEAR ), { size: 40, weight: 700, anchor: 'middle' } ),
			text( ZOOM.x[ 0 ] + ZOOM.size / 2, ZOOM.y + ZOOM.size + 100, 'pixel', { size: 36, anchor: 'middle', fill: C.dim } ),
		] ),
		mine.map( ( tap, k ) => group( null, [
			rect( ZOOM.x[ k + 1 ], ZOOM.y, ZOOM.size, ZOOM.size, { fill: depthColor( tap.depth ), stroke: C.ink, sw: 4, rx: 6 } ),
			rect( ZOOM.x[ k + 1 ] + 30, ZOOM.y + 30, ZOOM.size - 60, ZOOM.size - 60, { fill: grey( tap.ao ), stroke: C.ground, sw: 4 } ),
			text( ZOOM.x[ k + 1 ] + ZOOM.size / 2, ZOOM.y + ZOOM.size + 48, word( tap.depth ), { size: 40, weight: 700, anchor: 'middle' } ),
		], { cls: tap.alike > 0.5 ? 'zoom same' : 'zoom other' } ) ),
		mine.map( ( tap, k ) => group( null, mark( ZOOM.x[ k + 1 ] + ZOOM.size / 2, ZOOM.y + ZOOM.size / 2, tap.alike > 0.5 ), { cls: tap.alike > 0.5 ? 'yes' : 'no' } ) ),
		text( ( ZOOM.x[ 1 ] + ZOOM.x[ 4 ] + ZOOM.size ) / 2, ZOOM.y + ZOOM.size + 100, 'its four samples', { id: 'zoom-name', size: 36, anchor: 'middle', fill: C.dim } ),
	);

	const halfRes = d.cue( 'are rendered at half resolution' ), plain = d.cue( 'A plain blur-up' ), has = d.cue( 'But the renderer has' ), each = d.cue( 'So for each full-size pixel' );
	const same = d.cue( 'Samples from the same surface' ), across = d.cue( 'Samples from across an edge' ), joint = d.cue( 'That is a joint bilateral' ), home = d.end + 0.2;
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.35 }, at );

	tl.set( '#lo, #dep, #n-lo, #n-dep, #pick, .tap, #zoom-pixel, .zoom, .yes, .no, #zoom-name', { opacity: 0 }, 0 );

	// the small image, and what bilinear makes of it
	fade( '#bil, #leak, #n-bil, #right, #n-jbu', 0, halfRes - 0.2 ); fade( '#lo, #n-lo', 1, halfRes );
	fade( '#lo, #n-lo', 0, plain - 0.2 ); fade( '#bil, #n-bil', 1, plain );
	fade( '#leak', 1, d.cue( 'a dark halo leaks' ) );
	tl.pulse( '#leak', d.cue( 'onto the character' ), { amount: 1.06 } );

	// the depth, and one pixel against its four samples
	tl.set( '#jbu', { opacity: 0 }, has ); tl.set( '#dep', { opacity: 1 }, has );
	fade( '#right', 1, has ); fade( '#n-dep', 1, d.cue( 'full-resolution depth' ) );
	fade( '#leak', 0.35, each ); fade( '#pick, #zoom-pixel', 1, each );
	fade( '.tap, .zoom, #zoom-name', 1, d.cue( 'the nearby small pixels' ) );
	fade( '.yes', 1, same ); fade( '.no', 1, across ); fade( '.other', 0.45, across + 0.3 );

	// the first picture: the two results side by side
	fade( '#dep, #n-dep, .tap', 0, joint - 0.1 ); fade( '#jbu, #n-jbu, #leak', 1, joint );
	fade( '#pick, #zoom-pixel, .zoom, .yes, .no, #zoom-name', 0, home );

}
