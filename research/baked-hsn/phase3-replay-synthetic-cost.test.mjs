import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';

const script = fileURLToPath( new URL( './phase3-replay-synthetic-cost.mjs', import.meta.url ) );
test( 'synthetic replay uses all proposals and never emits quality values', () => {
 const raw = execFileSync( process.execPath, [ script, '64', '1' ], { encoding: 'utf8' } );
 const result = JSON.parse( raw );
 assert.equal( result.proposals, 32 );
 assert.ok( result.colors > 0 );
 assert.ok( result.elapsedMs >= 0 );
 assert.equal( result.syntheticAcceptedMoves, 0 );
 assert.equal( 'energy' in result, false );
} );
test( 'invalid work bounds fail before execution', () => {
 assert.throws( () => execFileSync( process.execPath, [ script, '128', '3' ], { stdio: 'ignore' } ) );
} );
