import { BufferGeometry, CanvasTexture, DataTexture, Float32BufferAttribute, Group, InstancedMesh, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, RepeatWrapping, SRGBColorSpace } from 'three';
import { ATLAS, INTERVAL, SURFACE_STRIDE, collectPanelHistory, createPanelAtlasScheduler, createPanels, getPanelProbeTile, needsCapture } from '../../../../examples/jsm/lighting/PanelGIAtlas.js';

const floatsPerTexel = SURFACE_STRIDE * 4;

function capture( root, previous = new Map() ) {

	root.updateWorldMatrix( true, true );
	return createPanels( root, previous );

}

function triangle( positions ) {

	const geometry = new BufferGeometry();
	geometry.setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) );
	geometry.computeVertexNormals();
	return geometry;

}

function stored( panels, offset, pixel = panels.occupied[ 0 ] ) {

	return Array.from( panels.texels.slice( pixel * floatsPerTexel + offset, pixel * floatsPerTexel + offset + 3 ) );

}

function closeVector( assert, actual, expected, message ) {

	assert.ok( actual.every( ( value, i ) => Math.abs( value - expected[ i ] ) < 1e-5 ), `${ message }: ${ actual } vs ${ expected }` );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'PanelGI', () => {

			QUnit.test( 'Edge-sharing triangles fit a single chart and have continuous atlas coordinates', assert => {

				const plane = new Mesh( new PlaneGeometry( 1, 1 ), new MeshStandardMaterial() );
				const panels = capture( plane );
				const atlas = panels.geometry.getAttribute( 'atlas' );
				const [ chart ] = panels.charts.values();

				assert.strictEqual( panels.count, 1 );
				assert.deepEqual( [ chart.width, chart.height, chart.indices.length ], [ 6, 6, 36 ] );
				assert.deepEqual( [ atlas.getX( 0 ), atlas.getY( 0 ), atlas.getZ( 0 ) ], [ 0.5, 5.5, 0 ] );
				assert.deepEqual( [ atlas.getX( 4 ), atlas.getY( 4 ), atlas.getZ( 4 ) ], [ 5.5, 0.5, 0 ] );
				assert.deepEqual( chart.bounds.min.toArray(), [ - 0.5, - 0.5, 0 ] );
				assert.deepEqual( chart.bounds.max.toArray(), [ 0.5, 0.5, 0 ] );

			} );

			QUnit.test( 'Connected co-facing triangles split when their projected interiors overlap', assert => {

				const mesh = new Mesh( triangle( [ 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0.25, 0, 1, 0.25 ] ), new MeshStandardMaterial() );
				const panels = capture( mesh );
				const atlas = panels.geometry.getAttribute( 'atlas' );
				const [ first, second ] = panels.charts.values();

				assert.strictEqual( panels.count, 2 );
				assert.deepEqual( [ atlas.getZ( 0 ), atlas.getZ( 3 ) ], [ 0, 1 ] );
				assert.strictEqual( first.x + first.width + 1, second.x, 'A blank texel separates the charts' );

			} );

			QUnit.test( 'Coincident back-to-back triangles have separate oriented charts', assert => {

				const mesh = new Mesh( triangle( [ 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0 ] ), new MeshStandardMaterial() );
				const panels = capture( mesh );
				const [ first, second ] = panels.charts.values();

				assert.strictEqual( panels.count, 2 );
				assert.deepEqual( stored( panels, 4, first.indices[ 0 ] ), [ 0, 0, 1 ] );
				assert.deepEqual( stored( panels, 4, second.indices[ 0 ] ), [ 0, 0, - 1 ] );

			} );

			QUnit.test( 'Degenerate triangles have neither atlas coordinates nor occupied texels', assert => {

				const mesh = new Mesh( triangle( [ 0, 0, 0, 1, 0, 0, 2, 0, 0 ] ), new MeshStandardMaterial() );
				const panels = capture( mesh );

				assert.strictEqual( panels.count, 0 );
				assert.strictEqual( panels.occupied.length, 0 );
				assert.deepEqual( Array.from( panels.geometry.getAttribute( 'atlas' ).array ), new Array( 9 ).fill( - 1 ) );

			} );

			QUnit.test( 'Surface records contain world-space position, inverse-transpose normal, albedo and emission', assert => {

				const mesh = new Mesh( triangle( [ 0, 0, 0, 1, 0, 1, 0, 1, 0 ] ), new MeshStandardMaterial() );
				mesh.material.color.setRGB( 1, 0.5, 0.25 );
				mesh.material.emissive.setRGB( 0.25, 0.125, 0.5 );
				mesh.material.emissiveIntensity = 4;
				mesh.position.set( 2, 4, 6 );
				mesh.scale.set( 2, 4, 1 );
				const parent = new Group();
				parent.position.set( 4, - 1, 1 );
				parent.add( mesh );

				const panels = capture( parent );
				closeVector( assert, stored( panels, 0 ), [ 6, 3, 7 ], 'transformed chart origin' );
				closeVector( assert, stored( panels, 4 ), [ - 1 / Math.sqrt( 5 ), 0, 2 / Math.sqrt( 5 ) ], 'normal orthogonal to both transformed edges' );
				closeVector( assert, stored( panels, 8 ), [ 0.9, 0.5, 0.25 ], 'albedo limited for convergence' );
				closeVector( assert, stored( panels, 12 ), [ 1, 0.5, 2 ], 'uncapped linear radiance' );

			} );

			QUnit.test( 'Instance transforms compose with the world transform and invisible subtrees are omitted', assert => {

				const root = new Group();
				root.position.x = 4;
				const hidden = new Group();
				hidden.visible = false;
				hidden.add( new Mesh( new PlaneGeometry(), new MeshStandardMaterial() ) );
				root.add( hidden );
				const instances = new InstancedMesh( new PlaneGeometry(), new MeshStandardMaterial(), 2 );
				instances.position.y = 3;
				instances.setMatrixAt( 0, new Matrix4().makeTranslation( 0, 0, 2 ) );
				instances.setMatrixAt( 1, new Matrix4().makeTranslation( 5, 0, 8 ) );
				root.add( instances );

				const panels = capture( root );
				const [ first, second ] = panels.charts.values();
				assert.strictEqual( panels.capturedMeshes.size, 1 );
				assert.strictEqual( panels.count, 2 );
				assert.deepEqual( first.bounds.min.toArray(), [ 3.5, 2.5, 2 ] );
				assert.deepEqual( second.bounds.max.toArray(), [ 9.5, 3.5, 8 ] );

			} );

			QUnit.test( 'Configured texel size controls chart dimensions and world sample positions', assert => {

				const mesh = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				mesh.updateMatrixWorld();
				const panels = createPanels( mesh, new Map(), 0.25 );
				const [ chart ] = panels.charts.values();

				assert.deepEqual( [ chart.width, chart.height ], [ 5, 5 ] );
				assert.strictEqual( panels.occupied.length, 25 );
				assert.deepEqual( stored( panels, 0, ATLAS + 3 ), [ 0.25, - 0.25, 0 ] );

			} );

			QUnit.test( 'Atlas occupancy and packed schedule never overlap', assert => {

				const panels = capture( new Mesh( new PlaneGeometry(), new MeshStandardMaterial() ) );
				const texelCount = ATLAS * panels.height;
				const start = texelCount * floatsPerTexel;
				const scheduleCount = panels.texels.length - start;
				const occupied = Array.from( { length: texelCount }, ( _, i ) => i ).filter( i => panels.texels[ i * floatsPerTexel + 3 ] === 1 );

				assert.deepEqual( Array.from( panels.occupied ), occupied );
				assert.true( scheduleCount >= Math.ceil( texelCount / INTERVAL ) );
				assert.strictEqual( scheduleCount % 4, 0, 'Whole vec4 records' );
				assert.true( panels.texels.subarray( start ).every( value => value === 0 ) );

			} );

			QUnit.test( 'Capture invalidation detects modified interleaved data and preserves unrelated charts', assert => {

				const root = new Group();
				const geometry = triangle( [ 0, 0, 0, 1, 0, 0, 0, 1, 0 ] );
				const data = new InterleavedBuffer( new Float32Array( [ 0, 0, 0, 4, 1, 0, 0, 4, 0, 1, 0, 4 ] ), 4 );
				geometry.setAttribute( 'position', new InterleavedBufferAttribute( data, 3, 0 ) );
				const changed = new Mesh( geometry, new MeshStandardMaterial() );
				const unchanged = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				unchanged.position.x = 2;
				root.add( changed, unchanged );
				const initial = capture( root );

				assert.false( needsCapture( changed, initial.capturedMeshes.get( changed ) ) );
				data.array[ 0 ] = 0.25;
				data.needsUpdate = true;
				assert.true( needsCapture( changed, initial.capturedMeshes.get( changed ) ) );
				const next = capture( root, initial.capturedMeshes );
				assert.deepEqual( Array.from( next.charts.values(), chart => chart.dirty ), [ true, false ] );

			} );

			QUnit.test( 'Changing color or emissive intensity in place invalidates captured radiance', assert => {

				const material = new MeshStandardMaterial();
				const mesh = new Mesh( new PlaneGeometry(), material );
				const initial = capture( mesh );
				material.color.setRGB( 0.25, 0.5, 0.75 );
				assert.true( needsCapture( mesh, initial.capturedMeshes.get( mesh ) ), 'Color changed on the same material' );
				const next = capture( mesh, initial.capturedMeshes );
				assert.true( next.charts.values().next().value.dirty );
				closeVector( assert, stored( next, 8 ), [ 0.25, 0.5, 0.75 ], 'New albedo' );
				material.emissiveIntensity = 2;
				assert.true( needsCapture( mesh, next.capturedMeshes.get( mesh ) ), 'Intensity changed on the same material' );

			} );

			QUnit.test( 'Texture coordinate edits invalidate existing chart samples', assert => {

				const image = new OffscreenCanvas( 2, 1 );
				const context = image.getContext( '2d' );
				context.fillStyle = '#ff0000';
				context.fillRect( 0, 0, 1, 1 );
				context.fillStyle = '#0000ff';
				context.fillRect( 1, 0, 1, 1 );
				const map = new CanvasTexture( image );
				const mesh = new Mesh( new PlaneGeometry(), new MeshStandardMaterial( { map } ) );
				const initial = capture( mesh );
				assert.deepEqual( stored( initial, 8 ).map( value => Math.round( value ) ), [ 1, 0, 0 ] );

				map.offset.x = 0.75;
				assert.true( needsCapture( mesh, initial.capturedMeshes.get( mesh ) ), 'Texture transforms affect capture without a GPU upload' );
				const next = capture( mesh, initial.capturedMeshes );
				closeVector( assert, stored( next, 8 ), [ 0, 0, 0.9 ], 'Blue texel selected by transformed UV' );

			} );

			QUnit.test( 'Byte RGBA data textures supply linear base color and emission', assert => {

				const base = new DataTexture( new Uint8Array( [ 128, 64, 32, 255 ] ), 1, 1 );
				base.colorSpace = SRGBColorSpace;
				const emissive = new DataTexture( new Uint8Array( [ 0, 128, 255, 255 ] ), 1, 1 );
				const material = new MeshStandardMaterial( {
					map: base, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 2
				} );
				const panels = capture( new Mesh( new PlaneGeometry(), material ) );

				const linear = value => ( ( value / 255 + 0.055 ) / 1.055 ) ** 2.4;
				closeVector( assert, stored( panels, 8 ), [ linear( 128 ), linear( 64 ), linear( 32 ) ], 'sRGB base color decodes once' );
				closeVector( assert, stored( panels, 12 ), [ 0, 256 / 255, 2 ], 'linear emissive texel times intensity' );

			} );

			QUnit.test( 'Border texels use the closest point on a slanted triangle edge', assert => {

				const mesh = new Mesh( triangle( [ 0, 0, 0, 4, 0, 0, 0, 1.25, 0 ] ), new MeshStandardMaterial() );
				const panels = capture( mesh );
				const pixel = ATLAS + 18; // Center at (3.6, 0.2). The hypotenuse is 5x + 16y = 20.
				const delta = ( 5 * 3.6 + 16 * 0.2 - 20 ) / ( 5 * 5 + 16 * 16 );

				assert.strictEqual( panels.texels[ pixel * floatsPerTexel + 3 ], 1, 'The edge passes through the texel' );
				closeVector( assert, stored( panels, 0, pixel ), [ 3.6 - 5 * delta, 0.2 - 16 * delta, 0 ], 'Orthogonal projection onto the edge' );

			} );

			QUnit.test( 'A chart wider than the atlas still addresses valid nonaliased texels', assert => {

				const mesh = new Mesh( triangle( [ 0, 0, 0, 256, 0, 0, 0, 0.5, 0 ] ), new MeshStandardMaterial() );
				const panels = capture( mesh );
				const [ chart ] = panels.charts.values();
				const atlas = panels.geometry.getAttribute( 'atlas' );

				assert.ok( chart.x + chart.width <= ATLAS, 'The entire chart fits the shelf' );
				assert.ok( atlas.getX( 1 ) < ATLAS, 'The far vertex uses an in-bounds atlas column' );
				assert.strictEqual( new Set( panels.occupied ).size, panels.occupied.length, 'No two columns alias an adjacent row' );

			} );

			QUnit.test( 'A draw range clips capture triangles and invalidates old coverage', assert => {

				const geometry = new PlaneGeometry( 1, 1 );
				const mesh = new Mesh( geometry, new MeshStandardMaterial() );
				const initial = capture( mesh );
				geometry.setDrawRange( 3, 3 );

				assert.true( needsCapture( mesh, initial.capturedMeshes.get( mesh ) ), 'The visible triangle set changed' );
				const panels = capture( mesh, initial.capturedMeshes );
				assert.strictEqual( panels.geometry.getIndex().count, 3 );
				assert.strictEqual( panels.texels[ ( 4 * ATLAS + 1 ) * floatsPerTexel + 3 ], 0, 'The omitted triangle leaves no cache texel' );

			} );

			QUnit.test( 'Grouped geometry captures each triangle with the material used to draw it', assert => {

				const geometry = new PlaneGeometry( 1, 1 );
				geometry.addGroup( 0, 3, 0 );
				geometry.addGroup( 3, 3, 1 );
				const red = new MeshStandardMaterial(), blue = new MeshStandardMaterial();
				red.color.setRGB( 0.5, 0, 0 );
				blue.color.setRGB( 0, 0, 0.5 );

				const panels = capture( new Mesh( geometry, [ red, blue ] ) );
				assert.deepEqual( stored( panels, 8, 4 * ATLAS + 1 ), [ 0.5, 0, 0 ] );
				assert.deepEqual( stored( panels, 8, ATLAS + 4 ), [ 0, 0, 0.5 ] );

			} );

			QUnit.test( 'History transfer follows repacked chart coordinates and partitions the whole occupied atlas', assert => {

				const root = new Group();
				const oldMesh = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				root.add( oldMesh );
				const previous = capture( root );
				const added = new Mesh( new PlaneGeometry( 2, 2 ), new MeshStandardMaterial() );
				added.position.x = 10;
				root.add( added );

				const next = capture( root, previous.capturedMeshes );
				const { dirty, pairs } = collectPanelHistory( next.occupied, next.charts, previous );
				const [ old ] = previous.charts.values();
				const [ moved, newChart ] = next.charts.values();

				assert.ok( old.x < moved.x, 'The taller chart was packed before the original chart' );
				assert.deepEqual( Array.from( dirty ), Array.from( newChart.indices ) );
				assert.strictEqual( pairs.length / 2, old.indices.length );
				assert.strictEqual( dirty.length + pairs.length / 2, next.occupied.length );
				for ( let i = 0; i < old.indices.length; i ++ ) {

					assert.strictEqual( pairs[ 2 * i ], old.indices[ i ] );
					assert.strictEqual( pairs[ 2 * i + 1 ], moved.indices[ i ] );
					assert.deepEqual( stored( previous, 0, pairs[ 2 * i ] ), stored( next, 0, pairs[ 2 * i + 1 ] ) );

				}

			} );

			QUnit.test( 'Changed charts start fresh while unchanged charts retain history', assert => {

				const root = new Group();
				const first = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				const other = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				other.position.x = 2;
				root.add( first, other );
				const previous = capture( root );

				first.position.z = 0.5;
				const next = capture( root, previous.capturedMeshes );
				const { dirty, pairs } = collectPanelHistory( next.occupied, next.charts, previous );
				const [ changed, unchanged ] = next.charts.values();

				assert.deepEqual( Array.from( dirty ), Array.from( changed.indices ) );
				assert.deepEqual( Array.from( pairs ).filter( ( _, i ) => i % 2 === 1 ), Array.from( unchanged.indices ) );

			} );

			QUnit.test( 'Budgeted atlas updates are distinct and visit offscreen texels within a round-robin period', assert => {

				const root = new Group();
				const offscreen = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				const visible = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				offscreen.position.set( 100, 0, - 4 );
				visible.position.z = - 4;
				root.add( offscreen, visible );
				const { height, occupied, charts } = capture( root );
				const schedule = new Float32Array( occupied.length ), stats = {};
				const camera = new PerspectiveCamera( 60, 1, 0.1, 1000 );
				const update = createPanelAtlasScheduler( height, occupied, charts, Uint32Array.of(), schedule, stats );
				const budget = 8;
				const frames = Math.ceil( occupied.length / Math.ceil( budget / 2 ) );
				const seen = new Set();

				assert.strictEqual( update( camera, budget, 0 ), budget );
				assert.strictEqual( stats.visible, 4, 'The visible chart fills the slots left by the fair pass' );

				for ( let i = 0; i < frames; i ++ ) {

					const count = i === 0 ? budget : update( camera, budget, i );
					const ids = schedule.subarray( 0, count );
					assert.strictEqual( count, budget );
					assert.strictEqual( new Set( ids ).size, count );
					for ( const id of ids ) seen.add( id );

				}

				assert.deepEqual( Array.from( seen ).sort( ( a, b ) => a - b ), Array.from( occupied ).sort( ( a, b ) => a - b ) );

			} );

			QUnit.test( 'Dirty and frustum priority share slots after the guaranteed fair pass', assert => {

				const root = new Group();
				const visible = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				const offscreen = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				offscreen.position.set( 100, 0, - 4 );
				visible.position.z = - 4;
				root.add( offscreen, visible );
				const { height, occupied, charts } = capture( root );
				const [ hiddenChart, visibleChart ] = charts.values();
				const dirty = Uint32Array.of( hiddenChart.indices[ 0 ], hiddenChart.indices[ 10 ], hiddenChart.indices[ 11 ] );
				const schedule = new Float32Array( occupied.length ), stats = {};
				const camera = new PerspectiveCamera( 60, 1, 0.1, 1000 );
				const update = createPanelAtlasScheduler( height, occupied, charts, dirty, schedule, stats );

				assert.strictEqual( update( camera, 8, 0 ), 8 );
				assert.deepEqual( Array.from( schedule.subarray( 0, 8 ) ), [
					...hiddenChart.indices.subarray( 0, 4 ),
					...dirty.subarray( 1 ),
					...visibleChart.indices.subarray( 0, 2 )
				] );
				assert.deepEqual( stats, { dirty: 2, visible: 2, updated: 8 } );

				camera.position.x = 100;
				assert.strictEqual( update( camera, 8, 1 ), 8 );
				assert.true( schedule.subarray( 0, 8 ).every( id => hiddenChart.indices.includes( id ) ), 'Moving the camera refreshes its priority list' );
				assert.deepEqual( stats, { dirty: 0, visible: 4, updated: 8 } );

			} );

			QUnit.test( 'Legacy atlas phases cover every occupied texel and sparse schedules respect occupancy', assert => {

				const { height, occupied, charts } = capture( new Mesh( new PlaneGeometry(), new MeshStandardMaterial() ) );
				const schedule = new Float32Array( occupied.length ), stats = {};
				const camera = new PerspectiveCamera();
				const update = createPanelAtlasScheduler( height, occupied, charts, Uint32Array.of(), schedule, stats );

				for ( let i = 0; i < INTERVAL; i ++ ) {

					assert.strictEqual( update( camera, 0, i ), ATLAS * height / INTERVAL );
					assert.strictEqual( stats.updated, occupied.filter( id => id % INTERVAL === i ).length );

				}

				assert.strictEqual( update( camera, 10000, 0 ), Math.ceil( occupied.length / INTERVAL ) );
				assert.strictEqual( createPanelAtlasScheduler( 0, Uint32Array.of(), new Map(), Uint32Array.of(), Float32Array.of(), {} )( camera, 100, 0 ), 0 );

			} );

			QUnit.test( 'Probe tiling stays within budget for clipped edge tiles and extreme aspect ratios', assert => {

				for ( const [ width, height, minimum, limit, expected ] of [
					[ 1920, 1080, 16, 4096, 23 ],
					[ 1, 511, 8, 32, 16 ],
					[ 33, 33, 16, 4, 17 ],
					[ 11, 11, 16, 8, 16 ],
					[ 400, 300, 2, 1, 400 ]
				] ) {

					const tile = getPanelProbeTile( width, height, minimum, limit );
					assert.strictEqual( tile, expected, `${ width }x${ height } with ${ limit } primary probes` );
					assert.ok( Math.ceil( width / tile ) * Math.ceil( height / tile ) <= limit );

				}

			} );

			for ( const [ axis, sign ] of [[ 0, - 1 ], [ 0, 1 ], [ 1, - 1 ], [ 1, 1 ], [ 2, - 1 ], [ 2, 1 ]] ) {

				QUnit.test( `Axis ${ axis } with sign ${ sign } preserves world orientation and projected coordinates`, assert => {

					const a = [ - 3, 2, 5 ], b = a.slice(), c = a.slice();
					const u = ( axis + 1 ) % 3, v = ( axis + 2 ) % 3;
					b[ u ] += 1;
					c[ v ] += 0.5;
					const vertices = sign > 0 ? [ ...a, ...b, ...c ] : [ ...a, ...c, ...b ];
					const mesh = new Mesh( triangle( vertices ), new MeshStandardMaterial() );
					const panels = createPanels( mesh, new Map(), 0.25 );
					const [ chart ] = panels.charts.values();
					const atlas = panels.geometry.getAttribute( 'atlas' );
					const expectedNormal = [ 0, 0, 0 ];
					expectedNormal[ axis ] = sign;

					assert.deepEqual( [ chart.width, chart.height ], [ 5, 3 ] );
					assert.deepEqual( [ atlas.getX( 0 ), atlas.getY( 0 ) ], [ 0.5, 0.5 ] );
					assert.deepEqual( [
						[ atlas.getX( 1 ), atlas.getY( 1 ) ],
						[ atlas.getX( 2 ), atlas.getY( 2 ) ]
					], sign > 0 ? [[ 4.5, 0.5 ], [ 0.5, 2.5 ]] : [[ 0.5, 2.5 ], [ 4.5, 0.5 ]] );
					closeVector( assert, stored( panels, 4 ), expectedNormal, 'Winding determines the oriented normal' );
					closeVector( assert, chart.bounds.min.toArray(), a, 'World-space minimum of the triangle' );
					closeVector( assert, chart.bounds.max.toArray(), a.map( ( value, i ) => Math.max( value, b[ i ], c[ i ] ) ), 'World-space maximum of the triangle' );

				} );

			}

			QUnit.test( 'Indexed and expanded triangle streams capture identical surface samples', assert => {

				const indexed = new PlaneGeometry( 2, 1, 2, 1 );
				const material = new MeshStandardMaterial( { color: 0x456789 } );
				const first = capture( new Mesh( indexed, material ) );
				const second = capture( new Mesh( indexed.toNonIndexed(), material ) );

				assert.deepEqual( first.occupied, second.occupied );
				assert.deepEqual( first.texels, second.texels );
				assert.deepEqual( first.geometry.getAttribute( 'atlas' ).array, second.geometry.getAttribute( 'atlas' ).array );

			} );

			QUnit.test( 'A shared corner can link triangles from two meshes without merging their materials', assert => {

				const root = new Group();
				root.add(
					new Mesh( triangle( [ 0, 0, 0, 1, 0, 0, 0, 1, 0 ] ), new MeshStandardMaterial( { color: 0xff0000 } ) ),
					new Mesh( triangle( [ 0, 0, 0, - 1, 0, 0, 0, - 1, 0 ] ), new MeshStandardMaterial( { color: 0x0000ff } ) )
				);
				const panels = createPanels( root, new Map(), 0.25 );

				assert.strictEqual( panels.count, 1 );
				closeVector( assert, stored( panels, 8, 5 * ATLAS + 5 ), [ 0.9, 0, 0 ], 'Positive quadrant' );
				closeVector( assert, stored( panels, 8, 3 * ATLAS + 3 ), [ 0, 0, 0.9 ], 'Negative quadrant' );

			} );

			QUnit.test( 'Parallel layers with the same projection have disjoint chart occupancy', assert => {

				const root = new Group();
				const material = new MeshStandardMaterial();
				const near = new Mesh( new PlaneGeometry(), material );
				const far = new Mesh( near.geometry, material );
				far.position.z = 0.125;
				root.add( near, far );
				const panels = capture( root );
				const [ first, second ] = panels.charts.values();

				assert.strictEqual( panels.count, 2 );
				assert.strictEqual( new Set( [ ...first.indices, ...second.indices ] ).size, 72 );
				assert.true( first.indices.every( id => stored( panels, 0, id )[ 2 ] === 0 ) );
				assert.true( second.indices.every( id => stored( panels, 0, id )[ 2 ] === 0.125 ) );

			} );

			QUnit.test( 'A full shelf leaves a blank row before the next chart', assert => {

				const root = new Group();
				const material = new MeshStandardMaterial();
				const first = new Mesh( new PlaneGeometry( 160, 0.5 ), material );
				const second = new Mesh( new PlaneGeometry( 160, 0.25 ), material );
				second.position.z = 1;
				root.add( first, second );
				const panels = createPanels( root, new Map(), 0.25 );
				const [ upper, lower ] = panels.charts.values();

				assert.deepEqual( [ upper.x, upper.y, upper.width, upper.height ], [ 0, 0, 641, 3 ] );
				assert.deepEqual( [ lower.x, lower.y, lower.width, lower.height ], [ 0, 4, 641, 2 ] );
				assert.true( panels.occupied.every( id => Math.floor( id / ATLAS ) !== 3 ) );
				assert.strictEqual( panels.height, 6 );

			} );

			QUnit.test( 'Padding shared by two triangles is awarded to the closest surface regardless of triangle order', assert => {

				const farther = [ 0, 0, 0, 1, 0, 0, 1, 0.5, 0 ], closer = [ 0, 0, 0, 1, 1.25, 0, 0, 1, 0 ];
				const point = [ 9 / 41, 11.25 / 41, 0 ]; // Projection of (0.25, 0.25) onto 5x - 4y = 0.
				const material = new MeshStandardMaterial();

				for ( const vertices of [[ ...closer, ...farther ], [ ...farther, ...closer ]] ) {

					const panels = createPanels( new Mesh( triangle( vertices ), material ), new Map(), 0.25 );
					assert.strictEqual( panels.count, 1, 'Only the padding overlaps' );
					closeVector( assert, stored( panels, 0, ATLAS + 1 ), point, 'Nearest projected edge' );

				}

			} );

			QUnit.test( 'A grouped material becoming invisible removes its triangle and leaves the other group', assert => {

				const geometry = new PlaneGeometry();
				geometry.addGroup( 0, 3, 0 );
				geometry.addGroup( 3, 3, 1 );
				const mesh = new Mesh( geometry, [ new MeshStandardMaterial(), new MeshStandardMaterial( { color: 0xff0000 } ) ] );
				const previous = capture( mesh );
				mesh.material[ 0 ].visible = false;
				const panels = capture( mesh, previous.capturedMeshes );

				assert.true( needsCapture( mesh, previous.capturedMeshes.get( mesh ) ) );
				assert.strictEqual( panels.geometry.getIndex().count, 3 );
				assert.strictEqual( panels.texels[ ( 4 * ATLAS + 1 ) * floatsPerTexel + 3 ], 0 );
				closeVector( assert, stored( panels, 8, ATLAS + 4 ), [ 0.9, 0, 0 ], 'Visible material' );

			} );

			QUnit.test( 'In-place group reassignment uses the new material even when the array identity is stable', assert => {

				const geometry = new PlaneGeometry();
				geometry.addGroup( 0, 6, 0 );
				const mesh = new Mesh( geometry, [ new MeshStandardMaterial( { color: 0xff0000 } ), new MeshStandardMaterial( { color: 0x00ff00 } ) ] );
				const previous = capture( mesh );
				geometry.groups[ 0 ].materialIndex = 1;

				assert.true( needsCapture( mesh, previous.capturedMeshes.get( mesh ) ) );
				closeVector( assert, stored( capture( mesh, previous.capturedMeshes ), 8 ), [ 0, 0.9, 0 ], 'Reassigned material' );

			} );

			QUnit.test( 'Base and emissive maps can select different UV attributes on the same triangle', assert => {

				const geometry = new PlaneGeometry();
				geometry.setAttribute( 'uv', new Float32BufferAttribute( [ 0.25, 0.5, 0.25, 0.5, 0.25, 0.5, 0.25, 0.5 ], 2 ) );
				const secondary = new Float32BufferAttribute( [ 0.75, 0.5, 0.75, 0.5, 0.75, 0.5, 0.75, 0.5 ], 2 );
				geometry.setAttribute( 'uv1', secondary );
				const base = new DataTexture( new Uint8Array( [ 255, 0, 0, 255, 0, 0, 255, 255 ] ), 2, 1 );
				base.channel = 1;
				const emission = base.clone();
				emission.channel = 0;
				const mesh = new Mesh( geometry, new MeshStandardMaterial( { map: base, emissiveMap: emission, emissive: 0xffffff } ) );
				const previous = capture( mesh );

				closeVector( assert, stored( previous, 8 ), [ 0, 0, 0.9 ], 'Base map reads uv1' );
				closeVector( assert, stored( previous, 12 ), [ 1, 0, 0 ], 'Emissive map reads uv' );

				secondary.setX( 2, 0.25 );
				secondary.needsUpdate = true;
				assert.true( needsCapture( mesh, previous.capturedMeshes.get( mesh ) ) );
				const next = capture( mesh, previous.capturedMeshes );
				closeVector( assert, stored( next, 8 ), [ 0.9, 0, 0 ], 'Updated secondary coordinates' );

			} );

			QUnit.test( 'Repeat wrapping at an integral UV samples the repeated texel at zero', assert => {

				const geometry = new PlaneGeometry();
				geometry.setAttribute( 'uv', new Float32BufferAttribute( [ 1, 0.5, 1, 0.5, 1, 0.5, 1, 0.5 ], 2 ) );
				const map = new DataTexture( new Uint8Array( [ 255, 0, 0, 255, 0, 0, 255, 255 ] ), 2, 1 );
				map.wrapS = RepeatWrapping;

				const panels = capture( new Mesh( geometry, new MeshStandardMaterial( { map } ) ) );
				closeVector( assert, stored( panels, 8 ), [ 0.9, 0, 0 ], 'U = 1 wraps to U = 0 for a nearest-filtered repeating map' );

			} );

			QUnit.test( 'Vertical repeat applies before flipping the image at a seam', assert => {

				const geometry = new PlaneGeometry();
				geometry.setAttribute( 'uv', new Float32BufferAttribute( [ 0.5, 1, 0.5, 1, 0.5, 1, 0.5, 1 ], 2 ) );
				const map = new DataTexture( new Uint8Array( [ 255, 0, 0, 255, 0, 255, 0, 255 ] ), 1, 2 );
				map.wrapT = RepeatWrapping;
				map.flipY = true;

				const panels = capture( new Mesh( geometry, new MeshStandardMaterial( { map } ) ) );
				closeVector( assert, stored( panels, 8 ), [ 0, 0.9, 0 ], 'V repeats to zero, then the flipped upload selects the last source row' );

			} );

			QUnit.test( 'Texture tint multiplication preserves linear component values', assert => {

				const map = new DataTexture( new Uint8Array( [ 128, 0, 255, 255 ] ), 1, 1 );
				const material = new MeshStandardMaterial( { map } );
				material.color.setRGB( 0.5, 0.75, 0.25 );
				const panels = capture( new Mesh( new PlaneGeometry(), material ) );

				closeVector( assert, stored( panels, 8 ), [ 64 / 255, 0, 0.25 ], 'Linear per-channel product' );

			} );

			QUnit.test( 'An explicit texture matrix controls sampling and invalidation', assert => {

				const map = new DataTexture( new Uint8Array( [ 255, 0, 0, 255, 0, 255, 0, 255 ] ), 2, 1 );
				map.matrixAutoUpdate = false;
				const mesh = new Mesh( new PlaneGeometry(), new MeshStandardMaterial( { map } ) );
				const initial = capture( mesh );
				map.offset.x = 0.75;
				assert.false( needsCapture( mesh, initial.capturedMeshes.get( mesh ) ), 'Automatic parameters are ignored in manual mode' );
				map.matrix.makeTranslation( 0.75, 0 );
				assert.true( needsCapture( mesh, initial.capturedMeshes.get( mesh ) ) );
				closeVector( assert, stored( capture( mesh, initial.capturedMeshes ), 8 ), [ 0, 0.9, 0 ], 'Explicit UV matrix' );

			} );

			QUnit.test( 'Byte data texture rows respect the vertical flip flag', assert => {

				const map = new DataTexture( new Uint8Array( [ 255, 0, 0, 255, 0, 255, 0, 255 ] ), 1, 2 );
				const mesh = new Mesh( new PlaneGeometry(), new MeshStandardMaterial( { map } ) );
				const initial = capture( mesh );
				closeVector( assert, stored( initial, 8 ), [ 0.9, 0, 0 ], 'Bottom-left sample with no flip' );
				map.flipY = true;
				assert.true( needsCapture( mesh, initial.capturedMeshes.get( mesh ) ) );
				closeVector( assert, stored( capture( mesh, initial.capturedMeshes ), 8 ), [ 0, 0.9, 0 ], 'Flipped row' );

			} );

			QUnit.test( 'Updating an instance matrix versions the capture and refreshes world bounds', assert => {

				const mesh = new InstancedMesh( new PlaneGeometry(), new MeshStandardMaterial(), 1 );
				const initial = capture( mesh );
				mesh.setMatrixAt( 0, new Matrix4().makeTranslation( 10, 2, - 4 ) );
				mesh.instanceMatrix.needsUpdate = true;
				assert.true( needsCapture( mesh, initial.capturedMeshes.get( mesh ) ) );
				const next = capture( mesh, initial.capturedMeshes );
				const [ chart ] = next.charts.values();

				assert.true( chart.dirty );
				assert.deepEqual( chart.bounds.min.toArray(), [ 9.5, 1.5, - 4 ] );

			} );

			QUnit.test( 'Unchanged chart history falls back to dirty when its previous source texel was empty', assert => {

				const mesh = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				const previous = capture( mesh );
				const next = capture( mesh, previous.capturedMeshes );
				const missing = previous.occupied[ 2 ];
				previous.texels[ missing * floatsPerTexel + 3 ] = 0;
				const { dirty, pairs } = collectPanelHistory( next.occupied, next.charts, previous );

				assert.deepEqual( Array.from( dirty ), [ missing ] );
				assert.deepEqual( Array.from( pairs ).filter( ( _, i ) => i % 2 === 0 ), Array.from( previous.occupied ).filter( id => id !== missing ) );
				assert.strictEqual( dirty.length + pairs.length / 2, next.occupied.length );

			} );

			QUnit.test( 'Removing a mesh cannot transfer the old samples into newly compacted atlas positions', assert => {

				const root = new Group();
				const first = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				const second = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				second.position.x = 8;
				root.add( first, second );
				const previous = capture( root );
				root.remove( first );
				const next = capture( root, previous.capturedMeshes );
				const { dirty, pairs } = collectPanelHistory( next.occupied, next.charts, previous );
				const [ , oldChart ] = previous.charts.values();

				assert.strictEqual( next.count, 1 );
				assert.strictEqual( dirty.length, 0 );
				assert.deepEqual( Array.from( pairs ).filter( ( _, i ) => i % 2 === 0 ), Array.from( oldChart.indices ) );
				assert.deepEqual( Array.from( pairs ).filter( ( _, i ) => i % 2 === 1 ), Array.from( next.occupied ) );

			} );

			QUnit.test( 'One update per frame visits occupied texels in order even with duplicate priorities', assert => {

				const { height, occupied, charts } = capture( new Mesh( new PlaneGeometry(), new MeshStandardMaterial() ) );
				const schedule = new Float32Array( 1 ), stats = {};
				const camera = new PerspectiveCamera();
				const update = createPanelAtlasScheduler( height, occupied, charts, occupied, schedule, stats );

				for ( let frame = 0; frame <= occupied.length; frame ++ ) {

					assert.strictEqual( update( camera, 1, frame ), 1 );
					assert.strictEqual( schedule[ 0 ], occupied[ frame % occupied.length ] );

				}

				assert.deepEqual( stats, { dirty: 0, visible: 0, updated: 1 } );

			} );

			QUnit.test( 'Legacy frames do not consume pending entries from the budgeted schedule', assert => {

				const { height, occupied, charts } = capture( new Mesh( new PlaneGeometry(), new MeshStandardMaterial() ) );
				const schedule = new Float32Array( 1 ), stats = {};
				const camera = new PerspectiveCamera();
				const update = createPanelAtlasScheduler( height, occupied, charts, Uint32Array.of(), schedule, stats );

				update( camera, 1, 0 );
				assert.strictEqual( schedule[ 0 ], occupied[ 0 ] );
				update( camera, 0, 1 );
				assert.strictEqual( schedule[ 0 ], occupied[ 0 ], 'Legacy computes its phase without rewriting the packed schedule' );
				update( camera, 1, 2 );
				assert.strictEqual( schedule[ 0 ], occupied[ 1 ], 'Budgeted scanning resumes where it paused' );

			} );

			QUnit.test( 'An entirely invisible atlas still fills the budget with round-robin work', assert => {

				const mesh = new Mesh( new PlaneGeometry(), new MeshStandardMaterial() );
				mesh.position.set( 20, 0, - 2 );
				const { height, occupied, charts } = capture( mesh );
				const schedule = new Float32Array( 8 ), stats = {};
				const camera = new PerspectiveCamera();
				const update = createPanelAtlasScheduler( height, occupied, charts, Uint32Array.of(), schedule, stats );

				assert.strictEqual( update( camera, 8, 0 ), 8 );
				assert.strictEqual( stats.visible, 0 );
				assert.deepEqual( Array.from( schedule ), Array.from( occupied.subarray( 0, 8 ) ) );
				assert.strictEqual( update( camera, 8, 1 ), 8 );
				assert.deepEqual( Array.from( schedule ), Array.from( occupied.subarray( 8, 16 ) ) );

			} );

		} );

	} );

} );
