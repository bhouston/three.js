// Three kinds of motion a velocity has to include, and what a figure looks like when the third is left out.

import { C, SAFE, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';
import { DARK, INK, blend, render, shifted, view } from '../shared/taa2d.js';
import { JITTER, flag, head } from './_motion.js';

const move = ( x1, y1, x2, y2 ) => arrow( x1, y1, x2, y2, { stroke: C.violet, sw: 5, head: 18 } );
const was = { fill: 'none', stroke: C.bounce, sw: 3, 'stroke-dasharray': '8 7' };

// a tree and a house on the ground, and a car, drawn from their left end on the ground line
const tree = ( x, y, opts ) => polygon( [[ x, y ], [ x + 45, y - 150 ], [ x + 90, y ]], opts );
const house = ( x, y, opts ) => polygon( [[ x, y ], [ x, y - 80 ], [ x + 60, y - 130 ], [ x + 120, y - 80 ], [ x + 120, y ]], opts );
const car = ( x, y, opts ) => path( `M ${ x } ${ y } L ${ x } ${ y - 34 } L ${ x + 34 } ${ y - 38 } L ${ x + 58 } ${ y - 66 } L ${ x + 118 } ${ y - 66 } L ${ x + 142 } ${ y - 38 } L ${ x + 176 } ${ y - 32 } L ${ x + 176 } ${ y } Z`, { stroke: 'none', ...opts } );

// a figure with one jointed arm, the hand at angle `a` from straight down
function figure( x, y, a, opts = {}, armOpts = opts ) {

	const limb = { stroke: C.ink, sw: 12, ...opts }, sx = x, sy = y - 170;
	const ex = sx + Math.sin( a ) * 62, ey = sy + Math.cos( a ) * 62, hx = ex + Math.sin( a + 0.5 ) * 58, hy = ey + Math.cos( a + 0.5 ) * 58;

	return {
		body: [ circle( x, y - 222, 26, { fill: limb.stroke } ), path( `M ${ x } ${ sy - 14 } L ${ x } ${ y - 82 } M ${ x } ${ y - 82 } L ${ x - 26 } ${ y } M ${ x } ${ y - 82 } L ${ x + 26 } ${ y }`, limb ) ],
		arm: path( `M ${ sx } ${ sy } L ${ ex } ${ ey } L ${ hx } ${ hy }`, { ...limb, ...armOpts } ),
		hand: [ hx, hy ],
	};

}

// The figure as pixels, `k` frames into a walk: its root moves a pixel a frame and its arm swings.
const SPEED = 1, START = 8;
const angle = ( k ) => 0.9 + 0.9 * Math.sin( k * 0.5 - 5.7 );

// a larger share of the new frame than the other diagrams use, so that the arm of this frame can be seen in its trail
const SHARE = 0.25;

function walker( k ) {

	const x = START + SPEED * k, a = angle( k ), sx = x + 0.6, sy = 6, c = Math.cos( a ), s = Math.sin( a ), len = 6, half = 0.65;
	const box = ( x0, y0, x1, y1 ) => [[ x0, y0 ], [ x1, y0 ], [ x1, y1 ], [ x0, y1 ]];

	return { background: DARK, shapes: [
		{ points: Array.from( { length: 8 }, ( _, i ) => [ x + 1.7 * Math.cos( i * Math.PI / 4 + 0.39 ), 3.1 + 1.7 * Math.sin( i * Math.PI / 4 + 0.39 ) ] ), color: INK },
		{ points: box( x - 1.7, 5.1, x + 1.7, 9.6 ), color: INK },
		{ points: box( x - 1.7, 9.6, x - 0.3, 13.4 ), color: INK },
		{ points: box( x + 0.3, 9.6, x + 1.7, 13.4 ), color: INK },
		// the arm, from the shoulder
		{ points: [[ sx - c * half, sy + s * half ], [ sx + c * half, sy - s * half ], [ sx + c * half + s * len, sy - s * half + c * len ], [ sx - c * half + s * len, sy + s * half + c * len ]], color: INK },
	] };

}

export default function ( d ) {

	const { tl } = d;

	d.add( head( 'head', 'Three kinds of motion' ), head( 'head-bug', 'A classic bug' ) );

	// the three panels

	const w = 544, h = 520, top = 280, left = ( i ) => SAFE.x + i * ( w + 48 ), ground = top + 350;
	const names = [ 'camera', 'object', 'deformation' ];

	const frame = ( i ) => [
		rect( left( i ), top, w, h, { fill: C.panel, stroke: C.edge, sw: 2, rx: 14, cls: 'frame' } ),
		line( left( i ) + 30, ground, left( i ) + w - 30, ground, { stroke: C.faint, sw: 3 } ),
	];

	// the camera: everything in view shifts together
	const shift = - 86, x0 = left( 0 );

	// the object: the car moves and the rest stays
	const x1 = left( 1 ), solid = { fill: C.ink }, back = { fill: C.faint };

	// the deformation: the root stays and the arm swings
	const x2 = left( 2 ) + w / 2 - 20, then = figure( x2, ground, - 0.5, {}, { stroke: C.bounce, sw: 4, 'stroke-dasharray': '8 7' } ), now = figure( x2, ground, 1.3 );
	const [ ax, ay ] = then.hand, [ bx, by ] = now.hand, r = 128;

	const contents = [
		[
			tree( x0 + 150, ground, was ), house( x0 + 330, ground, was ),
			tree( x0 + 150 + shift, ground, solid ), house( x0 + 330 + shift, ground, solid ),
			move( x0 + 150 + 45, ground - 190, x0 + 150 + 45 + shift, ground - 190 ), move( x0 + 390, ground - 190, x0 + 390 + shift, ground - 190 ),
			move( x0 + 500, ground + 34, x0 + 500 + shift, ground + 34 ), move( x0 + 180, ground + 34, x0 + 180 + shift, ground + 34 ),
		],
		[
			tree( x1 + 50, ground, back ), house( x1 + 390, ground, back ),
			car( x1 + 120, ground - 14, was ), car( x1 + 270, ground - 14, solid ),
			circle( x1 + 308, ground - 14, 17, { fill: C.ink, stroke: C.panel, sw: 5 } ), circle( x1 + 408, ground - 14, 17, { fill: C.ink, stroke: C.panel, sw: 5 } ),
			move( x1 + 210, ground - 120, x1 + 360, ground - 120 ),
		],
		[
			now.body, then.arm, now.arm,
			path( `M ${ ax + 6 } ${ ay + 22 } A ${ r } ${ r } 0 0 0 ${ bx - 4 } ${ by + 26 }`, { stroke: C.violet, sw: 5 } ),
			polygon( [[ bx + 6, by + 8 ], [ bx - 16, by + 22 ], [ bx + 4, by + 34 ]], { fill: C.violet } ),
		],
	];

	d.add( group( 'panels', names.map( ( name, i ) => [
		frame( i ),
		group( `p${ i }`, [ contents[ i ], text( left( i ) + w / 2, top + h - 44, name, { size: 44, weight: 700, anchor: 'middle' } ) ] ),
	] ) ) );

	d.add( text( left( 2 ) + w / 2, top + h + 44, 'skinning · morph targets · vertex animation', { id: 'kinds', size: 24, fill: C.dim, anchor: 'middle' } ) );

	// the bug: the history is fetched where the root was, so the body is found and the arm is not

	const W = 30, H = 14, FRAMES = 12, v = view( 300, 270, 44 );
	const still = ( k ) => render( walker( k ), W, H, JITTER ), jittered = ( k ) => render( walker( k ), W, H, [ JITTER[ k % JITTER.length ] ] );
	const images = [ still( 0 ) ];

	for ( let k = 1; k <= FRAMES; k ++ ) images.push( blend( shifted( images[ k - 1 ], SPEED, 0, DARK ), jittered( k ), SHARE ) );

	const fx = v.X( START + FRAMES );

	d.add( group( 'bug', [
		images.map( ( image, k ) => group( `im${ k }`, [ v.image( image ), v.shapes( walker( k ), { sw: 2 } ) ] ) ),
		v.grid( W, H, { stroke: C.edge } ),
		group( 'root', [
			text( fx - 440, v.Y( 6.4 ), 'velocity of the root', { size: 30, weight: 700, fill: C.violet } ),
			move( fx - 440, v.Y( 7.2 ), fx - 440 + 240, v.Y( 7.2 ) ),
		] ),
		flag( fx + 300, v.Y( 12.4 ), 'the arm ghosts', C.warn, { id: 'ghost', drop: 0 } ),
	] ) );

	// the timeline

	tl.show( '#head', d.cue( 'three kinds of motion' ), { x: - 24 } ).show( '#panels', d.cue( 'three kinds of motion' ) );
	tl.show( '#p0', d.cue( 'The camera moving' ) );
	tl.show( '#p1', d.cue( 'The object moving' ) );
	tl.show( '#p2', d.cue( 'And the mesh deforming' ) ).show( '#kinds', d.cue( 'skinned characters' ) );
	tl.to( '#panels .frame', { stroke: C.warn, duration: 0.4, stagger: 0.25 }, d.cue( 'Miss any one' ) );

	const bug = d.cue( 'A classic bug' ), ghost = d.cue( 'so its arms ghost' ), each = ( ghost - bug - 0.5 ) / FRAMES;

	tl.hide( '#panels, #kinds, #head', bug - 0.4 );
	tl.show( '#head-bug', bug, { x: - 24 } ).show( '#bug', bug );

	for ( let k = 1; k <= FRAMES; k ++ ) tl.show( `#im${ k }`, bug + 0.5 + ( k - 1 ) * each, { duration: 0.12 } );

	tl.show( '#root', d.cue( 'its root transform' ) );
	tl.show( '#ghost', ghost, { scale: 0.7 } );

}
