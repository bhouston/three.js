/* global structuredClone */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { verifyBudgetSources } from './fast-shared-budget-pins.mjs';
/** Prepared local persistence sink; no browser or GPU is launched by this module. */
export async function createSharedBlockSink( { directory, sourceDirectory, conditions, recordType } ) {
 if ( recordType !== 'fixed-work-synthetic-clock' ) throw new Error( 'A supported explicit record type is required.' );
 if ( ! [ directory, sourceDirectory, conditions ].every( x => typeof x === 'string' && x.trim() ) ) throw new Error( 'Invalid block sink configuration.' );
 if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian host required.' );
 const pins = await verifyBudgetSources( sourceDirectory ), output = resolve( directory ); mkdirSync( output );
 writeFileSync( join( output, 'provenance.json' ), JSON.stringify( { schema: 'fast-shared-block-provenance-v1', recordType, syntheticClock: true, qualityEligible: false, conditions, sourcePins: pins }, null, 2 ) + '\n', { flag: 'wx' } );
 let next = 0, phase = 'start', position = 0, blockId, arms;
 return async event => {
  if ( ! event || ! [ 'block-start', 'arm-start', 'arm-result', 'arm-failure', 'block-end' ].includes( event.type ) ) throw new Error( 'Unknown block event.' );
  let nextPhase = phase, nextPosition = position, nextBlockId = blockId;
  if ( event.type === 'block-start' ) {
   if ( phase !== 'start' || ! Number.isInteger( event.block?.block ) ) throw new Error( 'Unexpected block start.' );
   if ( ! Array.isArray( event.block.arms ) || event.block.arms.length !== 3 ) throw new Error( 'Invalid block arms.' );
   arms = [ ...event.block.arms ]; nextBlockId = event.block.block; nextPhase = 'between';
  } else if ( event.type === 'arm-start' ) {
   if ( phase !== 'between' || position >= arms.length || event.block !== blockId || event.position !== position || event.initializer !== arms[ position ] ) throw new Error( 'Unexpected arm start.' );
   nextPhase = 'arm';
  } else if ( event.type === 'arm-result' || event.type === 'arm-failure' ) {
   if ( phase !== 'arm' || event.block !== blockId || event.outcome?.position !== position || event.outcome.initializer !== arms[ position ] ) throw new Error( 'Unexpected arm outcome.' );
   nextPhase = event.type === 'arm-failure' ? 'failed' : 'between'; nextPosition ++;
  } else {
   if ( phase === 'start' ) { if ( event.summary?.complete !== false || ! Number.isInteger( event.summary?.block?.block ) ) throw new Error( 'Unexpected failed setup.' ); nextBlockId = event.summary.block.block; }
   else if ( ! [ 'between', 'failed' ].includes( phase ) || event.summary?.block?.block !== blockId ) throw new Error( 'Unexpected block end.' );
   nextPhase = 'end';
  }
  const record = structuredClone( event );
  record.provenance = { schema: 'fast-shared-block-provenance-v1', recordType, syntheticClock: true, qualityEligible: false };
  if ( event.type === 'arm-result' && record.outcome?.result?.result ) {
   const result = record.outcome.result.result, values = result.values;
   if ( ! ( values instanceof Float32Array ) || values.length !== 128 * 128 * 32 ) throw new Error( 'Invalid persisted snapshot.' );
   const bytes = Buffer.from( values.buffer, values.byteOffset, values.byteLength ), filename = `volume-${ String( event.outcome.position ).padStart( 2, '0' ) }.f32le`;
   writeFileSync( join( output, filename ), bytes, { flag: 'wx' } );
   result.volume = { filename, sha256: createHash( 'sha256' ).update( bytes ).digest( 'hex' ) }; delete result.values;
  }
  // Summaries may reference snapshots already written by earlier events.
  if ( event.type === 'block-end' ) for ( const outcome of record.summary.outcomes ) if ( outcome.result?.result ) delete outcome.result.result.values;
  const filename = `event-${ String( next ).padStart( 2, '0' ) }.json`;
  writeFileSync( join( output, filename ), JSON.stringify( record, null, 2 ) + '\n', { flag: 'wx' } ); next ++; phase = nextPhase; position = nextPosition; blockId = nextBlockId;
 };
}
