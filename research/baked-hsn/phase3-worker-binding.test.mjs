import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { bindWorkerArtifact, checkIdentity, hash } from './phase3-development-contract.mjs';

const identity = checkIdentity( 64, 1, 0, 1 ), manifest = 'a'.repeat( 64 );
const fixture = () => ( { status: 'complete', scope: 'Phase 3 development artifact; CPU replay and invariants, not FAST parity or production bake timing', workerWallMsBeforeReport: 1, identity, raw: { adapter: { vendor: 'nvidia', architecture: 'pascal', isFallbackAdapter: false }, requestCount: 1, destroyCount: 1 }, validation: { replayPassed: true, colorAuditPassed: true }, details: { manifestSha256: manifest } } );
const bytes = obj => Buffer.from( JSON.stringify( obj ) );

test( 'binds the complete worker byte sequence and detects later alteration', () => {
 const original = bytes( fixture() ), digest = bindWorkerArtifact( original, identity, manifest );
 assert.equal( digest, hash( original ) );
 const altered = Buffer.concat( [ original, Buffer.from( ' ' ) ] );
 assert.notEqual( hash( altered ), digest );
 assert.equal( bindWorkerArtifact( altered, identity, manifest ), hash( altered ) );
} );

test( 'refuses invalid, truncated, mismatched and unsuccessful worker reports', () => {
 const invalid = fixture(); invalid.failure = null; assert.throws( () => bindWorkerArtifact( bytes( invalid ), identity, manifest ), /inconsistent/ );
 const obj = fixture(); obj.raw.destroyCount = 0;
 assert.throws( () => bindWorkerArtifact( bytes( obj ), identity, manifest ), /teardown/ );
 assert.throws( () => bindWorkerArtifact( Buffer.from( '{' ), identity, manifest ), SyntaxError );
 assert.throws( () => bindWorkerArtifact( bytes( fixture() ), { ...identity, seed: 2 }, manifest ), /inconsistent/ );
 assert.throws( () => bindWorkerArtifact( bytes( fixture() ), identity, 'b'.repeat( 64 ) ), /provenance/ );
} );
