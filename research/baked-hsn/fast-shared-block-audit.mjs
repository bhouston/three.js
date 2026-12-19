/* global structuredClone */
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSources } from './fast-shared-supervisor.mjs';
import { verifyTransportSources, TRANSPORT_PINS } from './fast-shared-block-pins.mjs';
import { verifyBudgetSources, BUDGET_SOURCE_PINS } from './fast-shared-budget-pins.mjs';
import { reviewedReference } from './fast-shared-reviewed-references.mjs';
import { proposedSharedDeviceSchedule } from './fast-shared-device-proposal.mjs';
import { createSharedReceiver } from './fast-shared-block-receiver.mjs';
import { makeSharedFastFactorySource } from './fast-shared-factory-source.mjs';

const HERE = dirname( fileURLToPath( import.meta.url ) );
const sha = bytes => createHash( 'sha256' ).update( bytes ).digest( 'hex' );
const equal = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );
const marker = { schema: 'fast-shared-block-provenance-v1', recordType: 'fixed-work-synthetic-clock', syntheticClock: true, qualityEligible: false };
const page = '<!doctype html><pre id="log"></pre><script type="module">import { runFixedBlockPreflight } from "./fast-shared-block-preflight-browser.mjs";window.runCase=runFixedBlockPreflight;window.__ready=true;</script>';

/** Core accepts caller-supplied references for synthetic tests. Never use it as a reviewed audit. */
export async function checkSyntheticBlockRecords( { block, steps, identity, jobSpec, outcome, job, report, provenance, events, volumes, references, generatedSha256 } ) {
 const expectedBlock = proposedSharedDeviceSchedule()[ block?.block ];
 if ( ! expectedBlock || ! equal( block, expectedBlock ) || ! [ 0, block.root < 3 ? 100 : 2 ].includes( steps ) || identity?.config?.block !== block.block || identity.config.steps !== steps || ! Number.isSafeInteger( identity.config.timeoutMs ) || identity.config.timeoutMs < 1000 || identity.config.timeoutMs > 540000 ) throw new Error( 'Invalid block identity.' );
 const config = identity.config, spec = identity.spec;
 if ( ! equal( jobSpec, spec ) || spec?.timeoutMs !== config.timeoutMs || ! Array.isArray( spec.args ) || spec.args.length !== 7 || basename( spec.args[ 0 ] ) !== 'fast-shared-block-preflight.mjs' || spec.args[ 1 ] !== config.chrome || spec.args[ 2 ] !== config.puppeteer || spec.args[ 3 ] !== String( block.block ) || spec.args[ 4 ] !== String( steps ) || resolve( spec.args[ 5 ] ) !== resolve( config.output, 'block' ) || spec.args[ 6 ] !== config.conditions || resolve( spec.result ) !== resolve( config.output, 'job-result.json' ) ) throw new Error( 'Job specification differs from block identity.' );
 if ( outcome?.complete !== true || outcome.outcome?.exitCode !== 0 || outcome.outcome.timedOut !== false || outcome.outcome.error !== undefined || outcome.validationError !== undefined || outcome.inboxFailure !== undefined || ! equal( job, outcome.outcome ) || ! equal( outcome.report, report ) ) throw new Error( 'Supervisor or job failed or differs.' );
 const result = report?.result;
 if ( report?.status !== 'complete' || report.failure !== undefined || ! equal( result?.block, block ) || result.steps !== steps || result.scope !== 'fixed-work synthetic-clock correctness only; not budget or quality' || ! equal( result.transportPins, TRANSPORT_PINS ) || result.generatedSha256 !== generatedSha256 || result.pageSha256 !== sha( page ) || typeof result.browser !== 'string' || ! result.browser.trim() ) throw new Error( 'Invalid preflight report.' );
 if ( ! provenance || Object.keys( marker ).some( key => provenance[ key ] !== marker[ key ] ) || typeof config.conditions !== 'string' || ! config.conditions.trim() || provenance.conditions !== `FIXED-WORK SYNTHETIC-CLOCK ONLY: ${ config.conditions }` || ! equal( provenance.sourcePins, BUDGET_SOURCE_PINS ) ) throw new Error( 'Invalid synthetic provenance.' );
 if ( ! Array.isArray( events ) || events.length !== 8 || ! Array.isArray( volumes ) || volumes.length !== 3 ) throw new Error( 'Incomplete event stream or volumes.' );
 let seen = 0, adapter; const receive = createSharedReceiver( { blockId: block.block, persist: async event => {
  if ( event.type === 'block-start' ) adapter = event.adapter;
  if ( event.type !== 'arm-result' ) return;
  const item = event.outcome, position = item.position, reference = references[ item.initializer ], data = volumes[ position ];
  if ( ! reference || ! Buffer.isBuffer( data ) || sha( data ) !== reference.expected.sha256 || item.result.fixedWorkState?.step !== steps || ! equal( item.result.fixedWorkState, reference.expected.optimizerState ) || result.referenceDigests?.[ item.initializer ] !== reference.digest || adapter.vendor !== reference.expected.adapter.vendor || adapter.architecture !== reference.expected.adapter.architecture ) throw new Error( 'Original reference comparison failed.' );
  seen ++;
 } } );
 for ( let i = 0; i < events.length; i ++ ) {
  const event = structuredClone( events[ i ] );
  if ( ! equal( event.provenance, marker ) ) throw new Error( 'Invalid event provenance.' ); delete event.provenance;
  if ( event.type === 'arm-result' ) {
   const position = event.outcome?.position, snapshot = event.outcome?.result?.result, bytes = volumes[ position ], descriptor = snapshot?.volume;
   if ( ! Buffer.isBuffer( bytes ) || bytes.length !== 128 * 128 * 32 * 4 || ! equal( descriptor, { filename: `volume-${ String( position ).padStart( 2, '0' ) }.f32le`, sha256: sha( bytes ) } ) ) throw new Error( 'Invalid saved volume.' );
   delete snapshot.volume; snapshot.float32Base64 = bytes.toString( 'base64' );
  }
  await receive( event );
 }
 if ( seen !== 3 || events[ 7 ].type !== 'block-end' || events[ 7 ].summary.complete !== true || ! equal( result.adapter, adapter ) ) throw new Error( 'Incomplete validated block.' );
 return true;
}

/** Audit a saved supervisor directory against the pinned original and executing source tree. */
export async function auditSavedSyntheticBlock( directory ) {
 checkSources(); await verifyTransportSources( HERE ); await verifyBudgetSources( HERE );
 const captured = new Map();
 const read = async name => { const bytes = await readFile( join( directory, name ) ); captured.set( name, bytes ); return bytes; };
 const load = async name => JSON.parse( ( await read( name ) ).toString( 'utf8' ) );
 const identity = await load( 'identity.json' ), jobSpec = await load( 'job-spec.json' ), outcome = await load( 'outcome.json' ), job = await load( 'job-result.json' );
 const report = await load( 'block/preflight-report.json' ), provenance = await load( 'block/provenance.json' );
 const block = proposedSharedDeviceSchedule()[ identity?.config?.block ], steps = identity?.config?.steps;
 if ( ! block ) throw new Error( 'Unknown block.' );
 const references = {};
 for ( const initializer of block.arms ) {
  const name = `fast-preflight-monitor-${ initializer }-${ block.root }-i${ block.root < 3 ? 100 : 2 }.json`;
  const reviewed = reviewedReference( await readFile( join( HERE, name ), 'utf8' ) );
  if ( reviewed.name !== name || reviewed.reference.initializer !== initializer || reviewed.reference.seed !== block.root ) throw new Error( 'Reference identity mismatch.' );
  const expected = reviewed.reference.outputs.find( row => row.mode === ( steps ? 'direct' : 'initial' ) );
  if ( ! expected ) throw new Error( 'Missing reference output.' );
  references[ initializer ] = { digest: reviewed.digest, expected };
 }
 const names = await readdir( join( directory, 'block' ) );
 const expectedNames = [ 'preflight-report.json', 'provenance.json', ...Array.from( { length: 8 }, ( _, i ) => `event-0${ i }.json` ), ...Array.from( { length: 3 }, ( _, i ) => `volume-0${ i }.f32le` ) ].sort();
 if ( ! equal( names.sort(), expectedNames ) ) throw new Error( 'Unexpected or missing block artifacts.' );
 const events = await Promise.all( Array.from( { length: 8 }, ( _, i ) => load( `block/event-0${ i }.json` ) ) );
 const volumes = await Promise.all( Array.from( { length: 3 }, ( _, i ) => read( `block/volume-0${ i }.f32le` ) ) );
 const source = ( await readFile( join( HERE, 'fast-checkpoint-adapter.html' ), 'utf8' ) ).replace( /\r\n/g, '\n' );
 await checkSyntheticBlockRecords( { block, steps, identity, jobSpec, outcome, job, report, provenance, events, volumes, references, generatedSha256: sha( makeSharedFastFactorySource( source ) ) } );
 const evidence = { schema: 'fast-shared-correctness-audit-v1', block: block.block, steps, status: 'independently-audited-complete', identitySha256: sha( captured.get( 'identity.json' ) ), jobSpecSha256: sha( captured.get( 'job-spec.json' ) ), jobSha256: sha( captured.get( 'job-result.json' ) ), provenanceSha256: sha( captured.get( 'block/provenance.json' ) ), reportSha256: sha( captured.get( 'block/preflight-report.json' ) ), eventSha256: Array.from( { length: 8 }, ( _, i ) => sha( captured.get( `block/event-0${ i }.json` ) ) ), volumeSha256: volumes.map( sha ), outcomeSha256: sha( captured.get( 'outcome.json' ) ), referenceDigests: resultReferenceDigests( references ), sourcePins: { transport: TRANSPORT_PINS, budget: BUDGET_SOURCE_PINS }, scope: 'Synthetic fixed-work correctness only; not quality, timing, authenticity or proof of GPU execution.' };
 return { ...evidence, auditSha256: sha( JSON.stringify( evidence ) ) };
}
function resultReferenceDigests( references ) { return Object.fromEntries( Object.entries( references ).map( ( [ name, value ] ) => [ name, value.digest ] ) ); }
