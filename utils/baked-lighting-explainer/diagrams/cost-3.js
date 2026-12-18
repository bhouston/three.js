// The cost of the bake itself: its time for each room, and the GPU memory while it runs and once it is done.

import { C, group, rect, stat, text } from '../shared/draw.js';
import { room } from './_measured.js';

const X = 420, W = 760, TOP = 330, STEP = 150, H = 84;

export default function ( d ) {

	const rooms = [[ 'Bathroom', 'for the bathroom' ], [ 'Kitchen', 'for the kitchen' ], [ 'Living Room', 'for the living room' ]];
	const seconds = rooms.map( ( [ name ] ) => room( name ).bake.firstSeconds ), longest = Math.max( ...seconds );

	d.add( text( 96, 232, 'The bake · once', { id: 'head', size: 52, weight: 900 } ) );

	rooms.forEach( ( [ name, phrase ], i ) => {

		const y = TOP + i * STEP, w = seconds[ i ] / longest * W;

		d.add( group( `room${ i }`, [
			text( 96, y + H / 2 + 14, name === 'Living Room' ? 'Living room' : name, { size: 40, weight: 700 } ),
			rect( X, y, w, H, { fill: C.sun, 'fill-opacity': 0.3, stroke: C.sun, sw: 3, rx: 12 } ),
			text( X + w + 28, y + H / 2 + 14, `${ Math.round( seconds[ i ] ) } s`, { size: 40, weight: 900 } ),
		] ) );

		d.tl.show( `#room${ i }`, d.cue( phrase ), { x: - 24 } );

	} );

	// the memory: while baking, and what stays
	const peak = Math.max( ...rooms.map( ( [ name ] ) => room( name ).bake.peakMB ) );
	const kept = rooms.map( ( [ name ] ) => room( name ).runtime.layersMB );

	d.add(
		stat( 1420, 400, `${ Math.round( peak / 100 ) * 100 } MB`, 'GPU memory while baking', { id: 'peak', fill: C.warn, size: 76 } ),
		stat( 1420, 640, `${ Math.round( Math.min( ...kept ) / 10 ) * 10 }–${ Math.round( Math.max( ...kept ) / 10 ) * 10 } MB`, 'baked layers on the GPU', { id: 'kept', fill: C.good, size: 76 } ),
	);

	d.tl.show( '#peak', d.cue( 'about six hundred' ), { y: 16 } ).show( '#kept', d.cue( 'Once baked' ), { y: 16 } );

}
