// Appended after driver.js for ?measure: window.__explainer.measure() reports what a room costs to bake, to deliver
// and to render. See tools/measure.js.

/* global THREE, params, world, scene, renderer, filledTarget, requestBake, __frame, __settle, __bakes, __apply */

const __done = () => renderer.backend.device.queue.onSubmittedWorkDone();
const __MB = 1024 * 1024;

// RGBA half floats of a layer of a render target, as floats

async function __read( target, width, height, layer = 0 ) {

	const data = await renderer.readRenderTargetPixelsAsync( target, 0, 0, width, height, 0, layer );

	return Float32Array.from( data, ( value ) => THREE.DataUtils.fromHalfFloat( value ) );

}

const __jpeg = async ( canvas ) => ( await canvas.convertToBlob( { type: 'image/jpeg', quality: 0.9 } ) ).size;

// The bytes of an HDR image as an Ultra HDR JPEG: a JPEG of the image clamped to the display range, and a JPEG of
// its gain map, the logarithm of what each pixel is brighter than that by. The metadata between them is left out.

async function __ultraHdr( pixels, width, height ) {

	const base = new OffscreenCanvas( width, height ), gain = new OffscreenCanvas( width, height );
	const baseData = new ImageData( width, height ), gainData = new ImageData( width, height );
	const luminance = ( i ) => 0.2126 * pixels[ i ] + 0.7152 * pixels[ i + 1 ] + 0.0722 * pixels[ i + 2 ];
	const encode = ( value ) => 255 * ( value <= 0.0031308 ? value * 12.92 : 1.055 * Math.pow( value, 1 / 2.4 ) - 0.055 );
	const offset = 1 / 64;

	let boost = 1;

	for ( let i = 0; i < pixels.length; i += 4 ) boost = Math.max( boost, luminance( i ) );

	const range = Math.log2( ( boost + offset ) / ( 1 + offset ) ) || 1;

	for ( let i = 0; i < pixels.length; i += 4 ) {

		const y = Math.max( luminance( i ), 0 ), scale = y > 1 ? 1 / y : 1; // above the display range, the color is kept and dimmed

		for ( let c = 0; c < 3; c ++ ) baseData.data[ i + c ] = encode( Math.min( Math.max( pixels[ i + c ] * scale, 0 ), 1 ) );

		const value = 255 * Math.log2( ( y + offset ) / ( Math.min( y, 1 ) + offset ) ) / range;

		gainData.data[ i ] = gainData.data[ i + 1 ] = gainData.data[ i + 2 ] = value;
		baseData.data[ i + 3 ] = gainData.data[ i + 3 ] = 255;

	}

	base.getContext( '2d' ).putImageData( baseData, 0, 0 );
	gain.getContext( '2d' ).putImageData( gainData, 0, 0 );

	return await __jpeg( base ) + await __jpeg( gain );

}

// A cube map of six square faces (+X −X +Y −Y +Z −Z) as a latitude-longitude image, each pixel from its nearest texel.

function __latLong( faces, size, width, height ) {

	const pixels = new Float32Array( width * height * 4 );

	for ( let y = 0; y < height; y ++ ) {

		const theta = ( y + 0.5 ) / height * Math.PI, sin = Math.sin( theta ), dy = Math.cos( theta );

		for ( let x = 0; x < width; x ++ ) {

			const phi = ( x + 0.5 ) / width * 2 * Math.PI, dx = sin * Math.cos( phi ), dz = sin * Math.sin( phi );
			const ax = Math.abs( dx ), ay = Math.abs( dy ), az = Math.abs( dz );

			let face, u, v;

			if ( ax >= ay && ax >= az ) [ face, u, v ] = dx > 0 ? [ 0, - dz / ax, - dy / ax ] : [ 1, dz / ax, - dy / ax ];
			else if ( ay >= az ) [ face, u, v ] = dy > 0 ? [ 2, dx / ay, dz / ay ] : [ 3, dx / ay, - dz / ay ];
			else [ face, u, v ] = dz > 0 ? [ 4, dx / az, - dy / az ] : [ 5, - dx / az, - dy / az ];

			const px = Math.min( size - 1, Math.floor( ( u * 0.5 + 0.5 ) * size ) ), py = Math.min( size - 1, Math.floor( ( v * 0.5 + 0.5 ) * size ) );
			const from = ( py * size + px ) * 4, to = ( y * width + x ) * 4;

			for ( let c = 0; c < 4; c ++ ) pixels[ to + c ] = faces[ face ][ from + c ];

		}

	}

	return pixels;

}

// Frames per second that the GPU completes: frames are submitted as fast as they finish, at most two ahead, for
// `seconds`. No frame is timed on its own.

async function __throughput( seconds ) {

	const queue = renderer.backend.device.queue, frame = __frame;

	for ( let i = 0; i < 30; i ++ ) frame(); // the pipelines compile and the history settles

	await __done();

	let submitted = 0, completed = 0, wake = null;
	const start = performance.now();

	while ( performance.now() - start < seconds * 1000 ) {

		frame();
		submitted ++;

		queue.onSubmittedWorkDone().then( () => {

			completed ++;
			if ( wake !== null ) wake();

		} );

		if ( submitted - completed >= 2 ) await new Promise( ( resolve ) => wake = resolve );

		wake = null;

	}

	const counted = completed, elapsed = performance.now() - start;

	await __done();

	return counted / elapsed * 1000;

}

window.__explainer.measure = async function ( { seconds = 4, rounds = 2 } = {} ) {

	const result = { scene: params.scene, viewport: [ window.innerWidth, window.innerHeight ] };

	// the bake: the first one unwraps the room and builds its BVH, the second one only traces

	requestBake();
	await __settle();

	// the probes alone, as updateProbe() of the example captures them: the grid once and the reflection probes twice

	let start = performance.now();
	world.__grid.bake( renderer, scene, { cubemapSize: 16, near: 0.05, far: 20 } );
	await __done();
	const grid = ( performance.now() - start ) / 1000;

	start = performance.now();
	world.__probes.bake( renderer, scene, { near: 0.05, far: 20 } );
	world.__probes.bake( renderer, scene, { near: 0.05, far: 20 } );
	await __done();
	const reflections = ( performance.now() - start ) / 1000;

	world.updateProbe();
	await __done();

	result.bake = {
		firstSeconds: __bakes[ 0 ].seconds, againSeconds: __bakes[ __bakes.length - 1 ].seconds,
		gridSeconds: grid, reflectionSeconds: reflections,
		peakMB: Math.max( ...__bakes.map( ( bake ) => bake.peak ) ) / __MB,
		lightMap: params.resolution
	};

	// what is delivered: the light map as an Ultra HDR JPEG, the probe grid as half floats (27 coefficients of L2
	// spherical harmonics per probe), and each reflection probe as a 1024 by 512 latitude-longitude Ultra HDR JPEG

	const size = filledTarget.width, count = world.__probes.children.filter( ( child ) => child.isReflectionProbe ).length;
	const { x: nx, y: ny, z: nz } = world.__grid.resolution;
	const cube = world.__probes.texture.image.width;

	const lightMap = await __ultraHdr( await __read( filledTarget, size, size ), size, size );

	let probes = 0;

	for ( let i = 0; i < count; i ++ ) {

		const faces = [];
		for ( let face = 0; face < 6; face ++ ) faces.push( await __read( world.__probes._renderTarget, cube, cube, i * 6 + face ) );

		probes += await __ultraHdr( __latLong( faces, cube, 1024, 512 ), 1024, 512 );

	}

	result.delivered = {
		lightMapMB: lightMap / __MB,
		gridKB: nx * ny * nz * 27 * 2 / 1024, gridProbes: [ nx, ny, nz ],
		reflectionMB: probes / __MB, reflectionProbes: count
	};
	result.delivered.totalMB = result.delivered.lightMapMB + result.delivered.gridKB / 1024 + result.delivered.reflectionMB;

	// what the baked layers hold on the GPU: half floats, the light map and the reflection probes with their mipmaps

	let cubeTexels = 0;
	for ( let lod = 0; lod <= Math.log2( cube ) - 3; lod ++ ) cubeTexels += ( cube >> lod ) ** 2;

	result.runtime = {
		lightMapMB: size * size * 8 * 4 / 3 / __MB,
		gridMB: nx * ny * 7 * ( nz + 2 ) * 8 / __MB,
		reflectionMB: cubeTexels * 6 * count * 8 / __MB,
		rendererMB: renderer.info.memory.total / __MB
	};
	result.runtime.layersMB = result.runtime.lightMapMB + result.runtime.gridMB + result.runtime.reflectionMB;

	// frames per second from the doorway, layer by layer and at the full resolution, in turns

	const [ x, z, heading = 0 ] = world.start;
	const view = { position: [ x, 1.6, z ], target: [ x - Math.sin( heading ), 1.5, z - Math.cos( heading ) ], fov: 70 };

	const states = {
		direct: { output: 'direct', probes: 0, reflections: 0, scale: 0.75 },
		lightMap: { output: 'combined', probes: 0, reflections: 0, scale: 0.75 },
		lightProbes: { output: 'combined', probes: 1, reflections: 0, scale: 0.75 },
		all: { output: 'combined', probes: 1, reflections: 1, scale: 0.75 },
		allNative: { output: 'combined', probes: 1, reflections: 1, scale: 1 }
	};

	result.fps = Object.fromEntries( Object.keys( states ).map( ( name ) => [ name, 0 ] ) );

	for ( let round = 0; round < rounds; round ++ ) {

		for ( const name in states ) {

			__apply( { camera: view, ...states[ name ] } );
			result.fps[ name ] += await __throughput( seconds ) / rounds;

		}

	}

	return result;

};
