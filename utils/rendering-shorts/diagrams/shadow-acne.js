// A surface from the side under parallel light that arrives at an angle. The texels of the shadow map are columns along
// the light, and each stores the depth of the surface at its centre: a tread across the slope. Where the surface is
// behind its tread it shadows itself, in stripes. A bias moves the treads away from the light until no stripe is left,
// and far too much of it lets the shadow of a thin post start away from its base. The stripes, the least bias that
// clears them and the gap at the post are computed from the same depth test.

import { AREA, C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const ANGLE = 50 * Math.PI / 180, COS = Math.cos( ANGLE ), SIN = Math.sin( ANGLE ), TAN = Math.tan( ANGLE ); // the light, from the surface
const G = 1000, X0 = 90, X1 = 990, BAND = 26; // the surface
const TEXELS = 6, FOOT = ( X1 - X0 ) / TEXELS; // the surface that one texel covers
const POST = { x0: 300, x1: 340, h: 440 }, FINE = FOOT / 10, MUCH = 4; // the post, its finer map, and its bias in least biases

const depth = ( x ) => x * COS; // of a point of the surface, along the light, up to a constant

// How high above the surface the light that arrives at x is stopped: by the lit side or the top of the post, or not at all.
function stopped( x, post ) {

	if ( post === null ) return 0;

	const side = ( x - post.x0 ) * TAN, top = x - post.h / TAN;

	if ( side >= 0 && side <= post.h ) return side;
	if ( top >= post.x0 && top <= post.x1 ) return post.h;
	return 0;

}

// The depth test of a shadow map: is the surface at x farther than what its texel stored, by more than the bias?
function shadowed( x, bias, foot, post = null ) {

	const centre = X0 + ( Math.floor( ( x - X0 ) / foot ) + 0.5 ) * foot, stored = depth( centre ) - stopped( centre, post ) / SIN;
	return depth( x ) - stored > bias + 1e-9;

}

// The stretches of the surface from `from` to `to` that the test shadows, as [ start, end ] pairs to the pixel.
function stretches( from, to, bias, foot, post = null ) {

	const found = [];

	for ( let x = from + 0.5; x < to; x ++ ) {

		if ( ! shadowed( x, bias, foot, post ) ) continue;
		if ( found.length > 0 && found.at( - 1 )[ 1 ] === x - 0.5 ) found.at( - 1 )[ 1 ] = x + 0.5;
		else found.push( [ x - 0.5, x + 0.5 ] );

	}

	return found;

}

export default function ( d ) {

	const { tl } = d;
	const least = FOOT * COS / 2; // the surface at the far edge of a texel is this much behind its centre
	const centres = Array.from( { length: TEXELS }, ( _, k ) => X0 + ( k + 0.5 ) * FOOT );
	const stripe = ( k, bias ) => [ centres[ k ] + bias / COS, centres[ k ] + FOOT / 2 ]; // where texel k shadows itself

	// the claims: stripes in every texel without a bias, fewer with half of the least bias, and none with it
	const none = stretches( X0, X1, 0, FOOT ), half = stretches( X0, X1, least / 2, FOOT );

	if ( none.length !== TEXELS || none.some( ( [ a, b ], k ) => Math.abs( a - stripe( k, 0 )[ 0 ] ) > 1 || Math.abs( b - stripe( k, 0 )[ 1 ] ) > 1 ) ) throw new Error( 'shadow-acne: the stripes are not half of every texel.' );
	if ( half.length !== TEXELS || half.some( ( [ a ], k ) => Math.abs( a - stripe( k, least / 2 )[ 0 ] ) > 1 ) ) throw new Error( 'shadow-acne: too little bias does not leave thinner stripes.' );
	if ( stretches( X0, X1, least, FOOT ).length !== 0 || stretches( X0, X1, least * 0.98, FOOT ).length === 0 ) throw new Error( 'shadow-acne: the least bias is not the least.' );

	// the post: its shadow by the test with far too much bias, and where it would start and end
	const much = least * MUCH, end = POST.x1 + POST.h / TAN, cast = stretches( POST.x1, X1, much, FINE, POST );

	if ( cast.length !== 1 || Math.abs( cast[ 0 ][ 1 ] - end ) > FINE ) throw new Error( 'shadow-acne: the shadow of the post is not one stretch to its end.' );

	const gap = cast[ 0 ][ 0 ] - POST.x1, slid = much * COS - ( POST.x1 - POST.x0 ); // the lit side of the post, moved by the bias along the light

	if ( gap < 60 || Math.abs( gap - slid ) > FINE ) throw new Error( 'shadow-acne: the shadow does not leave the base of the post.' );
	if ( stretches( POST.x1, X1, least / 10, FINE, POST )[ 0 ][ 0 ] - POST.x1 > FINE ) throw new Error( 'shadow-acne: with little bias the shadow should start at the post.' );

	const up = ( x, height ) => [ x - height / TAN, G - height ]; // the point above the surface that the light to x passes
	const tread = ( k ) => [ centres[ k ] - FOOT / 2 * SIN * SIN, G + FOOT / 2 * SIN * COS, centres[ k ] + FOOT / 2 * SIN * SIN, G - FOOT / 2 * SIN * COS ];
	const plate = ( x, y, label, fill, opts = {} ) => group( opts.id, [
		rect( x - label.length * 13 - 22, y - 46, label.length * 26 + 44, 66, { fill: C.ground, 'fill-opacity': 0.85, rx: 12 } ),
		text( x, y, label, { size: 44, weight: 700, anchor: 'middle', fill } ),
	] );

	// the light and the texels
	d.add(
		`<defs><clipPath id="acne-clip"><rect x="${ AREA.x }" y="${ AREA.y }" width="${ AREA.w }" height="${ AREA.h }" /></clipPath></defs>`,
		polygon( [ up( X0 + 3 * FOOT, 600 ), up( X0 + 4 * FOOT, 600 ), [ X0 + 4 * FOOT, G ], [ X0 + 3 * FOOT, G ]], { id: 'texel', fill: C.bounce, opacity: 0.22, 'clip-path': 'url(#acne-clip)' } ),
		group( 'columns', Array.from( { length: TEXELS + 1 }, ( _, k ) => line( ...up( X0 + k * FOOT, 600 ), ...up( X0 + k * FOOT, - 80 ), { stroke: C.faint, sw: 4, dash: '14 12' } ) ), { 'clip-path': 'url(#acne-clip)' } ),
		group( 'rays', centres.map( ( x ) => arrow( ...up( x, 600 ), ...up( x, 18 ), { stroke: C.sun, sw: 5, head: 22, opacity: 0.8 } ) ), { 'clip-path': 'url(#acne-clip)' } ),
		rect( X0, G, X1 - X0, BAND, { fill: C.ink } ),
	);

	// the stripes, the treads and what is behind them
	d.add(
		centres.map( ( x, k ) => rect( stripe( k, 0 )[ 0 ], G, FOOT / 2, BAND, { id: `stripe${ k }`, fill: C.warn, cls: 'stripe' } ) ),
		centres.map( ( x, k ) => polygon( [[ x, G ], [ x + FOOT / 2, G ], tread( k ).slice( 2 ) ], { fill: C.warn, opacity: 0.6, cls: 'behind' } ) ),
		group( 'treads', centres.map( ( x, k ) => path( `M ${ tread( k ).map( ( v ) => v.toFixed( 1 ) ).join( ' ' ) }${ k + 1 < TEXELS ? ` L ${ tread( k + 1 ).slice( 0, 2 ).map( ( v ) => v.toFixed( 1 ) ).join( ' ' ) }` : '' }`, { stroke: C.bounce, sw: 8, cls: 'tread' } ) ) ),
		centres.map( ( x ) => circle( x, G, 12, { fill: C.bounce, stroke: C.ground, sw: 4, cls: 'stored' } ) ),
		plate( 210, 500, 'light', C.sun, { id: 'light' } ),
		plate( up( X0 + 3.5 * FOOT, 300 )[ 0 ], G - 300, 'one texel', C.bounce, { id: 'name' } ),
	);

	const says = ( id, label, fill ) => text( 540, G + 190, label, { id, size: 52, weight: 700, anchor: 'middle', fill } );

	d.add( says( 'says-stored', 'one stored depth', C.bounce ), says( 'says-behind', 'behind its depth', C.warn ), says( 'says-fixed', 'no stripes', C.good ), says( 'says-back', 'stripes again', C.warn ), says( 'says-off', 'shadow starts late', C.warn ) );

	// the post, where the bias puts its lit side, and its shadow
	const shift = [ much * COS, much * SIN ], top = G - POST.h;

	d.add( group( 'post', [
		polygon( [[ POST.x1, top ], [ end, G ], [ POST.x1, G ]], { fill: '#000', opacity: 0.35 } ),
		line( ...up( end, POST.h + 150 ), end, G, { stroke: C.sun, sw: 5, opacity: 0.8 } ),
		rect( cast[ 0 ][ 0 ], G, cast[ 0 ][ 1 ] - cast[ 0 ][ 0 ], BAND, { fill: C.faint } ),
		path( `M ${ ( POST.x1 + shift[ 0 ] ).toFixed( 1 ) } ${ ( top + shift[ 1 ] ).toFixed( 1 ) } H ${ ( POST.x0 + shift[ 0 ] ).toFixed( 1 ) } V ${ G }`, { id: 'moved', stroke: C.bounce, sw: 6, dash: '14 12' } ),
		arrow( POST.x0 + 14, top + 14, POST.x0 + shift[ 0 ] - 10, top + shift[ 1 ] - 12, { id: 'push', stroke: C.bounce, sw: 6, head: 22 } ),
		rect( POST.x0, top, POST.x1 - POST.x0, POST.h, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		plate( POST.x0 + shift[ 0 ] / 2 + 110, top + shift[ 1 ] / 2 - 10, 'bias', C.bounce, { id: 'bias' } ),
		group( 'gap', [
			path( `M ${ POST.x1 + 4 } ${ G + BAND + 14 } v 22 H ${ ( cast[ 0 ][ 0 ] - 4 ).toFixed( 1 ) } v -22`, { stroke: C.warn, sw: 6 } ),
			text( POST.x1 + gap / 2, G + BAND + 78, 'gap', { size: 46, weight: 700, anchor: 'middle', fill: C.warn } ),
		] ),
	] ) );

	const stores = d.cue( 'A shadow map stores depth' ), each = d.cue( 'each texel holds one depth' ), tilted = d.cue( 'But the surface is tilted' ), itself = d.cue( 'it shadows itself' );
	const fix = d.cue( 'The fix is a bias' ), little = d.cue( 'Too little' ), tooMuch = d.cue( 'Too much' ), back = d.duration - 0.7;

	tl.set( '#texel, #name, .behind, #post, #gap, #says-stored, #says-behind, #says-fixed, #says-back, #says-off', { opacity: 0 }, 0 );

	// the texels, and the one depth each of them stores
	tl.to( '.stripe, .tread, .stored', { opacity: 0, duration: 0.3 }, stores - 0.3 );
	tl.to( '#texel', { opacity: 0.22, duration: 0.3 }, d.cue( 'in texels' ) );
	tl.to( '#name', { opacity: 1, duration: 0.3 }, d.cue( 'in texels' ) );
	tl.to( '.stored', { opacity: 1, duration: 0.2, stagger: 0.12 }, each );
	tl.to( '.tread', { opacity: 1, duration: 0.2, stagger: 0.12 }, each + 0.3 );
	tl.to( '#says-stored', { opacity: 1, duration: 0.3 }, each + 0.3 );

	// the surface behind a tread shadows itself
	tl.to( '#texel, #name, #says-stored', { opacity: 0, duration: 0.3 }, tilted - 0.3 );
	tl.to( '.behind', { opacity: 0.6, duration: 0.3, stagger: 0.08 }, d.cue( 'part of it is a little farther' ) );
	tl.to( '#says-behind', { opacity: 1, duration: 0.3 }, d.cue( 'part of it is a little farther' ) );
	tl.to( '.stripe', { opacity: 1, duration: 0.3 }, itself );
	tl.pulse( '.stripe', d.cue( 'Stripes. That' ), { amount: 1.5 } );

	// the bias moves the treads along the light: the least that clears the stripes, then half of it
	const move = ( bias, at ) => {

		tl.to( '#treads', { x: + ( bias * COS ).toFixed( 2 ), y: + ( bias * SIN ).toFixed( 2 ), duration: 0.6, ease: 'none' }, at );
		centres.forEach( ( x, k ) => tl.to( `#stripe${ k }`, { attr: { x: + stripe( k, bias )[ 0 ].toFixed( 2 ), width: + ( stripe( k, bias )[ 1 ] - stripe( k, bias )[ 0 ] ).toFixed( 2 ) }, duration: 0.6, ease: 'none' }, at ) );

	};

	tl.to( '.behind, #says-behind', { opacity: 0, duration: 0.3 }, fix - 0.3 );
	move( least, fix + 0.3 );
	tl.to( '#says-fixed', { opacity: 1, duration: 0.3 }, fix + 0.9 );
	tl.to( '#says-fixed', { opacity: 0, duration: 0.2 }, little - 0.2 );
	move( least / 2, little );
	tl.to( '#says-back', { opacity: 1, duration: 0.3 }, little + 0.3 );

	// far too much of it
	tl.to( '.stripe, .tread, .stored, #columns, #rays, #says-back', { opacity: 0, duration: 0.3 }, tooMuch - 0.3 );
	tl.to( '#post', { opacity: 1, duration: 0.4 }, tooMuch );
	tl.to( '#gap, #says-off', { opacity: 1, duration: 0.3 }, d.cue( 'the shadow slides out' ) );

	// back to the first picture
	tl.to( '#post, #says-off', { opacity: 0, duration: 0.3 }, back );
	move( 0, back - 0.61 );
	tl.to( '.stripe, .tread, .stored, #columns, #rays', { opacity: 1, duration: 0.3 }, back + 0.3 );

}
