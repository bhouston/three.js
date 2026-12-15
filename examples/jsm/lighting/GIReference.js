import { CanvasTarget, Color, Scene, Vector2 } from 'three/webgpu';

/**
 * Creates a progressive tracer for linear reference renders.
 *
 * @param {WebGPURenderer} renderer - The renderer to share with the GI example.
 * @param {number} [maxBounces=16] - The maximum path depth.
 * @return {Promise<WebGPUPathTracer>} The configured path tracer.
 */
export async function createGIPathTracer( renderer, maxBounces = 16 ) {

	const { WebGPUPathTracer } = await import( 'three-gpu-pathtracer/webgpu' );
	const tracer = new WebGPUPathTracer( renderer );
	tracer.maxBounces = maxBounces;
	tracer.dynamicLowRes = false;
	tracer.renderDelay = 0;
	tracer.renderToCanvas = false;
	return tracer;

}

/**
 * Adds a progressive path-traced comparison to a GI example.
 *
 * @param {Object} options - The renderer, camera, scene inputs, and beauty-view callback.
 * @return {Object} The comparison controls and per-frame update.
 */
export function setupGIReference( { renderer, camera, root, lights = [], getEnvironment, onEnable, isBeauty } ) {

	const controls = document.createElement( 'span' );
	controls.className = 'gi-scene-controls';
	controls.innerHTML = `
		<label for="gi-comparison">Compare</label>
		<select id="gi-comparison">
			<option value="gi">Real-time GI</option>
			<option value="split">Split view</option>
			<option value="reference">Path trace</option>
		</select>
		<label for="gi-samples" hidden>Reference spp</label>
		<select id="gi-samples" hidden>
			<option value="64">64</option>
			<option value="256" selected>256</option>
			<option value="1024">1024</option>
			<option value="0">Unlimited</option>
		</select>
		<span role="status"></span>
	`;
	document.querySelector( '.gi-scene-controls' ).after( document.createElement( 'br' ), controls );

	const mode = controls.querySelector( '#gi-comparison' );
	const samples = controls.querySelector( '#gi-samples' );
	const sampleLabel = controls.querySelector( '[for="gi-samples"]' );
	const status = controls.querySelector( '[role="status"]' );

	const canvas = document.createElement( 'canvas' );
	canvas.setAttribute( 'aria-label', 'Path-traced reference' );
	canvas.style.cssText = 'position:fixed;inset:0;pointer-events:none;';
	canvas.hidden = true;
	renderer.domElement.after( canvas );

	const target = new CanvasTarget( canvas );
	const size = new Vector2();
	const referenceCamera = camera.clone();
	let tracer, pending = false, failed = false, sceneKey, sampleCount = 0;

	function showSamples() {

		const view = mode.value === 'split' ? 'GI left · Path trace right' : 'Path trace';
		status.textContent = `${ view } · ${ Math.floor( sampleCount ) } spp`;

	}

	mode.addEventListener( 'change', () => {

		const enabled = mode.value !== 'gi';
		if ( enabled ) onEnable();
		if ( failed ) sceneKey = undefined;
		failed = false;
		samples.hidden = sampleLabel.hidden = ! enabled;
		canvas.style.clipPath = mode.value === 'split' ? 'inset(0 0 0 50%)' : '';
		if ( ! enabled ) status.textContent = '';
		else if ( sampleCount > 0 ) showSamples();
		canvas.hidden = ! enabled || sampleCount === 0;

	} );

	samples.addEventListener( 'change', () => {

		if ( tracer ) tracer.maxSamples = Number( samples.value );

	} );

	const sceneLights = lights.slice();
	root.traverse( object => {

		if ( object.isLight ) sceneLights.push( object );

	} );

	async function rebuild( key, environment ) {

		sceneKey = key;
		sampleCount = 0;
		canvas.hidden = true;
		pending = true;
		status.textContent = 'Building path-traced reference…';

		try {

			if ( tracer === undefined ) {

				tracer = await createGIPathTracer( renderer );
				tracer.addEventListener( 'progress', ( event ) => {

					if ( mode.value === 'gi' || event.stage !== 'rendering' ) return;

					sampleCount = event.samples.avg;
					showSamples();

				} );

			}

			tracer.maxSamples = Number( samples.value );

			const scene = new Scene();
			scene.background = environment ?? new Color( 0 );
			scene.environment = environment;
			scene.add( root.clone() );
			for ( const light of lights ) {

				const copy = light.clone();
				scene.add( copy, copy.target );

			}

			camera.updateMatrixWorld();
			referenceCamera.copy( camera );
			await tracer.setScene( scene, referenceCamera );

		} catch ( error ) {

			console.error( error );
			failed = true;
			if ( mode.value !== 'gi' ) status.textContent = 'Could not start the path-traced reference.';

		} finally {

			pending = false;

		}

	}

	return {
		get active() {

			return mode.value !== 'gi';

		},

		update( geometryKey = '' ) {

			if ( mode.value === 'gi' || pending || failed ) return;

			if ( ! isBeauty() ) {

				canvas.hidden = true;
				status.textContent = 'Select the beauty view to compare.';
				return;

			}

			const environment = getEnvironment?.() ?? null;
			root.updateWorldMatrix( true, true );
			const transforms = [];
			root.traverse( object => {

				if ( object.isMesh ) transforms.push( object.visible, ...object.matrixWorld.elements, object.instanceMatrix?.version );

			} );
			const lightKey = sceneLights.map( light => {

				light.updateWorldMatrix( true, false );
				light.target?.updateWorldMatrix( true, false );
				return [ light.visible, light.intensity, light.color.getHex(), ...light.matrixWorld.elements, ...( light.target?.matrixWorld.elements ?? [] ) ].join( ',' );

			} ).join( ';' );
			const key = lightKey + '/' + transforms.join( ',' ) + '/' + geometryKey;

			if ( key !== sceneKey ) {

				rebuild( key, environment );
				return;

			}

			if ( ! tracer?.scene ) return;

			camera.updateMatrixWorld();
			if ( ! camera.matrixWorld.equals( referenceCamera.matrixWorld ) || ! camera.projectionMatrix.equals( referenceCamera.projectionMatrix ) ) {

				referenceCamera.copy( camera );
				sampleCount = 0;
				canvas.hidden = true;
				status.textContent = 'Accumulating path-traced samples…';
				tracer.updateCamera();

			}

			const previousTarget = renderer.getCanvasTarget();
			previousTarget.getDrawingBufferSize( size );
			const width = size.x, height = size.y;
			previousTarget.getSize( size );

			if ( canvas.width !== width || canvas.height !== height ) {

				target.setPixelRatio( previousTarget.getPixelRatio() );
				target.setSize( size.x, size.y );
				sampleCount = 0;
				canvas.hidden = true;

			}

			renderer.setCanvasTarget( target );

			try {

				tracer.renderSample();
				if ( sampleCount > 0 ) {

					canvas.hidden = false;
					tracer.renderTo( null, { output: 'accumulated' } );

				}

			} finally {

				renderer.setCanvasTarget( previousTarget );

			}

		}
	};

}
