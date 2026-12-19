import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { SINGLE_BUDGET_APPROVED, PINNED_SOURCES, checkSource, checkRequest, checkResult, hash } from './fast-single-budget-transport.mjs';

test( 'all immutable source pins match and fail on modification', async () => {
 for ( const name of Object.keys( PINNED_SOURCES ) ) {
  const text = await readFile( new URL( name, import.meta.url ), 'utf8' );
  assert.doesNotThrow( () => checkSource( name, text ) );
  assert.throws( () => checkSource( name, text + 'x' ), /Unreviewed/ );
 }
 assert.throws( () => checkSource( 'unexpected', '' ), /Unreviewed/ );
 assert.equal( SINGLE_BUDGET_APPROVED, false );
} );

test( 'development split and budget are strictly constrained', () => {
 assert.doesNotThrow( () => checkRequest( 'hsn', 1, 100 ) );
 for ( const args of [ [ 'hsn', 5, 100 ], [ 'hsn', 1, 11 ], [ 'other', 1, 100 ] ] ) assert.throws( () => checkRequest( ...args ) );
} );

test( 'validates complete transport, hardware and late null behavior', () => {
 const bytes = Buffer.alloc( 128 * 128 * 32 * 4 );
 const data = { optimizerSeed: 0x9e3779b9, adapter: { vendor: 'nvidia', architecture: 'pascal', isFallbackAdapter: false }, budgetMs: 10, thresholdMs: 8, acceptedMs: 9, late: false,
  checkpoints: [ { step: 0, completedMs: 4 }, { step: 1, completedMs: 8 } ], result: { step: 1, completedMs: 8, base64: bytes.toString( 'base64' ) } };
 assert.throws( () => checkResult( { ...data, optimizerSeed: 0 }, 10, 1 ), /Optimizer seed mismatch/ );
 const checked = checkResult( data, 10, 1 ); assert.equal( checked.sha256, hash( bytes ) ); assert.equal( checked.bytes.length, bytes.length ); assert.equal( checked.metadata.result.base64, undefined );
 assert.throws( () => checkResult( { ...data, adapter: { ...data.adapter, isFallbackAdapter: true } }, 10, 1 ), /adapter/ );
 assert.throws( () => checkResult( { ...data, checkpoints: [ { step: 0, completedMs: 8 }, { step: 1, completedMs: 9 } ] }, 10, 1 ), /sequence/ );
 assert.throws( () => checkResult( { ...data, result: { ...data.result, base64: 'AA==' } }, 10, 1 ), /encoding/ );
 bytes.writeFloatLE( NaN, 0 ); assert.throws( () => checkResult( { ...data, result: { ...data.result, base64: bytes.toString( 'base64' ) } }, 10, 1 ), /value/ );
 const late = { ...data, acceptedMs: 11, late: true, result: null }; assert.equal( checkResult( late, 10, 1 ).bytes, null );
 assert.throws( () => checkResult( { ...late, result: data.result }, 10, 1 ), /Late/ );
} );
