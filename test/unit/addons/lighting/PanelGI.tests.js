import { BufferGeometry, CanvasTexture, DataTexture, Float32BufferAttribute, Group, InstancedMesh, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, SRGBColorSpace } from 'three';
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

		} );

	} );

} );
