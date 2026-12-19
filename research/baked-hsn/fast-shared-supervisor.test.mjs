import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout } from 'node:timers';
import { makeSchedule, runMatrix, invokeJob, checkSources } from './fast-shared-supervisor.mjs';
const tmp = () => fs.mkdtempSync( path.join( os.tmpdir(), 'shared-fast-test-' ) );
const cfg = output => ( { output, chrome: 'chrome', puppeteer: 'puppeteer', conditions: 'test', timeoutMs: 1000 } );
test( '24 identities use reviewed exact references and fixed steps', () => {
 const rows = makeSchedule(); assert.equal( rows.length, 24 ); assert.equal( new Set( rows.map( r => `${ r.initializer }/${ r.root }/${ r.steps }` ) ).size, 24 );
 for ( const r of rows ) assert.ok( r.steps === 0 || r.steps === ( r.root < 3 ? 100 : 2 ) ); checkSources();
} );
test( 'failure halts sequence and preserves unattempted outcomes', async () => {
 const output = path.join( tmp(), 'result' ); let calls = 0;
 const summary = await runMatrix( cfg( output ), async spec => { calls ++; fs.writeFileSync( spec.stdout, 'out' ); fs.writeFileSync( spec.stderr, 'err' ); return { exitCode: 1, timedOut: false }; } );
 assert.equal( calls, 1 ); assert.equal( summary.attempted, 1 ); assert.equal( summary.outcomes[ 0 ].status, 'failed' ); assert.equal( summary.outcomes[ 1 ].status, 'unattempted' ); assert.ok( fs.existsSync( path.join( output, '00', 'outcome.json' ) ) );
} );
test( 'pending comments prevent launching any child', async () => {
 const d = tmp(), inbox = path.join( d, 'comments.json' ); fs.writeFileSync( inbox, JSON.stringify( { comments: [ {} ] } ) );
 const summary = await runMatrix( { ...cfg( path.join( d, 'output' ) ), inbox }, async () => { throw new Error( 'must not start' ); } );
 assert.equal( summary.attempted, 0 ); assert.equal( summary.outcomes.length, 24 );
} );
test( 'Windows job terminates a timed-out child and its descendant', { skip: process.platform !== 'win32' }, async () => {
 const d = tmp(), sentinel = path.join( d, 'sentinel' ), childCode = `setTimeout(()=>require('fs').writeFileSync(${ JSON.stringify( sentinel ) },'escaped'),2500);`, parentCode = `require('child_process').spawn(process.execPath,['-e',${ JSON.stringify( childCode ) }],{stdio:'ignore'});setInterval(()=>{},1000);`;
 const spec = { exe: process.execPath, args: [ '-e', parentCode ], cwd: d, stdout: path.join( d, 'out' ), stderr: path.join( d, 'err' ), result: path.join( d, 'result' ), source: path.resolve( 'research/baked-hsn/fast-shared-job.cs' ), timeoutMs: 1000 };
 const result = await invokeJob( spec, d ); assert.equal( result.timedOut, true, JSON.stringify( result ) );
 await new Promise( resolve => setTimeout( resolve, 3000 ) ); assert.equal( fs.existsSync( sentinel ), false );
} );
test( 'successful identity is validated before the next child and corrupt output stops the matrix', async () => {
 const output = path.join( tmp(), 'result' ); let calls = 0;
 const summary = await runMatrix( cfg( output ), async spec => {
  calls ++; const [ , , , initializer, root, steps, referencePath, report ] = spec.args;
  const reference = JSON.parse( fs.readFileSync( referencePath, 'utf8' ) ), expected = reference.outputs.find( x => x.mode === ( Number( steps ) ? 'direct' : 'initial' ) );
  const identity = makeSchedule()[ calls - 1 ];
  fs.writeFileSync( report, JSON.stringify( { status: 'complete', result: { initializer, root: Number( root ), steps: Number( steps ), referenceName: identity.reference, referenceSha256: identity.referenceSha256, adapter: expected.adapter, outputs: [ expected, expected ] } } ) );
  fs.writeFileSync( spec.stdout, '' ); fs.writeFileSync( spec.stderr, '' );
  if ( calls === 2 ) fs.writeFileSync( report, '{}' );
  return { exitCode: 0, timedOut: false };
 } );
 assert.equal( calls, 2 ); assert.equal( summary.outcomes[ 0 ].status, 'complete' ); assert.equal( summary.outcomes[ 1 ].status, 'failed' ); assert.equal( summary.outcomes[ 2 ].status, 'unattempted' );
} );
