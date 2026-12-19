import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFastDeviceMonitor } from './fast-gpu-monitor.mjs';

function fixture( fail = '' ) {
 const events = []; let uncaptured, lose;
 const device = { queue: { async onSubmittedWorkDone() { events.push( 'drain' ); if ( fail === 'drain' ) throw new Error( 'drain failed' ); } },
  pushErrorScope( label ) { events.push( `push:${label}` ); if ( fail === 'push' && label === 'validation' ) throw new Error( 'push failed' ); },
  async popErrorScope() { events.push( 'pop' ); return fail === 'scope' && events.filter( e => e === 'pop' ).length === 2 ? { message: 'out of memory' } : null; },
  addEventListener( name, listener ) { uncaptured = listener; events.push( 'listen' ); }, removeEventListener() { events.push( 'unlisten' ); },
  lost: new Promise( resolve => { lose = resolve; } ) };
 return { device, events, fire: () => uncaptured( { error: { message: 'uncaptured' } } ), lose: () => lose( { message: 'lost' } ) };
}

test( 'all scope kinds are popped before verification and listener is removed', async () => {
 const h = fixture(), monitor = makeFastDeviceMonitor( h.device ); monitor.start(); await monitor.finish();
 assert.deepEqual( h.events, [ 'listen', 'push:internal', 'push:out-of-memory', 'push:validation', 'drain', 'pop', 'pop', 'pop', 'unlisten' ] );
} );
test( 'drain, scope and partially-opened setup failures do not skip later cleanup', async () => {
 for ( const kind of [ 'drain', 'scope', 'push' ] ) {
  const h = fixture( kind ), monitor = makeFastDeviceMonitor( h.device );
  if ( kind === 'push' ) assert.throws( () => monitor.start(), /push failed/ ); else monitor.start();
  if ( kind === 'push' ) await monitor.finish(); else await assert.rejects( monitor.finish(), /failed|memory/ );
  assert.equal( h.events.filter( e => e === 'pop' ).length, kind === 'push' ? 2 : 3 ); assert.equal( h.events.at( -1 ), 'unlisten' );
 }
} );
test( 'uncaptured errors and loss invalidate output and still close scopes', async () => {
 for ( const type of [ 'fire', 'lose' ] ) {
  const h = fixture(), monitor = makeFastDeviceMonitor( h.device ); monitor.start(); h[ type ](); await Promise.resolve();
  assert.throws( () => monitor.check(), /uncaptured|lost/ );
  await assert.rejects( monitor.finish(), /uncaptured|lost/ );
  assert.equal( h.events.filter( e => e === 'pop' ).length, 3 );
 }
} );
