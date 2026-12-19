/* global structuredClone */
import { Buffer } from 'node:buffer';
import { validateSharedArmResult } from './fast-shared-budget-control.mjs';
import { proposedSharedDeviceSchedule } from './fast-shared-device-proposal.mjs';

/** Independently validate browser events before passing them to durable storage. */
export function createSharedReceiver( { blockId, persist } ) {
 const block = proposedSharedDeviceSchedule().find( x => x.block === blockId );
 if ( ! block || typeof persist !== 'function' ) throw new Error( 'Invalid receiver configuration.' );
 let phase = 'start', position = 0, busy = false; const outcomes = [];
 return async raw => {
  if ( busy ) throw new Error( 'Concurrent event delivery.' ); busy = true;
  try {
   const event = structuredClone( raw ); let next = phase;
   if ( event?.type === 'block-start' ) {
    if ( phase !== 'start' || JSON.stringify( event.block ) !== JSON.stringify( block ) || ! Number.isFinite( event.acquisitionMs ) || event.acquisitionMs < 0 || event.adapter?.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( event.adapter?.vendor || '' ) || /swiftshader|llvmpipe|lavapipe/i.test( [ event.adapter.vendor, event.adapter.architecture, event.adapter.device, event.adapter.description ].join( ' ' ) ) ) throw new Error( 'Invalid block start.' );
    next = 'between';
   } else if ( event?.type === 'arm-start' ) {
    if ( phase !== 'between' || position >= block.arms.length || event.block !== blockId || event.position !== position || event.initializer !== block.arms[ position ] ) throw new Error( 'Invalid arm start.' ); next = 'arm';
   } else if ( event?.type === 'arm-result' ) {
    if ( phase !== 'arm' || event.block !== blockId || event.outcome?.position !== position || event.outcome.initializer !== block.arms[ position ] ) throw new Error( 'Invalid arm outcome.' );
    const r = event.outcome.result;
    if ( r?.result ) {
     const encoded = r.result.float32Base64;
     if ( typeof encoded !== 'string' || encoded.length !== Math.ceil( 128 * 128 * 32 * 4 / 3 ) * 4 ) throw new Error( 'Invalid snapshot encoding size.' );
     const bytes = Buffer.from( encoded, 'base64' );
     if ( bytes.length !== 128 * 128 * 32 * 4 || bytes.toString( 'base64' ) !== encoded ) throw new Error( 'Invalid canonical snapshot encoding.' );
     if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian host required.' );
     const values = new Float32Array( bytes.length / 4 ); for ( let i = 0; i < values.length; i ++ ) values[ i ] = bytes.readFloatLE( i * 4 );
     delete r.result.float32Base64; r.result.values = values;
    }
    validateSharedArmResult( r, block.budgetMs );
    if ( event.outcome.status !== ( r.late ? 'late' : 'accepted' ) ) throw new Error( 'Inconsistent arm status.' );
    next = 'between';
   } else if ( event?.type === 'arm-failure' ) {
    if ( phase !== 'arm' || event.block !== blockId || event.outcome?.position !== position || event.outcome.initializer !== block.arms[ position ] || event.outcome.status !== 'failed' || typeof event.outcome.error !== 'string' ) throw new Error( 'Invalid failure event.' );
    next = 'failed';
   } else if ( event?.type === 'block-end' ) {
    const summary = event.summary;
    if ( ! [ 'start', 'between', 'failed' ].includes( phase ) || JSON.stringify( summary?.block ) !== JSON.stringify( block ) || typeof summary.complete !== 'boolean' || ! Array.isArray( summary.outcomes ) || summary.outcomes.length !== 3 || ( summary.complete && ( phase !== 'between' || position !== 3 || summary.failure !== null ) ) || ( ! summary.complete && typeof summary.failure !== 'string' ) || ( summary.deviceLifetimeMs !== null && ( ! Number.isFinite( summary.deviceLifetimeMs ) || summary.deviceLifetimeMs < 0 ) ) || ( summary.complete && summary.deviceLifetimeMs === null ) ) throw new Error( 'Invalid block end.' );
    for ( let i = 0; i < 3; i ++ ) {
     const item = summary.outcomes[ i ];
     if ( item?.position !== i || item.initializer !== block.arms[ i ] ) throw new Error( 'Invalid summary identity.' );
     if ( i < outcomes.length ) {
      const expected = structuredClone( outcomes[ i ] ); if ( expected.result?.result ) delete expected.result.result.values;
      if ( JSON.stringify( item ) !== JSON.stringify( expected ) ) throw new Error( 'Summary differs from persisted outcome.' );
     } else if ( item.status !== 'unattempted' || Object.keys( item ).some( k => ! [ 'initializer', 'position', 'status' ].includes( k ) ) ) throw new Error( 'Missing outcome is not unattempted.' );
    }
    next = 'end';
   } else throw new Error( 'Unknown event.' );
   await persist( event ); phase = next;
   if ( event.type === 'arm-result' || event.type === 'arm-failure' ) { outcomes.push( event.outcome ); position ++; }
  } finally { busy = false; }
 };
}
