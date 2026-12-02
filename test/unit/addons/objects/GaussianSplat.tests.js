import { PerspectiveCamera, Raycaster, RenderTarget, Scene, Vector3 } from 'three';

import { GaussianSplat } from '../../../../examples/jsm/objects/GaussianSplat.js';
import { createGaussianSplatGeometry, createSplatColorArray } from '../../../../examples/jsm/utils/GaussianSplatUtils.js';
import { getSharedRenderer } from '../../src/nodes/tsl/gpu-test-utils.js';
import { packSphericalHarmonicsBand } from '../utils/GaussianSplatTestUtils.js';

// One opaque splat at the origin, large enough to cover the render target.
// Its base color lies outside [ 0, 1 ] in red and blue.
// Seen from +Z, the band-1 coefficients
// lower red by about 0.48 and raise blue by about 0.49. The splat is
// elliptical because a round one seen head-on is not drawn.
function createFloatColors( alpha = 1 ) {

	const colors = createSplatColorArray( 1, true );
	colors.set( [ 1.3, 0.5, - 0.3, alpha ] );
	return colors;

}

function createGeometry( colors = createFloatColors() ) {

	return createGaussianSplatGeometry(
		new Float32Array( [ 0, 0, 0 ] ),
		new Float32Array( [ 100, 0, 0, 64, 0, 100 ] ),
		colors,
		{ sh1: packSphericalHarmonicsBand( new Uint8Array( [ 128, 128, 128, 255, 128, 0, 128, 128, 128 ] ), 1, 1 ) }
	);

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Objects', () => {

		QUnit.module( 'GaussianSplat', () => {

			QUnit.test( 'uploads unclamped RGB and keeps alpha as a byte', ( assert ) => {

				const colors = createFloatColors( 51 / 255 );
				const splat = new GaussianSplat( createGeometry( colors ) );
				const buffers = splat._buffers;
				const raycaster = new Raycaster( new Vector3( 0, 0, 20 ), new Vector3( 0, 0, - 1 ) );

				assert.deepEqual( Array.from( buffers.centerAttribute.array ), [ 0, 0, 0, colors[ 0 ] ], 'center.w holds red' );
				assert.deepEqual( Array.from( buffers.covarianceBAttribute.array ), [ 0, 100, colors[ 1 ], colors[ 2 ] ], 'covarianceB.zw holds green and blue' );
				assert.strictEqual( buffers.colorAttribute.array[ 0 ], 0x33000000, 'alpha retains its byte value' );
				assert.strictEqual( raycaster.intersectObject( splat ).length, 1, 'raycasting includes the cutoff alpha byte' );

				const faintSplat = new GaussianSplat( createGeometry( createFloatColors( 50 / 255 ) ) );
				assert.strictEqual( raycaster.intersectObject( faintSplat ).length, 0, 'raycasting excludes the alpha byte below the cutoff' );

				const byteSplat = new GaussianSplat( createGeometry( new Uint8Array( [ 255, 128, 0, 51 ] ) ) );
				assert.strictEqual( byteSplat._buffers.colorAttribute.array[ 0 ], 0x330080ff, 'byte RGBA remains supported with SH bands' );

				splat.dispose();
				faintSplat.dispose();
				byteSplat.dispose();

			} );

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `adds the spherical harmonics to the unclamped base color [${ backend }]`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const splat = new GaussianSplat( createGeometry(), { autoSort: false } );
					const scene = new Scene();
					scene.add( splat );

					const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
					camera.position.z = 5;
					camera.updateMatrixWorld();

					const renderTarget = new RenderTarget( 16, 16 );

					splat.updateSort( renderer, camera );
					renderer.setRenderTarget( renderTarget );
					renderer.render( scene, camera );
					renderer.setRenderTarget( null );

					const pixel = await renderer.readRenderTargetPixelsAsync( renderTarget, 8, 8, 1, 1 );

					// Adding the bands to the clamped bytes would give about ( 131, 128, 125 ).
					assert.closeTo( pixel[ 0 ], 208, 4, 'red: 1.3 - 0.48' );
					assert.closeTo( pixel[ 1 ], 128, 4, 'green: 0.5' );
					assert.closeTo( pixel[ 2 ], 48, 4, 'blue: -0.3 + 0.49' );

					splat.dispose();
					renderTarget.dispose();

				} );

			}

		} );

	} );

} );
