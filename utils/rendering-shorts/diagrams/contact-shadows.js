// A thin leg on a floor, from the side, with a row of pixels of a camera that looks straight down. A coarse, biased
// shadow map of a directional light leaves the pixels next to the leg lit. From one of them a short ray is marched
// toward the light and compared with the depth buffer (the height of what each pixel sees): a sample under that
// surface means shadow. The shadow map, the smallest bias without acne, the gap and the march are all computed.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const X0 = 90, FLOOR = 1010, CELL = 50, COLS = 18; // the pixels of the camera, along the floor
const LEG = 4, HEIGHT = 400; // the column of the leg, and how tall it is
const ELEVATION = 35 * Math.PI / 180; // of the light above the floor
const TEXEL = 200, PHASE = 40; // the width of a texel of the shadow map across the light, and where the first starts
const MARGIN = 1.25; // the bias, over the smallest that hides acne
const STEP = 30, STEPS = 6; // the march

const cos = Math.cos( ELEVATION ), sin = Math.sin( ELEVATION );
const x0 = LEG * CELL, x1 = x0 + CELL; // the leg, from the first pixel

// Light travels along ( cos, - sin ) in ( x, height ). `u` is constant along a ray of light and `s` grows along it.
const across = ( x, h ) => x * sin + h * cos, along = ( x, h ) => x * cos - h * sin;

// Where the ray of light at `u` first lands: on the leg, when there is one, or on the floor.
function land( u, leg ) {

	const hits = [[ u / sin, 0 ]];

	if ( leg ) {

		const h = ( u - x0 * sin ) / cos, x = ( u - HEIGHT * cos ) / sin;
		if ( h >= 0 && h <= HEIGHT ) hits.push( [ x0, h ] ); // its lit side
		if ( x >= x0 && x <= x1 ) hits.push( [ x, HEIGHT ] ); // its top

	}

	return hits.reduce( ( a, b ) => along( ...a ) < along( ...b ) ? a : b );

}

const texelOf = ( u ) => Math.floor( ( u - PHASE ) / TEXEL ), centre = ( k ) => PHASE + ( k + 0.5 ) * TEXEL;
const centres = Array.from( { length: COLS }, ( _, i ) => ( i + 0.5 ) * CELL );

// the smallest bias that leaves an empty floor free of acne
const acne = Math.max( ...centres.map( ( x ) => along( x, 0 ) - along( ...land( centre( texelOf( across( x, 0 ) ) ), false ) ) ) );
const BIAS = acne * MARGIN;

// what the shadow map says of each pixel of the floor, and what is true
const mapped = centres.map( ( x, i ) => i !== LEG && along( x, 0 ) - BIAS > along( ...land( centre( texelOf( across( x, 0 ) ) ), true ) ) );
const truth = centres.map( ( x, i ) => i !== LEG && x > x1 && ( x - x1 ) * Math.tan( ELEVATION ) < HEIGHT );

// the depth buffer of the camera above: the height of what each pixel sees
const surface = ( x ) => Math.floor( x / CELL ) === LEG ? HEIGHT : 0;

// Marches from a pixel of the floor toward the light. Returns the samples and the first that is behind the depth buffer.
function march( x ) {

	const samples = Array.from( { length: STEPS }, ( _, k ) => [ x - ( k + 1 ) * STEP * cos, ( k + 1 ) * STEP * sin ] );
	return { samples, hit: samples.findIndex( ( [ sx, h ] ) => h < surface( sx ) ) };

}

const marches = centres.map( ( x, i ) => i === LEG ? { samples: [], hit: - 1 } : march( x ) ), contact = marches.map( ( m ) => m.hit !== - 1 );

const first = mapped.indexOf( true ), last = mapped.lastIndexOf( true ), gap = [];
for ( let i = LEG + 1; i < first; i ++ ) gap.push( i );

if ( first === - 1 || gap.length < 2 ) throw new Error( 'contact-shadows: the shadow map leaves no gap next to the leg.' );
if ( gap.some( ( i ) => ! truth[ i ] ) ) throw new Error( 'contact-shadows: the gap is not in the true shadow.' );
if ( gap.some( ( i ) => ! contact[ i ] ) ) throw new Error( 'contact-shadows: the march does not fill the gap.' );
if ( contact.some( ( v, i ) => v && ! truth[ i ] ) ) throw new Error( 'contact-shadows: the march shadows a lit pixel.' );
if ( contact.lastIndexOf( true ) >= ( first + last ) / 2 ) throw new Error( 'contact-shadows: the march is not short.' );

const P = ( x, h ) => [ X0 + x, FLOOR - h ]; // to the frame

export default function ( d ) {

	const { tl } = d, LIT = '#d9d2bd', DARK = '#23262d';
	const cell = ( i, fill, opts = {} ) => rect( X0 + i * CELL + 2, FLOOR + 8, CELL - 4, 70, { fill, rx: 4, ...opts } );
	const span = ( a, b, y, stroke ) => path( `M ${ X0 + a * CELL + 4 } ${ y - 14 } v 14 H ${ X0 + ( b + 1 ) * CELL - 4 } v -14`, { stroke, sw: 6 } );
	const sun = P( 50, 310 );

	// the scene and the picture of the shadow map alone: the first and the last picture
	d.add(
		group( 'light', [
			circle( ...sun, 34, { fill: C.sun } ),
			...[ - 60, 0, 60 ].map( ( o ) => group( null, [ polygon( [[ 0, 0 ], [ - 30, - 13 ], [ - 30, 13 ]], { fill: C.sun, transform: `translate(${ sun[ 0 ] + 130 * cos - o * sin } ${ sun[ 1 ] + 130 * sin + o * cos }) rotate(35)` } ), line( sun[ 0 ] + 60 * cos - o * sin, sun[ 1 ] + 60 * sin + o * cos, sun[ 0 ] + 105 * cos - o * sin, sun[ 1 ] + 105 * sin + o * cos, { stroke: C.sun, sw: 7 } ) ] ) ),
		] ),
		centres.map( ( _, i ) => cell( i, i === LEG ? C.faint : mapped[ i ] ? DARK : LIT, mapped[ i ] ? { stroke: C.edge, sw: 4 } : {} ) ),
		group( 'filled', centres.map( ( _, i ) => contact[ i ] && ! mapped[ i ] ? cell( i, DARK, { stroke: C.good, sw: 5 } ) : '' ) ),
		polygon( [ P( x1, HEIGHT ), P( x1 + HEIGHT / Math.tan( ELEVATION ), 0 ), P( x1, 0 ) ], { fill: C.panel } ), // where the light does not reach
		line( ...P( x1, HEIGHT ), ...P( x1 + HEIGHT / Math.tan( ELEVATION ), 0 ), { stroke: C.faint, sw: 4, dash: '14 12' } ),
		line( X0, FLOOR, X0 + COLS * CELL, FLOOR, { stroke: C.ink, sw: 8 } ),
		rect( X0 + x0 + 3, FLOOR - HEIGHT, CELL - 6, HEIGHT, { fill: C.faint, stroke: C.ink, sw: 6 } ),
		group( 'gap', [ span( gap[ 0 ], gap.at( - 1 ), FLOOR + 108, C.warn ), text( X0 + ( gap[ 0 ] + gap.at( - 1 ) + 1 ) / 2 * CELL, FLOOR + 162, 'gap', { size: 46, weight: 700, anchor: 'middle', fill: C.warn } ) ] ),
		group( 'far', [ span( first, last, FLOOR + 108, C.dim ), text( X0 + ( first + last + 1 ) / 2 * CELL, FLOOR + 162, 'shadow map', { size: 42, weight: 700, anchor: 'middle', fill: C.dim } ) ] ),
		group( 'near', [ span( gap[ 0 ], gap.at( - 1 ), FLOOR + 108, C.good ), text( X0 + ( gap[ 0 ] + gap.at( - 1 ) + 1 ) / 2 * CELL, FLOOR + 162, 'contact', { size: 42, weight: 700, anchor: 'middle', fill: C.good } ) ] ),
	);

	// the shadow map: a ray of light for each texel, to where it lands
	const texels = [];
	for ( let k = texelOf( across( 0, 0 ) ) + 1; centre( k ) < across( COLS * CELL, 0 ); k ++ ) texels.push( k );

	d.add( texels.map( ( k ) => {

		const u = centre( k ), end = land( u, true ), reach = Math.min( ( end[ 0 ] - 4 ) / cos, ( 600 - end[ 1 ] ) / sin ); // back to the edge of the picture
		return [ line( ...P( end[ 0 ] - reach * cos, end[ 1 ] + reach * sin ), ...P( ...end ), { stroke: C.bounce, sw: 5, opacity: 0.8, cls: 'texel' } ), circle( ...P( ...end ), 11, { fill: C.bounce, cls: 'texel' } ) ];

	} ) );

	// one pixel of the gap: its texel and its bias, then its march
	const pixel = gap.at( - 1 ), from = [ centres[ pixel ], 0 ], { samples, hit } = marches[ pixel ];
	const mine = texelOf( across( ...from ) ), back = along( ...land( centre( mine ), true ) ) - 170, edge = ( u ) => P( u * sin + back * cos, u * cos - back * sin );

	d.add( group( 'width', [
		line( ...edge( centre( mine ) - TEXEL / 2 + 8 ), ...edge( centre( mine ) + TEXEL / 2 - 8 ), { stroke: C.bounce, sw: 10 } ),
		line( 215, 596, ...edge( centre( mine ) + TEXEL / 2 - 8 ), { stroke: C.bounce, sw: 4 } ),
		rect( 90, 520, 260, 76, { fill: C.panel, stroke: C.bounce, sw: 4, rx: 12 } ), text( 220, 573, 'one texel', { size: 40, weight: 700, anchor: 'middle', fill: C.bounce } ),
	] ) );
	const biased = [ from[ 0 ] - BIAS * cos, BIAS * sin ], tip = samples[ hit ]; // the march stops at its first hit

	d.add(
		group( 'bias', [
			line( ...P( ...from ), ...P( ...biased ), { stroke: C.warn, sw: 12 } ),
			rect( 600, 620, 330, 76, { fill: C.ground, stroke: C.warn, sw: 4, rx: 12 } ), text( 765, 673, 'inside the bias', { size: 38, weight: 700, anchor: 'middle', fill: C.warn } ),
			line( 600, 660, P( ...biased )[ 0 ] + 26, P( ...biased )[ 1 ] + 16, { stroke: C.warn, sw: 4 } ),
		] ),
		group( 'buffer', [
			path( `M ${ X0 } ${ FLOOR } H ${ X0 + x0 } V ${ FLOOR - HEIGHT } H ${ X0 + x1 } V ${ FLOOR } H ${ X0 + COLS * CELL }`, { stroke: C.bounce, sw: 10 } ),
			rect( 600, 720, 330, 76, { fill: C.ground, stroke: C.bounce, sw: 4, rx: 12 } ), text( 765, 773, 'depth buffer', { size: 40, weight: 700, anchor: 'middle', fill: C.bounce } ),
			rect( 610, 470, 90, 66, { fill: C.bounce, rx: 10 } ), polygon( [[ 635, 536 ], [ 675, 536 ], [ 695, 570 ], [ 615, 570 ]], { fill: C.bounce } ),
			text( 720, 518, 'camera', { size: 38, weight: 700, fill: C.bounce } ),
		] ),
		rect( X0 + pixel * CELL - 2, FLOOR + 4, CELL + 4, 78, { id: 'pixel', stroke: C.sun, sw: 7, rx: 6 } ),
		line( ...P( ...from ), ...P( ...tip ), { id: 'ray', stroke: C.sun, sw: 6 } ),
		samples.slice( 0, hit + 1 ).map( ( s, k ) => circle( ...P( ...s ), 10, { fill: k === hit ? C.good : C.sun, stroke: C.ground, sw: 4, cls: 'sample' } ) ),
		circle( ...P( ...samples[ hit ] ), 26, { id: 'behind', fill: 'none', stroke: C.good, sw: 7 } ),
	);

	const on = ( selector, time, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, time ), off = ( selector, time ) => tl.to( selector, { opacity: 0, duration: 0.3 }, time );
	const coarse = d.cue( 'Shadow maps are too coarse' ), fill = d.cue( 'Contact shadows fill' ), each = d.cue( 'From each pixel' ), shadow = d.cue( 'the pixel is in shadow' );

	tl.set( '#filled, #far, #near, .texel, #width, #bias, #buffer, #pixel, #ray, .sample, #behind', { opacity: 0 }, 0 );
	tl.pulse( '#gap', d.cue( 'Often the shadow starts' ), { amount: 1.15 } );

	// why the shadow map misses it
	on( '.texel', coarse, 0.8 );
	on( '#far', coarse );
	on( '#width', d.cue( 'too coarse' ) );
	on( '#bias', d.cue( 'the bias that hides' ) );
	off( '.texel, #width, #bias, #far', fill - 0.3 );
	tl.pulse( '#gap', fill, { amount: 1.15 } );

	// the march
	on( '#pixel', each );
	on( '#ray', d.cue( 'march a short ray' ) );
	tl.to( '.sample', { opacity: 1, duration: 0.2, stagger: 0.13 }, d.cue( 'march a short ray', 0.2 ) );
	on( '#buffer', d.cue( 'through the depth buffer' ) );
	on( '#behind', d.cue( 'If it passes behind' ) );
	tl.pulse( '#behind', d.cue( 'If it passes behind', 0.4 ), { amount: 1.3 } );
	on( '#filled', shadow );
	off( '#gap', shadow );
	off( '#buffer', d.cue( 'The ray is short' ) );
	tl.pulse( '#ray', d.cue( 'The ray is short' ), { amount: 1.1 } );
	on( '#far, #near', d.cue( 'it only catches' ) );

	// back to the first picture
	off( '#filled, #far, #near, #pixel, #ray, .sample, #behind', d.end );
	on( '#gap', d.end + 0.2 );

}
