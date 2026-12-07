import { BackSide, Box3, BufferGeometry, DataTexture, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Layers, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PointLight, RepeatWrapping, Scene, SpotLight, SRGBColorSpace, Vector3 } from 'three/webgpu';
import { Fn, float, ivec3, instancedArray, vec3, vec4 } from 'three/tsl';
import { rawComputeTest } from '../../src/nodes/tsl/gpu-raw-test-utils.js';
import { collectSceneTriangles, TRIANGLE_STRIDE } from '../../../../examples/jsm/lighting/vxgi/VXGISceneCollector.js';
import { clipmapLevel, clipmapUVW, createConeTracer } from '../../../../examples/jsm/lighting/vxgi/VXGIConeTracer.js';
import { VXGIVolume } from '../../../../examples/jsm/lighting/vxgi/VXGIVolume.js';

function triangleGeometry() {

	return new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( [
		0, 0, 0, 1, 0, 0, 0, 1, 0
	], 3 ) );

}

function collect( scene, options = {} ) {

	scene.updateMatrixWorld();

	return collectSceneTriangles( scene, { layers: new Layers(), exclude: new Set(), dynamic: new Set(), minOpacity: 0.1, ...options } );

}

function trackVolume( volume ) {

	const calls = [];
	const renderer = {
		shadowMap: { enabled: false },
		compute( kernel, count ) {

			calls.push( {
				name: kernel.name,
				level: volume._levelNode.value,
				min: volume._regionMinNode.value.toArray(),
				size: volume._regionSizeNode.value.toArray(),
				count,
				trace: volume._traceNode.value,
				accumulation: volume._accumulationNode.value
			} );

		}
	};

	return { calls, renderer };

}

function regionCells( calls ) {

	const cells = new Set();

	for ( const { min, size } of calls ) {

		for ( let z = min[ 2 ]; z < min[ 2 ] + size[ 2 ]; z ++ ) {

			for ( let y = min[ 1 ]; y < min[ 1 ] + size[ 1 ]; y ++ ) {

				for ( let x = min[ 0 ]; x < min[ 0 ] + size[ 0 ]; x ++ ) cells.add( [ x, y, z ].join( ',' ) );

			}

		}

	}

	return cells;

}

function xFacingPatches( ...xs ) {

	const vertices = xs.flatMap( x => [ x, 0.1, 0.1, x, 0.2, 0.1, x, 0.1, 0.2 ] );
	const geometry = new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( vertices, 3 ) );

	return new Mesh( geometry, new MeshStandardMaterial() );

}

async function readVoxels( renderer, node, coordinates ) {

	const output = instancedArray( coordinates.length, 'vec4' );
	const kernel = Fn( () => {

		for ( const [ i, point ] of coordinates.entries() ) {

			output.element( i ).assign( node.load( ivec3( ...point ) ).level( 0 ) );

		}

	} )().compute( 1 );

	try {

		renderer.compute( kernel );
		const readback = new Float32Array( await renderer.getArrayBufferAsync( output.value ) );

		return coordinates.map( ( _, i ) => Array.from( readback.slice( i * 4, i * 4 + 4 ) ) );

	} finally {

		kernel.dispose();
		output.value.dispose();

	}

}

function assertVoxel( assert, actual, expected, message ) {

	assert.ok( expected.every( ( component, i ) => Math.abs( actual[ i ] - component ) <= 0.5 / 255 + 1e-6 ),
		message + ` (actual ${ actual }, expected ${ expected })` );

}

function initializeVolume( renderer, scene, options = {} ) {

	const volume = new VXGIVolume( options.resolution ?? 8 );
	volume.levelCount = options.levelCount ?? 1;
	volume.voxelSize = 1;
	volume.directionalRadiance = options.directionalRadiance ?? false;
	volume.bounces = 0;
	volume.stepScale.value = 1;
	volume.update( renderer, scene, new PerspectiveCamera() );

	return volume;

}

async function evaluateSamples( renderer, evaluate, samples ) {

	const output = instancedArray( samples.length, 'vec4' );
	const kernel = Fn( () => {

		for ( const [ index, sample ] of samples.entries() ) output.element( index ).assign( evaluate( sample ) );

	} )().compute( 1 );

	try {

		renderer.compute( kernel );
		const data = new Float32Array( await renderer.getArrayBufferAsync( output.value ) );

		return samples.map( ( _, i ) => Array.from( data.slice( 4 * i, 4 * i + 4 ) ) );

	} finally {

		kernel.dispose();
		output.value.dispose();

	}

}

function disposePatches( ...patches ) {

	for ( const patch of patches ) {

		patch.geometry.dispose();
		patch.material.dispose();

	}

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'VXGI', () => {

			QUnit.test( 'Static instances use the composed world transform and precede dynamic local-space records', assert => {

				const scene = new Scene();
				const parent = new Group();
				parent.position.set( 7, 11, 13 );
				scene.add( parent );
				const geometry = triangleGeometry();
				const material = new MeshStandardMaterial( { color: 0xffffff, side: BackSide } );
				const dynamic = new Mesh( geometry, material );
				dynamic.position.set( 2, 3, 5 );
				parent.add( dynamic );
				const instances = new InstancedMesh( geometry, material, 2 );
				instances.position.set( 1, 2, 3 );
				instances.scale.set( 2, 3, 4 );
				instances.setMatrixAt( 0, new Matrix4().makeTranslation( - 1, 1, 2 ) );
				instances.setMatrixAt( 1, new Matrix4().makeTranslation( 1, - 1, - 2 ) );
				parent.add( instances );

				const result = collect( scene, { dynamic: new Set( [ dynamic ] ) } );

				assert.strictEqual( result.count, 3 );
				assert.strictEqual( result.staticCount, 2 );
				assert.deepEqual( result.meshes, [ dynamic ] );
				assert.deepEqual( Array.from( result.data.slice( 0, 16 ) ), [ 6, 16, 24, 0, 8, 16, 24, 0, 6, 19, 24, 0, 1, 1, 1, 1 ] );
				assert.deepEqual( Array.from( result.data.slice( TRIANGLE_STRIDE, TRIANGLE_STRIDE + 12 ) ), [ 10, 10, 8, 0, 12, 10, 8, 0, 10, 13, 8, 0 ] );
				assert.deepEqual( Array.from( result.data.slice( 2 * TRIANGLE_STRIDE, 2 * TRIANGLE_STRIDE + 12 ) ), [ 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0 ] );
				instances.dispose();
				geometry.dispose();
				material.dispose();

			} );

			QUnit.test( 'Only visible, included, layer-matched indexed draw groups contribute', assert => {

				const geometry = new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( [
					0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 1
				], 3 ) ).setIndex( [ 0, 1, 2, 1, 3, 2, 2, 3, 0 ] );
				geometry.addGroup( 0, 3, 0 );
				geometry.addGroup( 3, 3, 1 );
				geometry.addGroup( 6, 3, 2 );
				geometry.setDrawRange( 3, 6 );
				const materials = [ new MeshStandardMaterial(), new MeshStandardMaterial( { side: DoubleSide } ), new MeshStandardMaterial( { visible: false } ) ];
				const accepted = new Mesh( geometry, materials );
				const wrongLayer = new Mesh( geometry, materials );
				wrongLayer.layers.set( 1 );
				const excluded = new Mesh( geometry, materials );
				const invisible = new Group();
				invisible.visible = false;
				invisible.add( new Mesh( geometry, materials ) );
				const scene = new Scene().add( accepted, wrongLayer, excluded, invisible );

				const result = collect( scene, { exclude: new Set( [ excluded ] ) } );

				assert.strictEqual( result.count, 1 );
				assert.deepEqual( Array.from( result.data.slice( 0, 12 ) ), [ 1, 0, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0 ] );
				assert.strictEqual( result.data[ 15 ], 2 );
				geometry.dispose();
				for ( const material of materials ) material.dispose();

			} );

			QUnit.test( 'Collinear and repeated vertices are skipped while a nonzero-area triangle is retained', assert => {

				const geometry = new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( [
					0, 0, 0, 1, 1, 1, 2, 2, 2, 0, 1, 0
				], 3 ) ).setIndex( [ 0, 1, 2, 0, 0, 0, 0, 1, 3 ] );
				const material = new MeshStandardMaterial();
				const scene = new Scene().add( new Mesh( geometry, material ) );

				const result = collect( scene );

				assert.strictEqual( result.count, 1 );
				assert.deepEqual( Array.from( result.data.slice( 0, 12 ) ), [ 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0 ] );
				geometry.dispose();
				material.dispose();

			} );

			QUnit.test( 'Linear albedo combines centroid map RGB, material tint, and the dielectric fraction', assert => {

				const geometry = triangleGeometry();
				geometry.setAttribute( 'uv', new Float32BufferAttribute( [ 0, 0, 0, 0, 0, 0 ], 2 ) );
				geometry.setAttribute( 'uv1', new Float32BufferAttribute( [ 0.25, 0, 0.75, 0, 0.5, 0 ], 2 ) );
				const map = new DataTexture( new Uint8Array( [ 128, 64, 255, 255, 0, 0, 0, 255 ] ), 2, 1 );
				map.channel = 1;
				map.offset.x = 0.75;
				map.wrapS = RepeatWrapping;
				map.colorSpace = SRGBColorSpace;
				const material = new MeshStandardMaterial( { map, metalness: 0.5 } );
				material.color.setRGB( 0.5, 1, 0.25 );
				const scene = new Scene().add( new Mesh( geometry, material ) );

				const result = collect( scene );
				const srgbToLinear = x => ( ( x / 255 + 0.055 ) / 1.055 ) ** 2.4;

				assert.strictEqual( result.count, 1 );
				assert.ok( Math.abs( result.data[ 12 ] - srgbToLinear( 128 ) * 0.25 ) < 1e-6, 'red' );
				assert.ok( Math.abs( result.data[ 13 ] - srgbToLinear( 64 ) * 0.5 ) < 1e-6, 'green' );
				assert.strictEqual( result.data[ 14 ], 0.125 );
				map.dispose();
				geometry.dispose();
				material.dispose();

			} );

			QUnit.test( 'Unlit surfaces emit their linear color while fully metallic surfaces keep their emissive output', assert => {

				const geometry = triangleGeometry();
				geometry.setAttribute( 'uv', new Float32BufferAttribute( [ 0, 0, 0, 0, 0, 0 ], 2 ) );
				const emissiveMap = new DataTexture( new Uint8Array( [ 255, 0, 255, 255 ] ), 1, 1 );
				const basic = new MeshBasicMaterial();
				basic.color.setRGB( 0.25, 0.5, 1 );
				const standard = new MeshStandardMaterial( { metalness: 1, emissiveIntensity: 2, emissiveMap } );
				standard.emissive.setRGB( 1, 0.5, 0.25 );
				const result = collect( new Scene().add( new Mesh( geometry, basic ), new Mesh( geometry, standard ) ) );

				assert.deepEqual( Array.from( result.data.slice( 12, 20 ) ), [ 0, 0, 0, 0, 0.25, 0.5, 1, 0 ] );
				assert.deepEqual( Array.from( result.data.slice( 32, 40 ) ), [ 0, 0, 0, 0, 2, 0, 0.5, 0 ] );
				emissiveMap.dispose();
				geometry.dispose();
				basic.dispose();
				standard.dispose();

			} );

			QUnit.test( 'Opaque alpha-tested materials use opacity and the alpha map green channel', assert => {

				const geometry = triangleGeometry();
				geometry.setAttribute( 'uv', new Float32BufferAttribute( [ 0, 0, 0, 0, 0, 0 ], 2 ) );
				const alphaMap = new DataTexture( new Uint8Array( [ 255, 0, 255, 255 ] ), 1, 1 );
				const dim = new MeshStandardMaterial( { alphaTest: 0.5, opacity: 0.25 } );
				const mapped = new MeshStandardMaterial( { alphaTest: 0.5, alphaMap } );
				const solid = new MeshStandardMaterial( { opacity: 0 } );
				const scene = new Scene().add( new Mesh( geometry, dim ), new Mesh( geometry, mapped ), new Mesh( geometry, solid ) );

				const expected = collect( new Scene().add( new Mesh( geometry, solid ) ) );
				const actual = collect( scene );

				assert.strictEqual( actual.count, 1 );
				assert.deepEqual( actual.data, expected.data );
				alphaMap.dispose();
				geometry.dispose();
				for ( const material of [ dim, mapped, solid ] ) material.dispose();

			} );

			QUnit.test( 'Clipmap scrolling voxelizes exactly the entering world cells and does no work within a snap interval', assert => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 1;
				volume.voxelSize = 1;
				const { renderer, calls } = trackVolume( volume );
				volume.voxelizeScene( renderer, new Scene() );
				volume.updateLevels( renderer, new Vector3() );
				const old = regionCells( calls.filter( call => call.name === 'VXGI / Clear' ) );
				assert.strictEqual( old.size, 8 ** 3 );

				calls.length = 0;
				volume.updateLevels( renderer, new Vector3( 1.9, 0.25, 0 ) );
				assert.strictEqual( calls.length, 0 );

				volume.updateLevels( renderer, new Vector3( 2, 0, - 0.25 ) );
				const incoming = regionCells( calls.filter( call => call.name === 'VXGI / Clear' ) );
				const bounds = volume.getLevelBounds( 0, new Box3() );
				assert.deepEqual( bounds.min.toArray(), [ - 2, - 4, - 6 ] );
				assert.deepEqual( bounds.max.toArray(), [ 6, 4, 2 ] );
				const next = regionCells( [ { min: bounds.min.toArray(), size: [ 8, 8, 8 ] } ] );
				assert.deepEqual( incoming, new Set( Array.from( next ).filter( key => ! old.has( key ) ) ) );
				volume.dispose();

			} );

			QUnit.test( 'A dynamic descendant is voxelized in its new position on the same update', assert => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 1;
				volume.voxelSize = 1;
				volume.bounces = 0;
				const scene = new Scene();
				const parent = new Group();
				const geometry = triangleGeometry();
				const material = new MeshStandardMaterial();
				const mesh = new Mesh( geometry, material );
				parent.add( mesh );
				scene.add( parent );
				const camera = new PerspectiveCamera();
				const { renderer, calls } = trackVolume( volume );
				volume.setDynamic( parent );
				volume.update( renderer, scene, camera );
				calls.length = 0;

				parent.position.x = 2;
				volume.update( renderer, scene, camera );

				assert.strictEqual( volume.stats.movedMeshes, 1 );
				assert.deepEqual( Array.from( volume._matrixAttribute.array.slice( 28, 31 ) ), [ 2, 0, 0 ] );
				const clears = calls.filter( call => call.name === 'VXGI / Clear' );
				assert.deepEqual( clears.map( ( { min, size } ) => [ min, size ] ), [[[ - 1, - 1, - 1 ], [ 5, 3, 2 ]]] );
				volume.dispose();
				geometry.dispose();
				material.dispose();

			} );

			QUnit.test( 'Light changes reinject cached direct radiance and unchanged lights reuse it', assert => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 1;
				volume.bounces = 0;
				const light = new PointLight( 0xffffff, 2 );
				const scene = new Scene().add( light );
				const camera = new PerspectiveCamera();
				const { renderer, calls } = trackVolume( volume );
				volume.update( renderer, scene, camera );
				assert.strictEqual( volume.stats.injectedVoxels, 512 );

				calls.length = 0;
				volume.update( renderer, scene, camera );
				assert.strictEqual( volume.stats.injectedVoxels, 0 );
				assert.strictEqual( calls.length, 0 );

				light.intensity = 3;
				volume.update( renderer, scene, camera );
				assert.strictEqual( volume.stats.injectedVoxels, 512 );
				assert.deepEqual( volume._lightsArray[ 2 ].toArray(), [ 3, 3, 3, 2 ] );
				volume.dispose();

			} );

			QUnit.test( 'A configured light budget above the default allocates slots for all selected lights', assert => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 1;
				volume.bounces = 0;
				volume.maxLights = 9;
				const scene = new Scene();

				for ( let i = 1; i <= 10; i ++ ) scene.add( new PointLight( 0xffffff, i ) );

				try {

					const { renderer } = trackVolume( volume );
					volume.update( renderer, scene, new PerspectiveCamera() );
					assert.deepEqual( volume._lightTypes, Array( 9 ).fill( 1 ) );
					assert.deepEqual( volume._lightsArray[ 34 ].toArray(), [ 9, 9, 9, 2 ], 'ninth light occupies its own slot' );
					assert.strictEqual( volume.stats.injectedVoxels, 8 ** 3 );

				} finally {

					volume.dispose();

				}

			} );

			QUnit.test( 'Continuous bounces alternate radiance banks and coarse accumulation matches repeated blending', assert => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 3;
				volume.continuous = true;
				volume.coarseUpdateInterval = 3;
				volume.continuousAccumulationFactor.value = 0.25;
				const scene = new Scene();
				const camera = new PerspectiveCamera();
				const { renderer, calls } = trackVolume( volume );

				volume.update( renderer, scene, camera, 1 );
				const radiance = volume.radianceTexture;
				assert.deepEqual( calls.filter( call => call.name.includes( 'Bounce' ) ).map( call => call.trace ), [ true, false, true ] );
				assert.strictEqual( volume.stats.tracedVoxels, 2 * 8 ** 3 );

				calls.length = 0;
				volume.update( renderer, scene, camera, 2 );
				const bounceCalls = calls.filter( call => call.name.includes( 'Bounce' ) );
				assert.deepEqual( bounceCalls.map( call => call.trace ), [ true, true, false ] );
				assert.deepEqual( bounceCalls.map( call => call.accumulation ), [ 0.25, 0.578125, 0.578125 ] );
				assert.notStrictEqual( volume.radianceTexture, radiance );
				assert.strictEqual( volume.radianceNode.value, volume.radianceTexture );
				volume.dispose();

			} );

			rawComputeTest( 'Coarse projected opacity counts a shared fine subvoxel ray only once', {}, async ( { assert, renderer } ) => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 2;
				volume.voxelSize = 1;
				const mesh = xFacingPatches( 0.25, 1.25 );

				try {

					volume.voxelizeScene( renderer, new Scene().add( mesh ) );
					volume.updateLevels( renderer, new Vector3() );
					const [ left, right, coarse ] = await readVoxels( renderer, volume.opacityNode, [[ 0, 0, 1 ], [ 1, 0, 1 ], [ 0, 0, 11 ]] );

					assertVoxel( assert, left, [ 1 / 4, 1 / 4, 1 / 4, 1 / 8 ], 'left fine patch covers one subcell' );
					assertVoxel( assert, right, [ 1 / 4, 1 / 4, 1 / 4, 1 / 8 ], 'right fine patch covers one subcell' );
					assertVoxel( assert, coarse, [ 1 / 16, 2 / 16, 2 / 16, 2 / 64 ], 'two occupied subcells share an X ray and have distinct Y and Z rays' );

				} finally {

					volume.dispose();
					mesh.geometry.dispose();
					mesh.material.dispose();

				}

			} );

			rawComputeTest( 'An odd fine origin only filters coarse voxels with all eight children present', {}, async ( { assert, renderer } ) => {

				const volume = new VXGIVolume( 10 );
				volume.levelCount = 2;
				volume.voxelSize = 1;
				const mesh = xFacingPatches( 5.25 );

				try {

					volume.voxelizeScene( renderer, new Scene().add( mesh ) );
					volume.updateLevels( renderer, new Vector3() );
					const [ voxel ] = await readVoxels( renderer, volume.opacityNode, [[ 2, 0, 13 ]] );

					assertVoxel( assert, voxel, [ 1 / 4, 1 / 4, 1 / 4, 1 / 8 ], 'native coarse occupancy at x=2 when the fine volume ends at x=5' );

				} finally {

					volume.dispose();
					mesh.geometry.dispose();
					mesh.material.dispose();

				}

			} );

			rawComputeTest( 'Coarse opacity returns to native occupancy when a finer level scrolls out', {}, async ( { assert, renderer } ) => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 2;
				volume.voxelSize = 1;
				const mesh = xFacingPatches( - 3.75 );

				try {

					volume.voxelizeScene( renderer, new Scene().add( mesh ) );
					volume.updateLevels( renderer, new Vector3() );
					const [ filtered ] = await readVoxels( renderer, volume.opacityNode, [[ 6, 0, 11 ]] );
					assertVoxel( assert, filtered, [ 1 / 16, 1 / 16, 1 / 16, 1 / 64 ], 'the original coarse cell sees one of its 64 fine subcells' );

					volume.updateLevels( renderer, new Vector3( 2, 0, 0 ) );
					const [ native ] = await readVoxels( renderer, volume.opacityNode, [[ 6, 0, 11 ]] );
					assertVoxel( assert, native, [ 1 / 4, 1 / 4, 1 / 4, 1 / 8 ], 'after the fine-only move, one of the eight native coarse subcells is occupied' );

				} finally {

					volume.dispose();
					mesh.geometry.dispose();
					mesh.material.dispose();

				}

			} );

			rawComputeTest( 'Wrapped guard slices duplicate occupancy across the atlas seam', {}, async ( { assert, renderer } ) => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 2;
				volume.voxelSize = 1;
				const positive = xFacingPatches( 0.25 );
				const negative = xFacingPatches( 0.75 );
				negative.position.z = - 1;

				try {

					volume.voxelizeScene( renderer, new Scene().add( positive, negative ) );
					volume.updateLevels( renderer, new Vector3() );
					const [ below, first, last, above, nextLevel ] = await readVoxels( renderer, volume.opacityNode, [[ 0, 0, 0 ], [ 0, 0, 1 ], [ 0, 0, 8 ], [ 0, 0, 9 ], [ 0, 0, 11 ]] );

					assertVoxel( assert, first, [ 1 / 4, 1 / 4, 1 / 4, 1 / 8 ], 'world z=0 starts at the first interior slice' );
					assertVoxel( assert, last, [ 1 / 4, 1 / 4, 1 / 4, 1 / 8 ], 'world z=-1 wraps to the last interior slice' );
					assert.deepEqual( below, last );
					assert.deepEqual( above, first );
					assertVoxel( assert, nextLevel, [ 1 / 16, 1 / 16, 1 / 16, 1 / 64 ], 'coarse level keeps a separate interior slice' );

				} finally {

					volume.dispose();
					for ( const mesh of [ positive, negative ] ) {

						mesh.geometry.dispose();
						mesh.material.dispose();

					}

				}

			} );

			rawComputeTest( 'Cone samples composite premultiplied color and apply step-length opacity and AO falloff', {}, async ( { assert, renderer } ) => {

				const volume = new VXGIVolume( 16 );
				volume.levelCount = 1;
				volume.voxelSize = 1;
				volume.stepScale.value = 1;
				const near = xFacingPatches( 1.25 );
				const far = xFacingPatches( 2.25 );
				near.material.emissive.setRGB( 1, 0, 0 );
				far.material.emissive.setRGB( 0, 0, 1 );
				const scene = new Scene().add( near, far );
				const output = instancedArray( 3, 'vec4' );
				const kernel = Fn( () => {

					const trace = createConeTracer( volume, { radianceNode: volume.radianceNode } );
					const result = trace( vec3( 0.5 ), vec3( 1, 0, 0 ), float( 0 ), float( 3 ), float( 2 ) );
					output.element( 0 ).assign( vec4( result.color, result.alpha ) );
					output.element( 1 ).assign( vec4( result.ao, 0, 0, 0 ) );

					const first = trace( vec3( 0.5 ), vec3( 1, 0, 0 ), float( 0 ), float( 1.25 ) );
					output.element( 2 ).assign( vec4( first.color, first.alpha ) );

				} )().compute( 1 );

				try {

					volume.voxelizeScene( renderer, scene );
					volume.updateLevels( renderer, new Vector3() );
					volume.updateDirectLight( renderer, scene );

					// Each patch covers one of the four X rays. RGBA8 quantizes that opacity to 64/255.
					const opacity = 64 / 255;
					const expectedColor = [ opacity, 0, ( 1 - opacity ) * opacity, 1 - ( 1 - opacity ) ** 2 ];
					const firstAO = opacity / ( 1 + 1 / 2 );
					const expectedAO = firstAO + ( 1 - firstAO ) * opacity / ( 1 + 2 / 2 );

					renderer.compute( kernel );
					const data = new Float32Array( await renderer.getArrayBufferAsync( output.value ) );
					assertVoxel( assert, data, expectedColor, 'near red absorbs before far blue' );
					assert.ok( Math.abs( data[ 4 ] - expectedAO ) < 1e-5, 'AO falls off with distance along the cone' );

					volume.stepScale.value = 0.5;
					renderer.compute( kernel );
					const halfStepData = new Float32Array( await renderer.getArrayBufferAsync( output.value ) );
					const halfStepOpacity = 1 - Math.sqrt( 1 - opacity );
					assertVoxel( assert, halfStepData.subarray( 8 ), [ halfStepOpacity, 0, 0, halfStepOpacity ], 'a half step uses the square root of the full-step transmittance' );

				} finally {

					kernel.dispose();
					output.value.dispose();
					volume.dispose();
					for ( const mesh of [ near, far ] ) {

						mesh.geometry.dispose();
						mesh.material.dispose();

					}

				}

			} );

			rawComputeTest( 'Directional filtering composites the same ordered pair from opposite directions', {}, async ( { assert, renderer } ) => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 2;
				volume.voxelSize = 1;
				volume.directionalRadiance = true;
				const low = xFacingPatches( 0.25 );
				const high = xFacingPatches( 1.25 );
				low.material.emissive.setRGB( 1, 0, 0 );
				high.material.emissive.setRGB( 0, 0, 1 );
				const scene = new Scene().add( low, high );

				try {

					volume.voxelizeScene( renderer, scene );
					volume.updateLevels( renderer, new Vector3() );
					volume.updateDirectLight( renderer, scene );
					const [ forward, reverse ] = await readVoxels( renderer, volume.directionalNodes[ 0 ], [[ 2, 2, 2 ], [ 2, 6, 2 ]] );
					const opacity = 64 / 255;
					const near = opacity / 4;
					const far = ( 1 - opacity ) * opacity / 4;

					assertVoxel( assert, forward, [ near, 0, far, near + far ], '+X sees the low red patch before the high blue patch' );
					assertVoxel( assert, reverse, [ far, 0, near, near + far ], '-X sees blue before red at the same total opacity' );

				} finally {

					volume.dispose();
					for ( const mesh of [ low, high ] ) {

						mesh.geometry.dispose();
						mesh.material.dispose();

					}

				}

			} );

			QUnit.test( 'Object draw ranges exclude incomplete triangles and crossing material groups', assert => {

				const geometry = new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( [
					0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 0, 2
				], 3 ) );
				geometry.addGroup( 0, 3, 0 );
				geometry.addGroup( 3, 4, 1 );
				geometry.setDrawRange( 2, 5 );
				const materials = [ new MeshBasicMaterial(), new MeshStandardMaterial() ];

				try {

					const result = collect( new Scene().add( new Mesh( geometry, materials ) ) );
					assert.strictEqual( result.count, 1 );
					assert.deepEqual( Array.from( result.data.slice( 0, 12 ) ), [ 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0 ] );

				} finally {

					geometry.dispose();
					for ( const material of materials ) material.dispose();

				}

			} );

			QUnit.test( 'Vertex packing survives buffer growth beyond 1,024 triangles', assert => {

				const geometry = triangleGeometry();
				const material = new MeshStandardMaterial();
				const count = 1025;
				const instances = new InstancedMesh( geometry, material, count );
				const matrix = new Matrix4();

				try {

					for ( let i = 0; i < count; i ++ ) instances.setMatrixAt( i, matrix.makeTranslation( i, 0, 0 ) );

					const result = collect( new Scene().add( instances ) );
					assert.strictEqual( result.data.length, count * TRIANGLE_STRIDE );
					assert.strictEqual( result.staticCount, count );
					assert.deepEqual( Array.from( result.data.slice( - TRIANGLE_STRIDE, - TRIANGLE_STRIDE + 12 ) ), [ 1024, 0, 0, 0, 1025, 0, 0, 0, 1024, 1, 0, 0 ] );

				} finally {

					instances.dispose();
					geometry.dispose();
					material.dispose();

				}

			} );

			QUnit.test( 'A fixed solve restarts when its bounce count or cone angle changes', assert => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 1;
				volume.bounces = 0;
				const scene = new Scene();
				const camera = new PerspectiveCamera();
				const { renderer, calls } = trackVolume( volume );

				try {

					volume.update( renderer, scene, camera );
					calls.length = 0;
					volume.bounces = 2;
					volume.update( renderer, scene, camera );
					assert.deepEqual( calls.map( call => call.name ), [ 'VXGI / Inject', 'VXGI / Bounce', 'VXGI / Bounce' ] );

					calls.length = 0;
					volume.bounceConeAngle.value = 30;
					volume.update( renderer, scene, camera );
					assert.deepEqual( calls.map( call => call.name ), [ 'VXGI / Inject', 'VXGI / Bounce', 'VXGI / Bounce' ] );
					assert.strictEqual( volume.stats.voxelizedVoxels, 0 );

				} finally {

					volume.dispose();

				}

			} );

			QUnit.test( 'Deferred coarse dynamic work is processed when a later frame has capacity', assert => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 2;
				volume.voxelSize = 1;
				volume.bounces = 0;
				volume.maxDirtyVoxels = 40;
				const camera = new PerspectiveCamera();
				const patch = xFacingPatches( 0.25 );
				const scene = new Scene().add( patch );
				const { renderer, calls } = trackVolume( volume );

				try {

					volume.setDynamic( patch );
					volume.update( renderer, scene, camera );
					calls.length = 0;
					patch.position.x = 2;
					volume.update( renderer, scene, camera );
					assert.deepEqual( calls.filter( call => call.name === 'VXGI / Clear' ).map( call => call.level ), [ 0 ] );

					calls.length = 0;
					volume.update( renderer, scene, camera );
					assert.deepEqual( calls.filter( call => call.name === 'VXGI / Clear' ).map( call => call.level ), [ 1 ] );
					assert.strictEqual( volume.stats.movedMeshes, 0 );

				} finally {

					volume.dispose();
					disposePatches( patch );

				}

			} );

			QUnit.test( 'A large clipmap jump replaces every cell and recalculates its world bounds', assert => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 2;
				volume.voxelSize = 2;
				const { renderer, calls } = trackVolume( volume );

				try {

					volume.voxelizeScene( renderer, new Scene() );
					volume.updateLevels( renderer, new Vector3() );
					calls.length = 0;
					volume.updateLevels( renderer, new Vector3( - 64, 32, - 16 ) );
					const clears = calls.filter( call => call.name === 'VXGI / Clear' );
					assert.deepEqual( clears.map( call => call.count ), [ 512, 512 ] );
					const coarse = volume.getLevelBounds( 1, new Box3() );
					assert.deepEqual( coarse.min.toArray(), [ - 80, 16, - 32 ] );
					assert.deepEqual( coarse.max.toArray(), [ - 48, 48, 0 ] );

				} finally {

					volume.dispose();

				}

			} );

			QUnit.test( 'Changing voxel size invalidates stationary clipmap levels', assert => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 2;
				volume.voxelSize = 0.5;
				const { renderer, calls } = trackVolume( volume );

				try {

					volume.voxelizeScene( renderer, new Scene() );
					volume.updateLevels( renderer, new Vector3() );
					calls.length = 0;
					volume.voxelSize = 2;
					volume.updateLevels( renderer, new Vector3() );

					assert.deepEqual( calls.filter( call => call.name === 'VXGI / Clear' ).map( call => call.count ), [ 512, 512 ] );
					assert.deepEqual( volume.getLevelBounds( 0, new Box3() ).max.toArray(), [ 8, 8, 8 ] );
					assert.strictEqual( volume.voxelSizeNode.value, 2 );

				} finally {

					volume.dispose();

				}

			} );

			QUnit.test( 'Directional allocation splits coarse levels between two banks and disposes replaced textures', assert => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 4;
				volume.bounces = 0;
				const scene = new Scene();
				const camera = new PerspectiveCamera();
				const { renderer } = trackVolume( volume );

				try {

					volume.update( renderer, scene, camera );
					const opacity = volume.opacityTexture;
					let disposed = false;
					opacity.addEventListener( 'dispose', () => disposed = true );
					volume.directionalRadiance = true;
					volume.update( renderer, scene, camera );

					assert.true( disposed );
					assert.deepEqual( volume.directionalNodes.map( node => {

						const { width, height, depth } = node.value.image;
						return [ width, height, depth ];

					} ), [[ 12, 8, 8 ], [ 12, 8, 4 ]] );

				} finally {

					volume.dispose();

				}

			} );

			rawComputeTest( 'A dynamic patch adds coverage then leaves the static layer intact when it moves', {}, async ( { assert, renderer } ) => {

				const fixed = xFacingPatches( 0.25 );
				const moving = xFacingPatches( 0.75 );
				const scene = new Scene().add( fixed, moving );
				const volume = initializeVolume( renderer, scene );
				const camera = new PerspectiveCamera();

				try {

					volume.setDynamic( moving );
					volume.update( renderer, scene, camera );
					const [ joined ] = await readVoxels( renderer, volume.opacityNode, [[ 0, 0, 1 ]] );
					assertVoxel( assert, joined, [ 0.25, 0.5, 0.5, 0.25 ], 'overlapping X rays but distinct Y and Z rays' );

					moving.position.x = 1;
					volume.update( renderer, scene, camera );
					const samples = await readVoxels( renderer, volume.opacityNode, [[ 0, 0, 1 ], [ 1, 0, 1 ]] );
					for ( const value of samples ) assertVoxel( assert, value, [ 0.25, 0.25, 0.25, 0.125 ], 'a single subvoxel in each layer and location' );

				} finally {

					volume.dispose();
					disposePatches( fixed, moving );

				}

			} );

			rawComputeTest( 'Directional light obeys Lambert cosine and material side', {}, async ( { assert, renderer } ) => {

				const front = xFacingPatches( 0.25 );
				const back = xFacingPatches( 1.25 );
				const both = xFacingPatches( 2.25 );
				back.material.side = BackSide;
				both.material.side = DoubleSide;
				const light = new DirectionalLight( 0xffffff, Math.PI );
				light.position.set( 3, 4, 0 );
				const scene = new Scene().add( front, back, both, light, light.target );
				const volume = initializeVolume( renderer, scene );

				try {

					const [ a, b, c ] = await readVoxels( renderer, volume.radianceNode, [[ 0, 0, 1 ], [ 1, 0, 1 ], [ 2, 0, 1 ]] );
					const brightness = ( 3 / 5 ) / 8;
					assertVoxel( assert, a, [ brightness, brightness, brightness, 0.125 ], 'front side receives cosine-weighted radiance' );
					assertVoxel( assert, b, [ 0, 0, 0, 0.125 ], 'back side rejects incident light from the front' );
					assertVoxel( assert, c, [ brightness, brightness, brightness, 0.125 ], 'double side accepts front-facing light' );

				} finally {

					volume.dispose();
					disposePatches( front, back, both );

				}

			} );

			rawComputeTest( 'Point emission falls with inverse square and vanishes at its cutoff', {}, async ( { assert, renderer } ) => {

				const patch = xFacingPatches( 0.25 );
				const light = new PointLight( 0xffffff, 4 * Math.PI, 0, 2 );
				light.position.set( 2.5, 0.5, 0.5 );
				const scene = new Scene().add( patch, light );
				const volume = initializeVolume( renderer, scene );

				try {

					const [ lit ] = await readVoxels( renderer, volume.radianceNode, [[ 0, 0, 1 ]] );
					assertVoxel( assert, lit, [ 0.125, 0.125, 0.125, 0.125 ], 'intensity divided by squared distance and pi, premultiplied by 1/8' );

					light.distance = 1.5;
					volume.updateDirectLight( renderer, scene );
					const [ dark ] = await readVoxels( renderer, volume.radianceNode, [[ 0, 0, 1 ]] );
					assertVoxel( assert, dark, [ 0, 0, 0, 0.125 ], 'the out-of-range voxel retains occupancy but receives no direct light' );

				} finally {

					volume.dispose();
					disposePatches( patch );

				}

			} );

			rawComputeTest( 'Spotlight injection follows the target and rejects the same voxel outside the cone', {}, async ( { assert, renderer } ) => {

				const patch = xFacingPatches( 0.25 );
				const light = new SpotLight( 0xffffff, 4 * Math.PI, 0, Math.PI / 8, 0.5 );
				light.position.set( 2.5, 0.5, 0.5 );
				light.target.position.set( 0.5, 0.5, 0.5 );
				const scene = new Scene().add( patch, light, light.target );
				const volume = initializeVolume( renderer, scene );

				try {

					const [ lit ] = await readVoxels( renderer, volume.radianceNode, [[ 0, 0, 1 ]] );
					assertVoxel( assert, lit, [ 0.125, 0.125, 0.125, 0.125 ], 'a voxel on the spotlight axis receives full light' );

					light.target.position.set( 2.5, 2.5, 0.5 );
					volume.updateDirectLight( renderer, scene );
					const [ dark ] = await readVoxels( renderer, volume.radianceNode, [[ 0, 0, 1 ]] );
					assertVoxel( assert, dark, [ 0, 0, 0, 0.125 ], 'a 90-degree aim leaves the voxel outside the cone' );

				} finally {

					volume.dispose();
					disposePatches( patch );

				}

			} );

			rawComputeTest( 'Persistent radiance yields to a new direct seed when a fixed light is removed', {}, async ( { assert, renderer } ) => {

				const patch = xFacingPatches( 0.25 );
				const light = new DirectionalLight( 0xffffff, Math.PI );
				light.position.set( 1, 0, 0 );
				const scene = new Scene().add( patch, light, light.target );
				const volume = initializeVolume( renderer, scene );

				try {

					const [ lit ] = await readVoxels( renderer, volume.radianceNode, [[ 0, 0, 1 ]] );
					assertVoxel( assert, lit, [ 0.125, 0.125, 0.125, 0.125 ], 'initial direct seed' );
					scene.remove( light );
					assert.true( volume.updateDirectLight( renderer, scene ) );
					const [ unlit ] = await readVoxels( renderer, volume.radianceNode, [[ 0, 0, 1 ]] );
					assertVoxel( assert, unlit, [ 0, 0, 0, 0.125 ], 'cached radiance no longer includes the removed light' );
					assert.false( volume.updateDirectLight( renderer, scene ) );

				} finally {

					volume.dispose();
					disposePatches( patch );

				}

			} );

			rawComputeTest( 'Preserving indirect history updates direct injection without mutating the active radiance bank', {}, async ( { assert, renderer } ) => {

				const patch = xFacingPatches( 0.25 );
				patch.material.emissive.setRGB( 1, 0, 0 );
				const light = new DirectionalLight( 0xffffff, Math.PI );
				light.position.set( 1, 0, 0 );
				light.intensity = 0;
				const scene = new Scene().add( patch, light, light.target );
				const volume = initializeVolume( renderer, scene );

				try {

					const previous = volume.radianceTexture;
					light.intensity = Math.PI;
					assert.true( volume.updateDirectLight( renderer, scene, true, true ) );
					assert.strictEqual( volume.radianceTexture, previous );
					const [ unchanged ] = await readVoxels( renderer, volume.radianceNode, [[ 0, 0, 1 ]] );
					assertVoxel( assert, unchanged, [ 0.125, 0, 0, 0.125 ], 'active radiance stays at its previous seed' );

					volume.bounceIndirectLight( renderer );
					const [ updated ] = await readVoxels( renderer, volume.radianceNode, [[ 0, 0, 1 ]] );
					assertVoxel( assert, updated, [ 0.25, 0.125, 0.125, 0.125 ], 'the new bounce reads the updated direct term' );

				} finally {

					volume.dispose();
					disposePatches( patch );

				}

			} );

			rawComputeTest( 'Clipmap LOD is centered, chooses the containing scale, and fades near each transition', {}, async ( { assert, renderer } ) => {

				const volume = initializeVolume( renderer, new Scene(), { resolution: 16, levelCount: 3 } );

				try {

					volume.updateLevels( renderer, new Vector3( 3, 7, - 5 ) );
					const distances = [ 2.5, 5 * 2 ** ( - 0.125 ), 5, 6, 10, 16 ];
					const actual = await evaluateSamples( renderer, distance => {

						const { level, lod, exponent } = clipmapLevel( volume, vec3( 3 - distance, 7, - 5 ) );
						return vec4( level, lod, exponent, 0 );

					}, distances );

					const expected = [[ 0, 0 ], [ 0, 0.5 ], [ 0, 1 ], [ 1, 1 ], [ 1, 2 ], [ 2, 2 ]];
					for ( const [ i, sample ] of actual.entries() ) {

						assertVoxel( assert, sample, [ ...expected[ i ], Math.log2( distances[ i ] / 5 ), 0 ], `distance ${ distances[ i ] }` );

					}

				} finally {

					volume.dispose();

				}

			} );

			rawComputeTest( 'Clipmap coordinates preserve XY repeats and isolate guarded Z slices at each level', {}, async ( { assert, renderer } ) => {

				const volume = initializeVolume( renderer, new Scene(), { levelCount: 3 } );

				try {

					const cases = [[ 0.5, 1.5, - 0.5, 0 ], [ - 0.5, 16.5, 8, 0 ], [ - 1, 35, - 1, 1 ], [ 2, 6, 30, 2 ]];
					const actual = await evaluateSamples( renderer, ( [ x, y, z, level ] ) => vec4( clipmapUVW( volume, vec3( x, y, z ), float( level ) ), 0 ), cases );

					assertVoxel( assert, actual[ 0 ], [ 0.5 / 8, 1.5 / 8, 8.5 / 30, 0 ], 'negative Z ends just before the upper guard' );
					assertVoxel( assert, actual[ 1 ], [ - 0.5 / 8, 16.5 / 8, 1 / 30, 0 ], 'Z wraps independently from XY' );
					assertVoxel( assert, actual[ 2 ], [ - 1 / 16, 35 / 16, 18.5 / 30, 0 ], 'level one adds ten guard-inclusive slices' );
					assertVoxel( assert, actual[ 3 ], [ 2 / 32, 6 / 32, 28.5 / 30, 0 ], 'level two uses four-unit voxels' );

				} finally {

					volume.dispose();

				}

			} );

			rawComputeTest( 'A cone samples environment only after escaping and attenuates it by intervening opacity', {}, async ( { assert, renderer } ) => {

				const patch = xFacingPatches( 1.25 );
				const scene = new Scene().add( patch );
				const volume = initializeVolume( renderer, scene, { resolution: 16 } );
				const environment = new DataTexture( new Uint8Array( [ 51, 102, 204, 255 ] ), 1, 1 );

				try {

					environment.needsUpdate = true;
					volume.environment = environment;
					volume.environmentIntensity.value = 2;
					const actual = await evaluateSamples( renderer, distance => {

						const trace = createConeTracer( volume, { radianceNode: volume.radianceNode } );
						const result = trace( vec3( 0.5 ), vec3( 1, 0, 0 ), float( 0 ), float( distance ) );

						return vec4( result.color, result.alpha );

					}, [ 3, 16 ] );

					const opacity = 64 / 255;
					assertVoxel( assert, actual[ 0 ], [ 0, 0, 0, opacity ], 'ending within the level yields no environmental light' );
					assertVoxel( assert, actual[ 1 ], [ 0.4 * ( 1 - opacity ), 0.8 * ( 1 - opacity ), 1.6 * ( 1 - opacity ), opacity ], 'escaping adds sky through the unblocked fraction' );

				} finally {

					environment.dispose();
					volume.dispose();
					disposePatches( patch );

				}

			} );

			rawComputeTest( 'Directional level two reads the finer directional bank and preserves premultiplication', {}, async ( { assert, renderer } ) => {

				const patch = xFacingPatches( 0.25 );
				patch.material.emissive.setRGB( 1, 0.5, 0 );
				const volume = initializeVolume( renderer, new Scene().add( patch ), { resolution: 16, levelCount: 3, directionalRadiance: true } );

				try {

					const [ first, second ] = await evaluateSamples( renderer, bank => volume.directionalNodes[ bank ].load( ivec3( 4 ) ).level( 0 ), [ 0, 1 ] );
					const opacity = 64 / 255;
					assertVoxel( assert, first, [ opacity / 4, opacity / 8, 0, opacity / 4 ], 'one fine column contributes to the first directional level' );
					assertVoxel( assert, second, [ opacity / 16, opacity / 32, 0, opacity / 16 ], 'one of four directional columns contributes to the next level' );

				} finally {

					volume.dispose();
					disposePatches( patch );

				}

			} );

			QUnit.test( 'Camera-follow mode reads the current parent transform and explicit centers take precedence', assert => {

				const volume = new VXGIVolume( 8 );
				volume.levelCount = 1;
				volume.voxelSize = 1;
				volume.bounces = 0;
				const camera = new PerspectiveCamera();
				camera.position.set( 2, 0, 0 );
				const parent = new Group().add( camera );
				parent.position.set( 4, - 2, 0 );
				const scene = new Scene();
				const { renderer } = trackVolume( volume );

				try {

					volume.update( renderer, scene, camera );
					assert.deepEqual( volume.centerNode.value.toArray(), [ 6, - 2, 0 ] );
					assert.deepEqual( volume.getLevelBounds( 0, new Box3() ).min.toArray(), [ 2, - 6, - 4 ] );

					volume.center = new Vector3( 10, 8, 6 );
					volume.update( renderer, scene, camera );
					assert.deepEqual( volume.centerNode.value.toArray(), [ 10, 8, 6 ] );

				} finally {

					volume.dispose();

				}

			} );

			for ( const dynamic of [ false, true ] ) {

				rawComputeTest( `Mirrored ${ dynamic ? 'dynamic' : 'static' } front faces keep their material-facing orientation`, {}, async ( { assert, renderer } ) => {

					const patch = xFacingPatches( 0.25 );
					patch.scale.y = - 1;
					patch.position.y = 0.3;
					const light = new DirectionalLight( 0xffffff, Math.PI );
					light.position.set( 1, 0, 0 );
					const scene = new Scene().add( patch, light, light.target );
					const volume = initializeVolume( renderer, scene );

					try {

						if ( dynamic ) {

							volume.setDynamic( patch );
							volume.update( renderer, scene, new PerspectiveCamera() );

						}

						const [ value ] = await readVoxels( renderer, volume.radianceNode, [[ 0, 0, 1 ]] );
						assertVoxel( assert, value, [ 0.125, 0.125, 0.125, 0.125 ], 'mirror across Y leaves the +X material normal unchanged' );

					} finally {

						volume.dispose();
						disposePatches( patch );

					}

				} );

			}

		} );

	} );

} );
