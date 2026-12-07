// Run with PUPPETEER_EXECUTABLE_PATH=/path/to/Chrome node test/benchmarks/panel-gi.js
// --stage=reference|quality|single-bounce|timing|all --output=/tmp/panel-gi-study
// Run separately on an idle hardware GPU. The CPU reference can be cached between runs.
import puppeteer from 'puppeteer';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../../utils/server.js';
import { traceReference } from './panel-gi/reference.js';
import { replaceSource, sceneSelection, roomModule, scoreReference } from './gi-comparison/fixture.js';

const option = ( name, fallback ) => process.argv.find( value => value.startsWith( `--${ name }=` ) )?.slice( name.length + 3 ) ?? fallback;
const stage = option( 'stage', 'all' );
const output = resolve( option( 'output', '/tmp/panel-gi-study' ) );
const frames = Number( option( 'frames', 850 ) );
const stabilityFrames = Number( option( 'stability-frames', 0 ) );
const seconds = Number( option( 'seconds', 5 ) );
const rounds = Number( option( 'rounds', 2 ) );
const filter = option( 'cases', '' ).split( ',' ).filter( Boolean );
const room = JSON.parse( await readFile( new URL( './panel-gi/room.json', import.meta.url ), 'utf8' ) );
const singleBounce = stage === 'single-bounce';
const fixture = singleBounce ? { ...room, boxes: room.boxes.map( box => ( { ...box, albedo: [ 0, 0, 0 ] } ) ) } : room;
const referenceFile = resolve( output, singleBounce ? 'reference-single-bounce.json' : 'reference.json' );
const referenceSamples = singleBounce ? 8192 : 256;
const qualityWidth = 320, qualityHeight = 180;
const demo = '/examples/webgpu_panels_dynamic.html';

if ( ! [ 'reference', 'quality', 'single-bounce', 'timing', 'all' ].includes( stage ) ) throw new Error( 'Unknown benchmark stage.' );
if ( ! ( Number.isInteger( frames ) && frames > 0 && seconds > 0 && Number.isInteger( rounds ) && rounds > 0 ) ) throw new Error( 'Frame count, duration and round count must be positive.' );
if ( ! Number.isInteger( stabilityFrames ) || stabilityFrames < 0 || stabilityFrames === 1 ) throw new Error( 'Stability frame count must be zero or at least two.' );

const atlas = { label: 'atlas', params: { finalGather: false } };
const atlasNoSharing = { ...atlas, label: 'atlas-no-sharing', params: { ...atlas.params, atlasSampleSharing: 0 } };
const uniform = budget => ( { label: `uniform-${ budget / 1024 }k`, params: { adaptiveProbes: false, probeRayBudget: budget, screenTraces: false } } );
const adaptive = ( budget, screen = false ) => ( { label: `${ screen ? 'screen' : 'adaptive' }-${ budget / 1024 }k`, params: { adaptiveProbes: true, probeRayBudget: budget, screenTraces: screen } } );
const noHistory = [ 'return select( resetHistory, 1, frames.max( stableHistory ) );', 'return select( resetHistory, 1, 1 );' ];
const qualityCases = [
	atlas,
	atlasNoSharing,
	{ ...atlas, label: 'atlas-fine', edits: [[ 'TEXEL = 0.2', 'TEXEL = 0.1' ]] },
	uniform( 16384 ),
	adaptive( 16384 ),
	adaptive( 16384, true ),
	{ ...uniform( 65536 ), edits: [[ 'const PROBE_TILE = 16', 'const PROBE_TILE = 8' ]] },
	{ ...uniform( 16384 ), label: 'uniform-native-16k', params: { ...uniform( 16384 ).params, downsample: 0 } },
	{ ...uniform( 16384 ), label: 'uniform-no-history-16k', edits: [ noHistory ] },
	{ ...atlas, label: 'atlas-no-history', edits: [ noHistory ] },
];
const probeOnly = [
	[ 'const irradiance = cache.rgb', 'const probeCoverage = float( 0 ).toVar(); const irradiance = cache.rgb' ],
	[ 'irradiance.assign( mix( irradiance, sum.rgb.div( sum.a.max( 1e-6 ) ), sum.a.mul( 8 ).min( 1 ) ) );',
		'irradiance.assign( sum.rgb.div( sum.a.max( 1e-6 ) ) ); probeCoverage.assign( sum.a.mul( 8 ).min( 1 ) );' ],
	[ 'result.assign( vec4( irradiance, 1 ) );', 'result.assign( vec4( irradiance, probeCoverage ) );' ],
	[ 'vec4( gather.rgb.div( Math.PI ), 1 )', 'vec4( gather.rgb.div( Math.PI ), gather.a )' ],
];
const cosineProjection = [
	[ 'vec4( 0.282095, direction.mul( 0.488603 ) )', 'vec4( u, 0, 0, 0 )' ],
	[ 'vec4( Math.PI * 0.282095, normal.mul( Math.PI * 2 / 3 * 0.488603 ) )', 'vec4( 1, 0, 0, 0 )' ],
];
const defaultProbes = adaptive( 262144 );
const singleBounceCases = [
	atlas,
	atlasNoSharing,
	defaultProbes,
	{ ...defaultProbes, label: 'adaptive-cosine', edits: cosineProjection },
	{ ...defaultProbes, label: 'probes-only', edits: probeOnly, readCoverage: true },
	{ ...defaultProbes, label: 'probes-only-cosine', edits: [ ...probeOnly, ...cosineProjection ], readCoverage: true },
];
const timingCases = [ atlas, ...[ 65536, 262144 ].flatMap( budget => [ uniform( budget ), adaptive( budget ), adaptive( budget, true ) ] ) ];

await mkdir( output, { recursive: true } );
let reference;
if ( stage === 'reference' || stage === 'all' || stage === 'quality' || singleBounce ) {

	try {

		reference = JSON.parse( await readFile( referenceFile, 'utf8' ) );

	} catch ( error ) {

		if ( error.code !== 'ENOENT' ) throw error;

	}

	if ( reference?.samples !== referenceSamples || reference.width !== qualityWidth || reference.height !== qualityHeight ) {

		reference = traceReference( fixture, qualityWidth, qualityHeight, referenceSamples );
		await writeFile( referenceFile, JSON.stringify( reference ) );

	}

}

if ( stage !== 'reference' ) await run();

async function run() {

	const root = fileURLToPath( new URL( '../../', import.meta.url ) );
	const server = createServer( { root } );
	const source = await readFile( resolve( root, 'examples/webgpu_panels_dynamic.html' ), 'utf8' );
	await new Promise( resolve => server.listen( 0, '127.0.0.1', resolve ) );
	const origin = `http://127.0.0.1:${ server.address().port }`;
	let browser;

	try {

		browser = await puppeteer.launch( { headless: false, args: [ '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-software-rasterizer', '--disable-background-timer-throttling', '--disable-renderer-backgrounding' ] } );

		if ( stage === 'quality' || stage === 'all' ) await runCases( true, qualityCases, qualityWidth, qualityHeight );
		if ( singleBounce ) await runCases( true, singleBounceCases, qualityWidth, qualityHeight );
		if ( stage === 'timing' || stage === 'all' ) await runCases( false, timingCases, 1280, 720 );

	} finally {

		await browser?.close();
		server.close();

	}

	async function runCases( quality, cases, width, height ) {

		const results = {};
		const images = new Map();
		const resultFile = resolve( output, singleBounce ? 'single-bounce.json' : quality ? 'quality.json' : 'timing.json' );
		const receiverPixels = quality && stabilityFrames > 0 ? reference.surfaces.flatMap( ( surface, i ) => surface >= 0 && ! room.boxes[ surface ].emission ? [ i ] : [] ) : [];
		for ( const settings of cases ) {

			if ( filter.length && ! filter.includes( settings.label ) ) continue;
			console.log( 'Running', settings.label );
			const page = await browser.newPage();
			try {

				const errors = [];
				page.on( 'pageerror', error => errors.push( error.message ) );
				page.on( 'console', message => {

					if ( /GPUValidationError|GPUInternalError|THREE\.TSL:.*Error/i.test( message.text() ) ) errors.push( message.text() );

				} );
				await page.setViewport( { width, height, deviceScaleFactor: 1 } );
				await page.setRequestInterception( true );
				const html = patch( source, quality, settings );
				const url = origin + demo + ( quality ? '?scene=room' : '' );
				page.on( 'request', request => {

					if ( request.url() === url ) request.respond( { contentType: 'text/html', body: html } );
					else request.continue();

				} );
				await page.goto( url, { waitUntil: 'domcontentloaded' } );
				await page.waitForFunction( 'window.panelStudy !== undefined', { timeout: 60000 } );
				const readCoverage = settings.readCoverage === true;
				const result = await page.evaluate( measure, { quality, frames, seconds, rounds, width, height, stabilityFrames, receiverPixels, readCoverage } );
				if ( errors.length > 0 ) throw new Error( errors.join( '\n' ) );

				if ( quality ) {

					const { rgb, coverage } = result;
					result.error = scoreReference( rgb, reference, room.boxes );
					if ( singleBounce ) images.set( settings.label, { rgb, coverage } );
					const name = singleBounce ? `single-bounce-${ settings.label }` : settings.label;
					await writeFile( resolve( output, `${ name }-linear.json` ), JSON.stringify( { width, height, rgb, coverage } ) );
					delete result.rgb;
					delete result.coverage;

				} else {

					await page.addStyleTag( { content: 'body > :not(canvas) { visibility: hidden !important; }' } );
					await page.screenshot( { path: resolve( output, `${ settings.label }-sponza.png` ) } );

				}

				results[ settings.label ] = result;
				await writeFile( resultFile, JSON.stringify( results, null, 2 ) + '\n' );
				console.log( JSON.stringify( { label: settings.label, ...result } ) );

			} finally {

				await page.close();

			}

		}

		const coverage = images.get( 'probes-only' )?.coverage ?? images.get( 'probes-only-cosine' )?.coverage;
		if ( coverage ) {

			// Compare every case on the same receiver pixels where the unmodified gather would use probes alone.
			const mask = coverage.map( value => value >= 0.99 );
			for ( const [ label, { rgb } ] of images ) {

				const result = results[ label ];
				result.errorOnFullProbeCoverage = scoreReference( rgb, reference, room.boxes, mask );
				result.fullProbeCoverage = Object.fromEntries( [ 'Interior', 'Edges' ].map( region => [
					region, ( result.errorOnFullProbeCoverage[ region ]?.pixels ?? 0 ) / result.error[ region ].pixels
				] ) );

			}

			await writeFile( resultFile, JSON.stringify( results, null, 2 ) + '\n' );

		}

	}

}

function patch( source, quality, { params, edits = [] } ) {

	const load = 'panelRoot = await loadGIScene( preset );';
	const replacements = [
		[ 'renderer.setAnimationLoop( animate );', 'window.panelStudy = { renderer, animate, THREE };' ],
		[ 'const detailCounter = new THREE.StorageBufferAttribute', `window.readStudyProbes = async () => {
			if ( ! finalGather.value ) return { primary: 0, detail: 0, rays: 0 };
			const tile = probeTile.value;
			const count = Math.ceil( screenSize.value.x / tile ) * Math.ceil( screenSize.value.y / tile );
			const data = new Float32Array( await renderer.getArrayBufferAsync( probeAttribute, null, 0, ( adaptive.value ? 2 : 1 ) * count * 80 ) );
			let primary = 0, detail = 0;
			for ( let i = 0; i < data.length; i += 20 ) {
				if ( data[ i + 3 ] <= 0 ) continue;
				if ( i / 20 < count ) primary++; else detail++;
			}
			return { primary, detail, tile, rays: ( primary + detail ) * RAYS_PER_PROBE };
		};
		const detailCounter = new THREE.StorageBufferAttribute` ],
		...edits,
	];

	if ( quality ) {

		replacements.push(
			[ sceneSelection, sceneSelection + roomModule( fixture ) ],
			[ 'pipeline = renderPipeline = new THREE.RenderPipeline( renderer );', 'pipeline = renderPipeline = new THREE.RenderPipeline( renderer ); pipeline.outputColorTransform = false;' ],
		);

	}

	const settings = singleBounce ? { ...params } : { atlasUpdateBudget: 0, ...params };
	if ( quality ) settings.view = 'Irradiance';
	replacements.push( [ load, `Object.assign( params, ${ JSON.stringify( settings ) } ); ${ quality ? 'panelRoot = createLightingRoom();' : load }` ] );

	const html = source.replaceAll( '../build/three.webgpu.js', '../src/Three.WebGPU.js' ).replaceAll( '../build/three.tsl.js', '../src/Three.TSL.js' );
	return replaceSource( html, replacements );

}

async function measure( { quality, frames, seconds, rounds, width, height, stabilityFrames, receiverPixels, readCoverage } ) {

	const { renderer, animate, THREE } = window.panelStudy;
	const device = renderer.backend.device;
	const { vendor, architecture, description, isFallbackAdapter } = device?.adapterInfo ?? {};
	if ( ! vendor || isFallbackAdapter || /swiftshader|llvmpipe|lavapipe|software/i.test( `${ vendor } ${ architecture } ${ description }` ) ) throw new Error( 'Hardware WebGPU is required.' );
	const errors = [];
	device.addEventListener( 'uncapturederror', event => errors.push( event.error.message ) );
	device.pushErrorScope( 'validation' );

	let frame = 0;
	const batchSize = 4;
	const batch = async () => {

		for ( let i = 0; i < batchSize; i ++ ) render();
		await device.queue.onSubmittedWorkDone();

	};

	function render() {

		renderer.info.reset();
		renderer._nodes.nodeFrame.update();
		renderer.info.frame = renderer._nodes.nodeFrame.frameId;
		animate( frame ++ * ( 1000 / 60 ) );

	}

	const result = { adapter: { vendor, architecture, description }, width, height };
	if ( quality ) {

		while ( frame + batchSize < frames ) await batch();
		while ( frame < frames - 1 ) render();
		const target = new THREE.RenderTarget( width, height, { type: THREE.HalfFloatType, depthBuffer: false } );
		renderer.setRenderTarget( target );
		render();
		await device.queue.onSubmittedWorkDone();

		const pixels = await renderer.readRenderTargetPixelsAsync( target, 0, 0, width, height );
		result.frames = frame;
		result.probes = await window.readStudyProbes();
		result.rgb = [];
		if ( readCoverage ) result.coverage = [];

		for ( let i = 0; i < pixels.length; i += 4 ) {

			for ( let c = 0; c < 3; c ++ ) result.rgb.push( THREE.DataUtils.fromHalfFloat( pixels[ i + c ] ) );
			if ( readCoverage ) result.coverage.push( THREE.DataUtils.fromHalfFloat( pixels[ i + 3 ] ) );

		}

		if ( receiverPixels.length > 0 ) {

			let previous = pixels, delta = 0, signal = 0;
			for ( let i = 1; i < stabilityFrames; i ++ ) {

				render();
				await device.queue.onSubmittedWorkDone();
				const current = await renderer.readRenderTargetPixelsAsync( target, 0, 0, width, height );

				for ( const pixel of receiverPixels ) {

					for ( let channel = 0; channel < 3; channel ++ ) {

						const index = pixel * 4 + channel;
						const a = THREE.DataUtils.fromHalfFloat( previous[ index ] );
						const b = THREE.DataUtils.fromHalfFloat( current[ index ] );
						delta += Math.abs( b - a );
						signal += ( Math.abs( a ) + Math.abs( b ) ) * 0.5;

					}

				}

				previous = current;

			}

			result.stability = { frames: stabilityFrames, pixels: receiverPixels.length, normalizedFrameDelta: signal > 0 ? delta / signal : null };

		}

		renderer.setRenderTarget( null );
		target.dispose();

	} else {

		const warmupEnd = performance.now() + 4000;
		do {

			await batch();

		} while ( performance.now() < warmupEnd );

		result.timings = [];
		for ( let round = 0; round < rounds; round ++ ) {

			const start = performance.now();
			let completed = 0;
			do {

				await batch();
				completed += batchSize;

			} while ( performance.now() - start < seconds * 1000 );

			const elapsed = performance.now() - start;
			result.timings.push( { completed, seconds: elapsed / 1000, fps: 1000 * completed / elapsed, impliedMs: elapsed / completed } );

		}

	}

	if ( ! quality ) result.probes = await window.readStudyProbes();
	const error = await device.popErrorScope();
	if ( error ) errors.push( error.message );
	if ( errors.length ) throw new Error( errors.join( '\n' ) );
	return result;

}
