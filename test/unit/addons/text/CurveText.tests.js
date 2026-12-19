import { DataUtils, Mesh, Raycaster, Vector3 } from 'three';

import { CurveTextGeometry } from '../../../../examples/jsm/geometries/CurveTextGeometry.js';
import { CurveFont, createTextLayout } from '../../../../examples/jsm/text/CurveFont.js';
import { GlyphCurveAtlas } from '../../../../examples/jsm/text/GlyphCurveAtlas.js';

// every glyph is a square of half an em, the pair 'AV' is kerned

const square = [
	{ type: 'M', x: 0, y: 0 },
	{ type: 'L', x: 500, y: 0 },
	{ type: 'L', x: 500, y: 500 },
	{ type: 'L', x: 0, y: 500 },
	{ type: 'Z' }
];

function createFont( outline = square ) {

	return new CurveFont( {
		unitsPerEm: 1000,
		charToGlyph: ( char ) => ( { char, advanceWidth: 600, path: { commands: char === ' ' ? [] : outline } } ),
		getKerningValue: ( left, right ) => left.char === 'A' && right.char === 'V' ? - 100 : 0
	} );

}

// returns the curves of each band, the horizontal bands first

function readBands( atlas, record ) {

	const { data: curveData } = atlas.curveTexture.image;
	const { data: bandData, width } = atlas.bandTexture.image;

	const start = record.bandY * width + record.bandX;
	const bands = [];

	for ( let i = start; i < start + record.horizontalBandCount + record.verticalBandCount; i ++ ) {

		const list = start + bandData[ i * 2 + 1 ];
		const band = [];

		for ( let j = list; j < list + bandData[ i * 2 ]; j ++ ) {

			const offset = ( bandData[ j * 2 + 1 ] * width + bandData[ j * 2 ] ) * 4;
			band.push( Array.from( curveData.slice( offset, offset + 6 ), DataUtils.fromHalfFloat ) );

		}

		bands.push( band );

	}

	return bands;

}

function round( values ) {

	return values.map( value => Math.round( value * 1000 ) / 1000 );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Text', () => {

		QUnit.module( 'CurveText', () => {

			QUnit.test( 'cubic curves', ( assert ) => {

				const font = createFont( [
					{ type: 'M', x: 0, y: 0 },
					{ type: 'C', x1: 0, y1: 1000, x2: 1000, y2: 1000, x: 1000, y: 0 }
				] );

				const { record } = font.getGlyph( 'a' );
				const curves = readBands( font.atlas, record ).flat().filter( curve => curve[ 3 ] > 0 );

				let error = 0;

				for ( const [ x0, y0, x1, y1, x2, y2 ] of curves ) {

					const x = ( x0 + 2 * x1 + x2 ) / 4;
					const y = ( y0 + 2 * y1 + y2 ) / 4;

					// the cubic is symmetric, x = 3t^2 - 2t^3 and y = 3t - 3t^2

					const t = 0.5 - Math.sin( Math.asin( 1 - 2 * x ) / 3 );

					error = Math.max( error, Math.abs( y - 3 * t * ( 1 - t ) ) );

				}

				assert.ok( curves.length > 2, 'The cubic is subdivided.' );
				assert.ok( error < 1 / 1024, 'The quadratics follow the cubic.' );

			} );

			QUnit.test( 'GlyphCurveAtlas', ( assert ) => {

				const atlas = new GlyphCurveAtlas();
				const contour = [[ 0, 0, 1, 0, 1, 0 ], [ 1, 0, 1, 1, 1, 1 ], [ 1, 1, 0, 0, 0, 0 ]];

				assert.strictEqual( atlas.add( [] ), null, 'Glyphs without an outline have no record.' );

				const record = atlas.add( [ contour ] );
				const bands = readBands( atlas, record );

				assert.deepEqual( [ record.minX, record.minY, record.maxX, record.maxY ], [ 0, 0, 1, 1 ], 'The bounds are correct.' );

				const horizontal = bands.slice( 0, record.horizontalBandCount );
				const vertical = bands.slice( record.horizontalBandCount );

				for ( const band of horizontal ) assert.deepEqual( band, [ contour[ 1 ], contour[ 2 ] ], 'Horizontal bands skip horizontal lines.' );
				for ( const band of vertical ) assert.deepEqual( band, [ contour[ 2 ], contour[ 0 ] ], 'Vertical bands skip vertical lines and are sorted by the maximum y.' );

				let last;

				for ( let i = 0; i < 2000; i ++ ) last = atlas.add( [ contour ] );

				assert.strictEqual( atlas.curveTexture.image.height, 2, 'The curve texture grows.' );
				assert.deepEqual( readBands( atlas, record ), bands, 'Existing glyphs are preserved.' );
				assert.deepEqual( readBands( atlas, last ), bands, 'Glyphs in other rows are correct.' );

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

				const raycaster = new Raycaster( new Vector3( 10, 0.2, 1 ), new Vector3( 0, 0, - 1 ) );

				assert.strictEqual( raycaster.intersectObject( new Mesh( geometry ) ).length, 1, 'The text can be picked.' );

				geometry.setText( '' );

				assert.strictEqual( geometry.instanceCount, 0, 'The text can be empty.' );

			} );

		} );

	} );

} );
