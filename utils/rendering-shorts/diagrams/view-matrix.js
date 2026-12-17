// A scene and its camera from above, on the grid of the world, and a fixed cross: the origin and axes of view space. The
// view matrix is built from the eye, the target and up by two cross products, and every object is drawn where that
// matrix puts it: the whole world turns and slides until the camera is on the cross, looking up the page along -z.
// Between, the three inputs and the three axes they give, in an axonometric view. The matrix and its claims are checked.

import { AREA, C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const U = 100, W0 = [ 150, 420 ], O = [ 540, 1100 ]; // a unit in pixels, where the world's origin is drawn, and the cross
const EYE = [ 7, 0, 4.8 ], TARGET = [ 4, 0, 2 ], UP = [ 0, 1, 0 ];
const THINGS = [ { at: TARGET, kind: 'square' }, { at: [ 5.8, 0, 1.8 ], kind: 'circle' }, { at: [ 3.2, 0, 3.6 ], kind: 'triangle' } ];
const STEP = 1.5; // how far the camera steps to its left
const FOV = 28 * Math.PI / 180, REACH = 5.6;

// the axonometric view of the three inputs: where a unit of x, y and z goes on the screen
const AXO = { o: [ 470, 900 ], g: 250, x: [ 0.92, 0.25 ], y: [ 0, - 1 ], z: [ - 0.4, 0.6 ], eye: [ 0, 0.5, 1.2 ], target: [ 0.3, 0, - 1.8 ], arm: 300 };

const f = ( v ) => v.toFixed( 1 );
const sub = ( a, b ) => [ a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ], a[ 2 ] - b[ 2 ] ];
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const unit = ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) );

// The axes of a camera at `eye` that looks at `target`, and its view matrix, as rows.
function lookAt( eye, target, up ) {

	const forward = unit( sub( target, eye ) ), right = unit( cross( forward, up ) ), above = cross( right, forward );

	for ( const [ a, b ] of [[ forward, right ], [ forward, above ], [ right, above ]] ) if ( Math.abs( dot( a, b ) ) > 1e-12 ) throw new Error( 'view-matrix: two axes are not perpendicular.' );

	const back = forward.map( ( v ) => - v ); // the camera looks down -z

	return { forward, right, above, rows: [[ ...right, - dot( right, eye ) ], [ ...above, - dot( above, eye ) ], [ ...back, - dot( back, eye ) ]] };

}

const apply = ( rows, p ) => rows.map( ( row ) => row[ 0 ] * p[ 0 ] + row[ 1 ] * p[ 1 ] + row[ 2 ] * p[ 2 ] + row[ 3 ] );
const world = ( [ x, , z ] ) => [ W0[ 0 ] + U * x, W0[ 1 ] + U * z ]; // from above: x to the right, z down the page
const view = ( [ x, , z ] ) => [ O[ 0 ] + U * x, O[ 1 ] + U * z ];

export default function ( d ) {

	const { tl } = d, camera = lookAt( EYE, TARGET, UP ), eye = world( EYE );

	// the claims: the eye goes to the origin and the target to -z
	const seen = apply( camera.rows, TARGET );

	if ( apply( camera.rows, EYE ).some( ( v ) => Math.abs( v ) > 1e-12 ) ) throw new Error( 'view-matrix: the camera is not at the origin.' );
	if ( Math.abs( seen[ 0 ] ) > 1e-12 || Math.abs( seen[ 1 ] ) > 1e-12 || seen[ 2 ] >= 0 ) throw new Error( 'view-matrix: the camera does not look down -z.' );

	// the turn and the slide of the page that the matrix amounts to, from above
	const turn = - 90 - Math.atan2( camera.forward[ 2 ], camera.forward[ 0 ] ) * 180 / Math.PI, cos = Math.cos( turn * Math.PI / 180 ), sin = Math.sin( turn * Math.PI / 180 );
	const slide = [ O[ 0 ] - eye[ 0 ], O[ 1 ] - eye[ 1 ] ], moved = ( [ x, y ] ) => [ O[ 0 ] + cos * ( x - eye[ 0 ] ) - sin * ( y - eye[ 1 ] ), O[ 1 ] + sin * ( x - eye[ 0 ] ) + cos * ( y - eye[ 1 ] ) ];
	const stepped = lookAt( sub( EYE, camera.right.map( ( v ) => v * STEP ) ), sub( TARGET, camera.right.map( ( v ) => v * STEP ) ), UP );

	for ( const thing of THINGS ) {

		const at = world( thing.at ), there = view( apply( camera.rows, thing.at ) ), drawn = moved( at ), after = apply( stepped.rows, thing.at ), before = apply( camera.rows, thing.at );

		if ( Math.hypot( drawn[ 0 ] - there[ 0 ], drawn[ 1 ] - there[ 1 ] ) > 1e-6 ) throw new Error( 'view-matrix: the page is not moved as the matrix moves the world.' );
		if ( Math.abs( after[ 0 ] - before[ 0 ] - STEP ) > 1e-9 || Math.abs( after[ 2 ] - before[ 2 ] ) > 1e-9 ) throw new Error( 'view-matrix: a step to the left does not slide the scene to the right.' );
		if ( Math.abs( Math.atan2( before[ 0 ], - before[ 2 ] ) ) > FOV || - before[ 2 ] > REACH ) throw new Error( 'view-matrix: an object is not in view.' );

		for ( const [ x, y ] of [ at, there, [ there[ 0 ] + STEP * U, there[ 1 ] ]] ) if ( x < AREA.x + 60 || x > AREA.right - 60 || y < AREA.y + 60 || y > AREA.bottom ) throw new Error( 'view-matrix: an object leaves the picture.' );

	}

	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 42, weight: 700, ...opts } );
	const marker = ( id, fill ) => `<marker id="${ id }" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ fill }" /></marker>`;
	const vector = ( id, [ x1, y1 ], [ x2, y2 ], stroke, mark, opts = '' ) => `<line id="${ id }" x1="${ f( x1 ) }" y1="${ f( y1 ) }" x2="${ f( x2 ) }" y2="${ f( y2 ) }" stroke="${ stroke }" stroke-width="8" stroke-linecap="round" marker-end="url(#${ mark })" ${ opts }/>`;

	// the world, from above: its grid and what stands on it
	const lines = [];

	for ( let i = - 16; i <= 26; i ++ ) lines.push( `M ${ W0[ 0 ] + U * i } -1500 V 3500 M -1500 ${ W0[ 1 ] + U * i } H 2600` );

	const shape = ( { at, kind } ) => {

		const [ x, y ] = world( at );

		if ( kind === 'square' ) return rect( x - 45, y - 45, 90, 90, { fill: C.bounce, stroke: C.ground, sw: 5 } );
		if ( kind === 'circle' ) return circle( x, y, 50, { fill: C.good, stroke: C.ground, sw: 5 } );
		return polygon( [[ x, y - 58 ], [ x + 54, y + 40 ], [ x - 54, y + 40 ]], { fill: C.ink, stroke: C.ground, sw: 5, 'stroke-linejoin': 'round' } );

	};

	// the camera, drawn where it stands in the world: along its forward and its right
	const [ fx, , fz ] = camera.forward, [ rx, , rz ] = camera.right, local = ( a, b ) => [ eye[ 0 ] + a * fx + b * rx, eye[ 1 ] + a * fz + b * rz ];
	const reach = REACH * U, wide = reach * Math.tan( FOV );

	d.add(
		`<defs>${ marker( 'mi', C.ink ) }${ marker( 'ms', C.sun ) }${ marker( 'mb', C.bounce ) }${ marker( 'mg', C.good ) }${ marker( 'md', C.dim ) }<clipPath id="clip"><rect x="${ AREA.x }" y="${ AREA.y }" width="${ AREA.w }" height="${ AREA.h }" rx="20" /></clipPath></defs>`,
		group( 'top', [
			group( null, [
				rect( AREA.x, AREA.y, AREA.w, AREA.h, { fill: C.panel } ),
				group( 'world', [ path( lines.join( ' ' ), { stroke: C.edge, sw: 4 } ), THINGS.map( shape ) ] ),
				group( 'cam', [
					polygon( [ eye, local( reach, - wide ), local( reach, wide ) ], { fill: C.sun, opacity: 0.16 } ),
					line( ...eye, ...local( reach, - wide ), { stroke: C.sun, sw: 4 } ), line( ...eye, ...local( reach, wide ), { stroke: C.sun, sw: 4 } ),
					polygon( [ local( - 66, - 30 ), local( - 14, - 30 ), local( - 14, - 14 ), local( 12, - 26 ), local( 12, 26 ), local( - 14, 14 ), local( - 14, 30 ), local( - 66, 30 ) ], { fill: C.sun, stroke: C.ground, sw: 5, 'stroke-linejoin': 'round' } ),
				] ),
			], { 'clip-path': 'url(#clip)' } ),
			group( 'cross', [
				vector( 'ax', [ O[ 0 ] - 190, O[ 1 ] ], [ O[ 0 ] + 190, O[ 1 ] ], C.ink, 'mi', 'opacity="0.9"' ),
				vector( 'az', O, [ O[ 0 ], O[ 1 ] - 300 ], C.ink, 'mi', 'opacity="0.9"' ),
				label( O[ 0 ] + 26, O[ 1 ] - 250, '−z', { id: 'lz', mono: true } ),
				label( O[ 0 ] + 176, O[ 1 ] + 52, 'x', { mono: true } ),
				label( O[ 0 ] - 190, O[ 1 ] + 58, 'origin', { id: 'lorigin' } ),
			] ),
			group( 'left', [ vector( 'stepleft', [ O[ 0 ] - 80, O[ 1 ] - 60 ], [ O[ 0 ] - 230, O[ 1 ] - 60 ], C.sun, 'ms' ) ] ),
		] ),
	);

	// the three inputs and the three axes, in an axonometric view
	const A = ( [ x, y, z ] ) => [ AXO.o[ 0 ] + AXO.g * ( x * AXO.x[ 0 ] + y * AXO.y[ 0 ] + z * AXO.z[ 0 ] ), AXO.o[ 1 ] + AXO.g * ( x * AXO.x[ 1 ] + y * AXO.y[ 1 ] + z * AXO.z[ 1 ] ) ];
	const frame = lookAt( AXO.eye, AXO.target, UP ), e = A( AXO.eye ), t = A( AXO.target ), foot = A( [ AXO.eye[ 0 ], 0, AXO.eye[ 2 ] ] );
	const tip = ( axis, k = AXO.arm / AXO.g ) => A( AXO.eye.map( ( v, i ) => v + axis[ i ] * k ) );
	const ground = [[ - 0.9, - 2.3 ], [ 1.2, - 2.3 ], [ 1.2, 1.45 ], [ - 0.9, 1.45 ]].map( ( [ x, z ] ) => A( [ x, 0, z ] ) );

	for ( const [ x, y ] of [ ...ground, tip( frame.forward ), tip( frame.right ), tip( frame.above ) ] ) if ( x < AREA.x || x > AREA.right || y < AREA.y || y > AREA.bottom ) throw new Error( 'view-matrix: the axes leave the picture.' );

	d.add( group( 'build', [
		polygon( ground, { fill: C.panel, stroke: C.edge, sw: 5, 'stroke-linejoin': 'round' } ),
		line( ...e, ...foot, { stroke: C.faint, sw: 4, dash: '8 10' } ),
		group( 'btarget', [ line( ...e, ...t, { stroke: C.dim, sw: 5, dash: '14 12' } ), circle( ...t, 20, { fill: C.bounce, stroke: C.ground, sw: 5 } ), label( t[ 0 ], t[ 1 ] - 40, 'target', { anchor: 'middle', fill: C.bounce } ) ] ),
		group( 'bup', [ vector( 'bup0', e, [ e[ 0 ], e[ 1 ] - 230 ], C.dim, 'md', 'stroke-dasharray="14 12"' ), label( e[ 0 ] - 26, e[ 1 ] - 200, 'up', { anchor: 'end', fill: C.dim } ) ] ),
		group( 'bf', [ vector( 'vf', e, tip( frame.forward ), C.sun, 'ms' ) ] ),
		group( 'br', [ vector( 'vr', e, tip( frame.right ), C.bounce, 'mb' ) ] ),
		group( 'bu', [ vector( 'vu', e, tip( frame.above ), C.good, 'mg' ) ] ),
		label( tip( frame.right )[ 0 ] + 10, tip( frame.right )[ 1 ] + 62, 'right', { id: 'nr', anchor: 'middle', fill: C.bounce } ),
		label( tip( frame.above )[ 0 ] + 30, tip( frame.above )[ 1 ] + 20, 'up', { id: 'nu', fill: C.good } ),
		label( tip( frame.forward )[ 0 ] + 26, tip( frame.forward )[ 1 ] + 50, 'forward', { id: 'nf', fill: C.sun } ),
		group( 'beye', [ circle( ...e, 20, { fill: C.ink, stroke: C.ground, sw: 5 } ), label( e[ 0 ] - 34, e[ 1 ] + 16, 'eye', { anchor: 'end' } ) ] ),
	] ) );

	const show = ( id, at ) => tl.to( id, { opacity: 1, duration: 0.3 }, at ), hide = ( id, at ) => tl.to( id, { opacity: 0, duration: 0.3 }, at );
	const there = { x: slide[ 0 ], y: slide[ 1 ], rotation: turn }, home = { x: 0, y: 0, rotation: 0 };
	const moves = d.cue( 'it moves the whole' ), origin = d.cue( 'at the origin' ), axis = d.cue( 'looking straight' ), build = d.cue( 'Build it' ), two = d.cue( 'Two cross' );
	const inverse = d.cue( 'The matrix is the inverse' ), step = d.cue( 'Step the camera' ), every = d.cue( 'and every object' );

	tl.set( '#world, #cam', { svgOrigin: `${ f( eye[ 0 ] ) } ${ f( eye[ 1 ] ) }`, ...there }, 0 );
	tl.set( '#left, #build, #beye, #btarget, #bup, #bf, #br, #bu, #nr, #nu, #nf', { opacity: 0 }, 0 );

	// the camera in the world, which a renderer cannot move
	tl.to( '#world, #cam', { ...home, duration: 0.7, ease: 'power2.inOut' }, 0.4 );
	tl.to( '#cam', { x: 50 * fx, y: 50 * fz, duration: 0.5, ease: 'power1.inOut' }, d.cue( 'cannot move' ) );
	tl.to( '#cam', { x: 0, y: 0, duration: 0.5, ease: 'power1.inOut' }, d.cue( 'through the world' ) );

	// the world, moved under it
	tl.to( '#world, #cam', { ...there, duration: 2.2, ease: 'power2.inOut' }, moves + 0.2 );
	tl.pulse( '#lorigin', origin + 0.3, { amount: 1.2 } );
	tl.pulse( '#lz', axis + 0.6, { amount: 1.4 } );

	// what it is built from
	hide( '#top', build - 0.3 );
	show( '#build', build );
	show( '#beye', d.cue( 'where the eye' ) );
	show( '#btarget', d.cue( 'what it looks' ) );
	show( '#bup', d.cue( 'which way' ) );
	show( '#bf', two + 0.2 );
	show( '#br', two + 0.8 );
	show( '#bu', two + 1.4 );
	hide( '#bup', two + 1.4 );
	show( '#nr', d.cue( 'right, up' ) );
	show( '#nu', d.cue( 'up and forward' ) );
	show( '#nf', d.cue( 'forward.' ) );

	// the inverse of where the camera is placed
	hide( '#build', inverse - 0.3 );
	show( '#top', inverse );
	tl.to( '#world, #cam', { ...home, duration: 0.8, ease: 'power2.inOut' }, inverse + 0.2 );
	tl.to( '#world, #cam', { ...there, duration: 0.9, ease: 'power2.inOut' }, d.cue( 'own placement' ) - 0.2 );

	// a step to the left
	show( '#left', step + 0.2 );
	tl.to( '#world', { x: slide[ 0 ] + STEP * U, duration: 1.2, ease: 'power2.inOut' }, every );

	// back to the first picture
	hide( '#left', d.end - 0.2 );
	tl.to( '#world', { x: slide[ 0 ], duration: 0.8, ease: 'power2.inOut' }, d.end );

}
