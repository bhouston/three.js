// A small image of a disc and a thin line, as a grid of pixels, and the same image enlarged three times by nearest
// neighbour, bilinear and bicubic (Catmull-Rom) filtering, with the pixels of the small image that one pixel of the
// large one reads. Then the image rendered at the large size, which has detail none of the three recover.
// The coverage of the shape, the three filters and their errors are computed.

import { C, arrow, group, rect, text } from '../shared/draw.js';

const SMALL = 7, SCALE = 3, LARGE = SMALL * SCALE, CELL = 30;
const SRC = { x: 90, y: 570 }, OUT = { x: 360, y: 570 }, SIZE = LARGE * CELL;
const SUB = 6; // samples across a pixel of the large image
const PICK = [ 14, 8 ]; // the pixel of the large image whose inputs are shown
const BACK = [ 22, 27, 34 ], FRONT = [ 255, 184, 77 ];

// The shape, in the unit square: a disc and a thin line.
function inside( x, y ) {

	if ( Math.hypot( x - 0.4, y - 0.6 ) < 0.27 ) return true;

	const a = [ 0.52, 0.06 ], b = [ 0.95, 0.52 ], abx = b[ 0 ] - a[ 0 ], aby = b[ 1 ] - a[ 1 ];
	const t = Math.min( 1, Math.max( 0, ( ( x - a[ 0 ] ) * abx + ( y - a[ 1 ] ) * aby ) / ( abx * abx + aby * aby ) ) );

	return Math.hypot( x - a[ 0 ] - t * abx, y - a[ 1 ] - t * aby ) < 0.02;

}

// How much of each pixel of an n by n image the shape covers.
function render( n ) {

	const sub = SUB * LARGE / n; // the same samples at either size

	return Array.from( { length: n * n }, ( _, k ) => {

		let sum = 0;
		for ( let v = 0; v < sub; v ++ ) for ( let u = 0; u < sub; u ++ ) if ( inside( ( k % n + ( u + 0.5 ) / sub ) / n, ( Math.floor( k / n ) + ( v + 0.5 ) / sub ) / n ) ) sum ++;
		return sum / ( sub * sub );

	} );

}

const clamp = ( v, lo, hi ) => Math.min( hi, Math.max( lo, v ) );
const css = ( level ) => `rgb(${ BACK.map( ( v, i ) => Math.round( v + ( FRONT[ i ] - v ) * clamp( level, 0, 1 ) ) ).join( ',' ) })`;

// The weights of the taps of a filter around a position, from its first tap.
const FILTERS = {
	nearest: ( u ) => ( { first: Math.round( u ), weights: [ 1 ] } ),
	bilinear: ( u ) => ( { first: Math.floor( u ), weights: [ 1 - ( u - Math.floor( u ) ), u - Math.floor( u ) ] } ),
	bicubic: ( u ) => {

		const t = u - Math.floor( u );
		return { first: Math.floor( u ) - 1, weights: [ ( - t + 2 * t * t - t * t * t ) / 2, ( 2 - 5 * t * t + 3 * t * t * t ) / 2, ( t + 4 * t * t - 3 * t * t * t ) / 2, ( - t * t + t * t * t ) / 2 ] };

	},
};

const taps = ( filter, o ) => filter( ( o + 0.5 ) / SCALE - 0.5 );

function enlarge( small, filter ) {

	return Array.from( { length: LARGE * LARGE }, ( _, k ) => {

		const x = taps( filter, k % LARGE ), y = taps( filter, Math.floor( k / LARGE ) );
		let sum = 0;

		y.weights.forEach( ( wy, j ) => x.weights.forEach( ( wx, i ) => {

			sum += wx * wy * small[ clamp( y.first + j, 0, SMALL - 1 ) * SMALL + clamp( x.first + i, 0, SMALL - 1 ) ];

		} ) );

		return clamp( sum, 0, 1 );

	} );

}

// The largest step between two pixels side by side, and the mean distance to another image.
const steepest = ( image ) => Math.max( ...image.map( ( v, k ) => k % LARGE === LARGE - 1 ? 0 : Math.abs( image[ k + 1 ] - v ) ) );
const error = ( image, truth ) => image.reduce( ( sum, v, k ) => sum + Math.abs( v - truth[ k ] ), 0 ) / image.length;

export default function ( d ) {

	const { tl } = d;
	const small = render( SMALL ), truth = render( LARGE );
	const images = { nearest: enlarge( small, FILTERS.nearest ), bilinear: enlarge( small, FILTERS.bilinear ), bicubic: enlarge( small, FILTERS.bicubic ), truth };

	if ( steepest( images.bilinear ) >= steepest( images.nearest ) ) throw new Error( 'upsamplers: bilinear is not smoother than nearest neighbour.' );
	if ( steepest( images.bicubic ) <= steepest( images.bilinear ) ) throw new Error( 'upsamplers: bicubic does not keep edges sharper than bilinear.' );
	if ( [ 'nearest', 'bilinear', 'bicubic' ].some( ( name ) => error( images[ name ], truth ) < 0.02 ) ) throw new Error( 'upsamplers: a filter recovered the full-size image.' );

	const grid = ( id, at, n, image ) => group( id, image.map( ( v, k ) => rect( at.x + ( k % n ) * CELL + 1, at.y + Math.floor( k / n ) * CELL + 1, CELL - 2, CELL - 2, { fill: css( v ) } ) ) );
	const board = ( at, n ) => rect( at.x - 6, at.y - 6, n * CELL + 12, n * CELL + 12, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } );

	// the pixels of the small image that the picked pixel reads, for each filter
	const foot = ( name ) => {

		const x = taps( FILTERS[ name ], PICK[ 0 ] ), y = taps( FILTERS[ name ], PICK[ 1 ] );

		if ( x.first < 0 || y.first < 0 || x.first + x.weights.length > SMALL || y.first + y.weights.length > SMALL ) throw new Error( 'upsamplers: the picked pixel reads outside the small image.' );

		return { x: SRC.x + x.first * CELL - 3, y: SRC.y + y.first * CELL - 3, width: x.weights.length * CELL + 6, height: y.weights.length * CELL + 6 };

	};

	const feet = { nearest: foot( 'nearest' ), bilinear: foot( 'bilinear' ), bicubic: foot( 'bicubic' ) };
	const label = ( id, name, verdict, fill ) => [
		text( OUT.x - 6, 530, name, { id, size: 52, weight: 700, fill } ),
		text( OUT.x + SIZE + 6, 530, verdict, { id: id + '-says', size: 46, weight: 700, anchor: 'end', fill: C.ink } ),
	];

	d.add(
		board( SRC, SMALL ), board( OUT, LARGE ),
		grid( 'small', SRC, SMALL, small ),
		grid( 'near', OUT, LARGE, images.nearest ), grid( 'lin', OUT, LARGE, images.bilinear ), grid( 'cub', OUT, LARGE, images.bicubic ), grid( 'true', OUT, LARGE, images.truth ),
		text( SRC.x + SMALL * CELL / 2, SRC.y + SMALL * CELL + 52, 'rendered', { id: 'small-name', size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
		group( 'grow', [ arrow( SRC.x + 40, 900, SRC.x + SMALL * CELL - 20, 900, { stroke: C.sun, sw: 10, head: 30 } ), text( SRC.x + SMALL * CELL / 2, 960, 'enlarged', { size: 40, weight: 700, anchor: 'middle', fill: C.sun } ) ] ),
		`<rect id="foot" x="${ feet.nearest.x }" y="${ feet.nearest.y }" width="${ feet.nearest.width }" height="${ feet.nearest.height }" fill="none" stroke="${ C.bounce }" stroke-width="7" rx="4" />`,
		rect( OUT.x + PICK[ 0 ] * CELL - 4, OUT.y + PICK[ 1 ] * CELL - 4, CELL + 8, CELL + 8, { id: 'pick', stroke: C.bounce, sw: 7, rx: 4 } ),
		label( 'n-true', 'EVERY PIXEL', 'expensive', C.ink ),
		label( 'n-near', 'NEAREST', 'blocky', C.sun ),
		label( 'n-lin', 'BILINEAR', 'blurry', C.sun ),
		label( 'n-cub', 'BICUBIC', 'sharper', C.sun ),
		label( 'n-real', 'FULL RENDER', 'real detail', C.good ),
		label( 'n-same', 'ENLARGED', 'no new detail', C.warn ),
		group( 'more', [ text( SRC.x, 1070, '+ depth', { size: 44, weight: 700, fill: C.good, cls: 'more' } ), text( SRC.x, 1140, '+ history', { size: 44, weight: 700, fill: C.good, cls: 'more' } ) ] ),
	);

	const every = 1.2, smaller = d.cue( 'They render a smaller' ), nearest = d.cue( 'Nearest neighbour' ), bilinear = d.cue( 'Bilinear blends' ), bicubic = d.cue( 'Bicubic and Lanczos' );
	const limit = d.cue( 'All share one limit' ), invent = d.cue( 'They cannot invent' ), back = d.cue( 'To get real detail back' ), home = d.end + 0.2;
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.35 }, at );

	tl.set( '#lin, #cub, #true, #foot, #pick, #grow, .more, #n-true, #n-near, #n-lin, #n-cub, #n-real, #n-same, #n-true-says, #n-near-says, #n-lin-says, #n-cub-says, #n-real-says, #n-same-says', { opacity: 0 }, 0 );

	// every pixel rendered, and then only the small image
	fade( '#near', 0, every ); fade( '#true', 1, every ); fade( '#small, #small-name', 0.15, every );
	fade( '#n-true', 1, 1.6 ); fade( '#n-true-says', 1, d.cue( 'expensive' ) );
	fade( '#true, #n-true, #n-true-says', 0, smaller - 0.2 );
	fade( '#small, #small-name', 1, smaller );
	tl.pulse( '#small', smaller + 0.3, { amount: 1.15 } );
	fade( '#grow', 1, d.cue( 'and enlarge it' ) );

	// the three filters, and the pixels each reads
	fade( '#near, #n-near, #foot, #pick', 1, nearest ); fade( '#n-near-says', 1, d.cue( 'blocky' ) );

	fade( '#near, #n-near, #n-near-says', 0, bilinear - 0.2 ); fade( '#lin, #n-lin', 1, bilinear );
	tl.to( '#foot', { attr: feet.bilinear, duration: 0.4 }, bilinear ); fade( '#n-lin-says', 1, d.cue( 'but blurry' ) );

	fade( '#lin, #n-lin, #n-lin-says', 0, bicubic - 0.2 ); fade( '#cub, #n-cub', 1, bicubic );
	tl.to( '#foot', { attr: feet.bicubic, duration: 0.4 }, bicubic ); fade( '#n-cub-says', 1, d.cue( 'keep edges sharper' ) );

	// all of it is the small image; what a full render has is not in it
	fade( '#foot, #pick, #grow, #n-cub, #n-cub-says', 0, limit );
	tl.pulse( '#small', d.cue( 'already in the small image' ), { amount: 1.15 } );
	fade( '#n-same, #n-same-says', 1, d.cue( 'they only rearrange' ) );
	fade( '#n-same, #n-same-says, #cub', 0, invent - 0.2 ); fade( '#true, #n-real', 1, invent ); fade( '#n-real-says', 1, d.cue( 'never rendered' ) );
	fade( '#true, #n-real, #n-real-says', 0, back - 0.2 ); fade( '#cub', 1, back );
	tl.to( '.more', { opacity: 1, duration: 0.3, stagger: d.cue( 'or previous frames' ) - d.cue( 'depth, or' ) }, d.cue( 'depth, or' ) );

	// back to the first picture
	fade( '#cub, .more', 0, home ); fade( '#near', 1, home );
	tl.set( '#foot', { attr: feet.nearest }, home + 0.4 );

}
