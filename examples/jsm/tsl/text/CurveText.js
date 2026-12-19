import { Vector4 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, clamp, float, fwidth, int, ivec2, max, min, saturate, select, sqrt, texture, uint, uniformArray, uvec4, vec2, vec4 } from 'three/tsl';

import { createTextLayout } from '../../text/CurveFont.js';

/*
 * Port of the Slug reference shaders, https://github.com/EricLengyel/Slug
 *
 * Reference: "GPU-Centered Font Rendering Directly from Glyph Outlines"
 * https://jcgt.org/published/0006/02/02/
 *
 * MIT License
 *
 * Copyright (c) 2017 Eric Lengyel
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

/**
 * Computes how far a corner of a glyph quad has to move so the quad contains all partially covered pixels.
 *
 * The reference moves the corner by half a pixel along its diagonal, which clips the edges of text
 * that is rotated or seen at an angle. This version covers half the pixel footprint along each axis.
 *
 * @tsl
 * @function
 * @param {Node<vec2>} position - The corner position in object space.
 * @param {Node<vec2>} normal - The direction of the corner, `1` or `- 1` per component.
 * @param {Node<mat4>} modelViewProjectionMatrix - The model view projection matrix.
 * @param {Node<vec2>} viewport - The viewport size in physical pixels.
 * @return {Node<vec2>} The offset in object space.
 */
export const slugDilate = /*@__PURE__*/ Fn( ( [ position, normal, modelViewProjectionMatrix, viewport ] ) => {

	const clip = modelViewProjectionMatrix.mul( vec4( position, 0, 1 ) ).toVar();
	const axisX = modelViewProjectionMatrix.mul( vec4( 1, 0, 0, 0 ) ).toVar();
	const axisY = modelViewProjectionMatrix.mul( vec4( 0, 1, 0, 0 ) ).toVar();

	// the derivatives of the pixel position along the axes, scaled by w^2

	const dx = clip.w.mul( axisX.xy ).sub( axisX.w.mul( clip.xy ) ).mul( viewport ).mul( 0.5 ).toVar();
	const dy = clip.w.mul( axisY.xy ).sub( axisY.w.mul( clip.xy ) ).mul( viewport ).mul( 0.5 ).toVar();

	// half the pixel footprint from the inverse of the derivatives, zero behind the camera

	const w = clip.w.max( 0 ).toVar();
	const footprint = vec2( abs( dy.x ).add( abs( dy.y ) ), abs( dx.x ).add( abs( dx.y ) ) ).mul( 0.5 ).div( abs( dx.x.mul( dy.y ).sub( dx.y.mul( dy.x ) ) ) );
	const offset = normal.mul( footprint ).mul( w ).toVar();

	// the footprint grows with the distance to the camera, limited for corners within half a pixel of the horizon

	const perspective = offset.dot( vec2( axisX.w, axisY.w ) ).oneMinus().max( 0.1 );

	return offset.mul( w ).div( perspective );

} );

// returns which roots of a curve contribute, the first in bit 0 and the second in bit 8

const rootCode = /*@__PURE__*/ Fn( ( [ y1, y2, y3 ] ) => {

	const shift = select( y1.lessThan( 0 ), uint( 1 ), uint( 0 ) )
		.bitOr( select( y2.lessThan( 0 ), uint( 2 ), uint( 0 ) ) )
		.bitOr( select( y3.lessThan( 0 ), uint( 4 ), uint( 0 ) ) );

	return uint( 0x2E74 ).shiftRight( shift ).bitAnd( uint( 0x0101 ) );

} ).setLayout( {
	name: 'slugRootCode',
	type: 'uint',
	inputs: [
		{ name: 'y1', type: 'float' },
		{ name: 'y2', type: 'float' },
		{ name: 'y3', type: 'float' }
	]
} );

// returns the x coordinates where the curve crosses y = 0

const solvePoly = /*@__PURE__*/ Fn( ( [ p1, p2, p3 ] ) => {

	const a = p1.sub( p2.mul( 2 ) ).add( p3 ).toVar();
	const b = p1.sub( p2 ).toVar();

	const d = sqrt( max( b.y.mul( b.y ).sub( a.y.mul( p1.y ) ), 0 ) );
	const t = vec2( b.y.sub( d ), b.y.add( d ) ).div( a.y ).toVar();

	// nearly linear

	If( abs( a.y ).lessThan( 1 / 65536 ), () => {

		t.assign( vec2( p1.y.mul( 0.5 ).div( b.y ) ) );

	} );

	return a.x.mul( t ).sub( b.x.mul( 2 ) ).mul( t ).add( p1.x );

} ).setLayout( {
	name: 'slugSolvePoly',
	type: 'vec2',
	inputs: [
		{ name: 'p1', type: 'vec2' },
		{ name: 'p2', type: 'vec2' },
		{ name: 'p3', type: 'vec2' }
	]
} );

// returns the signed coverage and weight of a ray along the x axis, or the y axis if the coordinates are swapped

const rayCoverage = ( curveTexture, bandTexture, coord, pixelsPerEm, glyph, header, swapped ) => {

	const swizzle = ( node ) => swapped ? node.yx : node;

	const coverage = float( 0 ).toVar();
	const weight = float( 0 ).toVar();

	// the width of the atlas is a power of two

	const { width } = bandTexture.value.image;

	const offset = int( glyph.x.add( header.y ) ).toVar();
	const listX = offset.bitAnd( width - 1 ).toVar();
	const listY = int( glyph.y ).add( offset.shiftRight( Math.log2( width ) ) ).toVar();

	Loop( { start: int( 0 ), end: int( header.x ), type: 'int', condition: '<' }, ( { i } ) => {

		const location = ivec2( bandTexture.load( ivec2( listX.add( i ), listY ) ).xy ).toVar();

		const p12 = curveTexture.load( location ).sub( vec4( coord, coord ) ).toVar();
		const p1 = swizzle( p12.xy ).toVar();
		const p2 = swizzle( p12.zw ).toVar();
		const p3 = swizzle( curveTexture.load( location.add( ivec2( 1, 0 ) ) ).xy.sub( coord ) ).toVar();

		// the curves are sorted, so all remaining ones are behind the pixel as well

		If( max( p1.x, p2.x, p3.x ).mul( pixelsPerEm ).lessThan( - 0.5 ), () => {

			Break();

		} );

		const code = rootCode( p1.y, p2.y, p3.y ).toVar();

		If( code.notEqual( uint( 0 ) ), () => {

			const r = solvePoly( p1, p2, p3 ).mul( pixelsPerEm ).toVar();

			If( code.bitAnd( uint( 1 ) ).notEqual( uint( 0 ) ), () => {

				coverage.addAssign( saturate( r.x.add( 0.5 ) ) );
				weight.assign( max( weight, saturate( abs( r.x ).mul( 2 ).oneMinus() ) ) );

			} );

			If( code.greaterThan( uint( 1 ) ), () => {

				coverage.subAssign( saturate( r.y.add( 0.5 ) ) );
				weight.assign( max( weight, saturate( abs( r.y ).mul( 2 ).oneMinus() ) ) );

			} );

		} );

	} );

	return { coverage, weight };

};

/**
 * Computes the antialiased coverage of a glyph from its curves using the nonzero fill rule.
 *
 * @tsl
 * @function
 * @param {TextureNode} curveTexture - The curve texture of the atlas.
 * @param {TextureNode} bandTexture - The band texture of the atlas.
 * @param {Node<vec2>} coord - The position in em space.
 * @param {Node<vec2>} emsPerPixel - The size of a pixel in em space.
 * @param {Node<uvec4>} glyph - The column and row of the glyph in the band texture, the horizontal and the vertical band count.
 * @param {Node<vec4>} bandTransform - The scale and offset from em space to band indices.
 * @return {Node<float>} The coverage.
 */
export const slugCoverage = ( curveTexture, bandTexture, coord, emsPerPixel, glyph, bandTransform ) => Fn( () => {

	const pixelsPerEm = vec2( 1 ).div( emsPerPixel ).toVar();

	const bandIndex = ivec2( clamp( coord.mul( bandTransform.xy ).add( bandTransform.zw ), vec2( 0 ), vec2( glyph.wz ).sub( 1 ) ) ).toVar();
	const headerX = int( glyph.x );
	const headerY = int( glyph.y );

	const horizontalHeader = bandTexture.load( ivec2( headerX.add( bandIndex.y ), headerY ) ).toVar();
	const verticalHeader = bandTexture.load( ivec2( headerX.add( int( glyph.z ) ).add( bandIndex.x ), headerY ) ).toVar();

	const horizontal = rayCoverage( curveTexture, bandTexture, coord, pixelsPerEm.x, glyph, horizontalHeader, false );
	const vertical = rayCoverage( curveTexture, bandTexture, coord, pixelsPerEm.y, glyph, verticalHeader, true );

	// swapping the axes mirrors the curve, so the winding of the vertical ray is negated

	const weighted = abs( horizontal.coverage.mul( horizontal.weight ).sub( vertical.coverage.mul( vertical.weight ) ) )
		.div( max( horizontal.weight.add( vertical.weight ), 1 / 65536 ) );

	return saturate( max( weighted, min( abs( horizontal.coverage ), abs( vertical.coverage ) ) ) );

} )();

/**
 * Computes the scale and offset that map a position in em space to band indices.
 *
 * @tsl
 * @function
 * @param {Node<vec4>} bounds - The bounds of the glyph as `( minX, minY, maxX, maxY )` in em.
 * @param {Node<uvec4>} glyph - The column and row of the glyph in the band texture, the horizontal and the vertical band count.
 * @return {Node<vec4>} The band transform.
 */
export const slugBandTransform = ( bounds, glyph ) => {

	const scale = vec2( glyph.wz ).div( bounds.zw.sub( bounds.xy ) );

	return vec4( scale, bounds.xy.mul( scale ).negate() );

};

/**
 * Computes the antialiased coverage of a text for any uv, so text can be printed on arbitrary surfaces.
 *
 * ```js
 * const label = curveTextCoverage( font, 'FRAGILE', uv().mul( vec2( 4, 1 ) ) );
 * material.colorNode = mix( color( 0xffffff ), color( 0x202020 ), label );
 * ```
 *
 * Each fragment tests the bounds of all glyphs, so the function is intended for short texts.
 *
 * @tsl
 * @function
 * @param {CurveFont} font - The font.
 * @param {string} text - The text.
 * @param {Node<vec2>} uvNode - The position in text units. The baseline of the first line starts at the origin.
 * @param {TextLayout~Options} [options] - The layout options.
 * @return {Node<float>} The coverage.
 */
export const curveTextCoverage = ( font, text, uvNode, options ) => {

	const { glyphs } = createTextLayout( font, text, options );

	if ( glyphs.length === 0 ) return float( 0 );

	const placements = [], bounds = [], records = [];

	for ( const { record, x, y, scale } of glyphs ) {

		placements.push( new Vector4( x, y, scale, 0 ) );
		bounds.push( new Vector4( record.minX, record.minY, record.maxX, record.maxY ) );
		records.push( new Vector4( record.bandX, record.bandY, record.horizontalBandCount, record.verticalBandCount ) );

	}

	const placementNode = uniformArray( placements, 'vec4' );
	const boundsNode = uniformArray( bounds, 'vec4' );
	const recordNode = uniformArray( records, 'vec4' );

	const curveTexture = texture( font.atlas.curveTexture );
	const bandTexture = texture( font.atlas.bandTexture );

	return Fn( () => {

		const coord = vec2( uvNode ).toVar();
		const pixelSize = fwidth( coord ).toVar();
		const coverage = float( 0 ).toVar();

		// long texts would need a grid of glyph lists

		Loop( glyphs.length, ( { i } ) => {

			const placement = placementNode.element( i ).toVar();
			const glyphBounds = boundsNode.element( i ).toVar();

			const glyphCoord = coord.sub( placement.xy ).div( placement.z ).toVar();
			const emsPerPixel = pixelSize.div( placement.z ).toVar();

			const inside = glyphCoord.greaterThan( glyphBounds.xy.sub( emsPerPixel ) ).all()
				.and( glyphCoord.lessThan( glyphBounds.zw.add( emsPerPixel ) ).all() );

			If( inside, () => {

				const glyph = uvec4( recordNode.element( i ) ).toVar();

				coverage.assign( max( coverage, slugCoverage( curveTexture, bandTexture, glyphCoord, emsPerPixel, glyph, slugBandTransform( glyphBounds, glyph ).toVar() ) ) );

			} );

		} );

		return coverage;

	} )();

};
