import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { URL } from 'node:url';
import { checkCompactFour } from './phase3-compact-four-checks.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { SOURCE_PINS } from './phase3-full-preflight-pins.mjs';
import { EXTRA_PINS } from './phase3-color-preflight-pins.mjs';
import { COMPACT_PINS } from './phase3-compact-preflight-pins.mjs';
import { FOUR_PINS } from './phase3-compact-four-pins.mjs';
test( 'four-pass coverage, actual status and matching traces are required', () => {
 const config = fullScheduleOptions( 128, 2, 2e-6, 4 ), row = { delta: 0, affected: 1, status: 0, accepted: false };
 const color = { config, trace: Array.from( { length: config.pairs.length }, () => ( { ...row } ) ), finalPhases: Array( 256 ).fill( 0 ) }, compact = JSON.parse( JSON.stringify( color ) );
 assert.throws( () => checkCompactFour( { color, compact: { ...compact, trace: compact.trace.slice( 1 ) } } ), /coverage/ );
 compact.trace[ 128 ].status = 1; assert.throws( () => checkCompactFour( { color, compact } ), /Trace/ );
 compact.trace[ 128 ] = { ...row, delta: 1 }; assert.throws( () => checkCompactFour( { color, compact } ), /Trace/ );
 compact.trace[ 128 ] = { ...row }; compact.finalPhases[ 0 ] = 1; assert.throws( () => checkCompactFour( { color, compact } ), /phases/ );
} );
test( 'all current four-pass source pins match', async () => {
 for ( const [ name, hash ] of Object.entries( { ...SOURCE_PINS, ...EXTRA_PINS, ...COMPACT_PINS, ...FOUR_PINS } ) ) {
  const source = ( await readFile( new URL( `./${name}`, import.meta.url ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  assert.equal( createHash( 'sha256' ).update( source ).digest( 'hex' ), hash, name );
 }
} );
