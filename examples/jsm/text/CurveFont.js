import { GlyphCurveAtlas } from './GlyphCurveAtlas.js';

// maximum distance between a cubic and its quadratics, in em

const CUBIC_TOLERANCE = 1 / 4096;

/**
 * Approximates a cubic Bézier curve with quadratic Bézier curves.
 *
 * @param {Array<number>} cubic - The control points as `[ x0, y0, x1, y1, x2, y2, x3, y3 ]`.
 * @param {number} tolerance - The maximum distance between the cubic and the quadratics.
 * @return {Array<Array<number>>} The quadratics as `[ x0, y0, x1, y1, x2, y2 ]`.
 */
function cubicToQuadratics( cubic, tolerance ) {

	const [ x0, y0, x1, y1, x2, y2, x3, y3 ] = cubic;

	// the error of the midpoint approximation is sqrt( 3 ) / 36 * | p3 - 3 * p2 + 3 * p1 - p0 | and falls with the cube of the segment count

	const error = Math.sqrt( 3 ) / 36 * Math.hypot( x3 - 3 * x2 + 3 * x1 - x0, y3 - 3 * y2 + 3 * y1 - y0 );
	const count = Math.max( 1, Math.ceil( Math.cbrt( error / tolerance ) ) );

	const point = ( a, b, c, d, t ) => {

		const s = 1 - t;
		return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;

	};

	const tangent = ( a, b, c, d, t ) => {

		const s = 1 - t;
		return 3 * ( s * s * ( b - a ) + 2 * s * t * ( c - b ) + t * t * ( d - c ) );

	};

	const quadratics = [];

	let startX = x0, startY = y0;

	for ( let i = 0; i < count; i ++ ) {

		const t0 = i / count, t1 = ( i + 1 ) / count;

		const endX = i === count - 1 ? x3 : point( x0, x1, x2, x3, t1 );
		const endY = i === count - 1 ? y3 : point( y0, y1, y2, y3, t1 );

		const controlX = ( startX + endX ) / 2 + ( tangent( x0, x1, x2, x3, t0 ) - tangent( x0, x1, x2, x3, t1 ) ) / ( 4 * count );
		const controlY = ( startY + endY ) / 2 + ( tangent( y0, y1, y2, y3, t0 ) - tangent( y0, y1, y2, y3, t1 ) ) / ( 4 * count );

		quadratics.push( [ startX, startY, controlX, controlY, endX, endY ] );

		startX = endX;
		startY = endY;

	}

	return quadratics;

}

// converts path commands to closed contours of quadratics in em space

function commandsToContours( commands, scale ) {

	const contours = [];

	let contour = [];
	let startX = 0, startY = 0, x = 0, y = 0;

	const lineTo = ( toX, toY ) => {

		// a line is a quadratic with a duplicated second endpoint

		if ( toX !== x || toY !== y ) contour.push( [ x, y, toX, toY, toX, toY ] );

	};

	const close = () => {

		lineTo( startX, startY );

		if ( contour.length > 0 ) contours.push( contour );

		contour = [];

	};

	for ( const command of commands ) {

		if ( command.type === 'Z' ) continue; // contours are closed implicitly

		const toX = command.x * scale;
		const toY = command.y * scale;

		if ( command.type === 'M' ) {

			close();

			startX = toX;
			startY = toY;

		} else if ( command.type === 'L' ) {

			lineTo( toX, toY );

		} else if ( command.type === 'Q' ) {

			contour.push( [ x, y, command.x1 * scale, command.y1 * scale, toX, toY ] );

		} else if ( command.type === 'C' ) {

			contour.push( ...cubicToQuadratics( [ x, y, command.x1 * scale, command.y1 * scale, command.x2 * scale, command.y2 * scale, toX, toY ], CUBIC_TOLERANCE ) );

		}

		x = toX;
		y = toY;

	}

	close();

	return contours;

}

// parses the outline of a typeface.json glyph, the endpoint precedes the control points

function parseTypefaceOutline( outline ) {

	const commands = [];
	const tokens = outline ? outline.split( ' ' ) : [];

	for ( let i = 0; i < tokens.length; ) {

		const action = tokens[ i ++ ];

		if ( action === 'm' || action === 'l' ) {

			commands.push( { type: action.toUpperCase(), x: + tokens[ i ++ ], y: + tokens[ i ++ ] } );

		} else if ( action === 'q' ) {

			commands.push( { type: 'Q', x: + tokens[ i ++ ], y: + tokens[ i ++ ], x1: + tokens[ i ++ ], y1: + tokens[ i ++ ] } );

		} else if ( action === 'b' ) {

			commands.push( { type: 'C', x: + tokens[ i ++ ], y: + tokens[ i ++ ], x1: + tokens[ i ++ ], y1: + tokens[ i ++ ], x2: + tokens[ i ++ ], y2: + tokens[ i ++ ] } );

		}

	}

	return commands;

}

/**
 * A font that provides its glyphs as quadratic Bézier curves, see {@link CurveTextGeometry}.
 *
 * Fonts loaded with {@link FontLoader} are supported as well but have no kerning.
 *
 * ```js
 * // TTF, OTF and WOFF files
 * const font = new CurveFont( opentype.parse( arrayBuffer ) );
 *
 * // typeface.json files
 * const font = new CurveFont( await new FontLoader().loadAsync( 'fonts/helvetiker_regular.typeface.json' ) );
 * ```
 *
 * @three_import import { CurveFont } from 'three/addons/text/CurveFont.js';
 */
class CurveFont {

	/**
	 * Constructs a new curve font.
	 *
	 * @param {Object|Font} source - An opentype.js font or a font loaded with {@link FontLoader}.
	 */
	constructor( source ) {

		/**
		 * The opentype.js font or typeface font.
		 *
		 * @type {Object|Font}
		 */
		this.source = source;

		/**
		 * The curves and bands of all glyphs used so far.
		 *
		 * @type {GlyphCurveAtlas}
		 */
		this.atlas = new GlyphCurveAtlas();

		/**
		 * The size of the em square in font units.
		 *
		 * @type {number}
		 */
		this.unitsPerEm = source.isFont ? source.data.resolution : source.unitsPerEm;

		const { ascender, descender } = source.isFont ? source.data : source;

		/**
		 * The distance from the baseline to the top of a line in em.
		 *
		 * @type {number}
		 */
		this.ascender = ascender / this.unitsPerEm;

		/**
		 * The distance from the baseline to the bottom of a line in em. It is usually negative.
		 *
		 * @type {number}
		 */
		this.descender = descender / this.unitsPerEm;

		this._glyphs = new Map();

	}

	/**
	 * Returns the glyph of the given character and adds it to the atlas on first use.
	 *
	 * @param {string} char - The character.
	 * @return {CurveFont~Glyph} The glyph.
	 */
	getGlyph( char ) {

		let glyph = this._glyphs.get( char );

		if ( glyph === undefined ) {

			const { source, unitsPerEm } = this;

			let sourceGlyph, commands, advance;

			if ( source.isFont ) {

				sourceGlyph = source.data.glyphs[ char ] || source.data.glyphs[ '?' ];
				commands = parseTypefaceOutline( sourceGlyph.o );
				advance = sourceGlyph.ha;

			} else {

				sourceGlyph = source.charToGlyph( char );
				commands = sourceGlyph.path.commands;
				advance = sourceGlyph.advanceWidth;

			}

			glyph = {
				source: sourceGlyph,
				advance: advance / unitsPerEm,
				record: this.atlas.add( commandsToContours( commands, 1 / unitsPerEm ) )
			};

			this._glyphs.set( char, glyph );

		}

		return glyph;

	}

	/**
	 * Returns the kerning between two glyphs in em.
	 *
	 * @param {CurveFont~Glyph} left - The left glyph.
	 * @param {CurveFont~Glyph} right - The right glyph.
	 * @return {number} The kerning.
	 */
	getKerning( left, right ) {

		return this.source.isFont ? 0 : this.source.getKerningValue( left.source, right.source ) / this.unitsPerEm;

	}

	/**
	 * Frees the GPU-related resources allocated by this instance.
	 */
	dispose() {

		this.atlas.dispose();

	}

}

/**
 * Lays out a text from left to right. The baseline of the first line starts at the origin.
 *
 * @param {CurveFont} font - The font.
 * @param {string} text - The text. Lines are separated with `\n`.
 * @param {TextLayout~Options} [options] - The layout options.
 * @return {TextLayout} The layout.
 */
function createTextLayout( font, text, { size = 1, lineHeight = 1.2, letterSpacing = 0, align = 'left', maxWidth = Infinity } = {} ) {

	const lines = [];

	for ( const paragraph of text.split( '\n' ) ) {

		// the pen position and extent of the line are in em

		let line = { glyphs: [], width: 0 };
		let pen = 0, previous = null;
		let wrapIndex = 0, wrapWidth = 0;

		lines.push( line );

		for ( const char of paragraph ) {

			const glyph = font.getGlyph( char );

			if ( previous !== null ) pen += font.getKerning( previous, glyph );

			if ( char === ' ' ) {

				// the line can continue after this space

				wrapIndex = line.glyphs.length;
				wrapWidth = line.width;

			} else {

				line.glyphs.push( { glyph, x: pen } );
				line.width = pen + glyph.advance;

				if ( line.width * size > maxWidth && wrapIndex > 0 ) {

					// move the last word to a new line

					const word = line.glyphs.splice( wrapIndex );
					const offset = word[ 0 ].x;
					const width = line.width - offset;

					for ( const item of word ) item.x -= offset;

					line.width = wrapWidth;

					line = { glyphs: word, width };
					lines.push( line );

					pen -= offset;
					wrapIndex = 0;

				}

			}

			pen += glyph.advance + letterSpacing;
			previous = glyph;

		}

	}

	const glyphs = [];
	const bounds = { minX: Infinity, minY: Infinity, maxX: - Infinity, maxY: - Infinity };

	const textWidth = maxWidth === Infinity ? Math.max( ...lines.map( line => line.width ) ) * size : maxWidth;
	const alignment = align === 'center' ? 0.5 : ( align === 'right' ? 1 : 0 );

	lines.forEach( ( line, index ) => {

		const lineX = ( textWidth - line.width * size ) * alignment;
		const y = - index * lineHeight * size;

		for ( const { glyph, x } of line.glyphs ) {

			const { record } = glyph;

			if ( record === null ) continue; // no outline

			const originX = lineX + x * size;

			glyphs.push( { record, x: originX, y, scale: size } );

			bounds.minX = Math.min( bounds.minX, originX + record.minX * size );
			bounds.minY = Math.min( bounds.minY, y + record.minY * size );
			bounds.maxX = Math.max( bounds.maxX, originX + record.maxX * size );
			bounds.maxY = Math.max( bounds.maxY, y + record.maxY * size );

		}

	} );

	if ( glyphs.length === 0 ) bounds.minX = bounds.minY = bounds.maxX = bounds.maxY = 0;

	return { glyphs, bounds };

}

/**
 * A glyph of a curve font.
 *
 * @typedef {Object} CurveFont~Glyph
 * @property {Object} source - The glyph of the source font.
 * @property {number} advance - The horizontal advance in em.
 * @property {?GlyphCurveAtlas~Record} record - The atlas record. `null` for glyphs without an outline.
 **/

/**
 * A positioned glyph.
 *
 * @typedef {Object} TextLayout~PlacedGlyph
 * @property {GlyphCurveAtlas~Record} record - The atlas record.
 * @property {number} x - The x coordinate of the pen position in text units.
 * @property {number} y - The y coordinate of the pen position in text units.
 * @property {number} scale - The size of the em square in text units.
 **/

/**
 * The positioned glyphs of a text.
 *
 * @typedef {Object} TextLayout
 * @property {Array<TextLayout~PlacedGlyph>} glyphs - The visible glyphs.
 * @property {{minX:number,minY:number,maxX:number,maxY:number}} bounds - The bounds in text units.
 **/

/**
 * Represents the `options` type of the text layout.
 *
 * @typedef {Object} TextLayout~Options
 * @property {number} [size=1] - The size of the em square in text units.
 * @property {number} [lineHeight=1.2] - The distance between two baselines in em.
 * @property {number} [letterSpacing=0] - The additional space between two characters in em.
 * @property {('left'|'center'|'right')} [align='left'] - The horizontal alignment.
 * @property {number} [maxWidth=Infinity] - The width in text units at which lines wrap at spaces.
 **/

export { CurveFont, createTextLayout, cubicToQuadratics };
