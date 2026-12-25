// Warps as lanes on a time axis, over the timeline of the one core that runs them. A warp runs for a short burst, issues
// a memory read and stalls for a long wait; the core switches to the next warp that is ready. Above, the register file:
// a fixed block that the warps fill, each a row of thread cells. Six thin warps keep the core busy all the time; when a
// warp needs twice the registers only three fit, and the core idles. The schedule is simulated cycle by cycle of the
// model, and it throws if six warps do not fill the core or if three do.

import { C, group, line, polygon, rect, text } from '../shared/draw.js';

const RUN = 50, WAIT = 250, T = 600; // cycles: a burst of work, the wait of a memory read, the time shown
const FILE = 6, THIN = 1, FAT = 2; // the register file, and what a warp takes of it
const X0 = 90, W = 900, PX = W / T;
const LY = 728, LP = 58, LH = 46, CY = 1088, CH = 62; // the lanes and the core
const FY = 482, FP = 36, N = 16; // the rows of the register file, and the thread cells of a row

// The core runs the warp that has been ready longest, and idles when none is.
function schedule( warps ) {

	const ready = Array( warps ).fill( 0 ), runs = [];
	let t = 0, idle = 0;

	while ( t < T ) {

		let w = - 1;

		for ( let k = 0; k < warps; k ++ ) if ( ready[ k ] <= t && ( w === - 1 || ready[ k ] < ready[ w ] ) ) w = k;

		if ( w === - 1 ) {

			const next = Math.min( T, ...ready );
			idle += next - t;
			t = next;
			continue;

		}

		runs.push( { warp: w, start: t, end: t + RUN } );
		t += RUN;
		ready[ w ] = t + WAIT; // it issues a read, and stalls

	}

	return { runs, idle };

}

export default function ( d ) {

	const { tl } = d, MANY = Math.floor( FILE / THIN ), FEW = Math.floor( FILE / FAT );
	const many = schedule( MANY ), few = schedule( FEW ), one = schedule( 1 );

	if ( many.idle !== 0 ) throw new Error( 'gpu-latency: the core idles with every warp in flight.' );
	if ( few.idle === 0 || one.idle <= few.idle ) throw new Error( 'gpu-latency: fewer warps do not leave the core idle.' );
	if ( WAIT < 4 * RUN ) throw new Error( 'gpu-latency: the wait is not long beside the work.' );

	// the lanes of fewer warps are those of the full schedule, so one picture serves both
	const key = ( { runs }, most ) => runs.filter( ( run ) => run.warp < most ).map( ( run ) => `${ run.warp }:${ run.start }` ).join();

	if ( key( few, FEW ) !== key( many, FEW ) || key( one, 1 ) !== key( many, 1 ) ) throw new Error( 'gpu-latency: the schedules do not nest.' );

	const hue = ( k ) => k % 2 === 0 ? C.sun : C.bounce, x = ( t ) => X0 + t * PX;
	const on = ( selector, t, duration = 0.3 ) => tl.to( selector, { opacity: 1, duration }, t ), off = ( selector, t, duration = 0.3 ) => tl.to( selector, { opacity: 0, duration }, t );
	const all = ( prefix, list ) => list.map( ( k ) => '#' + prefix + k ).join( ', ' ), warps = Array.from( { length: MANY }, ( _, k ) => k );

	// the register file: a row of thread cells per warp
	const cells = ( k, y, h ) => Array.from( { length: N }, ( _, c ) => rect( X0 + 6 + c * 55.5 + 3, y + 3, 49.5, h - 6, { fill: hue( k ), rx: 5 } ) );

	d.add(
		text( X0, 462, 'register file', { id: 'lab-file', size: 38, weight: 700 } ),
		text( X0 + W, 462, 'occupancy', { id: 'lab-occ', size: 42, weight: 700, anchor: 'end', fill: C.sun } ),
		rect( X0, FY - 6, W, FILE * FP + 12, { fill: C.panel, stroke: C.ink, sw: 4, rx: 10 } ),
		group( 'thin', warps.map( ( k ) => group( 'pw' + k, cells( k, FY + k * THIN * FP, THIN * FP ) ) ) ),
		group( 'fat', Array.from( { length: FEW }, ( _, k ) => cells( k, FY + k * FAT * FP, FAT * FP ) ) ),
	);

	// the lanes: bursts of work and the long waits between them
	const first = many.runs.find( ( run ) => run.warp === 0 ), wait = Math.min( T, first.end + WAIT ) - first.end;

	d.add( warps.map( ( k ) => {

		const y = LY + k * LP, runs = many.runs.filter( ( run ) => run.warp === k );

		return group( 'ln' + k, [
			rect( X0, y, W, LH, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ),
			runs.map( ( run, r ) => {

				const until = Math.min( T, run.end + WAIT );

				return [
					until > run.end ? rect( x( run.end ), y + 3, ( until - run.end ) * PX, LH - 6, { id: k === 0 && r === 0 ? 'st0' : undefined, fill: C.faint, 'fill-opacity': 0.55, stroke: C.dim, sw: 4, dash: '12 9', rx: 6 } ) : '',
					rect( x( run.start ) + 2, y + 3, RUN * PX - 4, LH - 6, { id: k === 0 && r === 1 ? 'again' : undefined, fill: hue( k ), rx: 6 } ),
				];

			} ),
		] );

	} ) );

	d.add( text( x( first.end ) + wait * PX / 2, LY + 35, 'memory read', { id: 'stlab', size: 34, weight: 700, anchor: 'middle' } ) );

	// the core: what it runs at each moment, over a ground that shows where it idles
	d.add(
		group( 'core', [
			rect( X0, CY, W, CH, { fill: C.warn, 'fill-opacity': 0.85, rx: 8 } ),
			many.runs.map( ( run ) => rect( x( run.start ), CY, RUN * PX, CH, { fill: hue( run.warp ), stroke: C.ground, sw: 4, cls: 'cs' + run.warp } ) ),
			rect( X0, CY, W, CH, { stroke: C.ink, sw: 4, rx: 8 } ),
			text( X0, 1192, 'core', { size: 40, weight: 700 } ),
			text( 470, 1192, 'time', { size: 38, weight: 700, fill: C.dim } ),
			line( 580, 1179, 650, 1179, { stroke: C.dim, sw: 5 } ), polygon( [[ 672, 1179 ], [ 648, 1166 ], [ 648, 1192 ]], { fill: C.dim } ),
		] ),
		text( X0 + W, 1192, 'idle', { id: 'lab-idle', size: 42, weight: 700, anchor: 'end', fill: C.warn } ),
	);

	const rest = warps.slice( 1 ), cut = warps.slice( FEW ), seg = ( list ) => list.map( ( k ) => '.cs' + k ).join( ', ' );

	tl.set( '#fat, #lab-idle', { opacity: 0 }, 0 );

	// one warp: a burst of work, then a long wait for memory
	off( `${ all( 'ln', rest ) }, ${ all( 'pw', rest ) }, ${ seg( rest ) }, #core, #lab-file, #lab-occ, #st0, #stlab`, 0.5 );
	tl.set( '#st0', { attr: { width: 0 } }, 0.9 );
	on( '#st0', 0.95, 0.1 );
	tl.to( '#st0', { attr: { width: + ( wait * PX ).toFixed( 1 ) }, duration: 1.2, ease: 'none' }, 1.1 );
	on( '#stlab', d.cue( 'cycles' ) );

	// a core that waits is idle most of the time
	on( '#core', d.cue( 'A CPU fights' ) );
	on( '#lab-idle', d.cue( 'A CPU fights' ) + 0.4 );
	tl.pulse( '#stlab', d.cue( 'When a warp stalls' ) + 0.4, { amount: 1.2 } );

	// it switches to a warp that is ready, and comes back
	on( '#ln1, #pw1, .cs1', d.cue( 'switches to another' ) );
	tl.pulse( '#again', d.cue( 'comes back later' ), { amount: 1.35 } );

	// enough warps: always work to do
	const enough = d.cue( 'With enough warps' );

	warps.slice( 2 ).forEach( ( k, i ) => on( `#ln${ k }, #pw${ k }, .cs${ k }`, enough + 0.2 + i * 0.4 ) );
	off( '#lab-idle', d.cue( 'always work' ) );
	on( '#lab-occ', d.cue( 'occupancy' ) );

	// fatter warps: fewer fit in the register file, and the core runs out of work
	const regs = d.cue( 'too many registers' ), fewer = d.cue( 'fewer warps fit' );

	on( '#lab-file', d.cue( 'a shader that uses' ) );
	off( '#thin', regs );
	on( '#fat', regs + 0.1, 0.5 );
	off( `${ all( 'ln', cut ) }, ${ seg( cut ) }`, fewer + 0.3 );
	on( '#lab-idle', d.cue( 'runs out of work' ) );
	tl.pulse( '#lab-idle', d.cue( 'runs out of work' ) + 0.4, { amount: 1.2 } );

	// back to the first picture
	off( '#fat, #lab-idle', d.end );
	on( `#thin, ${ all( 'ln', cut ) }, ${ seg( cut ) }`, d.end + 0.2 );

}
