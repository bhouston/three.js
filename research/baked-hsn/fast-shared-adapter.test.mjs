import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { makeSharedFastFactorySource } from './fast-shared-factory-source.mjs';
import { openSharedFast } from './fast-shared-adapter.mjs';
const adapter = { info: { vendor: 'nvidia', architecture: 'pascal', isFallbackAdapter: false } };
function mockDevice() {
 const events = [], pending = new Promise( () => {} );
 const device = { queue: { onSubmittedWorkDone: async () => events.push( 'drain' ) }, lost: pending,
  pushErrorScope: x => events.push( `push:${ x }` ), popErrorScope: async () => { events.push( 'pop' ); return null; },
  addEventListener: () => events.push( 'listen' ), removeEventListener: () => events.push( 'unlisten' ), destroy: () => events.push( 'DEVICE DESTROYED' ) };
 return { device, events };
}
test( 'generated pinned factory parses and tracks all buffer/query constructors', async () => {
 const original = await readFile( new URL( './fast-checkpoint-adapter.html', import.meta.url ), 'utf8' ), code = makeSharedFastFactorySource( original );
 const syntax = spawnSync( process.execPath, [ '--check', '--input-type=module' ], { input: code, encoding: 'utf8' } );
 assert.equal( syntax.status, 0, syntax.stderr );
 assert.equal( ( code.match( /device\.createBuffer\(/g ) || [] ).length, 1 );
 assert.equal( ( code.match( /device\.createQuerySet\(/g ) || [] ).length, 1 );
 assert.match( code, /seed = optimizerSeedForRoot\( rootSeed \)/ );
 assert.doesNotMatch( code, /device\.destroy\(/ );
 assert.throws( () => makeSharedFastFactorySource( original + ' ' ) );
} );
test( 'owned resources close without destroying device, and concurrent use is rejected', async () => {
 const { device, events } = mockDevice(); let count = 0;
 const factory = async ( { track } ) => { track( { destroy: () => count ++ } ); return { device, advance: async () => 1, snapshot: async () => 2 }; };
 const options = { device, adapter, initializer: 'hsn', root: 1, factory }, session = await openSharedFast( options );
 await assert.rejects( openSharedFast( options ), /already in use/ );
 assert.equal( await session.snapshot(), 2 ); await session.close(); await session.close();
 assert.equal( count, 1 ); assert.equal( events.filter( x => x === 'pop' ).length, 3 ); assert.ok( ! events.includes( 'DEVICE DESTROYED' ) );
 await assert.rejects( session.advance(), /closed/ );
 const again = await openSharedFast( options ); await again.close(); assert.equal( count, 2 );
} );
test( 'partial initialization and scope errors release resources without destroying device', async () => {
 const { device, events } = mockDevice(); let count = 0;
 const factory = async ( { track } ) => { track( { destroy: () => count ++ } ); throw new Error( 'setup failed' ); };
 await assert.rejects( openSharedFast( { device, adapter, initializer: 'white', root: 2, factory } ), /setup failed/ );
 assert.equal( count, 1 ); assert.equal( events.filter( x => x === 'pop' ).length, 3 ); assert.ok( ! events.includes( 'DEVICE DESTROYED' ) );
} );
test( 'scope error still destroys owned resources and releases exclusivity', async () => {
 const { device } = mockDevice(); let count = 0, pops = 0;
 device.popErrorScope = async () => ++ pops === 1 ? { message: 'invalid' } : null;
 const factory = async ( { track } ) => { track( { destroy: () => count ++ } ); return { device, advance: async () => {}, snapshot: async () => {} }; };
 const options = { device, adapter, initializer: 'stratified', root: 1, factory };
 const session = await openSharedFast( options ); await assert.rejects( session.close(), /cleanup failed/ );
 assert.equal( count, 1 ); assert.equal( pops, 3 ); const again = await openSharedFast( options ); await again.close();
} );
test( 'concurrent operations reject, both close calls wait for the active operation and cleanup', async () => {
 const { device, events } = mockDevice(); let releaseWork, releaseDrain, destroyed = false;
 const work = new Promise( resolve => { releaseWork = resolve; } ), drain = new Promise( resolve => { releaseDrain = resolve; } );
 device.queue.onSubmittedWorkDone = async () => { events.push( 'drain' ); await drain; };
 const factory = async ( { track } ) => { track( { destroy: () => { destroyed = true; } } ); return { device, advance: () => work, snapshot: async () => 2 }; };
 const options = { device, adapter, initializer: 'hsn', root: 1, factory }, session = await openSharedFast( options ), pending = session.advance();
 await assert.rejects( session.snapshot(), /already running/ );
 const first = session.close(), second = session.close(); assert.strictEqual( first, second );
 await assert.rejects( session.advance(), /closed/ ); await assert.rejects( openSharedFast( options ), /already in use/ );
 assert.equal( destroyed, false ); releaseWork( 3 ); assert.equal( await pending, 3 ); await Promise.resolve(); assert.equal( destroyed, false );
 releaseDrain(); await Promise.all( [ first, second ] ); assert.equal( destroyed, true ); assert.ok( ! events.includes( 'DEVICE DESTROYED' ) );
} );
test( 'repeated close observes the same cleanup failure', async () => {
 const { device } = mockDevice(); device.popErrorScope = async () => ( { message: 'bad scope' } );
 const factory = async () => ( { device, advance: async () => {}, snapshot: async () => {} } );
 const session = await openSharedFast( { device, adapter, initializer: 'hsn', root: 1, factory } );
 const a = session.close(), b = session.close(); assert.strictEqual( a, b );
 await assert.rejects( a, /cleanup failed/ ); await assert.rejects( b, /cleanup failed/ ); await assert.rejects( session.close(), /cleanup failed/ );
} );
