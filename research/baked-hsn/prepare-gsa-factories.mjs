import process from 'node:process';
import console from 'node:console';
// Transpile hash-pinned original three-gsa TypeScript into a new external directory.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const pinned = {
 'generator.ts': '575773261d1634f8dd61eac3b7bacb5d6d121fd7d54f3243aaf21e41584e5e27',
 'index.ts': '689f56ca187c8c4bb9595fa81bc3c6385a1b25867feea3cfcef74e911af46256',
 'kernel.ts': 'dc5507c58a93640b49578e1a2db6139011b3769b644cd988d1434a08e2897f8c',
 'shader.ts': 'c5084aabf231c77e854294a5e61568f0aec5a3b5ddfd7492c5a5bc4564ff5078'
};
const sha = bytes => crypto.createHash( 'sha256' ).update( bytes ).digest( 'hex' );
export function prepare( checkout, compilerPath, output ) {
 const root = fs.realpathSync( checkout ), source = path.join( root, 'packages/three-gsa/src' );
 const target = path.resolve( output );
 if ( target === root || target.startsWith( root + path.sep ) ) throw new Error( 'Output must be outside GSA checkout.' );
 const ts = createRequire( import.meta.url )( path.resolve( compilerPath ) );
 const files = {};
 // Validate every source before creating any output.
 for ( const [ name, hash ] of Object.entries( pinned ) ) {
  const text = fs.readFileSync( path.join( source, name ), 'utf8' ).replace( /\r\n/g, '\n' );
  if ( sha( text ) !== hash ) throw new Error( `GSA source differs: ${name}` );
  const outputText = ts.transpileModule( text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 }, reportDiagnostics: true } );
  if ( outputText.diagnostics?.length ) throw new Error( `Transpile diagnostics: ${name}` );
  files[ name.replace( /\.ts$/, '.js' ) ] = outputText.outputText.replace( /\r\n/g, '\n' );
 }
 fs.mkdirSync( target );
 for ( const [ name, text ] of Object.entries( files ) ) fs.writeFileSync( path.join( target, name ), text, { flag: 'wx' } );
 const manifest = { scope: 'Pinned source transpilation only; output and compiler hashes are not a semantic equivalence proof.', originalCommit: '37cfff66b5ed62111ee1518ca8871534a5fa696b', compilerVersion: ts.version, compilerSha256: sha( fs.readFileSync( compilerPath ) ), sourceNormalizedSha256: pinned, outputSha256: Object.fromEntries( Object.entries( files ).map( ( [ name, text ] ) => [ name, sha( text ) ] ) ) };
 fs.writeFileSync( path.join( target, 'transpile-manifest.json' ), JSON.stringify( manifest, null, 2 ) + '\n', { flag: 'wx' } );
 return manifest;
}
if ( process.argv[ 1 ] && import.meta.url === pathToFileURL( path.resolve( process.argv[ 1 ] ) ).href ) {
 if ( process.argv.length !== 5 ) throw new Error( 'Usage: node prepare-gsa-factories.mjs THREE_GSA TYPESCRIPT_JS NEW_OUTPUT_DIR' );
 console.log( JSON.stringify( prepare( ...process.argv.slice( 2 ) ), null, 2 ) );
}
