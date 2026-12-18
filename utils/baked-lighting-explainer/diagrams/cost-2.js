// The frame time of each room at 1080p: the direct light, and the sliver the three baked layers add, against the 60 Hz budget.

import { C, group, line, rect, text } from '../shared/draw.js';
import { frame, room } from './_measured.js';

const X = 520, W = 1150, TOP = 330, STEP = 170, H = 96, BUDGET = 1000 / 60;

export default function ( d ) {

	const rooms = [[ 'Kitchen', 'The kitchen' ], [ 'Bathroom', 'The bathroom' ], [ 'Living Room', 'the living room' ]];
	const x = ( ms ) => X + ms / BUDGET * W;

	d.add( text( 96, 232, 'One frame · 1080p · TAAU', { size: 52, weight: 900 } ) );

	// the budget of a 60 Hz display
	d.add( group( 'budget', [
		line( x( BUDGET ), TOP - 40, x( BUDGET ), TOP + 2 * STEP + H + 20, { stroke: C.dim, sw: 3, dash: '10 10' } ),
		text( x( BUDGET ), TOP - 56, '60 Hz budget', { size: 28, fill: C.dim, anchor: 'end' } ),
	] ) );

	rooms.forEach( ( [ name, phrase ], i ) => {

		const { direct, all } = room( name ).fps, y = TOP + i * STEP, live = 1000 / direct, baked = Math.max( 1000 / all - live, 0 );

		d.add( group( `room${ i }`, [
			text( 96, y + H / 2 + 15, name === 'Living Room' ? 'Living room' : name, { size: 44, weight: 700 } ),
			rect( X, y, W, H, { stroke: C.edge, sw: 2, rx: 12 } ),
			rect( X, y, x( live ) - X, H, { fill: C.sun, 'fill-opacity': 0.3, stroke: C.sun, sw: 3, rx: 12 } ),
			text( x( live + baked ) + 36, y + H / 2 + 15, `${ frame( all ) } ms`, { size: 44, weight: 900 } ),
		] ) );

		d.add( group( `baked${ i }`, [
			rect( x( live ), y, Math.max( x( live + baked ) - x( live ), 8 ), H, { fill: C.good, rx: 4 } ),
			text( x( live + baked ) + 36, y + H + 34, `baked layers: +${ baked.toFixed( 1 ) } ms`, { size: 28, weight: 700, fill: C.good } ),
		] ) );

		d.tl.show( `#room${ i }`, d.cue( phrase ), { x: - 24 } );

	} );

	d.tl.show( '#budget', d.cue( 'about six milliseconds' ) );
	d.tl.show( '#baked0, #baked1, #baked2', d.cue( 'the three baked layers' ), { stagger: 0.15 } );

}
