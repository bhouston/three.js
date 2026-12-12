// One pixel with its coverage samples, shaded at every sample (supersampling) or once (MSAA), and what it resolves to.
// Shared by msaa-1 and msaa-2. Run `node diagrams/_msaa.js` to check it.

import { C, arrow, circle, group, line, polygon, rect, text } from '../shared/draw.js';
import { AMBER, DARK, css, sample } from '../shared/taa2d.js';

// the four sample positions of a rotated grid, in the pixel
export const SAMPLES = [[ 0.375, 0.125 ], [ 0.875, 0.375 ], [ 0.125, 0.625 ], [ 0.625, 0.875 ]];

// a triangle whose edge crosses the pixel ( 0, 0 ), and one that covers all of it
export const EDGE = { background: DARK, shapes: [ { points: [[ - 0.4, 0.09 ], [ 1.4, 0.81 ], [ 1.4, 1.6 ], [ - 0.4, 1.6 ]], color: AMBER } ] };
export const WALL = { background: DARK, shapes: [ { points: [[ - 0.4, - 0.4 ], [ 1.4, - 0.4 ], [ 1.4, 1.4 ], [ - 0.4, 1.4 ]], color: AMBER } ] };

const mean = ( colors ) => [ 0, 1, 2 ].map( ( k ) => colors.reduce( ( sum, color ) => sum + color[ k ], 0 ) / colors.length );

/**
 * What the pixel ( 0, 0 ) of a scene resolves to. Shape 0 is the triangle: a sample is covered when it is not on the background.
 * Supersampling shades every sample. MSAA shades once, at the centre, and writes that colour to the covered samples.
 *
 * @param {Object} scene - A scene of taa2d.js.
 * @param {boolean} msaa - Shade once.
 * @return {{covered: Array<boolean>, written: Array<Array<number>>, color: Array<number>, shades: Array<Array<number>>}}
 */
export function resolve( scene, msaa ) {

	const seen = SAMPLES.map( ( [ x, y ] ) => sample( scene, x, y ) ), covered = seen.map( ( s ) => s.shape !== - 1 );
	const once = sample( scene, 0.5, 0.5 ).color;
	const written = seen.map( ( s, i ) => msaa && covered[ i ] ? once : s.color );

	return { covered, written, color: mean( written ), shades: msaa ? [[ 0.5, 0.5 ]] : SAMPLES };

}

/**
 * Draws the pixel at ( x, y ), `size` across, with an arrow to the colour it resolves to.
 * In `#<id>`: `#<id>-art` (the geometry, which a timeline can move), `.smp` (the sample positions), `.shade` (where the shader runs),
 * `.link` (MSAA: the one colour going to a covered sample), `.fill` (the colour a sample holds), `#<id>-out` (the arrow and the result),
 * `#<id>-sw` (the result alone) and `#<id>-n` (the count of shader runs).
 *
 * @return {{svg: string, covered: Array<boolean>, color: Array<number>, shades: number, sw: Array<number>}} `sw` is [ x, y, size ] of the result.
 */
export function pixel( id, x, y, size, scene, { msaa = false, count = true, swatch = Math.round( size * 0.37 ) } = {} ) {

	const r = resolve( scene, msaa ), X = ( px ) => x + px * size, Y = ( py ) => y + py * size;
	const dot = size * 0.042, ring = size * 0.075, sx = x + size + 110, sy = y + ( size - swatch ) / 2;

	// the geometry, clipped to the pixel by a nested svg
	const art = `<svg x="${ x }" y="${ y }" width="${ size }" height="${ size }">${ group( `${ id }-art`, scene.shapes.map( ( shape ) => polygon( shape.points.map( ( [ px, py ] ) => [ px * size, py * size ] ), { fill: css( shape.color ), stroke: 'none' } ) ) ) }</svg>`;

	const svg = group( id, [
		rect( x, y, size, size, { fill: css( scene.background ) } ),
		art,
		rect( x, y, size, size, { stroke: C.dim, sw: 2 } ),
		msaa ? SAMPLES.map( ( [ px, py ], i ) => r.covered[ i ] ? line( X( 0.5 ), Y( 0.5 ), X( px ), Y( py ), { stroke: C.ink, sw: 2.5, cls: 'link', draw: true } ) : '' ) : '',
		SAMPLES.map( ( [ px, py ] ) => circle( X( px ), Y( py ), dot, { fill: C.ground, stroke: C.ink, sw: 2.5, cls: 'smp' } ) ),
		SAMPLES.map( ( [ px, py ], i ) => msaa && ! r.covered[ i ] ? '' : circle( X( px ), Y( py ), dot, { fill: css( r.written[ i ] ), stroke: C.ink, sw: 2.5, cls: 'fill' } ) ),
		r.shades.map( ( [ px, py ] ) => group( null, [
			msaa ? circle( X( px ), Y( py ), dot, { fill: css( sample( scene, px, py ).color ), stroke: C.ink, sw: 2.5 } ) : '',
			circle( X( px ), Y( py ), ring, { fill: 'none', stroke: msaa ? C.good : C.warn, sw: 5 } ),
		], { cls: 'shade' } ) ),
		group( `${ id }-out`, [
			arrow( x + size + 22, y + size / 2, sx - 22, y + size / 2, { stroke: C.dim } ),
			rect( sx, sy, swatch, swatch, { id: `${ id }-sw`, fill: css( r.color ), stroke: C.dim, sw: 2 } ),
		] ),
		count ? group( `${ id }-n`, [
			text( sx + swatch + 30, y + size / 2 + 8, String( r.shades.length ), { size: 72, weight: 900, mono: true, fill: msaa ? C.good : C.warn } ),
			text( sx + swatch + 30, y + size / 2 + 48, r.shades.length === 1 ? 'shader run' : 'shader runs', { size: 24, fill: C.dim } ),
		] ) : '',
	] );

	return { svg, covered: r.covered, color: r.color, shades: r.shades.length, sw: [ sx, sy, swatch ] };

}

// the key of the picture: a sample position, or with `shade` (a colour) a run of the pixel shader
export const key = ( id, x, y, label, shade ) => group( id, [
	circle( x + 14, y - 9, shade ? 13 : 8, { fill: shade ? 'none' : C.ground, stroke: shade ?? C.ink, sw: shade ? 4 : 2.5 } ),
	text( x + 40, y, label, { size: 26, fill: C.dim } ),
] );

// the check

if ( import.meta.url === `file://${ process.argv[ 1 ] }` ) {

	const assert = ( await import( 'assert' ) ).default;
	const ssaa = resolve( EDGE, false ), msaa = resolve( EDGE, true ), wall = resolve( WALL, true );

	// the edge covers some of the samples and the centre, and a flat colour resolves the same with one shade as with four
	assert.ok( ssaa.covered.includes( true ) && ssaa.covered.includes( false ) && sample( EDGE, 0.5, 0.5 ).shape === 0 );
	assert.deepEqual( msaa.color, ssaa.color );
	assert.ok( wall.covered.every( Boolean ) && wall.shades.length === 1 && ssaa.shades.length === 4 );

	console.log( '_msaa: ok, edge covers', ssaa.covered.filter( Boolean ).length, 'of 4' );

}
