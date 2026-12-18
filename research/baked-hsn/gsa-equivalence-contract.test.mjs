import test from 'node:test';
import assert from 'node:assert/strict';
import { BACKEND_FILES, validateManifest, validateComparison } from './gsa-equivalence-contract.mjs';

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
