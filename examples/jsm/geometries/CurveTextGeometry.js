import {
	BufferAttribute,
	InstancedBufferAttribute,
	InstancedBufferGeometry
} from 'three';

import { createTextLayout } from '../text/CurveFont.js';

/**
 * A class for rendering text with one instanced quad per glyph. It has to be used with {@link CurveTextNodeMaterial}.
 *
 * This module can only be used with {@link WebGPURenderer}.
 *
 * ```js
 * const font = new CurveFont( await new FontLoader().loadAsync( 'fonts/helvetiker_regular.typeface.json' ) );
 * const geometry = new CurveTextGeometry( 'Hello three.js!', { font, size: 0.5 } );
 * const mesh = new THREE.Mesh( geometry, new CurveTextNodeMaterial( { color: 0xffffff } ) );
 *
 * geometry.setText( 'Updated text' );
 * ```
 *
 * @augments InstancedBufferGeometry
 * @three_import import { CurveTextGeometry } from 'three/addons/geometries/CurveTextGeometry.js';
 */
class CurveTextGeometry extends InstancedBufferGeometry {

	/**
	 * Constructs a new curve text geometry.
	 *
	 * @param {string} text - The text. Lines are separated with `\n`.
	 * @param {CurveTextGeometry~Options} [options] - The font and the layout options.
	 */
	constructor( text, options = {} ) {

		super();

		this.type = 'CurveTextGeometry';

		/**
		 * The text, the font and the layout options. Changes are applied with the next {@link CurveTextGeometry#setText} call.
		 *
		 * @type {Object}
		 */
		this.parameters = { text, ...options };

		this.setIndex( [ 0, 1, 2, 2, 1, 3 ] );
		this.setAttribute( 'uv', new BufferAttribute( new Float32Array( [ 0, 0, 1, 0, 0, 1, 1, 1 ] ), 2 ) );

		// the bounds of the text for raycasting and culling, the material places the glyphs

		this.setAttribute( 'position', new BufferAttribute( new Float32Array( 12 ), 3 ) );

		if ( options.font !== undefined ) this.setText( text );

	}

	/**
	 * The font.
	 *
	 * @type {CurveFont}
	 */
	get font() {

		return this.parameters.font;

	}

	/**
	 * Updates the text.
	 *
	 * @param {string} text - The text.
	 * @return {CurveTextGeometry} A reference to this geometry.
	 */
	setText( text ) {

		this.parameters.text = text;

		return this.setLayout( createTextLayout( this.font, text, this.parameters ) );

	}

	/**
	 * Updates the glyphs with a custom layout, e.g. from a text shaping library.
	 *
	 * @param {TextLayout} layout - The layout. Its records have to be from the atlas of the font.
	 * @return {CurveTextGeometry} A reference to this geometry.
	 */
	setLayout( layout ) {

		const { glyphs, bounds } = layout;

		if ( this.attributes.glyphPlacement === undefined || this.attributes.glyphPlacement.count < glyphs.length ) {

			// the capacity doubles so typing does not create new buffers with each character

			const capacity = Math.max( 16, 2 ** Math.ceil( Math.log2( glyphs.length ) ) );

			this.dispose();

			this.setAttribute( 'glyphPlacement', new InstancedBufferAttribute( new Float32Array( capacity * 3 ), 3 ) );
			this.setAttribute( 'glyphBounds', new InstancedBufferAttribute( new Float32Array( capacity * 4 ), 4 ) );
			this.setAttribute( 'glyphRecord', new InstancedBufferAttribute( new Uint32Array( capacity * 4 ), 4 ) );

		}

		const { glyphPlacement, glyphBounds, glyphRecord } = this.attributes;

		glyphs.forEach( ( { record, x, y, scale }, i ) => {

			glyphPlacement.setXYZ( i, x, y, scale );
			glyphBounds.setXYZW( i, record.minX, record.minY, record.maxX, record.maxY );
			glyphRecord.setXYZW( i, record.bandX, record.bandY, record.horizontalBandCount, record.verticalBandCount );

		} );

		glyphPlacement.needsUpdate = true;
		glyphBounds.needsUpdate = true;
		glyphRecord.needsUpdate = true;

		this.instanceCount = glyphs.length;

		const { position } = this.attributes;

		position.setXY( 0, bounds.minX, bounds.minY );
		position.setXY( 1, bounds.maxX, bounds.minY );
		position.setXY( 2, bounds.minX, bounds.maxY );
		position.setXY( 3, bounds.maxX, bounds.maxY );
		position.needsUpdate = true;

		this.computeBoundingBox();
		this.computeBoundingSphere();

		return this;

	}

}

/**
 * Represents the `options` type of the geometry's constructor.
 *
 * @typedef {Object} CurveTextGeometry~Options
 * @property {CurveFont} font - The font.
 * @property {number} [size=1] - The size of the em square.
 * @property {number} [lineHeight=1.2] - The distance between two baselines in em.
 * @property {number} [letterSpacing=0] - The additional space between two characters in em.
 * @property {('left'|'center'|'right')} [align='left'] - The horizontal alignment.
 * @property {number} [maxWidth=Infinity] - The width at which lines wrap at spaces.
 **/

export { CurveTextGeometry };
