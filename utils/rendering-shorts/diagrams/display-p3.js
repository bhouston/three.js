// The CIE 1931 xy chromaticity chart: the horseshoe of the spectral locus (2 degree observer, a table of this file) as
// a mosaic, with the triangles of sRGB and Display P3 in it. The part of P3 that sRGB lacks is left bright, the P3
// triangle grows out of the sRGB one, and the gain of area is computed from the primaries. The video is sRGB, so a
// tile outside the sRGB triangle is drawn in the nearest colour sRGB has (its negative channels clipped).
// rec-2020.js draws the same chart with what this file exports.

import { C, circle, group, path, polygon, text } from '../shared/draw.js';

// wavelength in nm, x, y
export const LOCUS = [
	[ 380, 0.1741, 0.0050 ], [ 400, 0.1733, 0.0048 ], [ 410, 0.1726, 0.0048 ], [ 420, 0.1714, 0.0051 ], [ 430, 0.1689, 0.0069 ],
	[ 440, 0.1644, 0.0109 ], [ 450, 0.1566, 0.0177 ], [ 455, 0.1510, 0.0227 ], [ 460, 0.1440, 0.0297 ], [ 465, 0.1355, 0.0399 ],
	[ 470, 0.1241, 0.0578 ], [ 475, 0.1096, 0.0868 ], [ 480, 0.0913, 0.1327 ], [ 485, 0.0687, 0.2007 ], [ 490, 0.0454, 0.2950 ],
	[ 495, 0.0235, 0.4127 ], [ 500, 0.0082, 0.5384 ], [ 505, 0.0039, 0.6548 ], [ 510, 0.0139, 0.7502 ], [ 515, 0.0389, 0.8120 ],
	[ 520, 0.0743, 0.8338 ], [ 525, 0.1142, 0.8262 ], [ 530, 0.1547, 0.8059 ], [ 535, 0.1929, 0.7816 ], [ 540, 0.2296, 0.7543 ],
	[ 545, 0.2658, 0.7243 ], [ 550, 0.3016, 0.6923 ], [ 555, 0.3373, 0.6589 ], [ 560, 0.3731, 0.6245 ], [ 565, 0.4087, 0.5896 ],
	[ 570, 0.4441, 0.5547 ], [ 575, 0.4788, 0.5202 ], [ 580, 0.5125, 0.4866 ], [ 585, 0.5448, 0.4544 ], [ 590, 0.5752, 0.4242 ],
	[ 595, 0.6029, 0.3965 ], [ 600, 0.6270, 0.3725 ], [ 605, 0.6482, 0.3514 ], [ 610, 0.6658, 0.3340 ], [ 615, 0.6801, 0.3197 ],
	[ 620, 0.6915, 0.3083 ], [ 625, 0.7006, 0.2993 ], [ 630, 0.7079, 0.2920 ], [ 635, 0.7140, 0.2859 ], [ 640, 0.7190, 0.2809 ],
	[ 650, 0.7260, 0.2740 ], [ 660, 0.7300, 0.2700 ], [ 680, 0.7334, 0.2666 ], [ 700, 0.7347, 0.2653 ],
];

export const HORSESHOE = LOCUS.map( ( [ , x, y ] ) => [ x, y ] );
export const SRGB = [[ 0.64, 0.33 ], [ 0.30, 0.60 ], [ 0.15, 0.06 ]], P3 = [[ 0.680, 0.320 ], [ 0.265, 0.690 ], [ 0.150, 0.060 ]], D65 = [ 0.3127, 0.3290 ];

export const area = ( points ) => Math.abs( points.reduce( ( sum, a, i ) => sum + a[ 0 ] * points[ ( i + 1 ) % points.length ][ 1 ] - points[ ( i + 1 ) % points.length ][ 0 ] * a[ 1 ], 0 ) ) / 2;

// whether a point is inside a polygon, by the crossings of a ray
export const inside = ( points, [ x, y ] ) => points.reduce( ( odd, a, i ) => {

	const b = points[ ( i + 1 ) % points.length ];
	return ( a[ 1 ] > y ) !== ( b[ 1 ] > y ) && x < a[ 0 ] + ( y - a[ 1 ] ) / ( b[ 1 ] - a[ 1 ] ) * ( b[ 0 ] - a[ 0 ] ) ? ! odd : odd;

}, false );

const XYZ_TO_SRGB = [[ 3.2406, - 1.5372, - 0.4986 ], [ - 0.9689, 1.8758, 0.0415 ], [ 0.0557, - 0.2040, 1.0570 ]];
const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;

// the brightest colour of a chromaticity that an sRGB screen shows, or the nearest it has
export function colourOf( [ x, y ] ) {

	const rgb = XYZ_TO_SRGB.map( ( row ) => Math.max( 0, row[ 0 ] * x / y + row[ 1 ] + row[ 2 ] * ( 1 - x - y ) / y ) ), max = Math.max( ...rgb );

	return `rgb(${ rgb.map( ( v ) => Math.round( encode( v / max ) * 255 ) ).join( ',' ) })`;

}

const SCALE = 880, TILE = 0.035;

export const at = ( [ x, y ] ) => [ 120 + x * SCALE, 1195 - y * SCALE ];
export const points = ( list ) => list.map( at ).map( ( [ x, y ] ) => `${ x.toFixed( 1 ) },${ y.toFixed( 1 ) }` ).join( ' ' );

// the horseshoe: a mosaic clipped by the locus, and the locus
export function chart() {

	const tiles = [];

	for ( let x = 0; x < 0.75; x += TILE ) for ( let y = 0; y < 0.85; y += TILE ) {

		const fill = colourOf( [ x + TILE / 2, y + TILE / 2 ] ), [ left, bottom ] = at( [ x, y ] );
		tiles.push( `<rect x="${ left.toFixed( 1 ) }" y="${ ( bottom - TILE * SCALE ).toFixed( 1 ) }" width="${ ( TILE * SCALE + 0.6 ).toFixed( 1 ) }" height="${ ( TILE * SCALE + 0.6 ).toFixed( 1 ) }" fill="${ fill }" />` );

	}

	return group( 'chart', [
		`<defs><clipPath id="locus"><polygon points="${ points( HORSESHOE ) }" /></clipPath></defs>`,
		`<g clip-path="url(#locus)">${ tiles.join( '' ) }</g>`,
		polygon( HORSESHOE.map( at ), { id: 'horseshoe', fill: 'none', stroke: C.ink, sw: 5, 'stroke-linejoin': 'round' } ),
	] );

}

// a gamut: its triangle, over a dark line that keeps it apart from the mosaic
export const gamut = ( id, primaries, stroke, opts = {} ) => group( id, [
	`<polygon class="edge" points="${ points( primaries ) }" fill="none" stroke="${ C.ground }" stroke-width="15" stroke-linejoin="round" />`,
	`<polygon class="edge" points="${ points( primaries ) }" fill="none" stroke="${ stroke }" stroke-width="7" stroke-linejoin="round"${ opts.dash ? ` stroke-dasharray="${ opts.dash }"` : '' } />`,
] );

// whether a primary is in the horseshoe: the red of P3 is on its edge, so it is tested a hair nearer to the white point
export const visible = ( p ) => inside( HORSESHOE, [ p[ 0 ] + ( D65[ 0 ] - p[ 0 ] ) * 0.01, p[ 1 ] + ( D65[ 1 ] - p[ 1 ] ) * 0.01 ] );

export const corner = ( xy, opts = {} ) => circle( ...at( xy ), 15, { fill: colourOf( xy ), stroke: C.ink, sw: 5, ...opts } );

export default function ( d ) {

	const { tl } = d;

	// what the narration says of the two gamuts
	if ( ! [ ...SRGB, ...P3 ].every( visible ) ) throw new Error( 'display-p3: a primary is outside the horseshoe.' );
	if ( ! SRGB.slice( 0, 2 ).every( ( p ) => inside( P3, p ) ) ) throw new Error( 'display-p3: sRGB is not inside Display P3.' );

	const far = ( p ) => Math.hypot( p[ 0 ] - D65[ 0 ], p[ 1 ] - D65[ 1 ] );
	if ( ! ( far( P3[ 0 ] ) > far( SRGB[ 0 ] ) && far( P3[ 1 ] ) > far( SRGB[ 1 ] ) && far( P3[ 2 ] ) === far( SRGB[ 2 ] ) ) ) throw new Error( 'display-p3: the red and green corners are not the ones pushed outward.' );

	const gain = area( P3 ) / area( SRGB ) - 1;
	if ( gain < 0.28 || gain > 0.4 ) throw new Error( `display-p3: the triangle is ${ ( gain * 100 ).toFixed( 0 ) }% bigger, not about a third.` );

	d.add(
		chart(),
		// a veil over all but what P3 adds to sRGB
		path( [ HORSESHOE, P3, SRGB ].map( ( list ) => `M ${ points( list ).replace( / /g, ' L ' ) } Z` ).join( ' ' ), { id: 'veil', fill: C.ground, 'fill-rule': 'evenodd', stroke: 'none', opacity: 0.62 } ),
		gamut( 'srgb', SRGB, C.ink ),
		group( 'p3', [ gamut( 'p3-edge', P3, C.sun ), P3.slice( 0, 2 ).map( ( xy, i ) => corner( xy, { id: `p3-${ i }` } ) ) ] ),
		group( 'srgb-corners', SRGB.map( ( xy, i ) => corner( xy, { cls: 'primary', id: `srgb-${ i }` } ) ) ),
		text( 990, 520, 'Display P3', { id: 'name-p3', size: 48, weight: 700, anchor: 'end', fill: C.sun } ),
		text( 990, 590, 'sRGB', { id: 'name-srgb', size: 48, weight: 700, anchor: 'end' } ),
		text( 990, 700, `+${ Math.round( gain * 100 ) }% area`, { id: 'gain', size: 72, weight: 900, anchor: 'end', fill: C.sun } ),
		circle( ...at( D65 ), 17, { id: 'white', fill: '#fff', stroke: C.ground, sw: 6 } ),
		text( 990, 1180, 'Rec. 709 primaries', { id: 'origin', size: 40, weight: 700, anchor: 'end' } ),
		text( 990, 1180, 'iPhone · Mac · Android', { id: 'devices', size: 40, weight: 700, anchor: 'end', fill: C.sun } ),
		text( 990, 1180, 'same white, same curve', { id: 'same', size: 40, weight: 700, anchor: 'end' } ),
	);

	const mixes = d.cue( 'Every display mixes' ), pushes = d.cue( 'Display P3 pushes' ), deeper = d.cue( 'deeper reds' ), devices = d.cue( 'Every recent iPhone' ), same = d.cue( 'Same white point' );

	// one display, its three primaries and its triangle
	tl.to( '#veil, #p3, #name-p3', { opacity: 0, duration: 0.4 }, mixes );
	tl.pulse( '.primary', d.cue( 'three primaries' ), { amount: 1.7 } );
	tl.pulse( '#srgb', d.cue( 'inside the triangle' ), { amount: 1.05 } );
	tl.show( '#origin', d.cue( 'comes from' ) );

	// the P3 triangle grows out of the sRGB one
	tl.hide( '#origin', pushes - 0.3 );
	tl.set( '#p3-edge .edge', { attr: { points: points( SRGB ) } }, pushes - 0.1 );
	P3.slice( 0, 2 ).forEach( ( xy, i ) => {

		const from = at( SRGB[ i ] ), to = at( xy );
		tl.set( `#p3-${ i }`, { attr: { cx: from[ 0 ], cy: from[ 1 ] } }, pushes - 0.1 );
		tl.to( `#p3-${ i }`, { attr: { cx: to[ 0 ], cy: to[ 1 ] }, duration: 1.3, ease: 'power2.inOut' }, pushes + 0.4 );

	} );
	tl.to( '#p3, #name-p3', { opacity: 1, duration: 0.3 }, pushes );
	tl.to( '#p3-edge .edge', { attr: { points: points( P3 ) }, duration: 1.3, ease: 'power2.inOut' }, pushes + 0.4 );
	tl.show( '#gain', d.cue( 'about a third' ), { scale: 1.3 } );

	// what it adds
	tl.to( '#veil', { opacity: 0.62, duration: 0.4 }, deeper );
	tl.pulse( '#p3-0', deeper, { amount: 1.7 } );
	tl.pulse( '#p3-1', d.cue( 'more vivid greens' ), { amount: 1.7 } );
	tl.hide( '#gain', devices - 0.3 );
	tl.show( '#devices', devices );

	tl.hide( '#devices', same - 0.3 );
	tl.show( '#same', same );
	tl.show( '#white', same, { scale: 2.5 } );
	tl.pulse( '#p3-0, #p3-1', d.cue( 'just wider primaries' ), { amount: 1.7 } );

	// back to the first picture
	tl.hide( '#same, #white', d.end - 0.3 );

}
