// Inventory candidate Phase 2 inputs; creating this manifest does not freeze or authorize the study.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PINNED_SOURCES, checkSource } from './fast-single-budget-transport.mjs';
import { instrumentFastSingleBudget } from './fast-single-budget-instrument.mjs';
import { verifyBundle } from './gsa-single-budget-bridge.mjs';
import { makeSchedule } from './phase2-study-orchestrator.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const sha = data => crypto.createHash( 'sha256' ).update( data ).digest( 'hex' );
export const LOCAL_FILES = Object.freeze( [ 'phase2-reviewed-manifest.mjs', 'phase2-study-orchestrator.mjs', 'phase2-freeze-proposal.md', 'phase2-concrete-freeze-draft.md', 'phase2-control-protocol-decision.md', 'fast-single-budget-browser.mjs', 'fast-single-budget-run.mjs', 'fast-single-budget-transport.mjs', 'gsa-single-budget-bridge.mjs', 'gsa-single-budget-bridge.html', 'gsa-single-budget-open.mjs', 'gsa-checkpoint-adapter.mjs', 'phase2_scalar_volume.py', 'phase2_import.py', 'phase2_gsa_import.py', 'phase2_aggregate.py', 'phase2_study_fast_request.py', 'candidate_flatfield.py', 'candidate_spectra.py', 'candidate_white_plugin.py', 'development-spectra.json' ] );
export function inventory( root, names ) {
 if ( ! Array.isArray( names ) || ! names.length || new Set( names ).size !== names.length ) throw new Error( 'Invalid inventory list.' );
 return Object.fromEntries( names.map( name => {
  if ( typeof name !== 'string' || path.basename( name ) !== name ) throw new Error( 'Unsafe inventory name.' );
  return [ name, sha( fs.readFileSync( path.join( root, name ) ) ) ];
 } ) );
}
export function fastRunnerHashes( root ) {
 return inventory( root, [ 'fast-single-budget-run.mjs', 'fast-single-budget-transport.mjs', 'fast-single-budget-browser.mjs' ] );
}
export function verifyEqual( expected, actual ) {
 if ( JSON.stringify( expected ) !== JSON.stringify( actual ) ) throw new Error( 'Manifest mismatch; inputs or environment changed.' );
}
export function buildManifest( config, root = HERE ) {
 for ( const key of [ 'python', 'chrome', 'puppeteerPackage', 'gsaBundle', 'gsaSource', 'hsn' ] ) if ( typeof config?.[ key ] !== 'string' || ! config[ key ] ) throw new Error( `Missing ${key}.` );
 const local = inventory( root, LOCAL_FILES );
 const normalized = name => sha( fs.readFileSync( path.join( root, name ), 'utf8' ).replace( /\r\n/g, '\n' ) );
 if ( normalized( 'candidate_white_plugin.py' ) !== '476ee2845b9c02547bb77fac48242548b89ec17bd382229aa474613da2dac06f' || normalized( 'development-spectra.json' ) !== '38217fe1b368a054d0604aa7b7646ee49041100cc22e7d6bcd2a62b3cec1d0ae' ) throw new Error( 'Pinned evaluator reference differs.' );
 const fastSources = {};
 for ( const name of Object.keys( PINNED_SOURCES ) ) { checkSource( name, fs.readFileSync( path.join( root, name ), 'utf8' ) ); fastSources[ name ] = PINNED_SOURCES[ name ]; }
 const page = instrumentFastSingleBudget( fs.readFileSync( path.join( root, 'fast-checkpoint-adapter.html' ), 'utf8' ) );
 const fastRunners = fastRunnerHashes( root );
 const bundle = verifyBundle( config.gsaBundle );
 const sourceManifest = JSON.parse( fs.readFileSync( path.join( config.gsaBundle, 'transpile-manifest.json' ), 'utf8' ) );
 for ( const name of [ 'generator.ts', 'index.ts', 'kernel.ts', 'shader.ts' ] ) {
  const text = fs.readFileSync( path.join( config.gsaSource, name ), 'utf8' ).replace( /\r\n/g, '\n' );
  if ( sha( text ) !== sourceManifest.sourceNormalizedSha256[ name ] ) throw new Error( `GSA original source mismatch: ${name}` );
 }
 const gsaSources = {};
 for ( const name of [ 'gsa-single-budget-bridge.html', 'single-budget-control.mjs', 'gsa-single-budget-open.mjs', 'gsa-checkpoint-adapter.mjs' ] ) gsaSources[ `/${name}` ] = sha( fs.readFileSync( path.join( root, name ) ) );
 for ( const name of Object.keys( bundle.files ) ) gsaSources[ `/generated/${name}` ] = sha( fs.readFileSync( path.join( config.gsaBundle, name ) ) );
 const hsnNoise = fs.readFileSync( path.join( config.hsn, 'analysis/temporal/noises.py' ), 'utf8' ).replace( /\r\n/g, '\n' );
 if ( sha( hsnNoise ) !== 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d' ) throw new Error( 'HSN white source mismatch.' );
 const namesHash = sha( fs.readFileSync( path.join( config.hsn, 'names.json' ) ) );
 const pythonJson = execFileSync( config.python, [ '-c', 'import json,sys,numpy,scipy; print(json.dumps({"version":sys.version,"numpy":numpy.__version__,"scipy":scipy.__version__}))' ], { encoding: 'utf8' } );
 const puppeteerRaw = fs.readFileSync( config.puppeteerPackage );
 const pkg = JSON.parse( puppeteerRaw.toString( 'utf8' ) );
 if ( ! /^(puppeteer|puppeteer-core)$/.test( pkg.name ) || typeof pkg.version !== 'string' ) throw new Error( 'Invalid Puppeteer package.' );
 return { schema: 'phase2-candidate-manifest-v1', scope: 'Inventory for review only; no freeze, execution authorization, or complete attestation.',
  localRawSha256: local, fastImportExpected: { expected_sources: fastSources, expected_runner_hashes: fastRunners, expected_instrumented_page_sha256: sha( page ) },
  gsaImportExpected: { expected_bundle: bundle, expected_sources: gsaSources, expected_chrome_sha256: sha( fs.readFileSync( config.chrome ) ) },
  hsnInputs: { noiseNormalizedSha256: sha( hsnNoise ), namesRawSha256: namesHash },
  environment: { nodeVersion: process.version, nodeExecutableSha256: sha( fs.readFileSync( process.execPath ) ), pythonExecutableSha256: sha( fs.readFileSync( config.python ) ), python: JSON.parse( pythonJson ), chromeExecutableSha256: sha( fs.readFileSync( config.chrome ) ), puppeteerPackageSha256: sha( puppeteerRaw ), puppeteerName: pkg.name, puppeteerVersion: pkg.version, platform: process.platform, architecture: process.arch },
  schedule: makeSchedule(), exclusions: 'No device/driver attestation, full dependency graph, package binaries, browser version, dynamic imports, runtime caches, timestamps or semantic correctness are established.' };
}
if ( process.argv[ 1 ] && import.meta.url === pathToFileURL( path.resolve( process.argv[ 1 ] ) ).href ) {
 const [ mode, configPath, target ] = process.argv.slice( 2 );
 if ( ! [ 'create', 'verify' ].includes( mode ) || ! configPath || ! target || process.argv.length !== 5 ) throw new Error( 'Usage: node phase2-reviewed-manifest.mjs create|verify CONFIG_JSON MANIFEST_JSON' );
 const manifest = buildManifest( JSON.parse( fs.readFileSync( configPath, 'utf8' ) ) );
 if ( mode === 'create' ) fs.writeFileSync( target, JSON.stringify( manifest, null, 2 ) + '\n', { flag: 'wx' } );
 else verifyEqual( JSON.parse( fs.readFileSync( target, 'utf8' ) ), manifest );
}
