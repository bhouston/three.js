import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { makeStartupPage, validateMarks } from './fast-startup-breakdown-page.mjs';

test( 'pinned page is uniquely instrumented and drift is rejected', async () => {
 const source = await readFile( new URL( './fast-checkpoint-adapter.html', import.meta.url ), 'utf8' );
 const page = makeStartupPage( source );
 const moduleSource = page.split( '<script type="module">' )[ 1 ].split( '</script>' )[ 0 ];
 const check = spawnSync( process.execPath, [ '--check', '--input-type=module' ], { input: moduleSource, encoding: 'utf8' } );
 assert.equal( check.status, 0, check.stderr );
 for ( const name of [ 'initStart', 'volumeStart', 'adapterStart', 'adapterEnd', 'deviceStart', 'deviceEnd', 'shaderStart', 'shaderEnd', 'pipelineStart', 'pipelineEnd', 'initEnd', 'snapshotStart', 'mapStart', 'mapEnd', 'snapshotEnd' ] ) assert.equal( page.split( `window.__startupMarks.${ name }` ).length, 2 );
 assert.throws( () => makeStartupPage( source + ' ' ) );
} );
test( 'timing validator rejects missing, nonfinite, reordered and extra marks', () => {
 const names = [ 'initStart', 'volumeStart', 'adapterStart', 'adapterEnd', 'deviceStart', 'deviceEnd', 'shaderStart', 'shaderEnd', 'pipelineStart', 'pipelineEnd', 'initEnd', 'snapshotStart', 'mapStart', 'mapEnd', 'snapshotEnd' ];
 const marks = Object.fromEntries( names.map( ( name, i ) => [ name, i ] ) );
 assert.equal( Object.keys( validateMarks( marks ) ).length, 14 );
 assert.throws( () => validateMarks( { ...marks, mapEnd: NaN } ) );
 assert.throws( () => validateMarks( { ...marks, mapEnd: -1 } ) );
 assert.throws( () => validateMarks( { ...marks, extra: 1 } ) );
 const { mapEnd, ...missing } = marks; assert.equal( mapEnd, 13 ); assert.throws( () => validateMarks( missing ) );
} );
