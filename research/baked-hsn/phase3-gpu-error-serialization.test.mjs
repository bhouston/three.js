import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serializeGpuError } from './phase3-gpu-error-serialization.mjs';

test( 'preserves GPU compilation, nested AggregateError and cause across JSON', () => {
 const cause = new Error( 'line 23: reserved identifier' );
 const error = new AggregateError( [ new Error( 'WGSL compile failed', { cause } ), new Error( 'cleanup failed' ) ], 'GPU failed' );
 const actual = JSON.parse( JSON.stringify( serializeGpuError( error ) ) );
 assert.equal( actual.message, 'GPU failed' ); assert.equal( actual.errors[ 0 ].cause.message, 'line 23: reserved identifier' ); assert.equal( actual.errors[ 1 ].message, 'cleanup failed' );
} );
test( 'handles circular causes and thrown primitives', () => {
 const error = new Error( 'recursive' ); error.cause = error;
 assert.equal( serializeGpuError( error ).cause.name, 'Circular' ); assert.equal( serializeGpuError( 'failure' ).message, 'failure' );
} );
