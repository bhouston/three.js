import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { verifyResult } from './gsa-single-budget-preflight.mjs';

test( 'full-volume transport is checked independently and malformed results fail closed', () => {
 const volume = Buffer.alloc( 128 * 128 * 32 * 4, 7 ), hash = crypto.createHash( 'sha256' ).update( volume ).digest( 'hex' );
 const row = { seed: 1, iterations: 2, bytes: volume.length, differingBytes: 0, originalSha256: hash, candidateSha256: hash,
  acceptanceClockIsSynthetic: true, originalDeviceDestroyed: true, candidateDeviceDestroyed: true, verificationFailureRejectedAndDeviceDestroyed: true,
  adapter: { vendor: 'nvidia', isFallbackAdapter: false }, checkpoints: [ { step: 0 }, { step: 1 }, { step: 2 } ], volumeBase64: volume.toString( 'base64' ) };
 assert.equal( verifyResult( row, 1 ).transportedVolumeSha256, hash );
 assert.throws( () => verifyResult( { ...row, volumeBase64: volume.subarray( 1 ).toString( 'base64' ) }, 1 ), /Transported/ );
 assert.throws( () => verifyResult( { ...row, differingBytes: 1 }, 1 ), /Invalid/ );
 assert.throws( () => verifyResult( { ...row, adapter: { vendor: 'nvidia', isFallbackAdapter: true } }, 1 ), /Physical/ );
 assert.throws( () => verifyResult( { ...row, verificationFailureRejectedAndDeviceDestroyed: false }, 1 ), /Invalid/ );
 assert.throws( () => verifyResult( { ...row, checkpoints: [ { step: 0 } ] }, 1 ), /checkpoints/ );
} );
