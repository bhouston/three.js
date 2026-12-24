// One pixel, its past and its neighbors. Then the two papers.

import { C, arrow, group, rect, text } from '../shared/draw.js';

const S = 88, N = 5;

const grid = ( x, y, id, fills ) => group( id, Array.from( { length: N * N }, ( _, i ) => rect( x + ( i % N ) * S + 3, y + Math.floor( i / N ) * S + 3, S - 6, S - 6, { rx: 8, fill: C.panel, stroke: C.edge, sw: 2, ...fills[ i ] } ) ) );

function paper( y, id, year, who, title, what ) {

	return group( id, [
		rect( 260, y, 1400, 240, { fill: C.panel, stroke: C.edge, sw: 2, rx: 18 } ), rect( 260, y + 18, 8, 204, { fill: C.sun, rx: 4 } ),
		text( 310, y + 145, year, { size: 72, weight: 900, mono: true, fill: C.sun } ),
		text( 540, y + 78, who, { size: 36, weight: 700 } ), text( 540, y + 130, title, { size: 30, fill: C.dim } ), text( 540, y + 190, what, { size: 34, fill: C.bounce } ),
	] );

}

export default function ( d ) {

	const now = [ 1120, 270 ], then = [ 330, 270 ], centre = 12, near = [ 6, 8, 13, 16, 17 ];
	const middle = ( [ x, y ], i ) => [ x + ( i % N + 0.5 ) * S, y + ( Math.floor( i / N ) + 0.5 ) * S ];
	const [ cx, cy ] = middle( now, centre ), [ px, py ] = middle( then, centre );

	d.add( group( 'grids', [
		grid( ...then, 'then', { [ centre ]: { fill: C.bounce } } ),
		grid( ...now, 'now', { [ centre ]: { fill: C.sun } } ),
		text( then[ 0 ] + N * S / 2, 765, 'last frame', { id: 'then-name', size: 34, anchor: 'middle', fill: C.bounce } ),
		text( now[ 0 ] + N * S / 2, 765, 'this frame', { id: 'now-name', size: 34, anchor: 'middle', fill: C.sun } ),
		group( 'near', near.map( ( i ) => rect( middle( now, i )[ 0 ] - S / 2 + 3, middle( now, i )[ 1 ] - S / 2 + 3, S - 6, S - 6, { rx: 8, fill: C.good, 'fill-opacity': 0.75 } ) ) ),
		group( 'past', arrow( px + 50, py, cx - 52, cy, { stroke: C.bounce, sw: 7, head: 26 } ) ),
		group( 'arrows', near.map( ( i ) => {

			const [ x, y ] = middle( now, i ), l = Math.hypot( cx - x, cy - y );
			return arrow( x, y, cx - ( cx - x ) / l * 34, cy - ( cy - y ) / l * 34, { stroke: C.ink, sw: 5, head: 18 } );

		} ) ),
		text( 960, 852, 'reservoir-based spatiotemporal importance resampling', { id: 'name', size: 44, weight: 900, anchor: 'middle' } ),
	] ) );

	d.add(
		paper( 240, 'di', '2020', 'Bitterli, Wyman, Pharr, Shirley, Lefohn, Jarosz', 'Spatiotemporal reservoir resampling … with dynamic direct lighting', 'a sample is a point on a lamp' ),
		paper( 530, 'gi', '2021', 'Ouyang, Liu, Kettunen, Pharr, Pantaleoni', 'ReSTIR GI: Path resampling for real-time path tracing', 'a sample is a point that light bounces off' ),
	);

	const papers = d.cue( 'Benedikt Bitterli' );

	d.tl.show( '#now, #now-name', 0.3 ).show( '#then, #then-name', d.cue( 'One frame ago' ) ).show( '#near', d.cue( 'the pixels next to it' ) );
	d.tl.show( '#past, #arrows', d.cue( 'So merge them' ) ).show( '#name', d.cue( 'reservoir-based' ) );
	d.tl.hide( '#grids', papers - 0.3 ).show( '#di', papers ).show( '#gi', d.cue( 'A year later' ) );

}
