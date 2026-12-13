// The idea in one picture, then the road the video takes to it.

import { C, SAFE, arrow, group, line, panel, text } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d;

	const frame = ( id, x, label, accent ) => group( id, [
		panel( x, 250, 420, 236, { accent } ),
		text( x + 210, 384, label, { size: 44, weight: 900, anchor: 'middle', fill: accent } ),
	] );

	d.add( frame( 'last', 420, 'last frame', C.bounce ), frame( 'now', 1080, 'this frame', C.sun ) );
	d.add( arrow( 860, 368, 1060, 368, { id: 'reuse', stroke: C.bounce, sw: 6, head: 22 } ) );
	d.add( text( 960, 330, 'reuse', { id: 'word', size: 34, weight: 700, anchor: 'middle', fill: C.bounce } ) );

	const eras = [[ '1990', 'accumulation buffer' ], [ '2001', 'MSAA' ], [ '2009', 'post-process AA' ], [ '2014', 'TAA' ], [ '2018', 'temporal upscaling' ]];
	const step = SAFE.w / eras.length;

	d.add( line( SAFE.x, 690, SAFE.right, 690, { id: 'axis', stroke: C.dim } ) );
	d.add( eras.map( ( [ year, name ], i ) => group( `era${ i }`, [
		line( SAFE.x + step * ( i + 0.5 ), 676, SAFE.x + step * ( i + 0.5 ), 704, { stroke: i === 3 ? C.sun : C.ink } ),
		text( SAFE.x + step * ( i + 0.5 ), 650, year, { size: 40, weight: 900, anchor: 'middle', mono: true, fill: i === 3 ? C.sun : C.ink } ),
		text( SAFE.x + step * ( i + 0.5 ), 752, name, { size: 30, anchor: 'middle', fill: i === 3 ? C.sun : C.dim } ),
	] ) ) );

	tl.show( '#last', 0.3, { x: - 24 } );
	tl.show( '#now', d.cue( 'the last frame' ), { x: - 24 } );
	tl.show( '#reuse, #word', d.cue( 'this one missed' ) );
	tl.show( '#axis', d.cue( 'let\'s start' ) );
	tl.show( eras.map( ( _, i ) => `#era${ i }` ).join( ', ' ), d.cue( 'thirty years' ), { y: 16, stagger: 0.25 } );

}
