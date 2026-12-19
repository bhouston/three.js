import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { REVIEWED_REFERENCES, reviewedReference } from './fast-shared-reviewed-references.mjs';
import { SHARED_SOURCE_PINS, verifySharedSource } from './fast-shared-preflight-pins.mjs';

test( 'all reviewed original reports match their pins and reject arbitrary changes', async () => {
 assert.equal( Object.keys( REVIEWED_REFERENCES ).length, 12 );
 for ( const [ digest, name ] of Object.entries( REVIEWED_REFERENCES ) ) {
  const text = await readFile( new URL( './' + name, import.meta.url ), 'utf8' );
  assert.equal( reviewedReference( text ).digest, digest );
  assert.throws( () => reviewedReference( text.replace( 'Fixed-work', 'Altered' ) ), /Unreviewed/ );
 }
} );
test( 'all shared source pins match and reject drift or unrecognized modules', async () => {
 for ( const name of Object.keys( SHARED_SOURCE_PINS ) ) {
  const text = await readFile( new URL( './' + name, import.meta.url ), 'utf8' );
  assert.equal( verifySharedSource( name, text ), text.replace( /\r\n/g, '\n' ) );
  assert.throws( () => verifySharedSource( name, text + ' ' ), /Unreviewed/ );
 }
 assert.throws( () => verifySharedSource( 'unknown', '' ), /Unreviewed/ );
} );
