import { Vector2, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';

// The Sponza camera poses of the explainer videos. D looks straight down and its near plane cuts the model open at a height of 7.2.
export const shots = {
	A: { position: [ - 8, 1.7, 0 ], target: [ 6, 3.5, 0 ], fov: 60 },
	B: { position: [ - 2, 2.2, - 0.5 ], target: [ 2, 2.6, 3.5 ], fov: 50 },
	C: { position: [ - 7, 5.9, 3.4 ], target: [ 3, 5, 0 ], fov: 60 },
	D: { position: [ 0, 21, 0.01 ], target: [ 0, 0, 0 ], fov: 36, near: 13.8 },
	E: { position: [ - 8, 1.6, - 4.6 ], target: [ 4, 1.8, - 3.6 ], fov: 55 }
};

// The sun states: elevation and azimuth clockwise from north in degrees, and the exposure. North is +X in Sponza.
// The sky is black once the sun is below the horizon, so the sky state keeps a low sun that does not reach into the atrium.
export const suns = {
	noon: { elevation: 70, azimuth: 180, exposure: 0.6 },
	afternoon: { elevation: 62, azimuth: 255, exposure: 0.6 },
	low: { elevation: 25, azimuth: 190, exposure: 0.6 },
	sky: { elevation: 6, azimuth: 270, exposure: 25 }
};

const DT = 1 / 30;

const _position = /*@__PURE__*/ new Vector3();

/**
 * Adds the capture contract of the GI explainer videos to an example, as `window.__explainer`.
 * See utils/gi-explainers/docs/pipeline.md.
 *
 * @param {Object} page - The hooks of the example.
 * @param {WebGPURenderer} page.renderer - The renderer.
 * @param {PerspectiveCamera} page.camera - The camera.
 * @param {FirstPersonControls} page.controls - The controls of the camera.
 * @param {Object} page.giSun - The sun of `setupGISun()`.
 * @param {Function} page.render - Renders one frame. May return a promise the frame waits for.
 * @param {Object<string,any>} page.views - The value `setView()` takes for each view id.
 * @param {Function} page.setView - Shows a view.
 * @param {Function} page.freezeGI - Stops or resumes the GI updates.
 * @param {Function} page.resetHistory - Clears the GI caches.
 * @param {Function} page.setExposure - Sets the exposure.
 * @return {Object} The contract.
 */
export function setupGIExplainer( { renderer, camera, controls, giSun, render, views, setView, freezeGI, resetHistory, setExposure } ) {

	const params = new URL( location.href ).searchParams;
	const capture = params.get( 'capture' ) === '1';
	const nodeFrame = renderer._nodes.nodeFrame;
	const anchorPoints = {};

	let view = 'final', shot = null, sun = null, exposure = null, frozen = false, manual = false, frame = 0, grab = null;

	// The loop stops and the frames advance through step() alone, with a fixed time step.
	function enterManual() {

		if ( manual ) return;

		manual = true;
		controls.enabled = false;

		// compute() and render() restart the internal loop, which would advance the frame ID on its own
		renderer.setAnimationLoop( null );
		renderer._animation.stop();
		renderer._animation.start = () => {};

		nodeFrame.frameId = 1 << 20;
		nodeFrame.time = 0;

	}

	function setSun( elevation, azimuth ) {

		sun = [ elevation, azimuth ];
		giSun.setAngles( elevation, azimuth );

	}

	const explainer = {

		shots, suns, views: Object.keys( views ), capture,

		// The picked pixel as a uniform in pixels, negative when there is none.
		pick: uniform( new Vector2( - 1, - 1 ) ),

		// The screen position of each anchor at the last frame as [ x, y, visible ], from the top left in 0..1.
		anchors: {},

		get view() {

			return view;

		},

		set view( id ) {

			if ( ! ( id in views ) ) throw new Error( `GIExplainer: Unknown view "${ id }". Known: ${ Object.keys( views ).join( ', ' ) }.` );

			view = id;
			setView( views[ id ] );

		},

		get shot() {

			return shot;

		},

		set shot( id ) {

			explainer.setCamera( shots[ id ] );
			shot = id;

		},

		get sunElevationDeg() {

			return sun === null ? null : sun[ 0 ];

		},

		set sunElevationDeg( value ) {

			setSun( value, sun === null ? suns.noon.azimuth : sun[ 1 ] );

		},

		get sunAzimuthDeg() {

			return sun === null ? null : sun[ 1 ];

		},

		set sunAzimuthDeg( value ) {

			setSun( sun === null ? suns.noon.elevation : sun[ 0 ], value );

		},

		get exposure() {

			return exposure;

		},

		set exposure( value ) {

			exposure = value;
			setExposure( value );

		},

		// A sun state by name.
		set sun( name ) {

			setSun( suns[ name ].elevation, suns[ name ].azimuth );
			explainer.exposure = suns[ name ].exposure;

		},

		get freezeGI() {

			return frozen;

		},

		set freezeGI( value ) {

			frozen = value;
			freezeGI( value );

		},

		resetHistory,

		setCamera( { position, target, fov = 50, near = 0.1 } ) {

			shot = null;
			camera.position.fromArray( position );
			camera.fov = fov;
			camera.near = near;
			camera.updateProjectionMatrix();
			controls.lookAt( ...target );

		},

		pickPixel( x, y ) {

			explainer.pick.value.set( x, y );

		},

		addAnchor( name, position ) {

			anchorPoints[ name ] = position;

		},

		// Renders the given number of frames and resolves when the GPU has finished the last one.
		async step( frames = 1 ) {

			enterManual();

			for ( let i = 0; i < frames; i ++ ) {

				nodeFrame.frameId ++;
				nodeFrame.deltaTime = DT;
				nodeFrame.time += DT;
				renderer.info.frame = nodeFrame.frameId;
				if ( renderer.info.autoReset === true ) renderer.info.reset();

				const pending = render( frame ++ * DT * 1000 );

				// the canvas is copied before anything is awaited, while it still holds the frame
				if ( grab !== null && i === frames - 1 ) grab.drawImage( renderer.domElement, 0, 0 );

				await pending;

			}

			await renderer.backend.device.queue.onSubmittedWorkDone();

			for ( const name in anchorPoints ) {

				_position.fromArray( anchorPoints[ name ] ).project( camera );

				const visible = Math.abs( _position.x ) <= 1 && Math.abs( _position.y ) <= 1 && Math.abs( _position.z ) <= 1;
				explainer.anchors[ name ] = [ + ( _position.x * 0.5 + 0.5 ).toFixed( 4 ), + ( 0.5 - _position.y * 0.5 ).toFixed( 4 ), visible ];

			}

		},

		// The RGBA bytes of the last frame of step(), in capture mode.
		pixels() {

			return grab.getImageData( 0, 0, grab.canvas.width, grab.canvas.height ).data;

		}

	};

	if ( params.has( 'view' ) ) explainer.view = params.get( 'view' );
	if ( params.has( 'shot' ) ) explainer.shot = params.get( 'shot' );

	if ( params.get( 'sun' ) in suns ) explainer.sun = params.get( 'sun' );
	else if ( params.has( 'sun' ) ) setSun( ...params.get( 'sun' ).split( ',' ).map( Number ) );

	if ( capture ) {

		// nothing but the canvas shows, and two frames compile the pipelines

		const style = document.createElement( 'style' );
		style.textContent = 'body > :not( canvas ) { display: none !important; }';
		document.head.appendChild( style );

		const { width, height } = renderer.domElement;
		grab = new OffscreenCanvas( width, height ).getContext( '2d', { willReadFrequently: true } );

		explainer.ready = explainer.step( 2 );

	} else {

		renderer.setAnimationLoop( render );
		explainer.ready = Promise.resolve();

	}

	window.__explainer = explainer;

	return explainer;

}
