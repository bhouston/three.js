// A value against time: four keyframes, and the value between them by three interpolations, linear, a cubic spline with
// flat tangents at the keys, and step. A dot follows the curve as time passes, and a ball beside the plot takes its value
// as a height. For rotations, two keys on a circle: slerp takes even steps along the arc, and a straight blend of the two
// takes even steps along the chord, which are uneven turns. All of it is computed, and the claims are checked.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const KEYS = [ 0.15, 0.85, 0.3, 0.7 ]; // the values of the keys, one a second
const PLOT = { x: 150, y: 1010, w: 660, h: 450 }, TRACK = 920, HERO = 1.5; // the plot, the ball, and the time of the first frame
const TURN = { c: [ 540, 960 ], r: 330, from: - 160, to: - 20, steps: 6 }; // the two rotations, in degrees

const LAST = KEYS.length - 1, px = ( t ) => PLOT.x + t / LAST * PLOT.w, py = ( v ) => PLOT.y - v * PLOT.h;
const segment = ( t ) => Math.min( LAST - 1, Math.floor( t ) );

const MODES = {
	linear: ( t ) => KEYS[ segment( t ) ] + ( KEYS[ segment( t ) + 1 ] - KEYS[ segment( t ) ] ) * ( t - segment( t ) ),
	cubic: ( t ) => { // a Hermite spline with flat tangents at the keys

		const i = segment( t ), u = t - i;
		return KEYS[ i ] + ( KEYS[ i + 1 ] - KEYS[ i ] ) * u * u * ( 3 - 2 * u );

	},
	step: ( t ) => KEYS[ Math.min( LAST, Math.floor( t ) ) ],
};

const rad = ( deg ) => deg * Math.PI / 180;
const fmt = ( x, y ) => `${ x.toFixed( 1 ) } ${ y.toFixed( 1 ) }`;

export default function ( d ) {

	const { tl } = d, { linear, cubic, step } = MODES;

	// linear turns a corner at a key and never slows; the cubic stops at every key
	const speed = ( f, t ) => ( f( t + 1e-5 ) - f( t - 1e-5 ) ) / 2e-5;

	if ( Math.abs( speed( linear, 1.2 ) - speed( linear, 1.8 ) ) > 1e-6 || Math.sign( speed( linear, 0.99 ) ) === Math.sign( speed( linear, 1.01 ) ) ) throw new Error( 'keyframes: linear interpolation does not keep its speed and turn a corner.' );
	if ( [ 0.001, 0.999, 1.001, 1.999 ].some( ( t ) => Math.abs( speed( cubic, t ) ) > 0.01 ) ) throw new Error( 'keyframes: the curve does not ease in and out of its keys.' );
	if ( step( 0.99 ) !== KEYS[ 0 ] || step( 1 ) !== KEYS[ 1 ] ) throw new Error( 'keyframes: step interpolation does not hold and jump.' );

	const sampled = ( f, n ) => Array.from( { length: LAST * n + 1 }, ( _, i ) => fmt( px( i / n ), py( f( i / n ) ) ) );
	const diamond = ( x, y, s, opts ) => polygon( [[ x, y - s ], [ x + s, y ], [ x, y + s ], [ x - s, y ]], opts );
	const held = 'M ' + KEYS.map( ( v, i ) => i === 0 ? fmt( px( 0 ), py( v ) ) : `${ fmt( px( i ), py( KEYS[ i - 1 ] ) ) } L ${ fmt( px( i ), py( v ) ) }` ).join( ' L ' );
	const guide = ( i ) => path( `M ${ fmt( px( i ), PLOT.y ) } V ${ py( KEYS[ i ] ).toFixed( 1 ) } H ${ PLOT.x }`, { id: 'guide' + i, stroke: C.ink, sw: 4, dash: '10 10' } );
	const start = [ px( HERO ), py( cubic( HERO ) ) ];

	d.add( group( 'plot', [
		line( TRACK, py( 0 ), TRACK, py( 1 ), { stroke: C.faint, sw: 8 } ),
		path( `M ${ PLOT.x } ${ py( 1 ) - 20 } V ${ PLOT.y } H ${ PLOT.x + PLOT.w + 20 }`, { stroke: C.ink, sw: 5 } ),
		text( PLOT.x - 30, py( 1 ) - 50, 'value', { size: 40, fill: C.dim } ),
		text( PLOT.x + PLOT.w + 20, PLOT.y + 58, 'time', { size: 40, fill: C.dim, anchor: 'end' } ),
		[ 1, 2 ].map( ( i ) => text( px( i ), PLOT.y + 58, i + ' s', { id: 'tick' + i, size: 42, weight: 700, anchor: 'middle' } ) ),
		guide( 1 ), guide( 2 ),
		group( 'frames', sampled( cubic, 10 ).filter( ( _, i ) => i % 10 !== 0 ).map( ( p ) => circle( ...p.split( ' ' ).map( Number ), 8, { fill: C.dim } ) ) ),
		path( 'M ' + sampled( linear, 1 ).join( ' L ' ), { id: 'linear', stroke: C.bounce, sw: 9, draw: true } ),
		path( 'M ' + sampled( cubic, 24 ).join( ' L ' ), { id: 'cubic', stroke: C.sun, sw: 9, pathLength: 1, 'stroke-dasharray': '1 2' } ),
		path( held, { id: 'step', stroke: C.good, sw: 9, draw: true } ),
		`<line id="head" x1="${ start[ 0 ] }" y1="${ py( 0 ) }" x2="${ start[ 0 ] }" y2="${ py( 1 ) }" stroke="${ C.ink }" stroke-width="4" stroke-dasharray="6 12" />`,
		group( 'keys', KEYS.map( ( v, i ) => diamond( px( i ), py( v ), 24, { id: 'key' + i, fill: C.ink, stroke: C.ground, sw: 5 } ) ) ),
		circle( ...start, 19, { id: 'dot', fill: C.ground, stroke: C.ink, sw: 8 } ),
		circle( TRACK, start[ 1 ], 28, { id: 'ball', fill: C.sun, stroke: C.ground, sw: 5 } ),
		rect( 330, 1104, 420, 84, { id: 'plate', fill: C.panel, stroke: C.edge, sw: 4, rx: 12 } ),
		[ 'linear', 'cubic spline', 'step' ].map( ( name, i ) => text( 540, 1162, name, { id: 'mode' + i, size: 46, weight: 700, anchor: 'middle', fill: [ C.bounce, C.sun, C.good ][ i ] } ) ),
	] ) );

	// two rotations, as directions from the center of a circle, and the blends between them
	const at = ( deg, r = TURN.r ) => [ TURN.c[ 0 ] + r * Math.cos( rad( deg ) ), TURN.c[ 1 ] + r * Math.sin( rad( deg ) ) ];
	const a = at( TURN.from ), b = at( TURN.to ), fraction = ( k ) => k / TURN.steps;
	const along = Array.from( { length: TURN.steps + 1 }, ( _, k ) => TURN.from + ( TURN.to - TURN.from ) * fraction( k ) ); // slerp: even turns
	const across = Array.from( { length: TURN.steps + 1 }, ( _, k ) => [ a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * fraction( k ), a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * fraction( k ) ] ); // a straight blend of the two
	const facing = across.map( ( p ) => Math.atan2( p[ 1 ] - TURN.c[ 1 ], p[ 0 ] - TURN.c[ 0 ] ) * 180 / Math.PI ), turns = facing.slice( 1 ).map( ( deg, k ) => deg - facing[ k ] );

	if ( Math.max( ...turns ) < 1.5 * Math.min( ...turns ) ) throw new Error( 'keyframes: the straight blend does not change speed.' );
	if ( across.slice( 1, - 1 ).every( ( p ) => Math.hypot( p[ 0 ] - TURN.c[ 0 ], p[ 1 ] - TURN.c[ 1 ] ) > 0.99 * TURN.r ) ) throw new Error( 'keyframes: the straight blend does not leave the arc.' );

	const badge = ( x, name, fill ) => [ rect( x - 130, 1104, 260, 84, { fill: C.panel, stroke: fill, sw: 5, rx: 12 } ), text( x, 1162, name, { size: 46, weight: 700, anchor: 'middle', fill } ) ];

	d.add( group( 'turn', [
		path( `M ${ fmt( ...at( 180 ) ) } A ${ TURN.r } ${ TURN.r } 0 0 1 ${ fmt( ...at( 0 ) ) }`, { stroke: C.faint, sw: 5 } ),
		group( 'chord', [
			line( ...a, ...b, { stroke: C.warn, sw: 6 } ),
			facing.slice( 1, - 1 ).map( ( deg ) => line( ...TURN.c, ...at( deg, TURN.r + 46 ), { stroke: C.warn, sw: 4, dash: '4 12' } ) ),
			across.slice( 1, - 1 ).map( ( p ) => circle( ...p, 12, { fill: C.warn } ) ),
			facing.slice( 1, - 1 ).map( ( deg ) => circle( ...at( deg, TURN.r + 46 ), 12, { fill: C.warn } ) ),
			badge( 700, 'lerp', C.warn ),
		] ),
		group( 'arc', [
			path( `M ${ fmt( ...a ) } A ${ TURN.r } ${ TURN.r } 0 0 1 ${ fmt( ...b ) }`, { stroke: C.good, sw: 10 } ),
			along.slice( 1, - 1 ).map( ( deg ) => circle( ...at( deg ), 14, { fill: C.good, stroke: C.ground, sw: 4 } ) ),
			badge( 380, 'slerp', C.good ),
		] ),
		line( ...TURN.c, ...a, { stroke: C.ink, sw: 8 } ), line( ...TURN.c, ...b, { stroke: C.ink, sw: 8 } ),
		circle( ...TURN.c, 14, { fill: C.ink } ),
		diamond( ...a, 24, { fill: C.ink, stroke: C.ground, sw: 5 } ), diamond( ...b, 24, { fill: C.ink, stroke: C.ground, sw: 5 } ),
	] ) );

	// time passes from `from` to `to`, and the dot and the ball follow the interpolation `f`
	function run( f, from, to, start, until ) {

		const cuts = new Set( [ from, to ] ), fine = f === cubic ? 10 : 1;

		for ( let i = Math.ceil( from * fine ); i <= Math.floor( to * fine ); i ++ ) cuts.add( i / fine );

		const times = [ ...cuts ].sort( ( p, q ) => p - q ), when = ( t ) => start + ( t - from ) / ( to - from ) * ( until - start );
		const place = ( t ) => {

			const x = + px( t ).toFixed( 1 ), y = + py( f( t ) ).toFixed( 1 );

			return [[ '#head', { x1: x, x2: x } ], [ '#dot', { cx: x, cy: y } ], [ '#ball', { cy: y } ]];

		};

		place( from ).forEach( ( [ id, attr ] ) => tl.set( id, { attr }, start ) );

		for ( let i = 1; i < times.length; i ++ ) {

			const go = { duration: when( times[ i ] ) - when( times[ i - 1 ] ), ease: 'none' };

			if ( f === step ) {

				// the value is held, and jumps at the key
				tl.to( '#head', { attr: place( times[ i ] )[ 0 ][ 1 ], ...go }, when( times[ i - 1 ] ) );
				tl.to( '#dot', { attr: { cx: + px( times[ i ] ).toFixed( 1 ) }, ...go }, when( times[ i - 1 ] ) );
				tl.set( '#dot, #ball', { attr: { cy: + py( f( times[ i ] ) ).toFixed( 1 ) } }, when( times[ i ] ) );

			} else place( times[ i ] ).forEach( ( [ id, attr ] ) => tl.to( id, { attr, ...go }, when( times[ i - 1 ] ) ) );

		}

	}

	const stores = d.cue( 'It stores' ), here = d.cue( 'Here at one' ), there = d.cue( 'there at two' ), between = d.cue( 'Everything in between' ), simplest = d.cue( 'The simplest' );
	const curves = d.cue( 'Curves give' ), steps = d.cue( 'Step interpolation' ), rotations = d.cue( 'Rotations need' ), animators = d.cue( 'Animators set' ), supply = d.cue( 'and the curves' );
	const runner = '#head, #dot, #ball', label = '#plate, #mode0, #mode1, #mode2';

	tl.set( '#frames, #guide1, #guide2, #mode0, #mode2', { opacity: 0 }, 0 );

	// every frame, and then only the keys
	tl.to( `#cubic, #keys, #plate, #mode1, ${ runner }`, { opacity: 0, duration: 0.3 }, 0.5 );
	tl.to( '#frames', { opacity: 1, duration: 0.3 }, 1 );
	tl.to( '#frames', { opacity: 0, duration: 0.4 }, stores );
	tl.to( '#keys', { opacity: 1, duration: 0.4 }, stores + 0.2 );
	tl.to( '#guide1', { opacity: 1, duration: 0.3 }, here );
	tl.pulse( '#key1, #tick1', here + 0.3, { amount: 1.3 } );
	tl.to( '#guide2', { opacity: 1, duration: 0.3 }, there );
	tl.pulse( '#key2, #tick2', there + 0.3, { amount: 1.3 } );
	tl.to( '#guide1, #guide2', { opacity: 0, duration: 0.3 }, between - 0.2 );
	tl.to( '#frames', { opacity: 1, duration: 0.5 }, between + 0.5 );
	tl.to( '#frames', { opacity: 0, duration: 0.3 }, simplest - 0.1 );

	// linear
	tl.to( '#plate, #mode0', { opacity: 1, duration: 0.3 }, d.cue( 'linear interpolation' ) );
	tl.draw( '#linear', d.cue( 'a straight line' ), { duration: 1 } );
	run( linear, 0, LAST, d.cue( 'which moves' ), curves - 0.2 );
	tl.to( runner, { opacity: 1, duration: 0.2 }, d.cue( 'which moves' ) );

	// the curve
	tl.to( '#linear, #mode0', { opacity: 0, duration: 0.2 }, curves - 0.2 );
	tl.set( '#cubic', { attr: { 'stroke-dasharray': '0 2' }, opacity: 1 }, curves - 0.1 );
	tl.to( '#cubic', { attr: { 'stroke-dasharray': '1 2' }, duration: 0.6, ease: 'none' }, curves );
	tl.to( '#mode1', { opacity: 1, duration: 0.2 }, curves );
	run( cubic, 0, LAST, curves + 0.3, steps - 0.2 );

	// step
	tl.to( '#cubic, #mode1', { opacity: 0, duration: 0.2 }, steps - 0.2 );
	tl.draw( '#step', steps, { duration: 0.6 } );
	tl.to( '#mode2', { opacity: 1, duration: 0.2 }, steps );
	run( step, 0, LAST, steps + 0.4, rotations - 0.2 );

	// rotations
	tl.to( '#plot', { opacity: 0, duration: 0.3 }, rotations - 0.1 );
	tl.show( '#turn', rotations + 0.2 );
	tl.show( '#arc', d.cue( 'along the arc' ) );
	tl.show( '#chord', d.cue( 'or the motion' ) );
	tl.hide( '#turn', animators - 0.3 );

	// the keys, and the curve between them: the first picture
	tl.set( `#step, ${ label }, ${ runner }`, { opacity: 0 }, animators - 0.2 );
	tl.to( '#plot', { opacity: 1, duration: 0.3 }, animators );
	tl.pulse( '#keys', d.cue( 'a few poses' ), { amount: 1.05 } );
	tl.set( '#cubic', { attr: { 'stroke-dasharray': '0 2' }, opacity: 1 }, supply - 0.1 );
	tl.to( '#cubic', { attr: { 'stroke-dasharray': '1 2' }, duration: 0.5, ease: 'none' }, supply );
	tl.to( `#plate, #mode1, ${ runner }`, { opacity: 1, duration: 0.3 }, supply );
	run( cubic, 0, HERO, supply + 0.1, d.end - 0.2 );

}
