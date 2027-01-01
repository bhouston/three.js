// The PlayCanvas case study (https://verifyscript.org/docs/case-studies/playcanvas) in under a minute: the count of bugs, one of them
// found by a contract, why to verify, three more bugs and their effects, and the address. The bugs are computed with the code
// of the engine, and the video does not build when one of them does not happen.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';
import { head as centered, mono as code, story } from '../shared/scenes.js';

// PlayCanvas: src/core/math/math.js
const isPowerOfTwo = ( x ) => x !== 0 && ! ( x & ( x - 1 ) );

// PlayCanvas: AnimBlendTree1D.calculateWeights, for a walk at speed 1 and a run at speed 2
function weights( speed ) {

	const inside = speed >= 1 && speed <= 2;
	return inside ? [ 2 - speed, speed - 1 ] : [ 0, 0 ];

}

// PlayCanvas: isExitTimeInFrame of anim-controller.js, for a looping state
function exits( before, progress, exitTime ) {

	before -= Math.floor( before );
	progress -= Math.floor( progress );
	return progress === before ? progress === exitTime : exitTime > before && exitTime <= progress;

}

// PlayCanvas: CoreExporter.calcTextureSize
function textureSize( width, height, max ) {

	const scale = Math.min( max / Math.max( width, height ), 1 );
	return [ Math.round( width * scale ), Math.round( height * scale ) ];

}

const head = ( x, y, content, size, fill, opts = {} ) => centered( x, y, content, size, fill, { anchor: 'start', ...opts } );
const mono = ( x, y, content, size, fill, opts = {} ) => code( x, y, content, size, fill, { anchor: 'start', ...opts } );

export default function ( d ) {

	const { tl } = d, { scene, pop, cover, hook, grid, why, end } = story( d );

	cover( { bugs: 24, project: 'PlayCanvas' } );
	hook( {
		title: 'IS IT A POWER OF TWO?',
		source: [ '/**', ' * @requires x >= 1', ' * @ensures implies(result,', ' *   Number.isInteger(x))', ' */', 'function isPowerOfTwo(x) {', '  return ((x !== 0)', '    && !(x & (x - 1)));', '}' ],
		rule: [ 2, 3 ],
		output: [ 'x = 1.573117832857383', [ ' → true', C.fn ]],
	} );

	// 2.5 joins the powers of two

	const club = d.cue( 'So according' ), guest = d.cue( '2.5 is' ), oops = d.cue( 'Oops' );

	if ( ! isPowerOfTwo( 2.5 ) || ! [ 1, 2, 4, 8 ].every( isPowerOfTwo ) || isPowerOfTwo( 3 ) ) throw new Error( 'playcanvas: isPowerOfTwo does not take 2.5 for a power of two.' );

	const member = ( id, x, label, fill, ink, r = 92 ) => group( id, [ circle( x, 850, r, { fill } ), head( x, 850 + 46, label, 130, ink, { anchor: 'middle' } ) ] );

	scene( 'club', C.ink, club,
		head( 540, 330, 'THE POWERS OF TWO', 120, C.yellow, { anchor: 'middle' } ),
		head( 540, 440, '(ACCORDING TO THIS CODE)', 80, C.paper, { anchor: 'middle' } ),
		member( 'm1', 140, '1', C.paper, C.ink ), member( 'm2', 340, '2', C.paper, C.ink ), member( 'm4', 740, '4', C.paper, C.ink ), member( 'm8', 940, '8', C.paper, C.ink ),
		member( 'guest', 540, '2.5', C.red, C.paper, 100 ),
		group( 'call', [ mono( 540, 1120, [[ 'isPowerOfTwo', C.fn ], '(', [ '2.5', C.yellow ], ')' ], 58, C.paper, { anchor: 'middle' } ), mono( 540, 1210, '// true', 58, C.good, { anchor: 'middle', weight: 700 } ) ] ),
		`<g transform="rotate( -7 540 620 )">${ group( 'oops', [ rect( 250, 500, 580, 230, { fill: C.yellow } ), head( 540, 695, 'OOPS.', 230, C.ink, { anchor: 'middle' } ) ] ) }</g>`,
	);
	tl.fromTo( '#m1, #m2', { x: 100 }, { x: 0, duration: 0.3, ease: 'back.out(2)' }, guest - 0.15 );
	tl.fromTo( '#m4, #m8', { x: - 100 }, { x: 0, duration: 0.3, ease: 'back.out(2)' }, guest - 0.15 );
	tl.fromTo( '#guest', { y: - 1100 }, { y: 0, duration: 0.6, ease: 'bounce.out' }, guest - 0.1 );
	tl.show( '#call', guest + 0.5, { y: 20 } );
	pop( '#oops', oops );

	grid( { contracts: 437, functions: 10452 } );
	why( { proof: '✓ 5,617 tests pass', got: 'These bugs' } );

	// A character that runs faster than its blend tree: the weights are those of the engine, and the pose moves only while they are not all 0

	const run = d.cue( 'Run faster' ), freeze = d.cue( 'freezes' ), leave = d.cue( 'A looping' ), FRAME = 1 / 20;
	const speedAt = ( t ) => t < run + 0.3 ? 1 : t < freeze ? 1 + ( t - run - 0.3 ) / ( freeze - run - 0.3 ) : Math.min( 3, 2 + ( t - freeze + FRAME ) * 5 );
	const frames = [], turned = ( speed ) => FRAME * ( 7 + 6 * weights( speed )[ 1 ] );
	let pose = null, phase = Math.PI * 4.5; // it freezes at the widest of a stride

	for ( let t = run - 0.25; weights( speedAt( t ) )[ 0 ] + weights( speedAt( t ) )[ 1 ] > 0; t += FRAME ) phase -= turned( speedAt( t ) );

	for ( let t = run - 0.25; t < leave + 0.2; t += FRAME ) {

		const speed = speedAt( t ), [ walk, jog ] = weights( speed );

		if ( walk + jog > 0 ) {

			phase += turned( speed );
			const swing = 26 * walk + 50 * jog, bend = 34 * walk + 82 * jog, limb = ( a ) => [ - 8 - swing * Math.sin( a ), 8 + bend * Math.max( 0, Math.cos( a ) ) ];
			pose = { legs: [ limb( phase ), limb( phase + Math.PI ) ], arms: [ phase + Math.PI, phase ].map( ( a ) => - swing * 0.9 * Math.sin( a ) ), elbow: - 30 * walk - 85 * jog, lean: 3 * walk + 13 * jog, bob: - ( 6 + 16 * jog ) * Math.abs( Math.cos( phase ) ) };

		}

		frames.push( { t, speed, pose, frozen: walk + jog === 0 } );

	}

	const first = frames.find( ( frame ) => frame.frozen );

	if ( first === undefined || Math.abs( first.t - freeze ) > 0.15 || ! frames.at( - 1 ).frozen ) throw new Error( 'playcanvas: the character does not freeze when it is said.' );

	const limb = ( id, length, next, stroke ) => `<g id="${ id }"><line x1="0" y1="0" x2="0" y2="${ length }" stroke="${ stroke }" stroke-width="40" stroke-linecap="round" />${ next ? `<g transform="translate( 0 ${ length } )">${ next }</g>` : '' }</g>`;
	const foot = ( stroke ) => `<line x1="0" y1="0" x2="34" y2="0" stroke="${ stroke }" stroke-width="40" stroke-linecap="round" />`;
	const leg = ( k, stroke ) => limb( `thigh${ k }`, 118, limb( `shin${ k }`, 112, foot( stroke ), stroke ), stroke ), arm = ( k, stroke ) => `<g transform="translate( 0 -165 )">${ limb( `arm${ k }`, 84, limb( `fore${ k }`, 76, '', stroke ), stroke ) }</g>`;
	const speedX = ( speed ) => 200 + speed * 220, back = '#e0a98a';

	scene( 'freeze', C.red, run,
		head( 540, 340, 'FROZEN MID-STRIDE', 130, C.paper, { anchor: 'middle' } ),
		mono( 540, 410, 'AnimBlendTree1D', 42, C.yellow, { anchor: 'middle' } ),
		group( 'road', Array.from( { length: 40 }, ( _, k ) => line( k * 160, 1012, k * 160 + 90, 1012, { stroke: C.yellow, sw: 10 } ) ) ),
		`<g transform="translate( 540 738 )"><g id="runner">${ arm( 1, back ) }${ leg( 1, back ) }<g id="torso"><line x1="0" y1="-8" x2="0" y2="-165" stroke="${ C.paper }" stroke-width="62" stroke-linecap="round" /><circle cx="10" cy="-256" r="50" fill="${ C.paper }" /></g>${ leg( 0, C.paper ) }${ arm( 0, C.paper ) }</g></g>`,
		line( speedX( 0 ), 1150, speedX( 3.2 ), 1150, { stroke: C.paper, sw: 8 } ), line( speedX( 1 ), 1150, speedX( 2 ), 1150, { stroke: C.yellow, sw: 18 } ),
		[[ 1, 'WALK' ], [ 2, 'RUN' ]].map( ( [ at, name ] ) => [ circle( speedX( at ), 1150, 20, { fill: C.yellow } ), head( speedX( at ), 1232, name, 64, C.yellow, { anchor: 'middle' } ) ] ),
		head( speedX( 3 ), 1232, 'NO POSE', 64, C.paper, { id: 'nopose', anchor: 'middle' } ),
		circle( speedX( 1 ), 1150, 34, { id: 'knob', fill: C.ink, stroke: C.paper, sw: 8 } ),
	);

	const turn = ( selector, pick ) => tl.to( selector, { keyframes: frames.map( ( { pose } ) => ( { attr: { transform: `rotate(${ pick( pose ).toFixed( 1 ) })` }, duration: FRAME, ease: 'none' } ) ) }, frames[ 0 ].t );

	d.parts[ d.parts.length - 1 ] = d.parts.at( - 1 ).replace( /<g id="((?:thigh|shin|arm|fore)\d|torso)">/g, '<g id="$1" transform="rotate(0)">' );

	for ( const k of [ 0, 1 ] ) {

		turn( `#thigh${ k }`, ( pose ) => pose.legs[ k ][ 0 ] );
		turn( `#shin${ k }`, ( pose ) => pose.legs[ k ][ 1 ] );
		turn( `#arm${ k }`, ( pose ) => pose.arms[ k ] );
		turn( `#fore${ k }`, ( pose ) => pose.elbow );

	}

	turn( '#torso', ( pose ) => pose.lean );
	tl.to( '#runner', { keyframes: frames.map( ( { pose } ) => ( { y: + pose.bob.toFixed( 1 ), duration: FRAME, ease: 'none' } ) ) }, frames[ 0 ].t );
	tl.to( '#knob', { keyframes: frames.map( ( { speed } ) => ( { attr: { cx: speedX( speed ) }, duration: FRAME, ease: 'none' } ) ) }, frames[ 0 ].t );
	tl.fromTo( '#road', { x: 0 }, { x: - 3600, duration: leave + 0.2 - run, ease: 'power1.in' }, run ); // the character still moves over the ground
	pop( '#nopose', freeze );

	// A loop that steps over its exit: frames of 1/8 of the clip, and an exit at 0.9

	const loop = leave, over = d.cue( 'step right over' ), never = d.cue( 'and never leave' ), EXIT = 0.9, LOOPS = 250, R = 290;
	const at = ( progress, r = R ) => [ 540 + r * Math.sin( progress * 2 * Math.PI ), 800 - r * Math.cos( progress * 2 * Math.PI ) ];

	for ( let k = 0; k < LOOPS * 8; k ++ ) if ( exits( k / 8, ( k + 1 ) / 8, EXIT ) ) throw new Error( 'playcanvas: the loop takes its exit.' );
	if ( ! exits( 0.875, 0.95, EXIT ) ) throw new Error( 'playcanvas: a finer step does not take the exit.' );

	const hops = Math.ceil( ( d.cue( 'And export' ) - loop ) / 0.16 ), cue = over + 0.5 - 7 * 0.16; // the hop over the exit, from 7/8 to 0

	scene( 'loop', C.midnight, loop,
		head( 540, 340, 'MISSES ITS EXIT', 150, C.paper, { anchor: 'middle' } ),
		mono( 540, 410, 'AnimController.update', 42, C.yellow, { anchor: 'middle' } ),
		circle( 540, 800, R, { fill: 'none', stroke: '#40516a', sw: 22 } ),
		Array.from( { length: 8 }, ( _, k ) => circle( ...at( k / 8 ), 18, { fill: '#acbbcd' } ) ),
		group( 'exit', [ line( ...at( EXIT, R - 60 ), ...at( EXIT, R + 70 ), { stroke: '#ff8676', sw: 16 } ), head( 300, 580, 'EXIT', 110, '#ff8676', { anchor: 'end' } ) ] ),
		head( 540, 850, 1, 200, C.paper, { id: 'loops', anchor: 'middle' } ), head( 540, 930, 'LOOPS', 80, '#acbbcd', { anchor: 'middle' } ),
		circle( ...at( 0 ), 42, { id: 'dot', fill: C.yellow } ),
		group( 'still', [ head( 540, 1265, 'STILL GOING', 130, C.yellow, { anchor: 'middle' } ) ] ),
	);
	for ( let k = 0; k < hops; k ++ ) {

		const time = cue + k * 0.16, [ cx, cy ] = at( ( k + 1 ) / 8 );
		if ( time > loop ) tl.to( '#dot', { attr: { cx: + cx.toFixed( 1 ), cy: + cy.toFixed( 1 ) }, duration: 0.09, ease: 'power2.out' }, time );

	}

	tl.pulse( '#exit', over + 0.4, { amount: 1.25 } );
	tl.count( '#loops', over + 0.6, 1, LOOPS, { duration: 0.95, ease: 'power2.in' } );
	tl.show( '#still', never, { y: 30 } );

	// A texture that loses its only row

	const texture = d.cue( 'And export' ), none = d.cue( 'no pixels' ), [ width, height ] = textureSize( 1024, 1, 256 );

	if ( width !== 256 || height !== 0 ) throw new Error( 'playcanvas: the texture keeps a row.' );

	const small = 900 * width / 1024, hue = ( k ) => `hsl( ${ k * 11 } 75% 50% )`;

	scene( 'texture', C.paper, texture,
		head( 540, 340, 'THE VANISHING TEXTURE', 108, C.ink, { anchor: 'middle' } ),
		mono( 540, 410, 'GltfExporter.build', 42, C.red, { anchor: 'middle' } ),
		head( 540, 600, '1024 × 1', 150, C.ink, { anchor: 'middle' } ),
		Array.from( { length: 30 }, ( _, k ) => rect( 90 + k * 30, 640, 30.5, 56, { fill: hue( k ) } ) ),
		group( 'export', [ path( 'M 540 740 V 850 M 500 812 L 540 852 L 580 812', { stroke: C.ink, sw: 12 } ), text( 590, 806, 'export, max size 256', { size: 38, weight: 700, fill: C.ink } ) ] ),
		rect( 540 - small / 2, 890, small, 56, { id: 'hole', stroke: C.ink, sw: 5, dash: '12 12' } ),
		group( 'result', Array.from( { length: 30 }, ( _, k ) => rect( 540 - small / 2 + k * small / 30, 890, small / 30 + 0.5, 56, { fill: hue( k ) } ) ) ),
		group( 'zero', [ head( 540, 1180, [ `${ width } × `, [ height, C.red ]], 260, C.ink, { anchor: 'middle' } ), text( 540, 1250, 'no rows, no pixels', { size: 46, weight: 800, fill: C.ink, anchor: 'middle' } ) ] ),
	);
	tl.show( '#export', d.cue( 'texture one pixel' ), { y: - 20 } );
	tl.show( '#result', d.cue( 'You can get' ), { duration: 0.2 } );
	tl.show( '#hole', none, { duration: 0.1 } );
	tl.to( '#result', { scaleY: 0, transformOrigin: '50% 50%', duration: 0.25, ease: 'power3.in' }, none - 0.1 );
	pop( '#zero', none + 0.1 );

	end();

}
