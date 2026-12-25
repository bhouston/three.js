// A full-resolution grid of output pixels under a grid of half that resolution. Each frame takes one sample per
// low-resolution pixel, at a jitter of the Halton sequence, and the samples of successive frames land in different
// output pixels until every one of them holds a sample. One sample is spread onto the four output pixels around it
// with tent weights. The scene, the jitter, where the samples land, the weights and the accumulated image are computed.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const LOW = 6, RATIO = 2, FINE = LOW * RATIO, CELL = 55, SIZE = FINE * CELL, X = 210, Y = 540;
const SHOWN = 3; // the frames that are stepped through one at a time
const MOST = 8; // "a few frames"
const PICK = [ 2, 3 ]; // the low-resolution pixel whose sample is spread

// The scene, over the unit square: a disc and a stripe, with hard edges.
function scene( x, y ) {

	if ( Math.hypot( x - 0.38, y - 0.44 ) < 0.27 ) return [ 31, 59, 115 ];
	if ( Math.abs( ( x - y ) - 0.42 ) < 0.07 ) return [ 232, 120, 40 ];
	return [ 176, 222, 212 ];

}

// The radical inverse of the Halton sequence.
function halton( index, base ) {

	let result = 0, f = 1 / base;
	for ( let i = index; i > 0; i = Math.floor( i / base ) ) {

		result += f * ( i % base ); f /= base;

	}

	return result;

}

const css = ( color ) => `rgb(${ color.map( Math.round ).join( ',' ) })`;
const tent = ( a, b ) => Math.max( 0, 1 - Math.abs( a - b ) );

export default function ( d ) {

	const { tl } = d;

	// the samples of a frame, in output pixels, and the output pixel each lands in
	const frame = ( f ) => {

		const jitter = [ halton( f + 2, 2 ), halton( f + 2, 3 ) ]; // from the second point: the first is on the edge of an output pixel

		return Array.from( { length: LOW * LOW }, ( _, k ) => {

			const x = ( k % LOW + jitter[ 0 ] ) * RATIO, y = ( Math.floor( k / LOW ) + jitter[ 1 ] ) * RATIO;
			return { x, y, pixel: Math.floor( y ) * FINE + Math.floor( x ), color: scene( x / FINE, y / FINE ) };

		} );

	};

	// frames until every output pixel has been sampled
	const frames = [], first = Array( FINE * FINE ).fill( - 1 );

	while ( first.includes( - 1 ) ) {

		if ( frames.length === MOST ) throw new Error( 'taa-upsampling: not every output pixel is sampled after a few frames.' );

		const samples = frame( frames.length );
		samples.forEach( ( sample ) => {

			if ( first[ sample.pixel ] === - 1 ) first[ sample.pixel ] = frames.length;

		} );
		frames.push( samples );

	}

	if ( frames.length <= SHOWN ) throw new Error( 'taa-upsampling: the frames shown one by one already fill the grid.' );
	if ( ! first.includes( 1 ) ) throw new Error( 'taa-upsampling: the second frame fills nothing the first one missed.' );

	// the samples of the first `count` frames, each spread onto the pixels around it
	const accumulate = ( count ) => Array.from( { length: FINE * FINE }, ( _, k ) => {

		const cx = k % FINE + 0.5, cy = Math.floor( k / FINE ) + 0.5, sum = [ 0, 0, 0 ];
		let total = 0;

		frames.slice( 0, count ).flat().forEach( ( sample ) => {

			const weight = tent( sample.x, cx ) * tent( sample.y, cy );
			total += weight;
			sample.color.forEach( ( v, c ) => {

				sum[ c ] += weight * v;

			} );

		} );

		return total > 1e-3 ? sum.map( ( v ) => v / total ) : null;

	} );

	const history = accumulate( SHOWN ), final = accumulate( frames.length );

	if ( final.includes( null ) ) throw new Error( 'taa-upsampling: an output pixel has no weight.' );

	const at = ( x, y ) => [ X + x * CELL, Y + y * CELL ];
	const pixel = ( k, fill, opts = {} ) => rect( X + ( k % FINE ) * CELL + 2, Y + Math.floor( k / FINE ) * CELL + 2, CELL - 4, CELL - 4, { fill, ...opts } );
	const image = ( id, colors ) => group( id, colors.map( ( color, k ) => color === null ? '' : pixel( k, css( color ) ) ) );
	const dots = ( samples, opts ) => samples.map( ( sample ) => circle( ...at( sample.x, sample.y ), 10, { fill: C.sun, stroke: C.ground, sw: 4, ...opts } ) );
	const big = RATIO * CELL;

	// the sample that is spread, and its four pixels
	const sample = frames[ SHOWN - 1 ][ PICK[ 1 ] * LOW + PICK[ 0 ] ], i0 = Math.floor( sample.x - 0.5 ), j0 = Math.floor( sample.y - 0.5 );
	const around = [[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ]].map( ( [ a, b ] ) => ( { i: i0 + a, j: j0 + b, weight: tent( sample.x, i0 + a + 0.5 ) * tent( sample.y, j0 + b + 0.5 ) } ) );

	if ( Math.abs( around.reduce( ( sum, p ) => sum + p.weight, 0 ) - 1 ) > 1e-9 ) throw new Error( 'taa-upsampling: the weights of a sample do not add up to one.' );

	// the four pixels again, enlarged, over the other side of the grid
	const ZOOM = { cell: 150, x: i0 < FINE / 2 - 1 ? X + SIZE - 330 : X + 30, y: j0 < FINE / 2 - 1 ? Y + SIZE - 330 : Y + 30 };
	const zoom = ( x, y ) => [ ZOOM.x + ( x - i0 ) * ZOOM.cell, ZOOM.y + ( y - j0 ) * ZOOM.cell ];

	const name = ( id, label, fill = C.ink ) => text( X, Y - 36, label, { id, size: 48, weight: 700, fill } );

	d.add(
		rect( X - 8, Y - 8, SIZE + 16, SIZE + 16, { fill: C.ground, stroke: C.ink, sw: 4, rx: 6 } ),
		Array.from( { length: FINE * FINE }, ( _, k ) => pixel( k, C.panel ) ),
		Array.from( { length: SHOWN }, ( _, f ) => group( null, first.map( ( v, k ) => v === f ? pixel( k, css( frames[ f ].find( ( s ) => s.pixel === k ).color ) ) : '' ), { cls: 'fill fill' + f } ) ),
		image( 'history', history ), image( 'final', final ),

		// a frame as it is rendered: one colour per low-resolution pixel
		Array.from( { length: SHOWN }, ( _, f ) => group( 'small' + f, frames[ f ].map( ( s, k ) => rect( X + ( k % LOW ) * big + 2, Y + Math.floor( k / LOW ) * big + 2, big - 4, big - 4, { fill: css( s.color ) } ) ), { cls: 'small' } ) ),
		group( 'coarse', Array.from( { length: LOW - 1 }, ( _, i ) => [ line( X + ( i + 1 ) * big, Y, X + ( i + 1 ) * big, Y + SIZE, { stroke: C.ink, sw: 4 } ), line( X, Y + ( i + 1 ) * big, X + SIZE, Y + ( i + 1 ) * big, { stroke: C.ink, sw: 4 } ) ] ), { opacity: 0.55 } ),
		group( 'nudge', dots( frames[ 0 ] ) ),
		frames.map( ( samples, f ) => group( 'dots' + f, dots( samples ), { cls: 'dots' } ) ),

		group( 'spread', [
			rect( ...at( i0, j0 ), 2 * CELL, 2 * CELL, { stroke: C.warn, sw: 6 } ),
			path( `M ${ at( i0, j0 + 2 ).join( ' ' ) } L ${ ZOOM.x } ${ ZOOM.y } M ${ at( i0 + 2, j0 ).join( ' ' ) } L ${ ZOOM.x + 2 * ZOOM.cell } ${ ZOOM.y }`, { stroke: C.warn, sw: 4 } ),
			rect( ZOOM.x - 10, ZOOM.y - 10, 2 * ZOOM.cell + 20, 2 * ZOOM.cell + 20, { fill: C.ground, stroke: C.warn, sw: 6, rx: 6 } ),
			around.map( ( p ) => rect( zoom( p.i, p.j )[ 0 ] + 4, zoom( p.i, p.j )[ 1 ] + 4, ZOOM.cell - 8, ZOOM.cell - 8, { fill: first[ p.j * FINE + p.i ] < SHOWN && first[ p.j * FINE + p.i ] >= 0 ? css( frames[ first[ p.j * FINE + p.i ] ].find( ( s ) => s.pixel === p.j * FINE + p.i ).color ) : C.panel } ) ),
			around.map( ( p ) => path( `M ${ zoom( sample.x, sample.y ).join( ' ' ) } L ${ zoom( p.i + 0.5, p.j + 0.5 ).join( ' ' ) }`, { stroke: C.warn, sw: 4 + 26 * p.weight } ) ),
			around.map( ( p ) => circle( ...zoom( p.i + 0.5, p.j + 0.5 ), 8 + 30 * p.weight, { fill: C.warn, stroke: C.ground, sw: 4 } ) ),
			circle( ...zoom( sample.x, sample.y ), 20, { fill: C.sun, stroke: C.ground, sw: 5 } ),
		] ),

		name( 'n-small', 'ONE FRAME: HALF RES' ),
		frames.map( ( _, f ) => name( 'n-frame' + f, 'FRAME ' + ( f + 1 ), C.sun ) ),
		name( 'n-spread', 'CLOSER, HEAVIER', C.warn ), name( 'n-history', 'HISTORY' ), name( 'n-final', 'FULL RES', C.good ),
	);

	const small = d.cue( 'Each frame is rendered small' ), nudged = d.cue( 'with the camera nudged' ), land = d.cue( 'So each frame\'s samples land' ), spread = d.cue( 'Each sample is spread' );
	const blended = d.cue( 'and blended into the history' ), after = d.cue( 'After a few frames' ), every = d.cue( 'every output pixel' ), idea = d.cue( 'It is the idea' ), home = d.end + 0.2;
	const fade = ( selector, opacity, time, duration = 0.35 ) => tl.to( selector, { opacity, duration }, time );

	tl.set( `.fill, #history, .small, #nudge, .dots, #spread, #n-small, #n-spread, #n-history, #n-final, ${ frames.map( ( _, f ) => '#n-frame' + f ).join( ', ' ) }`, { opacity: 0 }, 0 );

	// one frame, small, and the jitter of the next ones
	fade( '#final', 0, small - 0.2 ); fade( '#small0, #n-small', 1, small );
	fade( '#nudge', 1, nudged );

	for ( let f = 1; f < SHOWN; f ++ ) {

		const time = nudged + 0.5 + ( f - 1 ) * ( land - nudged - 0.7 ) / ( SHOWN - 1 );

		tl.to( '#nudge', { x: ( frames[ f ][ 0 ].x - frames[ 0 ][ 0 ].x ) * CELL, y: ( frames[ f ][ 0 ].y - frames[ 0 ][ 0 ].y ) * CELL, duration: 0.4, ease: 'power2.inOut' }, time );
		fade( '#small' + ( f - 1 ), 0, time + 0.2 ); fade( '#small' + f, 1, time + 0.2 );

	}

	// the frames one by one: where their samples land in the output grid
	fade( '.small, #nudge, #n-small', 0, land - 0.2 );

	const step = ( f, time ) => {

		if ( f > 0 ) fade( `#dots${ f - 1 }`, f - 1 < SHOWN ? 0.25 : 0, time ), fade( `#n-frame${ f - 1 }`, 0, time - 0.1, 0.2 );
		fade( `#dots${ f }, #n-frame${ f }`, 1, time + 0.1 );
		if ( f < SHOWN ) fade( '.fill' + f, 1, time + 0.4 );

	};

	for ( let f = 0; f < SHOWN; f ++ ) step( f, land + f * ( spread - land - 0.8 ) / SHOWN );

	// one sample onto the pixels around it, and into the history
	fade( `.dots, #n-frame${ SHOWN - 1 }`, 0, spread - 0.2 ); fade( '#spread', 1, spread ); fade( '#n-spread', 1, d.cue( 'weighted by how close' ) );
	fade( '#spread, #n-spread', 0, blended - 0.2 ); fade( '#history, #n-history', 1, blended ); fade( '.fill', 0, blended + 0.4 );

	// the frames that are left, until every pixel holds a sample
	fade( '#n-history', 0, after - 0.2, 0.2 );
	for ( let f = SHOWN; f < frames.length; f ++ ) step( f, after + ( f - SHOWN ) * ( every + 0.4 - after ) / ( frames.length - SHOWN ) );
	fade( '#final', 1, every + 0.5 ); fade( '#history', 0, every + 0.9 );
	fade( `.dots, #n-frame${ frames.length - 1 }`, 0, idea - 0.2 ); fade( '#n-final', 1, idea );

	// back to the first picture
	fade( '#n-final', 0, home );
	tl.set( '#nudge', { x: 0, y: 0 }, home );

	// the real thing, over the diagram: clips of scenes/, on a plate that comes and goes with them
	const CLIP = [ 96, 458, 888, 680 ];
	const clip = ( name, at, to ) => {

		d.video( name, { at, duration: to - at, rect: CLIP } );
		if ( at > 0 ) fade( '#stage', 1, at, 0.25 );
		if ( to < d.duration ) fade( '#stage', 0, to - 0.25, 0.25 );

	};

	const label = ( id, x, anchor, word, fill ) => text( x, 1186, word, { id, size: 40, weight: 700, anchor, fill } );

	const collects = d.cue( 'It collects detail' );

	d.add( group( 'stage', [
		rect( 90, 452, 900, 760, { fill: C.panel, stroke: C.edge, sw: 4 } ),
		label( 'low', 114, 'start', 'LOW RES', C.warn ), label( 'up', 966, 'end', 'TAA UPSAMPLED', C.good ),
	] ) );

	// the same low-resolution frames, upscaled as they are and accumulated: side by side, then wiped across, then side by side again
	clip( 'taa-upsampling', 0, collects - 0.15 );
	fade( '#up', 0, collects );
	clip( 'taa-upsampling-wipe', idea, d.duration );
	fade( '#up', 1, idea + 0.9 ); fade( '#low', 0, idea + 2 ); fade( '#low', 1, d.duration - 1 );

}
