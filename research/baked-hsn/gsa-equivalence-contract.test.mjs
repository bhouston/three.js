import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { Buffer } from 'node:buffer';
import { BACKEND_FILES, validateManifest, validateComparison, validateVolumeBytes, responseStatus, isPhysicalAdapter } from './gsa-equivalence-contract.mjs';

test( 'manifest must pin each and only each backend source file', () => {
 const good = Object.fromEntries( BACKEND_FILES.map( name => [ name, 'a'.repeat( 64 ) ] ) );
 assert.doesNotThrow( () => validateManifest( good ) );
 assert.throws( () => validateManifest( { ...good, extra: 'a'.repeat( 64 ) } ) );
 const missing = { ...good }; delete missing[ BACKEND_FILES[ 0 ] ]; assert.throws( () => validateManifest( missing ) );
 assert.throws( () => validateManifest( { ...good, [ BACKEND_FILES[ 0 ] ]: 'bogus' } ) );
} );

test( 'comparison rejects unfinished work, short reads, and unequal bits', () => {
 const a = { length: 512, hash: 'b'.repeat( 64 ) };
 const b = { ...a, step: 100, intervalSwaps: 0 };
 assert.doesNotThrow( () => validateComparison( a, b, 512, 100 ) );
 for ( const changed of [ { length: 511 }, { step: 99 }, { intervalSwaps: 1 }, { hash: 'c'.repeat( 64 ) } ] ) assert.throws( () => validateComparison( a, { ...b, ...changed }, 512, 100 ) );
} );

test( 'finalized backend manifest has the required hashes', () => {
 const manifest = JSON.parse( readFileSync( new URL( './gsa-equivalence-manifest-78a1fc5.json', import.meta.url ), 'utf8' ) );
 assert.doesNotThrow( () => validateManifest( manifest ) );
} );


test( 'adapter guard checks non-enumerable WebIDL-style properties', () => {
 class AdapterInfo {
  get vendor() { return 'nvidia'; }
  get architecture() { return 'pascal'; }
  get device() { return ''; }
  get description() { return 'hardware'; }
  get isFallbackAdapter() { return false; }
 }
 class SoftwareInfo extends AdapterInfo { get description() { return 'SwiftShader'; } }
 assert.equal( JSON.stringify( new SoftwareInfo() ), '{}' );
 assert.equal( isPhysicalAdapter( new AdapterInfo() ), true );
 assert.equal( isPhysicalAdapter( new SoftwareInfo() ), false );
 assert.equal( isPhysicalAdapter( { vendor: 'nvidia', isFallbackAdapter: undefined } ), false );
} );

test( 'source server handles favicon and rejects unknown routes', () => {
 assert.equal( responseStatus( '/favicon.ico', false ), 204 );
 assert.equal( responseStatus( '/', false ), 200 );
 assert.equal( responseStatus( '/backend/module.js', true ), 200 );
 assert.equal( responseStatus( '/backend/missing.js', false ), 404 );
} );

test( 'volume guard rejects nonfinite and out-of-range values', () => {
 const good = Buffer.alloc( 8 ); good.writeFloatLE( 0, 0 ); good.writeFloatLE( 1 - 2 ** - 24, 4 );
 assert.doesNotThrow( () => validateVolumeBytes( good, 8 ) );
 assert.throws( () => validateVolumeBytes( good.subarray( 0, 4 ), 8 ) );
 for ( const value of [ NaN, Infinity, -Infinity, -1, 1 ] ) {
  const bad = Buffer.from( good ); bad.writeFloatLE( value, 4 );
  assert.throws( () => validateVolumeBytes( bad, 8 ) );
 }
} );
