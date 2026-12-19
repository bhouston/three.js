// Research adapter for three-gsa 37cfff66b5ed62111ee1518ca8871534a5fa696b.
// MIT and EA BSD-3-Clause; see GSA-LICENSE.txt, GSA-FAST-LICENSE.txt and GSA-NOTICES.md.
import { createKernel } from './gsa-kernel.js';
import { createShader } from './gsa-shader.js';

const SOURCE_HASHES = {
	'gsa-kernel.js': 'e4c0786260e5f7687e858b47671af14a042e6492769abfabdadb2570449a3c34',
	'gsa-shader.js': '0cad22f55903e80deb3fc6f47879fa5f7e942e36607a5962ecccd4fd2f445c31'
};

export async function verifyGsaModules() {

	for ( const [ name, expected ] of Object.entries( SOURCE_HASHES ) ) {

		const response = await fetch( new URL( name, import.meta.url ), { cache: 'no-store' } );
		if ( ! response.ok ) throw new Error( `Cannot load ${ name }` );
		const text = ( await response.text() ).replace( /\r\n/g, '\n' );
		const digest = await crypto.subtle.digest( 'SHA-256', new TextEncoder().encode( text ) );
		const actual = Array.from( new Uint8Array( digest ), x => x.toString( 16 ).padStart( 2, '0' ) ).join( '' );
		if ( actual !== expected ) throw new Error( `Unexpected GSA module: ${ name }` );

	}

}

/** Create a backend for runGsaCheckpoints; no quality claims or held-out seeds. */
export async function openGsaBackend( register, { size = 128, depth = 32, seed = 1 } = {} ) {

	if ( ! [ 8, 32, 128 ].includes( size ) || ! [ 2, 4, 32 ].includes( depth ) || ! [ 1, 2, 3, 4 ].includes( seed ) ) throw new RangeError( 'Unsupported development dimensions or seed.' );
	await verifyGsaModules();
	const adapter = await navigator.gpu?.requestAdapter( { powerPreference: 'high-performance' } );
	const info = adapter?.info;
	if ( ! info || info.isFallbackAdapter !== false || ! /nvidia|amd|intel|apple/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical GPU adapter required.' );
	const gpu = await adapter.requestDevice();
	const buffers = [];
	let scopeCount = 0, lost, uncaptured;
	const onUncaptured = event => {

		uncaptured ||= event.error || new Error( 'Uncaptured WebGPU error' );

	};

	const backend = { queue: gpu.queue, gpuTimingAvailable: false, adapter: { vendor: info.vendor, architecture: info.architecture, isFallbackAdapter: info.isFallbackAdapter },
		close: async () => {

			let failure, failed = false;
			const remember = error => {

				if ( ! failed ) {

					failure = error; failed = true;

				}

			};

			while ( scopeCount > 0 ) {

				try {

					const error = await gpu.popErrorScope();
					if ( error ) remember( new Error( `WebGPU error: ${ error.message }` ) );

				} catch ( error ) {

					remember( error );

				}

				scopeCount --;

			}

			if ( uncaptured ) remember( new Error( `Uncaptured WebGPU error: ${ uncaptured.message }` ) );
			if ( lost ) remember( new Error( `GPU device lost: ${ lost.message }` ) );
			for ( const buffer of buffers ) {

				try {

					buffer.destroy();

				} catch ( error ) {

					remember( error );

				}

			}

			try {

				gpu.removeEventListener( 'uncapturederror', onUncaptured );

			} catch ( error ) {

				remember( error );

			}

			try {

				gpu.destroy();

			} catch ( error ) {

				remember( error );

			}

			if ( failed ) throw failure;

		} };
	try {

		register( backend );

	} catch ( error ) {

		try {

			gpu.destroy();

		} catch { /* preserve registration failure */ }

		throw error;

	}

	gpu.addEventListener( 'uncapturederror', onUncaptured );
	for ( const filter of [ 'validation', 'out-of-memory', 'internal' ] ) {

		gpu.pushErrorScope( filter ); scopeCount ++;

	}

	gpu.lost.then( value => {

		if ( value.reason !== 'destroyed' ) lost = value;

	} );
	const N = size * size * depth;
	if ( N * 4 > gpu.limits.maxStorageBufferBindingSize || N * 4 > gpu.limits.maxBufferSize ) throw new RangeError( 'Volume exceeds GPU limits.' );
	let state = seed;
	const rand = () => ( state = ( state * 1664525 + 1013904223 ) >>> 0, state / 4294967296 );
	const values = new Float32Array( N );
	for ( let pixel = 0; pixel < size * size; pixel ++ ) {

		const perm = Array.from( { length: depth }, ( _, i ) => i );
		for ( let z = depth - 1; z > 0; z -- ) {

			const j = Math.floor( rand() * ( z + 1 ) ); [ perm[ z ], perm[ j ] ] = [ perm[ j ], perm[ z ] ];

		}

		for ( let z = 0; z < depth; z ++ ) values[ z * size * size + pixel ] = Math.min( ( perm[ z ] + rand() ) / depth, 1 - 2 ** - 24 );

	}

	const { fs, weights, taps } = createKernel( depth );
	const wx = size >= 32 ? 32 : 8, wy = size >= 32 ? 2 : 8;
	const module = gpu.createShaderModule( { code: createShader( size, depth, fs, wx, wy ) } );
	const messages = ( await module.getCompilationInfo() ).messages.filter( message => message.type === 'error' );
	if ( messages.length ) throw new Error( messages.map( message => message.message ).join( '\n' ) );
	const buffer = ( length, usage ) => {

		const out = gpu.createBuffer( { size: Math.max( 16, length ), usage } ); buffers.push( out ); return out;

	};

	const upload = ( data, usage ) => {

		const out = buffer( data.byteLength, usage | GPUBufferUsage.COPY_DST ); gpu.queue.writeBuffer( out, 0, data ); return out;

	};

	const volume = upload( values, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC );
	const delta = buffer( N * 4, GPUBufferUsage.STORAGE );
	const tapBuf = upload( taps, GPUBufferUsage.STORAGE ), weightsBuf = upload( weights, GPUBufferUsage.STORAGE );
	const params = buffer( 100 * 256, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST );
	const swaps = buffer( 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST );
	const readSwaps = buffer( 4, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST );
	const readVolume = buffer( N * 4, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST );
	const layout = gpu.createBindGroupLayout( { entries: [
		{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
		{ binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
		{ binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
		{ binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
		{ binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 32 } },
		{ binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }
	] } );
	const pipelineLayout = gpu.createPipelineLayout( { bindGroupLayouts: [ layout ] } );
	const [ loss, swap ] = await Promise.all( [ 'loss', 'swap' ].map( entryPoint => gpu.createComputePipelineAsync( { layout: pipelineLayout, compute: { module, entryPoint } } ) ) );
	const group = gpu.createBindGroup( { layout, entries: [ volume, delta, tapBuf, weightsBuf, params, swaps ].map( ( resource, binding ) => ( { binding, resource: binding === 4 ? { buffer: resource, size: 32 } : { buffer: resource } } ) ) } );
	backend.submit = async ( { step, count, suppression } ) => {

		if ( lost ) throw new Error( 'GPU device lost.' );
		const data = new Uint32Array( 100 * 256 / 4 );
		for ( let b = 0; b < count; b ++ ) {

			const offset = b * 256 / 4;
			for ( let k = 0; k < 4; k ++ ) data[ offset + k ] = Math.floor( rand() * 4294967296 ) >>> 0;
			data[ offset + 4 ] = step + b; data[ offset + 5 ] = suppression; data[ offset + 6 ] = taps.length / 4;

		}

		gpu.queue.writeBuffer( params, 0, data ); gpu.queue.writeBuffer( swaps, 0, new Uint32Array( [ 0 ] ) );
		const encoder = gpu.createCommandEncoder();
		for ( let b = 0; b < count; b ++ ) {

			const pass = encoder.beginComputePass(); pass.setBindGroup( 0, group, [ b * 256 ] );
			pass.setPipeline( loss ); pass.dispatchWorkgroups( size / wx, size / wy, depth );
			pass.setPipeline( swap ); pass.dispatchWorkgroups( size / wx, size / wy, depth ); pass.end();

		}

		encoder.copyBufferToBuffer( swaps, 0, readSwaps, 0, 4 ); gpu.queue.submit( [ encoder.finish() ] );
		await readSwaps.mapAsync( GPUMapMode.READ );
		try {

			return { swaps: new Uint32Array( readSwaps.getMappedRange() )[ 0 ], gpuMs: null };

		} finally {

			readSwaps.unmap();

		}

	};

	backend.snapshot = async () => {

		if ( lost ) throw new Error( 'GPU device lost.' );
		const encoder = gpu.createCommandEncoder(); encoder.copyBufferToBuffer( volume, 0, readVolume, 0, N * 4 ); gpu.queue.submit( [ encoder.finish() ] );
		await readVolume.mapAsync( GPUMapMode.READ );
		try {

			return new Float32Array( readVolume.getMappedRange().slice( 0 ) );

		} finally {

			readVolume.unmap();

		}

	};

	return backend;

}
