import { record, out } from './record.js';
import { gallery } from './gallery.js';
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';

const base = process.env.HOME + '/Coding/.worktrees/';
const [ , , shot, preview ] = process.argv;

async function shoot( name, root, example, setup, seconds ) {

	const server = createServer( ( req, res ) => {

		const path = resolve( root, '.' + new URL( req.url, 'http://localhost' ).pathname );

		try {

			if ( ! path.startsWith( root + '/' ) ) throw new Error();
			if ( path.endsWith( 'favicon.ico' ) ) return res.writeHead( 204 ).end();
			const type = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }[ extname( path ) ];
			if ( type ) res.setHeader( 'Content-Type', type );
			let data = readFileSync( path );
			if ( example.endsWith( '.html' ) && path.endsWith( example ) ) {

				data = data.toString().replaceAll( '../build/three.webgpu.js', '../src/Three.WebGPU.js' )
					.replaceAll( '../build/three.tsl.js', '../src/Three.TSL.js' )
					.replace( /const loader = new GLTFLoader[^]*?const model = gltf.scene;|const \{ scene: model \} = await new GLTFLoader.*?;/, () => 'const model = (' + gallery.toString() + ')( THREE );' )
					.replace( 'renderer.setAnimationLoop( animate );', '' )
					.replace( 'controls.autoRotate = true;', 'controls.autoRotate = false;' )
					.replace( 'animate: true', 'animate: false' )
					.replace( 'controls.update( timer.getDelta() );', '' )
					.replace( 'await renderer.init();', `await renderer.init();
						window.gpu = renderer.backend.device?.adapterInfo?.vendor;` )
					.replace( 'window.addEventListener( \'resize\', onWindowResize );', setup );

				if ( name === 'gi' ) {

					// VXGI reads a regular shadow depth texture. Only the visible pass uses virtual pages.
					data = data.replace( 'clipmap.update( renderer, scene, camera );', `
						voxelSun.position.copy( dirLight.position );
						voxelSun.intensity = dirLight.intensity;
						voxelSun.visible = true;
						dirLight.visible = false;
						renderer.render( scene, camera );
						clipmap.update( renderer, scene, camera );
						voxelSun.visible = false;
						dirLight.visible = true;
					` ).replace( 'function animate( timestamp )', 'let voxelSun; function animate( timestamp )' );

				}

				if ( ! data.includes( 'window.frame =' ) || ( name === 'gi' || name === 'split' ) && ! data.includes( 'function gallery(' ) ) {

					throw new Error( 'Capture hook missing from ' + example );

				}

			}

			res.end( data );

		} catch {

			res.writeHead( 404 ).end();

		}

	} );

	await new Promise( done => server.listen( 0, '127.0.0.1', done ) );
	const browser = await puppeteer.launch( { channel: 'chrome', headless: false, args: [ '--disable-software-rasterizer' ] } );

	try {

		const page = await browser.newPage();
		await page.setViewport( { width: 1920, height: 1080 } );
		page.on( 'pageerror', error => console.error( error ) );
		page.on( 'console', msg => {

			if ( msg.type() === 'error' ) console.error( msg.text().slice( 0, 600 ) );

		} );
		await page.goto( 'http://127.0.0.1:' + server.address().port + '/' + example );
		await page.waitForFunction( 'window.frame !== undefined', { timeout: 120000 } );
		const vendor = await page.evaluate( () => window.gpu );
		console.log( name, vendor );
		if ( ! /(apple|amd|intel|nvidia|qualcomm)/i.test( vendor ) || /software|swiftshader|llvmpipe|lavapipe/i.test( vendor ) ) throw new Error( 'Hardware GPU required' );
		const render = async p => {

			const data = await page.evaluate( value => window.frame( value ), p );
			return Buffer.from( data.split( ',' )[ 1 ], 'base64' );

		};

		if ( preview ) {

			for ( const p of [ 0, 0.35, 0.65, 1 ] ) writeFileSync( out + '/' + name + p + '.jpg', await render( p ) );

		} else {

			await record( name, seconds, render );

		}

	} finally {

		await browser.close();
		server.close();

	}

}

const capture = `
	let first = true;
	window.frame = async p => {
`;
const finish = `
		const steps = first ? 48 : ${ shot === 'gi' ? ( preview ? 14 : 3 ) : 1 };
		for ( let i = 0; i < steps; i ++ ) {
			renderer._nodes.nodeFrame.update();
			animate( 1000 * p );
			if ( i + 1 === steps ) {
				first = false;
				return renderer.domElement.toDataURL( 'image/jpeg', 0.96 );
			}
			await renderer.backend.device.queue.onSubmittedWorkDone();
		}
	};`;

if ( shot === 'sun' ) await shoot( shot, base + 'virtual-sun-penumbra', 'examples/webgpu_shadowmap_virtual.html', `
	params.timeOfDay = 12;
	params.lamps = 0;
	updateLights();
	updateSun();
	sunRadius.value = 0.018;
	drone.scale.setScalar( 1.4 );
	const metal = new THREE.MeshStandardMaterial( { color: 0x243349, metalness: 0.32 } );
	const part = ( geometry, x, y, z ) => {
		const mesh = new THREE.Mesh( geometry, metal );
		mesh.position.set( x, y, z );
		mesh.castShadow = true;
		drone.add( mesh );
		return mesh;
	};
	const lens = part( new THREE.SphereGeometry( 0.105 ), 0, 0, 0.115 );
	lens.scale.y = 0.72;
	const motors = [];
	for ( const x of [ - 0.45, 0.45 ] ) {
		part( new THREE.BoxGeometry( 0.035, 0.045, 0.36 ), x * 0.36, - 0.093, 0 );
		for ( const z of [ - 0.45, 0.45 ] ) {
			part( new THREE.CylinderGeometry( 0.038, 0.032, 0.11 ), x, 0.034, z );
			motors.push( part( new THREE.BoxGeometry( 0.36, 0.016, 0.038 ), x, 0.09, z ) );
		}
	}
	${ capture }
	motors.forEach( ( motor, i ) => motor.rotation.y = p * 240 * ( i % 2 ? - 1 : 1 ) );
	const lift = THREE.MathUtils.smootherstep( p, 0.39, 0.77 );
	const height = 0.17 + 2.5 * lift;
	drone.position.set( 0, height, 4 );
	drone.rotation.y = p * 1.3;
	camera.position.set( - 2.3 + 2 * p, 2.5 + lift, 6.8 + 1.6 * lift );
	camera.lookAt( 0, 0.55 * height, 4 - 0.16 * height );
	${ finish }`, 15 );

if ( shot === 'gi' ) await shoot( shot, base + 'clipmaps-v3-gi', 'examples/webgpu_vxgi_sponza.html', `
	const { VirtualShadowNode } = await import( 'three/addons/tsl/shadows/VirtualShadowNode.js' );
	const { VirtualShadowPool } = await import( 'three/addons/tsl/shadows/VirtualShadowPool.js' );
	const { virtualSunShadowFilter } = await import( 'three/addons/tsl/shadows/VirtualSunShadowFilter.js' );
	const { uniform } = await import( 'three/tsl' );
	prePass.lighting = new THREE.Lighting();
	prePass.lighting.enabled = false;
	voxelSun = dirLight.clone();
	voxelSun.target = dirLight.target;
	voxelSun.visible = false;
	scene.add( voxelSun );
	const pool = new VirtualShadowPool( prePass, { maxPagesPerFrame: 1024 } );
	dirLight.shadow.shadowNode = new VirtualShadowNode( dirLight, pool, { movingBias: 0 } );
	dirLight.shadow.filterNode = virtualSunShadowFilter( dirLight.shadow.shadowNode, uniform( 0.012 ) );
	${ capture }
	giPass.giIntensity.value = 0.6 * THREE.MathUtils.smoothstep( p, 0.59, 0.67 );
	renderer.toneMappingExposure = 0.14;
	dirLight.intensity = 40;
	params.lightElevation = 53 + p * 11;
	updateLightPosition();
	camera.position.set( - 2.15 + p * 2.1, 2.6 - 0.6 * p, 6 - p * 1.4 );
	camera.lookAt( 0.35, 2, 0 );
	camera.updateMatrixWorld();
	${ finish }`, 14 );

if ( shot === 'street' ) await shoot( shot, base + 'virtual-sun-penumbra', 'examples/webgpu_shadowmap_virtual.html', `
	params.timeOfDay = 16.6;
	updateLights();
	updateSun();
	drone.visible = false;
	${ capture }
	camera.position.set( - 0.5, 5 + 15 * p, 16 - p * 15 );
	camera.lookAt( 2, 0, - 8 + p * 5 );
	${ finish }`, 6 );

if ( shot === 'terrain' || shot === 'overhead' || shot === 'particles' ) await shoot( shot, resolve( import.meta.dirname, '../..' ), 'utils/clipmaps-explainer/stage.html?' + shot, '', shot === 'terrain' ? 18 : shot === 'overhead' ? 16 : 20 );

if ( shot === 'split' ) await shoot( shot, base + 'split-radiance-cascades-voxel-clipmap', 'examples/webgpu_split_radiance_cascades_sponza.html', `
	${ capture }
	params.view = p > 0.18 && p < 0.76 ? 'cascade ' + Math.floor( ( p - 0.18 ) / 0.145 ) : 'final';
	params.exposure = params.view === 'final' ? 0.105 : 0.83;
	camera.position.set( - 0.05 - 2.6 * p, 2 + 1.85 * p, 4.6 + p * 6.2 );
	camera.lookAt( 0.35, 2, 0 );
	camera.updateMatrixWorld();
	${ finish }`, 18 );
