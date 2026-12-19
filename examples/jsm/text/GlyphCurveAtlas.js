import {
	DataTexture,
	DataUtils,
	HalfFloatType,
	RGBAFormat,
	RGIntegerFormat,
	UnsignedIntType
} from 'three';

// the shader wraps offsets at this width

const TEXTURE_WIDTH = 4096;

// the overlap of adjacent bands in em

const BAND_EPSILON = 1 / 1024;

const MAX_BANDS = 16;

/**
 * Assigns curves to bands of equal thickness.
 *
 * @param {Array<Array<number>>} curves - The quadratics as `[ x0, y0, x1, y1, x2, y2 ]`.
 * @param {number} axis - The axis the bands are stacked along. `1` for horizontal and `0` for vertical bands.
 * @param {number} min - The lower bound of the glyph along the axis.
 * @param {number} max - The upper bound of the glyph along the axis.
 * @param {number} count - The number of bands.
 * @return {Array<Array<number>>} The curve indices per band, sorted by descending maximum along the other axis.
 */
function createBands( curves, axis, min, max, count ) {

	const bands = Array.from( { length: count }, () => [] );
	const thickness = ( max - min ) / count;

	curves.forEach( ( curve, index ) => {

		const a = curve[ axis ], b = curve[ axis + 2 ], c = curve[ axis + 4 ];

		// lines parallel to the ray never contribute

		if ( a === b && b === c ) return;

		const first = Math.max( 0, Math.floor( ( Math.min( a, b, c ) - BAND_EPSILON - min ) / thickness ) );
		const last = Math.min( count - 1, Math.floor( ( Math.max( a, b, c ) + BAND_EPSILON - min ) / thickness ) );

		for ( let i = first; i <= last; i ++ ) bands[ i ].push( index );

	} );

	// the shader stops at the first curve that is entirely behind the ray

	const other = 1 - axis;
	const extent = curves.map( curve => Math.max( curve[ other ], curve[ other + 2 ], curve[ other + 4 ] ) );

	for ( const band of bands ) band.sort( ( a, b ) => extent[ b ] - extent[ a ] );

	return bands;

}

// picks the smallest band count with the fewest curves in the fullest band

function createOptimalBands( curves, axis, min, max ) {

	let best = null, bestSize = Infinity;

	for ( let count = 1; count <= MAX_BANDS; count ++ ) {

		const bands = createBands( curves, axis, min, max, count );
		const size = Math.max( ...bands.map( band => band.length ) );

		if ( size < bestSize ) {

			best = bands;
			bestSize = size;

		}

	}

	return best;

}

/**
 * Packs the curves and bands of glyphs into two data textures using the layout of the
 * [Slug reference shaders](https://github.com/EricLengyel/Slug).
 *
 * @three_import import { GlyphCurveAtlas } from 'three/addons/text/GlyphCurveAtlas.js';
 */
class GlyphCurveAtlas {

	/**
	 * Constructs a new atlas.
	 */
	constructor() {

		/**
		 * The control points. A curve starts at a texel with the points `( x0, y0, x1, y1 )`
		 * and ends with `( x2, y2 )` in the next texel, which is also the start of the next curve.
		 *
		 * @type {DataTexture}
		 */
		this.curveTexture = new DataTexture( new Uint16Array( TEXTURE_WIDTH * 4 ), TEXTURE_WIDTH, 1, RGBAFormat, HalfFloatType );
		this.curveTexture.needsUpdate = true;

		// WebGPURenderer has no 16 bit integer textures

		/**
		 * The bands. Each glyph starts with a `( curve count, list offset )` header per band,
		 * followed by the lists with the curve locations.
		 *
		 * @type {DataTexture}
		 */
		this.bandTexture = new DataTexture( new Uint32Array( TEXTURE_WIDTH * 2 ), TEXTURE_WIDTH, 1, RGIntegerFormat, UnsignedIntType );
		this.bandTexture.needsUpdate = true;

		/**
		 * The number of glyphs in the atlas.
		 *
		 * @type {number}
		 */
		this.glyphCount = 0;

		this._curveOffset = 0;
		this._bandOffset = 0;

	}

	/**
	 * Adds a glyph.
	 *
	 * @param {Array<Array<Array<number>>>} contours - The closed contours in em space, each a list of connected quadratics.
	 * @return {?GlyphCurveAtlas~Record} The location of the glyph. `null` if there are no contours.
	 */
	add( contours ) {

		if ( contours.length === 0 ) return null;

		// curves

		const curves = [];
		const locations = [];

		for ( const contour of contours ) {

			// the bands have to match the precision of the texture

			const points = contour.map( curve => curve.map( value => DataUtils.fromHalfFloat( DataUtils.toHalfFloat( value ) ) ) );

			for ( const point of points ) {

				// both texels of a curve have to be in the same row

				if ( this._curveOffset % TEXTURE_WIDTH === TEXTURE_WIDTH - 1 ) {

					this._writeCurveTexel( point[ 0 ], point[ 1 ], 0, 0 );

				}

				locations.push( this._curveOffset );
				curves.push( point );

				this._writeCurveTexel( point[ 0 ], point[ 1 ], point[ 2 ], point[ 3 ] );

			}

			const last = points[ points.length - 1 ];
			this._writeCurveTexel( last[ 4 ], last[ 5 ], 0, 0 );

		}

		// bounds

		let minX = Infinity, minY = Infinity, maxX = - Infinity, maxY = - Infinity;

		for ( const curve of curves ) {

			minX = Math.min( minX, curve[ 0 ], curve[ 2 ], curve[ 4 ] );
			minY = Math.min( minY, curve[ 1 ], curve[ 3 ], curve[ 5 ] );
			maxX = Math.max( maxX, curve[ 0 ], curve[ 2 ], curve[ 4 ] );
			maxY = Math.max( maxY, curve[ 1 ], curve[ 3 ], curve[ 5 ] );

		}

		// bands

		const horizontalBands = createOptimalBands( curves, 1, minY, maxY );
		const verticalBands = createOptimalBands( curves, 0, minX, maxX );

		const bands = [ ...horizontalBands, ...verticalBands ];

		// the headers and each list have to be in a single row

		this._bandOffset = this._fitRow( this._bandOffset, bands.length );

		const start = this._bandOffset;

		this._bandOffset += bands.length;

		const lists = new Map();

		bands.forEach( ( band, index ) => {

			// bands with the same curves share a list

			const key = band.join();

			if ( lists.has( key ) === false ) {

				this._bandOffset = this._fitRow( this._bandOffset, band.length );
				lists.set( key, this._bandOffset );

				for ( const curve of band ) {

					const location = locations[ curve ];
					this._writeBandTexel( this._bandOffset ++, location % TEXTURE_WIDTH, Math.floor( location / TEXTURE_WIDTH ) );

				}

			}

			// offsets are relative to the column of the glyph

			this._writeBandTexel( start + index, band.length, lists.get( key ) - start );

		} );

		this.curveTexture.needsUpdate = true;
		this.bandTexture.needsUpdate = true;

		this.glyphCount ++;

		return {
			bandX: start % TEXTURE_WIDTH,
			bandY: Math.floor( start / TEXTURE_WIDTH ),
			horizontalBandCount: horizontalBands.length,
			verticalBandCount: verticalBands.length,
			minX, minY, maxX, maxY
		};

	}

	/**
	 * Frees the GPU-related resources allocated by this instance.
	 */
	dispose() {

		this.curveTexture.dispose();
		this.bandTexture.dispose();

	}

	_fitRow( offset, length ) {

		const column = offset % TEXTURE_WIDTH;

		return column + length > TEXTURE_WIDTH ? offset - column + TEXTURE_WIDTH : offset;

	}

	_writeCurveTexel( x0, y0, x1, y1 ) {

		const offset = this._curveOffset ++;

		grow( this.curveTexture, offset );

		const { data } = this.curveTexture.image;

		data[ offset * 4 ] = DataUtils.toHalfFloat( x0 );
		data[ offset * 4 + 1 ] = DataUtils.toHalfFloat( y0 );
		data[ offset * 4 + 2 ] = DataUtils.toHalfFloat( x1 );
		data[ offset * 4 + 3 ] = DataUtils.toHalfFloat( y1 );

	}

	_writeBandTexel( offset, x, y ) {

		grow( this.bandTexture, offset );

		const { data } = this.bandTexture.image;

		data[ offset * 2 ] = x;
		data[ offset * 2 + 1 ] = y;

	}

}

// doubles the height of the texture until it contains the given texel

function grow( texture, offset ) {

	const { data, width, height } = texture.image;

	let newHeight = height;

	while ( offset >= width * newHeight ) newHeight *= 2;

	if ( newHeight === height ) return;

	const newData = new data.constructor( data.length / height * newHeight );
	newData.set( data );

	texture.dispose();
	texture.image = { data: newData, width, height: newHeight };

}

/**
 * The location of a glyph in the atlas.
 *
 * @typedef {Object} GlyphCurveAtlas~Record
 * @property {number} bandX - The column of the first band header.
 * @property {number} bandY - The row of the first band header.
 * @property {number} horizontalBandCount - The number of horizontal bands.
 * @property {number} verticalBandCount - The number of vertical bands.
 * @property {number} minX - The left bound in em.
 * @property {number} minY - The lower bound in em.
 * @property {number} maxX - The right bound in em.
 * @property {number} maxY - The upper bound in em.
 **/

export { GlyphCurveAtlas, createBands };
