import opentype from 'https://cdn.jsdelivr.net/npm/opentype.js@1.3.4/+esm';

import { CurveFont } from '../text/CurveFont.js';
import { TTFLoader } from './TTFLoader.js';

/**
 * A loader for TTF, OTF and WOFF fonts that keeps the curves of the glyphs.
 *
 * ```js
 * const loader = new CurveFontLoader();
 * const font = await loader.loadAsync( 'fonts/ttf/Roboto-Regular.ttf' );
 * const geometry = new CurveTextGeometry( 'Hello three.js!', { font } );
 * ```
 *
 * @augments TTFLoader
 * @three_import import { CurveFontLoader } from 'three/addons/loaders/CurveFontLoader.js';
 */
class CurveFontLoader extends TTFLoader {

	/**
	 * Parses the given font data.
	 *
	 * @param {ArrayBuffer} arraybuffer - The raw font data as an array buffer.
	 * @return {CurveFont} The font.
	 */
	parse( arraybuffer ) {

		return new CurveFont( opentype.parse( arraybuffer ) );

	}

}

export { CurveFontLoader };
