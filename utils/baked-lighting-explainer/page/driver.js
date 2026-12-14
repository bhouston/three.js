// Appended to the module of examples/webgpu_lightmap_baking.html by scene.html: it shares the scope of the example
// and drives it frame by frame through window.__explainer.
//
// The query sets the `params` of the example before its first bake: ?scene=Kitchen|Bathroom|Living Room, a light
// group (?tv=true&recessed=false), ?resolution=1024, ?softShadows=pcss and so on. ?elevation= and ?azimuth= move
// the sun, and ?sunScale= and ?sky= scale its intensity and that of the sky, for a night. ?exposure= replaces the exposure of the room.
// ?tvGain= and ?tvLight= are read by scene.html: how bright the picture of the TV shows, and how strongly it lights the room.
//
// The state of a frame, from the tracks of a shot:
//   camera        { position, target, fov }
//   output        combined | direct | lightMap | uv, the Output of the example
//   overlay       none | islands | lightMap, the Unwrap Overlay of the example
//   details       whether what has no light map (pulls, props, glass) is shown. Hidden, it still casts its shadows
//   probes        0 to 1, the diffuse light of the probe grid
//   reflections   0 to 1, the reflection probes
//   grid, boxes   whether the helpers of the probe grid and of the reflection probes are shown
//   scale         the resolution scale of the passes under TAAU
//   move          { name, offset }, an object without a light map moved from where it stands, with its parts (<name>_1 …)

/* global THREE, params, world, scene, camera, renderer, scenePass, animate, updateOutput, updateShadowMaps, requestBake, needsBake, baked, finished, bakeController */

import { LightProbeGridHelper } from 'three/addons/helpers/LightProbeGridHelper.js';
import { ReflectionProbesHelper } from 'three/addons/helpers/ReflectionProbesHelper.js';

const __query = Object.fromEntries( new URL( location.href ).searchParams );
const __own = [ 'sunScale', 'sky', 'exposure', 'tvGain', 'tvLight', 'measure' ];

params.walk = false;
params.sao = false; // ambient occlusion is not a subject of the video: ?sao=true brings it back

for ( const key in __query ) {

	if ( __own.includes( key ) ) continue;
	if ( ! ( key in params ) ) throw new Error( `The example has no parameter "${ key }".` );

	const value = __query[ key ];
	params[ key ] = typeof params[ key ] === 'boolean' ? value === 'true' : typeof params[ key ] === 'number' ? Number( value ) : value;

}

const __wait = ( ms ) => new Promise( ( resolve ) => setTimeout( resolve, ms ) );

while ( window.__init === undefined ) await __wait( 50 );

const { prePass: __prePass } = window.__init;

// the scene's own loop, until the light map and the probes are done

// One frame of the example. Once the internal loop is stopped (below), the frame is advanced here: nodes that update
// once per frame, like the denoiser of a bake, would otherwise not run.

let __frozen = false;

function __frame() {

	if ( __frozen ) {

		const nodeFrame = renderer._nodes.nodeFrame;

		nodeFrame.frameId ++;
		nodeFrame.deltaTime = 1 / 30;
		nodeFrame.time += 1 / 30;
		renderer.info.frame = nodeFrame.frameId;
		if ( renderer.info.autoReset === true ) renderer.info.reset();

	}

	animate();

}

// the time of each bake, with its probes, and the most GPU memory it held

const __bakes = [];

async function __settle() {

	const start = performance.now();
	let peak = 0;

	do {

		__frame();
		peak = Math.max( peak, renderer.info.memory.total );
		await __wait( 16 );

	} while ( needsBake || ! baked || ! finished || bakeController !== null );

	await renderer.backend.device.queue.onSubmittedWorkDone();
	__bakes.push( { seconds: ( performance.now() - start ) / 1000, peak } );

	for ( let i = 0; i < 4; i ++ ) __frame();

}

await __settle();

if ( 'exposure' in __query ) renderer.toneMappingExposure = Number( __query.exposure );

// another sun than the one the scene starts with, and a night: both bake again

if ( world.setSun !== undefined && ( 'elevation' in __query || 'azimuth' in __query || 'sunScale' in __query || 'sky' in __query ) ) {

	if ( 'elevation' in __query ) params.elevation = Number( __query.elevation );
	if ( 'azimuth' in __query ) params.azimuth = Number( __query.azimuth );

	world.setSun( params.elevation, params.azimuth );

	world.root.traverse( ( object ) => {

		if ( object.isDirectionalLight ) object.intensity *= Number( __query.sunScale ?? 1 );

	} );

	if ( 'sky' in __query ) scene.backgroundIntensity = Number( __query.sky );

	updateShadowMaps();
	requestBake();
	await __settle();

}

// compute() and render() restart the internal loop, which would advance the frame ID on its own

renderer._animation.stop();
renderer._animation.start = () => {};

__frozen = true;

renderer._nodes.nodeFrame.frameId = 1 << 20;
renderer._nodes.nodeFrame.time = 0;

const __width = window.innerWidth, __height = window.innerHeight;
const __grab = new OffscreenCanvas( __width, __height ).getContext( '2d', { willReadFrequently: true } );
const __target = new THREE.Vector3();

// what casts shadows is on a layer of its own that the lights always see: hidden details keep their shadows, as in the bake

world.casters?.traverse( ( object ) => object.layers.set( 1 ) );
camera.layers.enable( 1 );

scene.traverse( ( object ) => {

	if ( object.isLight && object.shadow !== undefined ) object.shadow.camera.layers.enable( 1 );

} );

let __grid = null, __boxes = null, __moved = null;
const __state = { output: 'combined', overlay: 'none', details: true, probes: 1, reflections: 1, grid: false, boxes: false, scale: params.resolutionScale };

function __apply( values ) {

	const previous = { ...__state };
	Object.assign( __state, values );

	const { camera: view, output, overlay, details, probes, reflections, grid, boxes, scale, move } = __state;

	if ( view !== undefined ) {

		camera.position.fromArray( view.position );
		camera.fov = view.fov ?? 60;
		camera.updateProjectionMatrix();
		camera.lookAt( __target.fromArray( view.target ) );

	}

	if ( output !== previous.output || details !== previous.details ) {

		params.output = output;
		updateOutput();

		if ( details === false ) world.helpers.visible = false;
		camera.layers.set( 0 );
		if ( details !== false ) camera.layers.enable( 1 );
		updateShadowMaps();

	}

	params.overlay = overlay;

	// the uniforms of the probes, after updateOutput() has set them

	world.probeIntensity.value = output === 'direct' ? 0 : probes;
	world.reflectionIntensity.value = reflections;

	if ( grid && __grid === null ) {

		__grid = new LightProbeGridHelper( world.__grid, 0.035 );
		scene.add( __grid );

	}

	if ( boxes && __boxes === null ) {

		__boxes = new ReflectionProbesHelper( world.__probes, 0.12 );
		scene.add( __boxes );

		// its mirror spheres reflect what the probes captured, as the materials of the room do
		world.root.traverse( ( object ) => {

			if ( object.material?.envNode ) __boxes.material.envNode = object.material.envNode;

		} );

	}

	if ( __grid !== null ) __grid.visible = grid;
	if ( __boxes !== null ) __boxes.visible = boxes;

	if ( scale !== previous.scale ) {

		__prePass.setResolutionScale( scale );
		scenePass.setResolutionScale( scale );

	}

	if ( move !== undefined ) {

		if ( __moved === null || __moved.name !== move.name ) {

			// a mesh of several materials was split into <name>_1, <name>_2 …

			const objects = [ ...world.helpers.children, ...world.casters.children ].filter( ( object ) => object.name === move.name || object.name.startsWith( move.name + '_' ) );
			if ( objects.length === 0 ) throw new Error( `No object "${ move.name }".` );

			__moved = { name: move.name, objects, homes: objects.map( ( object ) => object.position.clone() ) };

		}

		__moved.objects.forEach( ( object, i ) => object.position.copy( __moved.homes[ i ] ).add( __target.fromArray( move.offset ) ) );
		updateShadowMaps();

	}

}

window.__explainer = {

	apply: __apply,

	// Renders the given number of frames and resolves when the GPU has finished the last one.
	async step( frames = 1 ) {

		for ( let i = 0; i < frames; i ++ ) {

			__frame();

			// the canvas is copied before anything is awaited, while it still holds the frame
			if ( i === frames - 1 ) __grab.drawImage( renderer.domElement, 0, 0, __width, __height );

		}

		await renderer.backend.device.queue.onSubmittedWorkDone();

	},

	// The RGBA bytes of the last frame of step(), at the size of the window.
	pixels: () => __grab.getImageData( 0, 0, __width, __height ).data,

	// The names of the objects without a light map, to pick one to move.
	details: () => [ ...world.helpers.children, ...world.casters.children ].map( ( object ) => object.name ),

	ready: Promise.resolve()

};
