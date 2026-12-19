import test from 'node:test';
import assert from 'node:assert/strict';
import { compareWorkgroupRow, DELTA_TOLERANCE } from './phase3-workgroup-preflight-checks.mjs';
const epsilon = Math.fround( 2e-6 );
const row = delta => ( { delta, affected: 512, status: 0, accepted: delta < -epsilon } );
function nextNegative( x ) { const bits = new Uint32Array( new Float32Array( [ x ] ).buffer ); bits[ 0 ] ++; return new Float32Array( bits.buffer )[ 0 ]; }
test( 'boundary and adjacent f32 values require agreement in decisions, not bits', () => {
 const at = row( -epsilon ), beyond = row( nextNegative( -epsilon ) );
 assert.equal( at.accepted, false ); assert.equal( beyond.accepted, true );
 assert.throws( () => compareWorkgroupRow( at, beyond, epsilon ), /mismatch/ );
 assert.ok( compareWorkgroupRow( row( Math.fround( 1e-6 ) ), row( Math.fround( 1.1e-6 ) ), epsilon ) > 0 );
} );
test( 'corruption and tolerances fail closed', () => {
 const valid = row( 0 );
 assert.throws( () => compareWorkgroupRow( valid, row( Math.fround( DELTA_TOLERANCE * 2 ) ), epsilon ) );
 for ( const bad of [ { ...valid, status: 1 }, { ...valid, delta: NaN }, { ...valid, affected: 511 }, { ...valid, accepted: true } ] ) assert.throws( () => compareWorkgroupRow( valid, bad, epsilon ) );
} );
