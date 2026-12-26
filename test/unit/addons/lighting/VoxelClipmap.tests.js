import { Box3, BoxGeometry, DirectionalLight, DoubleSide, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Raycaster, RendererUtils, RenderTarget, Scene, SphereGeometry, StorageBufferAttribute, TorusGeometry, Triangle, Vector3 } from 'three/webgpu';
import { Break, Fn, If, float, floor, instanceIndex, int, ivec3, storage, uint, uniform, uniformArray, vec3, vec4 } from 'three/tsl';
import { rawComputeTest } from '../../src/nodes/tsl/gpu-raw-test-utils.js';
import { VoxelClipmap } from '../../../../examples/jsm/lighting/VoxelClipmap.js';

const RESOLUTION = 16, LEVELS = 3, VOXEL_SIZE = 0.25;
const COUNT = LEVELS * RESOLUTION ** 3;
const EXTENT = ( RESOLUTION / 2 - 2 ) * VOXEL_SIZE * 2 ** ( LEVELS - 1 ); // around the center

const _box = new Box3();
const _point = new Vector3();
const _closest = new Vector3();

function createRandom( seed ) {

	return () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;

}

function createClipmap() {

	return new VoxelClipmap( { resolution: RESOLUTION, levelCount: LEVELS, voxelSize: VOXEL_SIZE } );

}

function createScene() {

	const scene = new Scene();
	const add = ( geometry, color, x, y, z ) => {

		const mesh = new Mesh( geometry, new MeshLambertMaterial( { color, side: DoubleSide } ) );
		mesh.position.set( x, y, z );
		mesh.rotation.set( x, y, z );
		scene.add( mesh );

	};

	add( new SphereGeometry( 2.1, 24, 12 ), 0xff8040, 0.3, 0.2, - 0.4 );
	add( new TorusGeometry( 5, 0.7, 12, 32 ), 0x40ff80, 0.7, - 0.6, 0.9 );
	add( new BoxGeometry( 3, 1, 2 ), 0x8040ff, - 4.3, 2.1, 3.7 );
	add( new PlaneGeometry( 30, 30 ), 0xffffff, 1.1, - 3.3, 0.4 );

	const light = new DirectionalLight( 0xffffff, 3 );
	light.position.set( 1, 2, 3 );
	scene.add( light );

	return { scene, light };

}

function disposeScene( scene ) {

	scene.traverse( ( object ) => {

		if ( object.isMesh ) {

			object.geometry.dispose();
			object.material.dispose();

		}

	} );

}

// Runs a node per index and returns the results as an array of floats.

async function run( renderer, count, getValue ) {

	const attribute = new StorageBufferAttribute( count, 4 );
	const kernel = Fn( () => {

		storage( attribute, 'vec4' ).element( instanceIndex ).assign( getValue( int( instanceIndex ).toConst() ) );

	} )().compute( count );

	renderer.compute( kernel );

	const result = new Float32Array( await renderer.getArrayBufferAsync( attribute ) );

	kernel.dispose();
	attribute.dispose();

	return result;

}

// Reads the occupancy and the direct light of all voxels in the order of their position in the levels.

function readVoxels( renderer, clipmap ) {

	const origins = uniformArray( Array.from( { length: LEVELS }, ( _, level ) => {

		return clipmap.getLevelBounds( level, _box ).min.clone().divideScalar( VOXEL_SIZE * 2 ** level ).round();

	} ) );

	return run( renderer, COUNT, i => {

		const level = i.div( RESOLUTION ** 3 ).toConst();
		const offset = ivec3( i.mod( RESOLUTION ), i.div( RESOLUTION ).mod( RESOLUTION ), i.div( RESOLUTION ** 2 ).mod( RESOLUTION ) );
		const { bits, getSurface } = clipmap.getVoxel( ivec3( origins.element( level ) ).add( offset ).toConst(), level );
		const value = vec4( 0 ).toVar();

		If( bits.notEqual( uint( 0 ) ), () => {

			value.assign( vec4( getSurface().direct, float( bits ) ) );

		} );

		return value;

	} );

}

export default QUnit.module( 'VoxelClipmap', () => {

	rawComputeTest( 'Voxels cover the triangles without holes', {}, async ( { assert, renderer } ) => {

		const { scene } = createScene();
		const clipmap = createClipmap();
		const random = createRandom( 1 );

		clipmap.update( renderer, scene, new Object3D() );

		const voxels = await readVoxels( renderer, clipmap );

		const triangles = [];

		scene.traverse( ( { isMesh, geometry, matrixWorld } ) => {

			if ( isMesh !== true ) return;

			const { index, attributes: { position } } = geometry;

			for ( let i = 0; i < index.count; i += 3 ) {

				const [ a, b, c ] = [ 0, 1, 2 ].map( j => new Vector3().fromBufferAttribute( position, index.getX( i + j ) ).applyMatrix4( matrixWorld ) );
				const triangle = new Triangle( a, b, c );
				if ( triangle.getArea() > 1e-6 ) triangles.push( triangle );

			}

		} );

		for ( let level = 0; level < LEVELS; level ++ ) {

			const { min } = clipmap.getLevelBounds( level, _box );
			const size = VOXEL_SIZE * 2 ** level / 2; // of the sub-voxels
			const isOccupied = ( x, y, z ) => {

				const index = ( level * RESOLUTION + ( z >> 1 ) ) * RESOLUTION ** 2 + ( y >> 1 ) * RESOLUTION + ( x >> 1 );

				return ( voxels[ index * 4 + 3 ] >> ( ( x & 1 ) + ( y & 1 ) * 2 + ( z & 1 ) * 4 ) ) & 1;

			};

			let samples = 0, holes = 0;

			for ( let i = 0; i < 20000; i ++ ) {

				const { a, b, c } = triangles[ i % triangles.length ];
				let u = random(), v = random();
				if ( u + v > 1 ) ( u = 1 - u, v = 1 - v );

				_point.copy( a ).multiplyScalar( 1 - u - v ).addScaledVector( b, u ).addScaledVector( c, v );

				if ( _box.containsPoint( _point ) === false ) continue;

				_point.sub( min ).divideScalar( size );

				// rounding decides on which side of a border a sample is

				if ( _point.toArray().some( value => Math.abs( value - Math.round( value ) ) < 1e-3 ) ) continue;

				samples ++;
				if ( ! isOccupied( ..._point.floor().toArray() ) ) holes ++;

			}

			assert.ok( samples > 1000, `Level ${ level } has ${ samples } samples` );
			assert.strictEqual( holes, 0, `Level ${ level } has no holes` );

			let occupied = 0, detached = 0;

			for ( let z = 0; z < 2 * RESOLUTION; z ++ ) for ( let y = 0; y < 2 * RESOLUTION; y ++ ) for ( let x = 0; x < 2 * RESOLUTION; x ++ ) {

				if ( ! isOccupied( x, y, z ) ) continue;

				occupied ++;

				_point.set( x, y, z ).addScalar( 0.5 ).multiplyScalar( size ).add( min );

				if ( triangles.every( triangle => triangle.closestPointToPoint( _point, _closest ).distanceTo( _point ) > 2 * size ) ) detached ++;

			}

			assert.ok( occupied > 0 && occupied < 0.5 * ( 2 * RESOLUTION ) ** 3, `Level ${ level } has ${ occupied } occupied sub-voxels` );
			assert.strictEqual( detached, 0, `Level ${ level } has no sub-voxels away from the triangles` );

		}

		clipmap.dispose();
		disposeScene( scene );

	} );

	rawComputeTest( 'A moving clipmap matches a new one', {}, async ( { assert, renderer } ) => {

		assert.timeout( 60000 );

		const { scene, light } = createScene();
		const clipmap = createClipmap();
		const center = new Object3D();
		const random = createRandom( 7 );

		const steps = [
			[ 0, 0, 0 ], [ 0.1, 0.1, 0.1 ], // in the same voxel
			[ 0.5, 0, 0 ], [ 0, 0, 0 ], [ - 0.5, 0, 0 ], [ - 0.5, - 0.5, 0 ], [ - 0.5, - 0.5, 0.5 ], // along an axis
			[ 1.7, 2.3, - 1.9 ], // along all axes
			[ 40, 0, 0 ], [ - 3, 1, 2 ] // jumps
		];

		for ( let i = 0; i < 12; i ++ ) steps.push( steps[ steps.length - 1 ].map( value => value + ( random() - 0.5 ) * 3 ) );

		for ( const [ i, step ] of steps.entries() ) {

			center.position.set( ...step );

			if ( i === 14 ) light.position.set( - 3, 1, 2 );

			const isRelit = clipmap.update( renderer, scene, center );

			assert.strictEqual( isRelit, i < 2 || i === 14 || i === 15, `Step ${ i } relights all voxels only after a change` );

			const reference = createClipmap();
			reference.update( renderer, scene, center );

			const actual = await readVoxels( renderer, clipmap );
			const expected = await readVoxels( renderer, reference );

			let occupied = 0, lit = 0, wrong = 0;

			for ( let j = 0; j < COUNT * 4; j += 4 ) {

				if ( expected[ j + 3 ] > 0 ) occupied ++;
				if ( expected[ j ] > 0 ) lit ++;
				if ( actual[ j + 3 ] !== expected[ j + 3 ] || Math.abs( actual[ j ] - expected[ j ] ) > 1e-3 ) wrong ++;

			}

			assert.ok( i === 8 || ( occupied > 100 && lit > 100 ), `Step ${ i } has ${ occupied } occupied and ${ lit } lit voxels` );
			assert.strictEqual( wrong, 0, `Step ${ i } matches a new clipmap` );

			reference.dispose();

		}

		clipmap.dispose();
		disposeScene( scene );

	} );

	rawComputeTest( 'Only the slabs that enter a level are updated', {}, async ( { assert, renderer } ) => {

		const { scene } = createScene();
		const clipmap = createClipmap();
		const center = new Object3D();
		const compute = renderer.compute;
		const slab = 2 * RESOLUTION ** 2;

		let voxelized = 0, lit = 0;

		renderer.compute = function ( node, size ) {

			if ( node === clipmap._clearKernel ) voxelized += size;
			if ( node === clipmap._lightKernel ) lit += size;

			return compute.call( this, node, size );

		};

		const move = ( x, y, z ) => {

			voxelized = lit = 0;
			center.position.set( x, y, z );
			clipmap.update( renderer, scene, center );

			return [ voxelized, lit ];

		};

		try {

			assert.deepEqual( move( 0.1, 0.1, 0.1 ), [ COUNT, COUNT ], 'First update' );
			move( 0.1, 0.1, 0.1 ); // follows the shadow maps

			assert.deepEqual( move( 0.4, 0.4, 0.4 ), [ 0, 0 ], 'In the same voxels' );
			assert.deepEqual( move( 0.6, 0.4, 0.4 ), [ slab, slab ], 'One slab of the finest level' );
			assert.deepEqual( move( 1.1, 0.4, 0.4 ), [ 2 * slab, 2 * slab ], 'One slab of two levels' );
			assert.deepEqual( move( 1.1, - 0.1, 0.4 ), [ 3 * slab, 3 * slab ], 'One slab of all levels' );
			assert.deepEqual( move( 100, 0, 0 ), [ COUNT, COUNT ], 'Jump' );

			clipmap.needsUpdate = true;
			assert.deepEqual( move( 100, 0, 0 ), [ COUNT, COUNT ], 'Changed scene' );

		} finally {

			renderer.compute = compute;
			clipmap.dispose();
			disposeScene( scene );

		}

	} );

	rawComputeTest( 'A changed scene is voxelized again', {}, async ( { assert, renderer } ) => {

		const scene = new Scene();
		const mesh = new Mesh( new BoxGeometry(), new MeshBasicMaterial() );
		const clipmap = createClipmap();
		const center = new Object3D();
		const hasVoxels = async () => ( await readVoxels( renderer, clipmap ) ).some( value => value > 0 );

		clipmap.update( renderer, scene, center );
		assert.false( await hasVoxels(), 'Empty scene' );

		scene.add( mesh );
		clipmap.update( renderer, scene, center );
		assert.false( await hasVoxels(), 'Not updated' );

		clipmap.needsUpdate = true;
		clipmap.update( renderer, scene, center );
		assert.true( await hasVoxels(), 'Mesh added' );

		mesh.layers.set( 1 );
		clipmap.needsUpdate = true;
		clipmap.update( renderer, scene, center );
		assert.false( await hasVoxels(), 'Mesh in another layer' );

		clipmap.dispose();
		disposeScene( scene );

	} );

	rawComputeTest( 'Levels hold the positions they are selected for', {}, async ( { assert, renderer } ) => {

		const scene = new Scene();
		const clipmap = createClipmap();
		const center = new Object3D();
		const random = createRandom( 3 );
		const count = 4096;

		for ( const position of [[ 0, 0, 0 ], [ 0.49, - 0.01, 3.99 ], [ - 17.3, 5.2, 1.9 ]] ) {

			center.position.set( ...position );
			clipmap.update( renderer, scene, center );

			const points = Array.from( { length: count }, ( _, i ) => new Vector3( random(), random(), random() ).subScalar( 0.5 ).multiplyScalar( 5 * 2 ** ( i % 3 ) ).add( center.position ) );
			const attribute = new StorageBufferAttribute( new Float32Array( points.flatMap( point => [ ...point, 0 ] ) ), 4 );
			const levels = await run( renderer, count, i => vec4( clipmap.getLevel( storage( attribute, 'vec4' ).toReadOnly().element( i ).xyz ) ) );
			const used = new Set();

			const outside = points.filter( ( point, i ) => {

				const level = levels[ i * 4 ];
				used.add( level );

				return level < LEVELS && clipmap.getLevelBounds( level, _box ).containsPoint( point ) === false;

			} );

			assert.strictEqual( outside.length, 0, 'All positions are in their level' );
			assert.ok( [ 0, 1, 2 ].every( level => used.has( level ) ), 'All levels are used' );

			attribute.dispose();

		}

		clipmap.dispose();

	} );

	rawComputeTest( 'Rays stop at the surfaces while the clipmap moves', {}, async ( { assert, renderer } ) => {

		const scene = new Scene();
		const mesh = new Mesh( new SphereGeometry( 5, 64, 32 ), new MeshBasicMaterial( { side: DoubleSide } ) );
		scene.add( mesh );

		const clipmap = createClipmap();
		const center = new Object3D();
		const raycaster = new Raycaster();
		const random = createRandom( 5 );
		const count = 512;

		const directions = Array.from( { length: count }, () => new Vector3( random(), random(), random() ).subScalar( 0.5 ).normalize() );
		directions[ 0 ].set( 1, 0, 0 );
		directions[ 1 ].set( 0, - 1, 0 );

		const attribute = new StorageBufferAttribute( new Float32Array( directions.flatMap( direction => [ ...direction, 0 ] ) ), 4 );

		for ( const position of [[ 0.1, 0.1, 0.1 ], [ 1.2, 0.1, 0.1 ], [ 3, - 1.4, 0.3 ], [ - 2, - 2, 1 ]] ) {

			center.position.set( ...position );
			clipmap.update( renderer, scene, center );

			const origin = uniform( center.position );
			const hits = await run( renderer, count, i => {

				const hit = vec4( - 1 ).toVar();
				const direction = storage( attribute, 'vec4' ).toReadOnly().element( i ).xyz.toConst();

				clipmap.march( vec3( origin ), direction, ( { distance, size } ) => {

					hit.assign( vec4( distance, size, 0, 0 ) );
					Break();

				} );

				return hit;

			} );

			let wrong = 0, missed = 0;

			directions.forEach( ( direction, i ) => {

				raycaster.set( center.position, direction );

				const [ { distance } ] = raycaster.intersectObject( mesh );
				const hit = hits[ i * 4 ], size = hits[ i * 4 + 1 ];

				// the clipmap ends in front of the far side of the sphere

				_point.copy( direction ).multiplyScalar( distance );

				if ( Math.max( ..._point.toArray().map( Math.abs ) ) > EXTENT ) {

					missed ++;
					if ( hit > 0 && hit < distance - 2 * size ) wrong ++;
					return;

				}

				// a ray at a grazing angle enters the voxels of the surface early

				const cosine = Math.abs( _point.copy( center.position ).addScaledVector( direction, distance ).normalize().dot( direction ) );

				if ( hit < 0 || hit > distance + 0.01 || distance - hit > 2 * size / cosine ) wrong ++;

			} );

			assert.ok( missed < count / 4, `${ missed } rays from ${ position } leave the clipmap` );
			assert.strictEqual( wrong, 0, `The other rays from ${ position } hit the sphere` );

		}

		attribute.dispose();
		clipmap.dispose();
		disposeScene( scene );

	} );

	rawComputeTest( 'Shadow maps shadow the voxels', {}, async ( { assert, renderer } ) => {

		const scene = new Scene();
		const material = new MeshLambertMaterial( { side: DoubleSide } );
		const ground = new Mesh( new BoxGeometry( 6, 1, 6 ), material );
		const blocker = new Mesh( new BoxGeometry( 1.5, 0.2, 1.5 ), material );
		const light = new DirectionalLight( 0xffffff, 3 );
		const camera = new PerspectiveCamera( 90, 1, 0.1, 100 );
		const target = new RenderTarget( 8, 8 );
		const clipmap = createClipmap();
		const state = RendererUtils.saveRendererState( renderer );
		const { enabled } = renderer.shadowMap;

		ground.position.y = - 1.3;
		ground.receiveShadow = ground.castShadow = blocker.castShadow = light.castShadow = true;
		blocker.position.y = 1.1;
		light.position.set( 0, 5, 0 );
		camera.position.set( 0, 0.2, 3 );
		scene.add( ground, blocker, light );

		// the direct light on the floor below and beside the blocker

		const getLight = async () => {

			const result = await run( renderer, 2, i => {

				const position = vec3( float( i ).mul( 1.5 ), - 0.9, 0.1 );

				return vec4( clipmap.getVoxel( ivec3( floor( position.div( VOXEL_SIZE ) ) ).toConst(), int( 0 ) ).getSurface().direct, 1 );

			} );

			return [ result[ 0 ] > 0.1, result[ 4 ] > 0.1 ];

		};

		try {

			renderer.shadowMap.enabled = true;
			renderer.setRenderTarget( target );

			const center = new Object3D();
			clipmap.update( renderer, scene, center );
			assert.deepEqual( await getLight(), [ true, true ], 'No shadow map yet' );

			renderer.render( scene, camera );
			clipmap.update( renderer, scene, center );
			assert.deepEqual( await getLight(), [ false, true ], 'Shadow below the blocker' );

			clipmap.update( renderer, scene, center ); // finish the initial relight
			blocker.position.x = 1.5;
			clipmap.needsUpdate = true;
			clipmap.update( renderer, scene, center );
			renderer.render( scene, camera );
			clipmap.update( renderer, scene, center );
			assert.deepEqual( await getLight(), [ true, false ], 'Shadow follows a moved blocker' );

			light.shadow.bias = - 1;
			clipmap.update( renderer, scene, center );
			assert.deepEqual( await getLight(), [ true, true ], 'Changed shadow bias' );

		} finally {

			renderer.shadowMap.enabled = enabled;
			RendererUtils.restoreRendererState( renderer, state );
			clipmap.dispose();
			target.dispose();
			light.dispose();
			disposeScene( scene );

		}

	} );

} );
