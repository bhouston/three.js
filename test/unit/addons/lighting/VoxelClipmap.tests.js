import { PerspectiveCamera, Scene } from 'three/webgpu';
import { VoxelClipmap } from '../../../../examples/jsm/lighting/VoxelClipmap.js';
import { vxgi } from '../../../../examples/jsm/lighting/vxgi/VXGINode.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'VoxelClipmap', () => {

			QUnit.test( 'Moving the finest level refreshes both edges of its parent coverage', assert => {

				const camera = new PerspectiveCamera();
				const scene = new Scene();
				const clipmap = new VoxelClipmap( { resolution: 16, levelCount: 3, voxelSize: 1 } );
				const gi = vxgi( null, null, camera, clipmap );
				const volume = gi.volume;
				const slabs = [];
				const renderer = { compute( kernel ) {

					if ( kernel.name === 'VXGI / Resolve' ) slabs.push( [ volume._level.value, volume._regionMin.value.x, volume._regionSize.value.x ] );

				} };

				clipmap.update( renderer, scene, camera );
				volume.update( renderer );
				slabs.length = 0;

				camera.position.x = 2;
				clipmap.update( renderer, scene, camera );
				volume.update( renderer );

				assert.deepEqual( slabs, [[ 0, 8, 2 ], [ 1, 4, 1 ], [ 1, - 4, 1 ], [ 2, 2, 1 ], [ 2, - 2, 1 ]] );

				gi.dispose();
				clipmap.dispose();

			} );

			QUnit.test( 'Two bounces start from direct light throughout the volume after a shift', assert => {

				const camera = new PerspectiveCamera();
				const scene = new Scene();
				const clipmap = new VoxelClipmap( { resolution: 16, levelCount: 2, voxelSize: 1 } );
				const gi = vxgi( null, null, camera, clipmap );
				gi.bounces = 2;

				let seeded = 0;
				const renderer = { compute( kernel, count ) {

					if ( kernel.name === 'VXGI / Seed' ) seeded += count;

				} };

				clipmap.update( renderer, scene, camera );
				gi.volume.update( renderer );
				seeded = 0;

				camera.position.x = 2;
				clipmap.update( renderer, scene, camera );
				gi.volume.update( renderer );
				assert.strictEqual( seeded, clipmap.levelCount * clipmap.resolution ** 3 );

				seeded = 0;
				clipmap.update( renderer, scene, camera );
				gi.volume.update( renderer );
				assert.strictEqual( seeded, 0, 'Stationary volumes reuse the cached bounces' );

				gi.dispose();
				clipmap.dispose();

			} );

			QUnit.test( 'Lighting invalidation and radiance mode changes refresh the correct caches', assert => {

				const camera = new PerspectiveCamera();
				const scene = new Scene();
				const clipmap = new VoxelClipmap( { resolution: 16, levelCount: 2 } );
				const gi = vxgi( null, null, camera, clipmap );
				const renderer = { compute() {} };

				clipmap.update( renderer, scene, camera );
				gi.volume.update( renderer );
				const version = clipmap.lightVersion;

				gi.lightingNeedsUpdate = true;
				clipmap.update( renderer, scene, camera );
				assert.strictEqual( clipmap.lightVersion, version + 1 );
				assert.strictEqual( gi.lightingNeedsUpdate, false );

				const texture = gi.volume.radianceNodes[ 0 ].value;
				gi.directionalRadiance = true;
				gi.volume.update( renderer );
				assert.ok( texture.image.width > clipmap.resolution );

				gi.directionalRadiance = false;
				gi.volume.update( renderer );
				assert.strictEqual( texture.image.width, clipmap.resolution );

				gi.dispose();
				clipmap.dispose();

			} );

		} );

	} );

} );
