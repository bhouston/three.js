// The module of examples/webgpu_lights_restir.html goes in the middle of this file (see scene.html), so both share a scope.
// The example is then driven frame by frame through window.__explainer.
//
// The query: ?preset= is the scene, ?scale= the resolution of the passes under the temporal upscaling, ?exposure= the exposure,
// ?warmup= the frames before the first one is shown.
//
// The state of a frame, from the tracks of a shot:
//   camera      { position, target, fov }
//   time        the time of the animation in seconds
//   output      Beauty | Shaded (without temporal upscaling) | Mean (of `Shaded`, from the first shown frame) | Diffuse | Diffuse DN
//   denoise     whether the light is denoised
//   temporal, spatial      whether reservoirs are reused over time and between neighbors
//   radius      how far neighbors are, in pixels
//   cap         the most frames an indirect sample counts for
//   direct, indirect, reflection      1 or 0, the light paths that are shown
//   bounces     1, or 0 to light a hit without further bounces
//   view        1 shows the radiance cache instead of the diffuse light, 2 the pixels that hold a sample of a bright surface
//   emission    the scale of the emissive materials
//   perFrame    how many frames are rendered for one shown frame: many for `Mean`, below 1 for slow motion

/* global THREE, params, camera, controls, mesh, renderer, renderPipeline, restirNode, loading, scene, spotLight, surface, switchScene, time:writable, animateScene, updateEmission */

import { select as __select, uniform as __u, texture as __texture, passTexture as __passTexture, mix as __mix, uv as __uv } from 'three/tsl';
import * as __THREE from 'three/webgpu';

const __query = Object.fromEntries( new URL( location.href ).searchParams );

// The mean of the frames of a node in a float32 target, blended in with 1 over their number.
window.__MeanNode = class extends __THREE.Node {

	constructor( inputNode ) {

		super( 'vec4' );

		this.inputNode = inputNode;
		this.alpha = __u( 1 );
		this.targets = [ 0, 1 ].map( () => new __THREE.RenderTarget( 1, 1, { depthBuffer: false, type: __THREE.FloatType, minFilter: __THREE.NearestFilter, magFilter: __THREE.NearestFilter } ) );
		this.previous = __texture( this.targets[ 1 ].texture );
		this.result = __passTexture( this, this.targets[ 0 ].texture );
		this.material = new __THREE.NodeMaterial();
		this.quad = new __THREE.QuadMesh( this.material );
		this.updateBeforeType = __THREE.NodeUpdateType.FRAME;

	}

	updateBefore( { renderer } ) {

		const state = __THREE.RendererUtils.resetRendererState( renderer ), [ target, previous ] = this.targets;

		for ( const item of this.targets ) item.setSize( renderer.domElement.width, renderer.domElement.height );

		this.previous.value = previous.texture;
		this.result.value = target.texture;
		renderer.setRenderTarget( target );
		this.quad.render( renderer );
		this.targets.reverse();
		__THREE.RendererUtils.restoreRendererState( renderer, state );

	}

	setup() {

		this.material.fragmentNode = __select( this.alpha.greaterThanEqual( 1 ), this.inputNode, __mix( this.previous.sample( __uv() ), this.inputNode, this.alpha ) );
		this.material.needsUpdate = true;
		return this.result;

	}

};

/* EXAMPLE */

// The room of the diagrams: a low sun shines through a window onto a small patch of the opposite wall, and everything else
// is lit by what that patch reflects. The sun turns with the time.
function __createSunRoom() { // eslint-disable-line no-unused-vars -- patches.js calls it

	camera.fov = 58;
	camera.position.set( - 0.6, 1.55, 3.7 );
	controls.target.set( 0.45, 1.35, - 1 );
	scene.remove( spotLight, spotLight.target );

	const box = new THREE.BoxGeometry(), white = surface( 0xe4ddd2, 0.95 ), blue = surface( 0x4a7fb5, 0.95 ), sand = surface( 0xf6bd80, 0.95 );
	const block = ( material, x0, x1, y0, y1, z0, z1 ) => {

		const object = mesh( box, material, ( x0 + x1 ) / 2, ( y0 + y1 ) / 2, ( z0 + z1 ) / 2 );
		object.scale.set( x1 - x0, y1 - y0, z1 - z0 );
		return object;

	};

	floor = block( surface( 0xb9b2a6, 0.9 ), - 4.2, 4.2, - 0.2, 0, - 4.2, 4.2 );
	block( white, - 4.2, 4.2, 3.4, 3.6, - 4.2, 4.2 );
	block( white, - 4.2, 4.2, 0, 3.4, - 4.2, - 4 );
	block( white, - 4.2, 4.2, 0, 3.4, 4, 4.2 );
	block( sand, 4, 4.2, 0, 3.4, - 4, 4 );

	// the wall with the window
	block( blue, - 4.2, - 4, 0, 2.2, - 4, 4 );
	block( blue, - 4.2, - 4, 3, 3.4, - 4, 4 );
	block( blue, - 4.2, - 4, 2.2, 3, - 4, - 2.1 );
	block( blue, - 4.2, - 4, 2.2, 3, - 1.1, 4 );

	const plaster = surface( 0xf2efe8, 0.9 );
	mesh( new THREE.CylinderGeometry( 0.28, 0.28, 3.4, 48 ), plaster, - 1.9, 1.7, - 2.9 );
	block( plaster, 1.6, 2.5, 0, 0.5, - 2.6, - 1.7 );
	mesh( new THREE.SphereGeometry( 0.38, 64, 32 ), plaster, 2.05, 0.88, - 2.15 );
	const knot = mesh( new THREE.TorusKnotGeometry( 0.44, 0.15, 192, 32 ), plaster, 0.1, 0.68, - 1.2 );

	const sun = new THREE.DirectionalLight( 0xffe2b8, Number( __query.sun ?? 60 ) );
	sun.layers.set( 1 );
	scene.add( sun, sun.target );

	return () => {

		knot.rotation.set( 0.2, 0.6 + time * 0.25, 0 );
		sun.target.position.set( 4, 1.35, - 1 + 1.6 * Math.sin( time * 0.5 ) );
		sun.position.set( - 4, 2.6, - 1.6 );

	};

}

const __wait = ( ms ) => new Promise( ( resolve ) => setTimeout( resolve, ms ) );

params.animate = false;
params.preset = __query.preset ?? 'room';
params.resolution = Number( __query.scale ?? 0.75 );

while ( renderPipeline === undefined || loading || window.__updateOutput === undefined ) await __wait( 50 );

// the Inspector restores a shared preset during init(), so the scene is chosen again

if ( scene.name !== __query.preset ) {

	params.preset = __query.preset;
	await switchScene();

}

if ( 'exposure' in __query ) renderer.toneMappingExposure = Number( __query.exposure );

// compute() and render() restart the internal loop, which would advance the frame ID on its own

renderer._animation.stop();
renderer._animation.start = () => {};

const __nodeFrame = renderer._nodes.nodeFrame;
__nodeFrame.frameId = 1 << 20;
__nodeFrame.time = 0;

const __width = Number( __query.width ?? window.innerWidth ), __height = __width * 9 / 16; // of the pixels that are read
const __grab = new OffscreenCanvas( __width, __height ).getContext( '2d', { willReadFrequently: true } );
__grab.imageSmoothingQuality = 'high';

const __target = new THREE.Vector3();
const __home = { position: camera.position.toArray(), target: controls.target.toArray(), fov: camera.fov };
const __state = { camera: __home, time: 0, output: 'Beauty', denoise: true, temporal: true, spatial: true, radius: 8, cap: 8, direct: 1, indirect: 1, reflection: 1, bounces: 1, view: 0, emission: 1, perFrame: 1 };
let __averaged = 0, __due = 0;

function __apply( values ) {

	const previous = { ...__state };
	Object.assign( __state, values );

	const { camera: view, output, denoise, temporal, spatial, radius, cap, direct, indirect, reflection, bounces, view: debug, emission } = __state;

	camera.position.fromArray( view.position );
	camera.fov = view.fov ?? __home.fov;
	camera.updateProjectionMatrix();
	camera.lookAt( __target.fromArray( view.target ) );

	time = __state.time;
	params.emission = emission;
	updateEmission();

	restirNode.temporalReuse.value = temporal;
	restirNode.spatialReuse.value = spatial;
	restirNode.radius.value = radius;
	restirNode.indirectHistory.value = cap;

	Object.assign( window.__show.direct, { value: direct } );
	Object.assign( window.__show.indirect, { value: indirect } );
	Object.assign( window.__show.reflection, { value: reflection } );
	Object.assign( window.__show.view, { value: debug } );
	window.__bounces.value = bounces;

	if ( output !== previous.output || denoise !== previous.denoise || __state.started !== true ) {

		params.output = output;
		params.denoise = denoise;
		window.__updateOutput();
		__state.started = true;

	}

}

async function __render( shown ) {

	__nodeFrame.frameId ++;
	__nodeFrame.deltaTime = 1 / 30;
	__nodeFrame.time += 1 / 30;
	renderer.info.frame = __nodeFrame.frameId;
	if ( renderer.info.autoReset === true ) renderer.info.reset();

	window.__outputs.Mean.alpha.value = 1 / ++ __averaged;

	animateScene();
	renderPipeline.render();

	// the canvas is copied before anything is awaited, while it still holds the frame
	if ( shown ) __grab.drawImage( renderer.domElement, 0, 0, __width, __height );

	await renderer.backend.device.queue.onSubmittedWorkDone();

}

window.__explainer = {

	apply: __apply,

	async step( frames = 1 ) {

		// in slow motion the last frame stays until the next one is due
		__due += frames * __state.perFrame;
		const count = Math.floor( __due + 1e-6 );
		__due -= count;
		for ( let i = 0; i < count; i ++ ) await __render( i === count - 1 );

	},

	// Renders until the histories and the radiance cache have settled, and starts the mean again.
	async settle( frames ) {

		for ( let i = 0; i < frames; i ++ ) await __render( false );
		__averaged = 0;
		__due = 1 - Math.min( 1, __state.perFrame ); // the first frame is shown at once

	},

	pixels: () => __grab.getImageData( 0, 0, __width, __height ).data,
	home: __home,
	ready: Promise.resolve()

};
