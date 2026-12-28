import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, extname } from 'node:path';

const { HOME, OUT = HOME + '/Coding/OpenSource/three.js-explainers/clipmaps' } = process.env;
mkdirSync( OUT, { recursive: true } );

async function shoot( name, root, example, setup, modes ) {

	const server = createServer( ( req, res ) => {

		const path = resolve( root, '.' + new URL( req.url, 'http://localhost' ).pathname );

		try {

			if ( ! path.startsWith( root + '/' ) ) throw new Error();
			const type = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }[ extname( path ) ];
			if ( type ) res.setHeader( 'Content-Type', type );
			let data = readFileSync( path );
			if ( path.endsWith( example ) ) {

				data = data.toString().replaceAll( '../build/three.webgpu.js', '../src/Three.WebGPU.js' )
					.replaceAll( '../build/three.tsl.js', '../src/Three.TSL.js' )
					.replace( 'renderer.setAnimationLoop( animate );', '' )
					.replace( 'controls.autoRotate = true;', 'controls.autoRotate = false;' )
					.replace( 'animate: true', 'animate: false' )
					.replace( 'await renderer.init();', `await renderer.init();
						window.gpu = renderer.backend.device?.adapterInfo?.vendor;` )
					.replace( 'window.addEventListener( \'resize\', onWindowResize );', setup );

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
		await page.setViewport( { width: 1280, height: 720 } );
		page.on( 'pageerror', error => console.error( error ) );
		page.on( 'console', msg => {

			if ( msg.type() === 'error' ) console.error( msg.text().slice( 0, 600 ) );

		} );
		await page.goto( 'http://127.0.0.1:' + server.address().port + '/examples/' + example );
		await page.waitForFunction( 'window.frame !== undefined', { timeout: 120000 } );
		const vendor = await page.evaluate( () => window.gpu );
		console.log( name, vendor );
		if ( ! /^(apple|amd|intel|nvidia|qualcomm)$/i.test( vendor ) ) throw new Error( 'Hardware GPU required' );
		for ( const [ label, mode ] of Object.entries( modes ) ) {

			const url = await page.evaluate( value => window.frame( value ), mode );
			writeFileSync( OUT + '/' + label + '.png', Buffer.from( url.split( ',' )[ 1 ], 'base64' ) );
			console.log( label );

		}

	} finally {

		await browser.close();
		server.close();

	}

}

const render = `
	for ( let i = 0; i < 48; i ++ ) {
		renderer._nodes.nodeFrame.update();
		animate( i * 16 );
		await renderer.backend.device.queue.onSubmittedWorkDone();
	}
	renderer._nodes.nodeFrame.update();
	animate( 800 );
	return renderer.domElement.toDataURL();
};`;

const base = HOME + '/Coding/.worktrees/';
if ( process.argv[ 2 ] !== 'gi' ) await shoot( 'sun', base + 'virtual-sun-penumbra', 'webgpu_shadowmap_virtual.html',
	'window.frame = async value => { sunRadius.value = value;' + render, { hard: 0, soft: 0.014 } );

if ( process.argv[ 2 ] !== 'sun' ) await shoot( 'gi', base + 'voxel-clipmap', 'webgpu_vxgi_sponza.html',
	'window.frame = async value => { params.output = value; updatePostprocessing();' + render, { direct: 3, bounce: 0, voxels: 4 } );
