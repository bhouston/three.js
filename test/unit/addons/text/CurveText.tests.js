import { CurveTextGeometry } from '../../../../examples/jsm/geometries/CurveTextGeometry.js';
import { CurveFont, createTextLayout, cubicToQuadratics } from '../../../../examples/jsm/text/CurveFont.js';
import { GlyphCurveAtlas, createBands } from '../../../../examples/jsm/text/GlyphCurveAtlas.js';

// every glyph is a square of half an em, the pair 'AV' is kerned

const square = [
	{ type: 'M', x: 0, y: 0 },
	{ type: 'L', x: 500, y: 0 },
	{ type: 'L', x: 500, y: 500 },
	{ type: 'L', x: 0, y: 500 },
	{ type: 'Z' }
];

function createFont() {

	return new CurveFont( {
		unitsPerEm: 1000,
		ascender: 800,
		descender: - 200,
		charToGlyph: ( char ) => ( { char, advanceWidth: 600, path: { commands: char === ' ' ? [] : square } } ),
		getKerningValue: ( left, right ) => left.char === 'A' && right.char === 'V' ? - 100 : 0
	} );

}

function round( values ) {

	return values.map( value => Math.round( value * 1000 ) / 1000 );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Text', () => {

		QUnit.module( 'CurveText', () => {

			QUnit.test( 'cubicToQuadratics', ( assert ) => {

				const cubic = [ 0, 0, 0.1, 0.9, 0.8, - 0.5, 1, 1 ];
				const tolerance = 1 / 4096;
				const quadratics = cubicToQuadratics( cubic, tolerance );

				let error = 0;

				quadratics.forEach( ( [ x0, y0, x1, y1, x2, y2 ], index ) => {

					for ( let i = 0; i <= 16; i ++ ) {

						const t = i / 16, s = 1 - t;
						const u = ( index + t ) / quadratics.length, v = 1 - u;

						const x = s * s * x0 + 2 * s * t * x1 + t * t * x2;
						const y = s * s * y0 + 2 * s * t * y1 + t * t * y2;
						const cubicX = v * v * v * cubic[ 0 ] + 3 * v * v * u * cubic[ 2 ] + 3 * v * u * u * cubic[ 4 ] + u * u * u * cubic[ 6 ];
						const cubicY = v * v * v * cubic[ 1 ] + 3 * v * v * u * cubic[ 3 ] + 3 * v * u * u * cubic[ 5 ] + u * u * u * cubic[ 7 ];

						error = Math.max( error, Math.hypot( x - cubicX, y - cubicY ) );

					}

					if ( index > 0 ) assert.deepEqual( [ x0, y0 ], quadratics[ index - 1 ].slice( 4 ), 'The curves are connected.' );

				} );

				assert.ok( error <= tolerance, 'The error is within the tolerance.' );
				assert.strictEqual( cubicToQuadratics( [ 0, 0, 1 / 3, 1 / 3, 2 / 3, 2 / 3, 1, 1 ], tolerance ).length, 1, 'A straight cubic needs a single curve.' );

			} );

			QUnit.test( 'createBands', ( assert ) => {

				const curves = [
					[ 0, 0, 1, 0, 1, 0 ], // horizontal line
					[ 1, 0, 1, 1, 1, 1 ], // vertical line
					[ 1, 1, 0.5, 0.8, 0, 0.6 ],
					[ 0, 0.6, 0, 0, 0, 0 ] // vertical line
				];

				assert.deepEqual( createBands( curves, 1, 0, 1, 2 ), [[ 1, 3 ], [ 1, 2, 3 ]], 'Horizontal bands skip horizontal lines and are sorted by the maximum x.' );
				assert.deepEqual( createBands( curves, 0, 0, 1, 2 ), [[ 2, 0 ], [ 2, 0 ]], 'Vertical bands skip vertical lines and are sorted by the maximum y.' );
				assert.deepEqual( createBands( [[ 0, 0, 1, 0.5, 1, 0.5 ]], 1, 0, 1, 2 ), [[ 0 ], [ 0 ]], 'Adjacent bands overlap.' );

			} );

			QUnit.test( 'GlyphCurveAtlas', ( assert ) => {

				const atlas = new GlyphCurveAtlas();
				const contour = [[ 0, 0, 1, 0, 1, 0 ], [ 1, 0, 1, 1, 1, 1 ], [ 1, 1, 0, 0, 0, 0 ]];

				assert.strictEqual( atlas.add( [] ), null, 'Glyphs without an outline have no record.' );

				const first = atlas.add( [ contour ] );
				const length = atlas._bandOffset * 2;
				const data = atlas.bandTexture.image.data.slice( 0, length );

				for ( let i = 0; i < 2000; i ++ ) atlas.add( [ contour ] );

				assert.deepEqual( [ first.minX, first.minY, first.maxX, first.maxY ], [ 0, 0, 1, 1 ], 'The bounds are correct.' );
				assert.strictEqual( atlas.curveTexture.image.height, 2, 'The curve texture grows.' );
				assert.deepEqual( atlas.bandTexture.image.data.slice( 0, length ), data, 'Existing glyphs are preserved.' );

				// no curve starts in the last column

				const { data: bands } = atlas.bandTexture.image;
				assert.notOk( bands.some( ( value, index ) => index % 2 === 0 && value === 4095 ), 'Both texels of a curve are in the same row.' );

			} );

			QUnit.test( 'createTextLayout', ( assert ) => {

				const font = createFont();

				const layout = createTextLayout( font, 'AV A\nB', { size: 2, lineHeight: 1.5 } );
				const { bounds } = layout;
				let { glyphs } = layout;

				assert.deepEqual( round( glyphs.map( glyph => glyph.x ) ), [ 0, 1, 3.4, 0 ], 'Advances, kerning and spaces are applied.' );
				assert.deepEqual( round( glyphs.map( glyph => glyph.y ) ), [ 0, 0, 0, - 3 ], 'Lines are separated.' );
				assert.deepEqual( round( [ bounds.minX, bounds.minY, bounds.maxX, bounds.maxY ] ), [ 0, - 3, 4.4, 1 ], 'The bounds contain all glyphs.' );

				( { glyphs } = createTextLayout( font, 'ab cd', { letterSpacing: 0.1 } ) );
				assert.deepEqual( round( glyphs.map( glyph => glyph.x ) ), [ 0, 0.7, 2.1, 2.8 ], 'The letter spacing is applied.' );

				( { glyphs } = createTextLayout( font, 'ab cd e', { maxWidth: 2.5 } ) );
				assert.deepEqual( round( glyphs.map( glyph => glyph.x ) ), [ 0, 0.6, 0, 0.6, 1.8 ], 'Words wrap at the maximum width.' );

				( { glyphs } = createTextLayout( font, 'abc\na', { align: 'right' } ) );
				assert.deepEqual( round( glyphs.map( glyph => glyph.x ) ), [ 0, 0.6, 1.2, 1.2 ], 'Lines are aligned to the right.' );

			} );

			QUnit.test( 'CurveTextGeometry', ( assert ) => {

				const geometry = new CurveTextGeometry( 'ab c', { font: createFont() } );

				assert.strictEqual( geometry.instanceCount, 3, 'Only visible glyphs are instances.' );

				geometry.setText( 'abcdefghijklmnopqrstuvwxyz' );

				assert.strictEqual( geometry.instanceCount, 26, 'The text can grow.' );
				assert.strictEqual( geometry.clone().instanceCount, 26, 'The geometry can be cloned.' );

				geometry.setText( '' );

				assert.strictEqual( geometry.instanceCount, 0, 'The text can be empty.' );

			} );

		} );

	} );

} );
