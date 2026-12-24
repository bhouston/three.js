// The passes of a frame, as they are said.

import { C, arrow, group, rect, text } from '../shared/draw.js';

const W = 380, H = 130, GAP = 56, LEFT = 116;
const at = ( column, line ) => [ LEFT + column * ( W + GAP ), 200 + line * 185 ];

// column, line, name, note, color, the phrase at which it appears
const STEPS = [
	[ 0, 0, 'Rasterize', 'what the camera sees', C.dim, 'First, rasterize' ],
	[ 1, 0, 'Trace', 'one ray per pixel', C.sun, 'For every pixel' ],
	[ 2, 0, 'Merge', 'last frame\'s reservoir', C.sun, 'Merge last frame\'s' ],
	[ 3, 0, 'Merge', 'a few neighbors', C.sun, 'Merge a few' ],
	[ 3, 1, 'Check and shade', 'a shadow ray', C.sun, 'Trace a shadow ray' ],
	[ 1, 1, 'Radiance cache', 'light at the hit', C.bounce, 'read the cache' ],
	[ 1, 2, 'Lamps', 'the same steps', C.violet, 'The lamps go through' ],
	[ 2, 2, 'Reflections', 'a ray of their own', C.violet, 'Reflections get' ],
	[ 3, 2, 'Denoise', 'time and space', C.good, 'Then a denoiser' ],
	[ 3, 3, 'Upscale', 'to full resolution', C.good, 'temporal upscaling' ],
];

// from, to: the arrow appears with the later one
const LINKS = [[ 0, 1 ], [ 1, 2 ], [ 2, 3 ], [ 3, 4 ], [ 5, 1 ], [ 4, 8 ], [ 7, 8 ], [ 8, 9 ]];

export default function ( d ) {

	for ( const [ a, b ] of LINKS ) {

		const [ ax, ay ] = at( ...STEPS[ a ] ), [ bx, by ] = at( ...STEPS[ b ] ), level = ay === by, up = by < ay;
		d.add( group( `l${ a }-${ b }`, level ? arrow( ax + W + 6, ay + H / 2, bx - 6, by + H / 2, { stroke: C.dim, sw: 4, head: 18 } ) : arrow( ax + W / 2, up ? ay - 6 : ay + H + 6, bx + W / 2, up ? by + H + 6 : by - 6, { stroke: C.dim, sw: 4, head: 18 } ) ) );
		d.tl.show( `#l${ a }-${ b }`, Math.max( d.cue( STEPS[ a ][ 5 ] ), d.cue( STEPS[ b ][ 5 ] ) ) );

	}

	STEPS.forEach( ( [ column, line, name, note, color, cue ], i ) => {

		const [ x, y ] = at( column, line );

		d.add( group( `s${ i }`, [
			rect( x, y, W, H, { fill: color, 'fill-opacity': 0.13, stroke: color, sw: 3, rx: 16 } ),
			text( x + W / 2, y + 58, name, { size: 38, weight: 900, anchor: 'middle' } ),
			text( x + W / 2, y + 100, note, { size: 28, anchor: 'middle', fill: C.dim } ),
		] ) );
		d.tl.show( `#s${ i }`, d.cue( cue ), { y: 14 } );

	} );

}
