import { makeFastCorrectnessPage } from './fast-single-budget-preflight-page.mjs';

const MARKERS = [
 [ 'const initialize = async () => {', 'initStart', 'after' ],
 [ 'const N = S * S * Z;', 'volumeStart', 'before' ],
 [ 'const adapter = await navigator.gpu.requestAdapter();', 'adapterStart', 'before' ],
 [ 'const adapterInfo = adapter?.info;', 'adapterEnd', 'before' ],
 [ 'const device = await adapter.requestDevice( timestampSupported ? { requiredFeatures: [ \'timestamp-query\' ] } : {} );', 'deviceStart', 'before' ],
 [ 'queueDevice = device;', 'deviceEnd', 'before' ],
 [ 'const module = device.createShaderModule( { code } );', 'shaderStart', 'before' ],
 [ 'const buf = ( data, usage ) => {', 'shaderEnd', 'before' ],
 [ 'const layout = device.createBindGroupLayout( { entries: [', 'pipelineStart', 'before' ],
 [ 'let suppression = 8, step = 0, intervalSwaps = 0;', 'pipelineEnd', 'before' ],
 [ 'return { advance, snapshot, device, timestampSupported, adapter:', 'initEnd', 'before' ],
 [ 'const read = device.createBuffer( { size: N * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } );', 'snapshotStart', 'before' ],
 [ 'await read.mapAsync( GPUMapMode.READ );', 'mapStart', 'before' ],
 [ 'const copy = new Float32Array( read.getMappedRange().slice( 0 ) );', 'mapEnd', 'before' ],
 [ 'read.unmap(); return { values: copy, step, suppression, intervalSwaps, size: S, depth: Z, initializer, rootSeed };', 'snapshotEnd', 'before' ]
];

export function makeStartupPage( source ) {
 let page = makeFastCorrectnessPage( source );
 for ( const [ needle, mark, position ] of MARKERS ) {
  if ( page.split( needle ).length !== 2 ) throw new Error( `Missing unique startup marker: ${ mark }` );
  const stamp = `window.__startupMarks.${ mark } = performance.now();`;
  page = page.replace( needle, position === 'after' ? needle + stamp : stamp + needle );
 }
 const needle = 'window.__ready = true;';
 return page.replace( needle, `window.runStartup = async () => {
 window.__startupMarks = {};
 const result = await window.runFASTCorrectness( 'initial', 2 );
 return { result, marks: window.__startupMarks };
};\n${ needle }` );
}

export function validateMarks( marks ) {
 const names = MARKERS.map( ( [ , name ] ) => name );
 if ( ! marks || Object.keys( marks ).length !== names.length || names.some( ( name, i ) => ! Number.isFinite( marks[ name ] ) || ( i && marks[ name ] < marks[ names[ i - 1 ] ] ) ) ) throw new Error( 'Invalid startup marks.' );
 return Object.fromEntries( names.slice( 1 ).map( ( name, i ) => [ `${ names[ i ] }To${ name }Ms`, marks[ name ] - marks[ names[ i ] ] ] ) );
}

