// A row of four texels, two opaque and two transparent black, magnified with linear filtering and blended over a light
// background, twice: as straight alpha (the filtered colour is multiplied by the filtered opacity when it is blended)
// and as premultiplied alpha (the filtered colour is added as it is). Every sample of the strips is computed in linear
// light and encoded to sRGB.

import { C, AREA, group, rect, text } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( encode( Math.min( 1, Math.max( 0, v ) ) ) * 255 ) ).join( ',' ) })`;
const luma = ( [ r, g, b ] ) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const lerp = ( a, b, t ) => a + ( b - a ) * t;

const SPRITE = [ 1, 0.72, 0.1 ], BACKGROUND = [ 0.72, 0.9, 1 ], BLACK = [ 0, 0, 0 ]; // linear light
const TEXELS = [ { rgb: SPRITE, a: 1 }, { rgb: SPRITE, a: 1 }, { rgb: BLACK, a: 0 }, { rgb: BLACK, a: 0 } ];
const N = 30, SW = AREA.w / N, TW = AREA.w / TEXELS.length; // the samples of a strip, and the texels

// the colour and the opacity of the texture at each sample, linearly filtered
const SAMPLES = Array.from( { length: N }, ( _, i ) => {

	const f = Math.min( TEXELS.length - 1, Math.max( 0, ( i + 0.5 ) / N * TEXELS.length - 0.5 ) ), i0 = Math.min( TEXELS.length - 2, Math.floor( f ) ), t = f - i0, a = TEXELS[ i0 ], b = TEXELS[ i0 + 1 ];

	return {
		rgb: a.rgb.map( ( v, c ) => lerp( v, b.rgb[ c ], t ) ), // of the colours as stored
		pre: a.rgb.map( ( v, c ) => lerp( v * a.a, b.rgb[ c ] * b.a, t ) ), // of the colours times their opacity
		a: lerp( a.a, b.a, t ),
	};

} );

const STRAIGHT = SAMPLES.map( ( s ) => s.rgb.map( ( v, c ) => v * s.a + BACKGROUND[ c ] * ( 1 - s.a ) ) );
const PREMULTIPLIED = SAMPLES.map( ( s ) => s.pre.map( ( v, c ) => v + BACKGROUND[ c ] * ( 1 - s.a ) ) );
const SOURCE = SAMPLES.map( ( s ) => s.pre ), REST = SAMPLES.map( ( s ) => BACKGROUND.map( ( v ) => v * ( 1 - s.a ) ) );

export default function ( d ) {

	const { tl } = d;

	// what the narration says, on the samples drawn
	const floor = Math.min( luma( SPRITE ), luma( BACKGROUND ) ), fringe = SAMPLES.map( ( _, i ) => i ).filter( ( i ) => luma( STRAIGHT[ i ] ) < floor - 0.02 );

	if ( fringe.length < 3 ) throw new Error( 'premultiplied-alpha: straight alpha has no dark fringe.' );
	if ( PREMULTIPLIED.some( ( rgb ) => luma( rgb ) < floor - 1e-6 ) ) throw new Error( 'premultiplied-alpha: premultiplied alpha has a dark fringe.' );
	if ( PREMULTIPLIED.some( ( rgb, i ) => rgb.some( ( v, c ) => Math.abs( v - lerp( BACKGROUND[ c ], SPRITE[ c ], SAMPLES[ i ].a ) ) > 1e-9 ) ) ) throw new Error( 'premultiplied-alpha: premultiplied alpha is not the mix of the sprite and the background.' );

	const strip = ( id, y, h, colours ) => group( id, colours.map( ( rgb, i ) => rect( AREA.x + i * SW, y, SW + 0.6, h, { fill: css( rgb ) } ) ) );
	const frame = ( y, h, stroke ) => rect( AREA.x + fringe[ 0 ] * SW - 6, y - 6, ( fringe.at( - 1 ) - fringe[ 0 ] + 1 ) * SW + 12, h + 12, { stroke, sw: 8, rx: 8 } );
	const label = ( id, y, content, opts = {} ) => text( AREA.x, y, content, { id, size: 42, weight: 700, ...opts } );

	// the first picture: the two edges
	d.add( group( 'compare', [
		label( null, 640, 'straight alpha' ), strip( null, 660, 190, STRAIGHT ),
		group( 'compare-fringe', [ frame( 660, 190, C.warn ), text( AREA.right, 640, 'dark fringe', { size: 42, weight: 900, anchor: 'end', fill: C.warn } ) ] ),
		label( null, 950, 'premultiplied' ), strip( null, 970, 190, PREMULTIPLIED ),
	] ) );

	// the texels, as they are stored
	const Y1 = 480, Y2 = 700, Y3 = 920, H = 140;

	d.add(
		group( 'stored', [
			label( 'name-colour', Y1 - 18, 'colour' ), label( 'name-pre', Y1 - 18, 'colour × opacity', { fill: C.sun } ),
			TEXELS.map( ( texel, i ) => rect( AREA.x + i * TW, Y1, TW, H, { fill: css( texel.rgb ), stroke: C.faint, sw: 4 } ) ),
			label( null, Y2 - 18, 'opacity' ),
			TEXELS.map( ( texel, i ) => [
				rect( AREA.x + i * TW, Y2, TW, H, { fill: texel.a === 1 ? C.ink : C.ground, stroke: C.faint, sw: 4 } ),
				text( AREA.x + ( i + 0.5 ) * TW, Y2 + H / 2 + 22, texel.a, { size: 64, weight: 900, anchor: 'middle', fill: texel.a === 1 ? C.ground : C.ink } ),
			] ),
			group( 'hidden', [ rect( AREA.x + 2 * TW, Y1, 2 * TW, H, { fill: css( BLACK ), stroke: C.warn, sw: 9 } ), text( AREA.x + 3 * TW, Y1 + H / 2 + 16, 'hidden black', { size: 46, weight: 900, anchor: 'middle', fill: C.warn } ) ] ),
			group( 'zero', [ rect( AREA.x + 2 * TW, Y1, 2 * TW, H, { fill: css( BLACK ), stroke: C.good, sw: 9 } ), text( AREA.x + 3 * TW, Y1 + H / 2 + 16, 'true zero', { size: 46, weight: 900, anchor: 'middle', fill: C.good } ) ] ),
		] ),
		group( 'blend', [
			label( null, Y1 - 18, 'source' ), strip( null, Y1, H, SOURCE ),
			text( AREA.x, Y2 - 18, '+ background × ( 1 − opacity )', { size: 42, weight: 700 } ), strip( null, Y2, H, REST ),
		] ),
		group( 'result', [
			label( 'name-result', Y3 - 18, 'filtered, then blended' ),
			strip( 'result-straight', Y3, H, STRAIGHT ), strip( 'result-pre', Y3, H, PREMULTIPLIED ),
			group( 'result-fringe', [ frame( Y3, H, C.warn ), text( AREA.cx, Y3 + H + 76, 'dark fringe', { size: 52, weight: 900, anchor: 'middle', fill: C.warn } ) ] ),
			text( AREA.cx, Y3 + H + 76, 'clean edge', { id: 'result-clean', size: 52, weight: 900, anchor: 'middle', fill: C.good } ),
		] ),
	);

	const apart = d.cue( 'In a normal image' ), filtered = d.cue( 'the moment the texture is filtered' ), pre = d.cue( 'Premultiplied alpha stores' );
	const simpler = d.cue( 'blending gets simpler' ), end = d.end - 0.3;

	// colour and opacity, stored apart
	tl.to( '#compare', { opacity: 0, duration: 0.3 }, apart - 0.3 );
	tl.show( '#stored', apart );
	tl.show( '#hidden', d.cue( 'A fully transparent pixel' ) );
	tl.set( '#name-pre, #zero, #result-pre, #result-clean, #blend', { opacity: 0 }, 0 );

	// filtered: the black is in the edge
	tl.show( '#result', filtered );
	tl.show( '#result-fringe', d.cue( 'that hidden black is blended' ) );

	// premultiplied: the same texels, read as colour times opacity
	tl.to( '#hidden, #result-fringe, #name-colour', { opacity: 0, duration: 0.3 }, pre - 0.3 );
	tl.to( '#name-pre', { opacity: 1, duration: 0.3 }, pre );
	tl.to( '#zero', { opacity: 1, duration: 0.3 }, d.cue( 'Transparent pixels become true zero' ) );
	tl.to( '#result-pre, #result-clean', { opacity: 1, duration: 0.3 }, d.cue( 'Filtering and mipmaps come out right' ) );

	// the blend: the source, plus what is left of the background
	tl.to( '#stored, #result-clean', { opacity: 0, duration: 0.3 }, simpler - 0.3 );
	tl.to( '#blend', { opacity: 1, duration: 0.3 }, simpler );

	// back to the first picture
	tl.to( '#blend, #result', { opacity: 0, duration: 0.3 }, end - 0.3 );
	tl.to( '#compare', { opacity: 1, duration: 0.3 }, end );

}
