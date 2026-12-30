import * as THREE from 'three/webgpu';
import { float, hash, int, ivec2, mix, normalMap, passTexture, positionWorld, screenCoordinate, texture, textureLoad, uniform, vec2, vec3, vec4 } from 'three/tsl';

// Scenes for testing screen-space reflections, each returns an update function that poses the frame at a time of the loop in [0, 1)

function createMaterial( parameters ) {

	return new THREE.MeshStandardNodeMaterial( { metalness: 0.9, roughness: 0.3, ...parameters } );

}

function addMesh( scene, geometry, material, x, y, z ) {

	const mesh = new THREE.Mesh( geometry, material );
	mesh.position.set( x, y, z );
	scene.add( mesh );

	return mesh;

}

function addBackdrop( scene, z, count = 12, y = 0, height = 3.5, depth = 0.3, shift = 0 ) {

	const geometry = new THREE.BoxGeometry( 1, height, depth );
	const colors = [ 0xd8402c, 0xe8e0d0, 0x2c6cd8, 0x202428, 0x38b070, 0xf0b428 ];

	for ( let i = 0; i < count; i ++ ) {

		addMesh( scene, geometry, createMaterial( { color: colors[ ( i + shift ) % colors.length ], metalness: 0, roughness: 0.9 } ), i - ( count - 1 ) / 2, y + height / 2, z );

	}

}

const pingPong = ( t ) => 1 - Math.abs( 2 * t - 1 );

function createStoneNormalMap() {

	// the normals of periodic value noise

	const size = 256;
	const heights = new Float32Array( size * size );
	THREE.MathUtils.seededRandom( 1 );

	for ( let cells = 8, amplitude = 1; cells <= 64; cells *= 2, amplitude *= 0.5 ) {

		const grid = Array.from( { length: cells * cells }, () => THREE.MathUtils.seededRandom() );
		const at = ( x, y ) => grid[ ( y % cells ) * cells + x % cells ];

		for ( let i = 0; i < heights.length; i ++ ) {

			const x = ( i % size ) / size * cells, y = Math.floor( i / size ) / size * cells;
			const x0 = Math.floor( x ), y0 = Math.floor( y );
			const fx = THREE.MathUtils.smoothstep( x - x0, 0, 1 ), fy = THREE.MathUtils.smoothstep( y - y0, 0, 1 );
			const lerp = THREE.MathUtils.lerp;

			heights[ i ] += amplitude * lerp( lerp( at( x0, y0 ), at( x0 + 1, y0 ), fx ), lerp( at( x0, y0 + 1 ), at( x0 + 1, y0 + 1 ), fx ), fy );

		}

	}

	const data = new Uint8Array( size * size * 4 );
	const height = ( x, y ) => heights[ ( ( y + size ) % size ) * size + ( x + size ) % size ];
	const normal = new THREE.Vector3();

	for ( let i = 0; i < heights.length; i ++ ) {

		const x = i % size, y = Math.floor( i / size );
		normal.set( height( x - 1, y ) - height( x + 1, y ), height( x, y - 1 ) - height( x, y + 1 ), 0.5 ).normalize();
		data.set( [ normal.x * 127.5 + 127.5, normal.y * 127.5 + 127.5, normal.z * 127.5 + 127.5, 255 ], i * 4 );

	}

	const map = new THREE.DataTexture( data, size, size );
	map.wrapS = map.wrapT = THREE.RepeatWrapping;
	map.magFilter = THREE.LinearFilter;
	map.minFilter = THREE.LinearMipmapLinearFilter;
	map.generateMipmaps = true;
	map.anisotropy = 4;
	map.repeat.set( 2, 3 );
	map.needsUpdate = true;

	return map;

}

function createFloor( scene, camera ) {

	// cracked tiles on the left, bumpy stone on the right, both from mirror to rough

	const roughnessRamp = positionWorld.x.div( 5 ).fract();

	const tileMaterial = createMaterial( { color: 0xc0c8d4 } );
	tileMaterial.roughnessNode = roughnessRamp;
	const tileGeometry = new THREE.BoxGeometry( 0.98, 0.1, 0.98 );

	for ( let x = 0; x < 5; x ++ ) {

		for ( let z = 0; z < 8; z ++ ) addMesh( scene, tileGeometry, tileMaterial, x - 4.5, - 0.05, z - 3.5 );

	}

	addMesh( scene, new THREE.BoxGeometry( 5, 0.1, 8 ), createMaterial( { color: 0x101010, metalness: 0, roughness: 1 } ), - 2.5, - 0.12, 0 );

	const stoneMaterial = createMaterial( { color: 0xc0b8a8 } );
	stoneMaterial.roughnessNode = roughnessRamp;
	stoneMaterial.normalNode = normalMap( texture( createStoneNormalMap() ), vec2( 0.4 ) );
	addMesh( scene, new THREE.PlaneGeometry( 5, 8 ).rotateX( - Math.PI / 2 ), stoneMaterial, 2.5, 0, 0 );

	const sphere = new THREE.SphereGeometry( 0.5, 48, 24 );
	addMesh( scene, sphere, createMaterial( { color: 0x000000, emissive: 0xff8030, emissiveIntensity: 4 } ), - 2.2, 0.5, - 1 );
	addMesh( scene, sphere, createMaterial( { color: 0x000000, emissive: 0x40a0ff, emissiveIntensity: 4 } ), 2.8, 0.5, - 1 );

	addBackdrop( scene, - 4.2 );

	return ( t ) => {

		camera.position.set( 0, 2.2, 6.5 - 2 * pingPong( t ) );
		camera.lookAt( 0, 0, - 1 );

	};

}

function createStaircase( scene, camera ) {

	// three deep steps from glossy to rough, each reflects the striped riser behind it and the objects that stand on it

	const roughness = [ 0.1, 0.25, 0.45 ];

	for ( let i = 0; i < 3; i ++ ) {

		const front = 1.8 - 1.7 * i, depth = front + 4;
		addMesh( scene, new THREE.BoxGeometry( 8, 0.5, depth ), createMaterial( { color: 0xc8c0b8, roughness: roughness[ i ] } ), 0, 0.5 * i + 0.25, front - depth / 2 );
		addBackdrop( scene, front, 8, 0.5 * i, 0.46, 0.06, 2 * i + 1 );

	}

	addMesh( scene, new THREE.PlaneGeometry( 12, 8 ).rotateX( - Math.PI / 2 ), createMaterial( { color: 0x8890a0, roughness: 0.15 } ), 0, 0, 3 );

	const pole = new THREE.CylinderGeometry( 0.03, 0.03, 1.2, 16 );
	const sphere = new THREE.SphereGeometry( 0.25, 32, 16 );
	const red = createMaterial( { color: 0xff3020, metalness: 0, roughness: 0.5 } );
	const green = createMaterial( { color: 0x000000, emissive: 0x40ff80, emissiveIntensity: 3 } );
	const orange = createMaterial( { color: 0x000000, emissive: 0xff8030, emissiveIntensity: 4 } );

	for ( let i = 0; i < 3; i ++ ) {

		const y = 0.5 * ( i + 1 ), z = 1 - 1.7 * i;
		addMesh( scene, pole, red, - 2 + 0.3 * i, y + 0.6, z );
		addMesh( scene, pole, green, 0.2 + 0.3 * i, y + 0.6, z );
		addMesh( scene, sphere, orange, 1.8 + 0.3 * i, y + 0.25, z );

	}

	addBackdrop( scene, - 4 );

	return ( t ) => {

		const angle = t * Math.PI * 2;
		camera.position.set( 1.2 * Math.sin( angle ), 3 + 0.3 * Math.cos( angle ), 5.5 );
		camera.lookAt( 0, 0.7, 0 );

	};

}

function createMotion( scene, camera ) {

	const floorMaterial = createMaterial( { color: 0xb8c4d5 } );
	floorMaterial.roughnessNode = positionWorld.x.greaterThan( 1.5 ).select( float( 0.6 ), float( 0.25 ) );
	addMesh( scene, new THREE.PlaneGeometry( 12, 10 ).rotateX( - Math.PI / 2 ), floorMaterial, 0, 0, 0 );

	const object = addMesh( scene, new THREE.TorusKnotGeometry( 0.4, 0.15, 96, 16 ), createMaterial( { color: 0xffb020, emissive: 0xff5000, emissiveIntensity: 1.5 } ), 0, 0, 0 );
	addMesh( scene, new THREE.SphereGeometry( 0.04, 16, 8 ), createMaterial( { color: 0x000000, emissive: 0xffffff, emissiveIntensity: 100 } ), 3, 0.35, 0.5 );

	addBackdrop( scene, - 4 );

	camera.position.set( 0, 2.4, 6.5 );
	camera.lookAt( 0, 0.4, 0 );

	return ( t ) => {

		const angle = t * Math.PI * 2;
		object.position.set( 2.8 * Math.cos( angle ) - 0.5, 0.9, 1.6 * Math.sin( angle ) - 0.8 );
		object.rotation.set( angle, angle * 2, 0 );

	};

}

function createEdges( scene, camera ) {

	addMesh( scene, new THREE.PlaneGeometry( 16, 10 ).rotateX( - Math.PI / 2 ), createMaterial( { color: 0xb8c4d5, roughness: 0.2 } ), 0, 0, 0 );
	addMesh( scene, new THREE.BoxGeometry( 2.5, 1.6, 0.04 ), createMaterial( { color: 0xf0f0f0, metalness: 0, roughness: 0.8 } ), 0.5, 0.8, 0.4 );

	addBackdrop( scene, - 3.5, 16 );

	return ( t ) => {

		const x = 2 - 4 * pingPong( t );
		camera.position.set( x, 1.4, 5.5 );
		camera.lookAt( x, 0.5, 0 );

	};

}

function createLightSwitch( scene, camera ) {

	// a still view whose light changes color at 0.25 and turns off at 0.6, so the reprojection gives no warning

	const floorMaterial = createMaterial( { color: 0xb8c4d5 } );
	floorMaterial.roughnessNode = positionWorld.x.greaterThan( 0 ).select( float( 0.4 ), float( 0.15 ) );
	addMesh( scene, new THREE.PlaneGeometry( 12, 10 ).rotateX( - Math.PI / 2 ), floorMaterial, 0, 0, 0 );

	const light = createMaterial( { color: 0x000000, emissive: 0xffffff, emissiveIntensity: 4 } );
	addMesh( scene, new THREE.BoxGeometry( 5, 1.2, 0.2 ), light, 0, 0.9, - 1.5 );

	addBackdrop( scene, - 4 );

	camera.position.set( 0, 2.4, 6.5 );
	camera.lookAt( 0, 0.4, 0 );

	return ( t ) => {

		light.emissive.set( t < 0.25 ? 0xff8030 : 0x40a0ff );
		light.emissiveIntensity = t < 0.6 ? 4 : 0;

	};

}

function createCurvedGloss( scene, camera ) {

	// curved and bumpy metal reflects the floor and the backdrop while the camera swings around it

	addMesh( scene, new THREE.PlaneGeometry( 12, 10 ).rotateX( - Math.PI / 2 ), createMaterial( { color: 0xb8c4d5, roughness: 0.3 } ), 0, 0, 0 );

	addMesh( scene, new THREE.SphereGeometry( 0.9, 64, 32 ), createMaterial( { color: 0xd8d8d8, roughness: 0.1 } ), - 2.2, 0.9, 0 );
	addMesh( scene, new THREE.TorusKnotGeometry( 0.6, 0.22, 128, 24 ), createMaterial( { color: 0xd8c090, roughness: 0.25 } ), 0, 1, 0 );

	const bumpy = createMaterial( { color: 0xc0b8a8, roughness: 0.2 } );
	bumpy.normalNode = normalMap( texture( createStoneNormalMap() ), vec2( 0.4 ) );
	addMesh( scene, new THREE.CylinderGeometry( 0.8, 0.8, 1.8, 64 ), bumpy, 2.3, 0.9, 0 );

	const sphere = new THREE.SphereGeometry( 0.3, 32, 16 );
	addMesh( scene, sphere, createMaterial( { color: 0x000000, emissive: 0xff8030, emissiveIntensity: 4 } ), - 1, 0.3, 1.6 );
	addMesh( scene, sphere, createMaterial( { color: 0x000000, emissive: 0x40a0ff, emissiveIntensity: 4 } ), 1.2, 0.3, 1.6 );

	addBackdrop( scene, - 4 );

	return ( t ) => {

		const angle = 0.6 * Math.sin( t * Math.PI * 2 );
		camera.position.set( 6.5 * Math.sin( angle ), 2.4, 6.5 * Math.cos( angle ) );
		camera.lookAt( 0, 0.7, 0 );

	};

}

// Averages many rays per pixel of the given SSR node

class SSRReferenceNode extends THREE.Node {

	static get type() {

		return 'SSRReferenceNode';

	}

	constructor( createSSR, seed = 0 ) {

		super( 'vec4' );

		this.updateBeforeType = THREE.NodeUpdateType.FRAME;
		this.rays = 64;
		this.enabled = true;

		// a Hammersley point per pass, offset by a random value per pixel and seed

		this.point = uniform( new THREE.Vector3() );
		const pixel = int( screenCoordinate.x ).add( int( screenCoordinate.y ).mul( 8192 ) ).mul( 3 ).add( seed * 7919 );
		const offset = vec3( hash( pixel ), hash( pixel.add( 1 ) ), hash( pixel.add( 2 ) ) );

		this.ssrNode = createSSR( { sampleNoise: () => vec4( this.point.add( offset ).fract(), 0 ) } );
		this.weight = uniform( 1 );

		const options = { depthBuffer: false, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
		this.targets = [ new THREE.RenderTarget( 1, 1, options ), new THREE.RenderTarget( 1, 1, options ) ];
		this.previous = texture( this.targets[ 1 ].texture );

		this.material = new THREE.NodeMaterial();
		this.material.name = 'SSRReference';
		this.quad = new THREE.QuadMesh( this.material );

		this.textureNode = passTexture( this, this.targets[ 0 ].texture );

	}

	updateBefore( frame ) {

		if ( this.enabled === false ) return;

		const { renderer } = frame;
		const size = renderer.getDrawingBufferSize( new THREE.Vector2() );
		const state = THREE.RendererUtils.resetRendererState( renderer );

		for ( const target of this.targets ) target.setSize( size.x, size.y );

		for ( let i = 0; i < this.rays; i ++ ) {

			this.point.value.set( ( i + 0.5 ) / this.rays, radicalInverse( i, 2 ), radicalInverse( i, 3 ) );
			this.ssrNode.updateBefore( frame );

			// the number of rays is even, so the last pass writes the first target

			this.weight.value = 1 / ( i + 1 );
			this.previous.value = this.targets[ i % 2 ].texture;
			renderer.setRenderTarget( this.targets[ ( i + 1 ) % 2 ] );
			this.quad.render( renderer );

		}

		THREE.RendererUtils.restoreRendererState( renderer, state );

	}

	setup( builder ) {

		this.ssrNode.build( builder );

		const texel = ivec2( screenCoordinate.xy );
		const current = textureLoad( this.ssrNode.getRenderTarget().texture, texel );
		this.material.fragmentNode = mix( textureLoad( this.previous, texel ), current, this.weight );
		this.material.needsUpdate = true;

		return this.textureNode;

	}

	dispose() {

		super.dispose();

		this.ssrNode.dispose();
		this.material.dispose();
		for ( const target of this.targets ) target.dispose();

	}

}

function radicalInverse( index, base ) {

	let result = 0;

	for ( let i = index, digit = 1 / base; i > 0; i = Math.floor( i / base ), digit /= base ) result += ( i % base ) * digit;

	return result;

}

const scenes = { 'Floor': createFloor, 'Staircase': createStaircase, 'Motion': createMotion, 'Edges': createEdges, 'Light switch': createLightSwitch, 'Curved gloss': createCurvedGloss };

export { scenes, createMaterial, addMesh, addBackdrop, pingPong, SSRReferenceNode };
