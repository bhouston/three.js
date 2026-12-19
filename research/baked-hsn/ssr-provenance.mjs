import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const expectedFiles = [
 [ 'fastAtlas', 'examples/textures/noises/fast/gauss1-ema01-spatio-temporal.png', '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11', false ],
 [ 'fastSampler', 'examples/jsm/tsl/utils/FASTNoise.js', '12515a4fe02061e03b64de4d6a1e232becb97300715724ccffe2a34e06816b88', true ]
];

/** Validate asset bytes and record their provenance before starting GPU work. */
export function verifySsrProvenance( root, files = expectedFiles ) {
 const provenance = {};
 for ( const [ name, relative, expected, text ] of files ) {
  const data = fs.readFileSync( path.join( root, relative ) );
  const bytes = text ? data.toString( 'utf8' ).replace( /\r\n/g, '\n' ) : data;
  const sha256 = createHash( 'sha256' ).update( bytes ).digest( 'hex' );
  if ( sha256 !== expected ) throw new Error( `Unexpected ${ name } SHA-256: ${ sha256 }` );
  provenance[ name ] = { path: relative, sha256, normalizedLineEndings: text };
 }
 return provenance;
}
