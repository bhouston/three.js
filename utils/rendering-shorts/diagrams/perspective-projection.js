// Perspective from the side: the camera is a point, the screen is a line one unit in front of it, and two posts of the same
// height stand at a distance and at twice that distance. A line from the top of each to the camera crosses the screen at
// height / distance, by similar triangles, so the far post is drawn half as tall. The crossings are computed and checked.

import { C, circle, group, line, polygon, text } from '../shared/draw.js';

const EYE = [ 105, 960 ], UNIT = 210; // the camera, and the distance to the screen in pixels
const DISTANCE = 435, HEIGHT = 400; // of the near post, in pixels; the far post is at twice the distance

const project = ( y, z ) => y / ( z / UNIT ); // the height on the screen of a point at height y and distance z

export default function ( d ) {

	const { tl } = d, screen = EYE[ 0 ] + UNIT;

	const posts = [ 1, 2 ].map( ( k, i ) => {

		const z = DISTANCE * k, x = EYE[ 0 ] + z, top = EYE[ 1 ] - HEIGHT, on = project( HEIGHT, z ), mark = [ screen, EYE[ 1 ] - on ];

		// the crossing is on the line from the top of the post to the camera
		if ( Math.abs( ( mark[ 1 ] - EYE[ 1 ] ) * ( x - EYE[ 0 ] ) - ( top - EYE[ 1 ] ) * ( mark[ 0 ] - EYE[ 0 ] ) ) > 1e-6 ) throw new Error( 'perspective-projection: the mark is not where the line crosses the screen.' );

		return { z, x, top, on, mark, color: i === 0 ? C.sun : C.bounce, bar: screen + ( i === 0 ? - 9 : 9 ) };

	} );

	if ( Math.abs( posts[ 1 ].on - posts[ 0 ].on / 2 ) > 1e-9 ) throw new Error( 'perspective-projection: twice as far is not half as big.' );

	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 44, weight: 700, mono: true, anchor: 'middle', ...opts } );
	const ray = ( id, post ) => `<path id="${ id }" d="M ${ post.x } ${ post.top } L ${ EYE[ 0 ] } ${ EYE[ 1 ] }" fill="none" stroke="${ post.color }" stroke-width="5" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="0" />`;

	d.add(
		line( EYE[ 0 ], EYE[ 1 ], 990, EYE[ 1 ], { stroke: C.faint, sw: 4, dash: '14 12' } ),
		polygon( [ EYE, [ posts[ 0 ].x, EYE[ 1 ] ], [ posts[ 0 ].x, posts[ 0 ].top ]], { id: 'big', fill: C.sun, opacity: 0.18 } ),
		polygon( [ EYE, [ screen, EYE[ 1 ] ], posts[ 0 ].mark ], { id: 'small', fill: C.sun, opacity: 0.45 } ),
		group( 'screen', [ line( screen, 650, screen, EYE[ 1 ], { stroke: C.ink, sw: 6 } ), label( screen, 628, 'screen', { size: 38, fill: C.dim } ) ] ),
		posts.map( ( post, i ) => [
			ray( 'ray' + i, post ),
			group( 'post' + i, [ line( post.x, EYE[ 1 ], post.x, post.top, { stroke: post.color, sw: 14 } ), circle( post.x, post.top, 16, { fill: post.color, stroke: C.ground, sw: 5 } ) ] ),
			group( 'mark' + i, [ line( post.bar, EYE[ 1 ], post.bar, post.mark[ 1 ], { stroke: post.color, sw: 14, 'stroke-linecap': 'butt' } ), circle( ...post.mark, 12, { fill: post.color, stroke: C.ground, sw: 4 } ) ] ),
		] ),
		group( 'eye', [ circle( ...EYE, 20, { fill: C.ink, stroke: C.ground, sw: 5 } ), text( 90, 1020, 'camera', { size: 38, weight: 700, fill: C.dim } ) ] ),
	);

	// the names of the lengths, and what the GPU does with them
	d.add(
		group( 'names', [
			label( posts[ 0 ].x + 40, 680, 'y', { fill: C.sun, size: 52 } ),
			label( screen + 58, 915, 'y′', { fill: C.sun, size: 48 } ),
			label( screen, 1020, '1', { fill: C.dim } ),
			label( posts[ 0 ].x, 1020, 'z', { fill: C.dim } ),
		] ),
		label( posts[ 1 ].x - 14, 1020, '2z', { id: 'twice', fill: C.dim } ),
		label( 540, 1150, [[ 'y′', C.sun ], ' = y / z' ], { id: 'f1', size: 68 } ),
		label( 540, 1150, [[ 'y / 2z', C.bounce ], ' = ', [ 'y′', C.sun ], ' / 2' ], { id: 'f2', size: 68 } ),
		group( 'f3', [ label( 540, 1130, [ '( x, y, z, ', [ 'w', C.good ], ' )' ], { size: 68 } ), label( 540, 1194, 'w = distance', { id: 'w', size: 42, fill: C.good } ) ] ),
		label( 540, 1150, [ 'x', [ '/w', C.good ], '  y', [ '/w', C.good ], '  z', [ '/w', C.good ]], { id: 'f4', size: 68 } ),
	);

	const picture = d.cue( 'Picture the camera' ), similar = d.cue( 'By similar triangles' ), twice = d.cue( 'Twice as far' ), matrix = d.cue( 'A matrix puts' ), divided = d.cue( 'everything is divided' );
	const draw = ( id, at ) => {

		tl.to( id, { opacity: 1, duration: 0.05 }, at ); tl.fromTo( id, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.8, ease: 'power1.inOut', immediateRender: false }, at );

	};

	const show = ( id, at ) => tl.to( id, { opacity: 1, duration: 0.3 }, at ), hide = ( id, at ) => tl.to( id, { opacity: 0, duration: 0.3 }, at );

	tl.set( '#big, #small, #names, #twice, #f1, #f2, #f3, #f4, #w', { opacity: 0 }, 0 );

	// the camera, the screen, and one point of the scene
	hide( '#screen, #post0, #post1, #ray0, #ray1, #mark0, #mark1', picture - 0.3 );
	tl.pulse( '#eye', d.cue( 'camera as a point' ), { amount: 1.2 } );
	show( '#screen', d.cue( 'with a screen' ) );
	show( '#post0', d.cue( 'a point of the scene' ) );
	draw( '#ray0', d.cue( 'run a line' ) );
	show( '#mark0', d.cue( 'mark where' ) );
	tl.pulse( '#mark0', d.cue( 'mark where' ) + 0.3, { amount: 1.2 } );

	tl.to( '#big', { opacity: 0.18, duration: 0.3 }, similar );
	tl.to( '#small', { opacity: 0.45, duration: 0.3 }, similar + 0.5 );
	show( '#names', d.cue( 'that spot is' ) );
	show( '#f1', d.cue( 'divided by its distance' ) );

	// the same post, twice as far
	hide( '#big, #small, #f1', twice - 0.3 );
	show( '#post1, #twice', twice );
	draw( '#ray1', twice + 0.1 );
	show( '#mark1, #f2', d.cue( 'half as big' ) );

	// the fourth coordinate
	hide( '#f2', matrix - 0.3 );
	show( '#f3', matrix );
	show( '#w', d.cue( 'the distance into' ) );
	hide( '#f3', divided - 0.3 );
	show( '#f4', divided );

	// back to the first picture
	hide( '#f4, #names, #twice', d.end - 0.5 );

}
