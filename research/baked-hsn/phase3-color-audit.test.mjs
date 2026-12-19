/* global structuredClone */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';
import { prepareColorAudit, auditFullScheduleColors } from './phase3-color-audit.mjs';

function fixture( passes ) {
 const config = fullScheduleOptions( 64, 1, 2e-6, passes ), mask = createPhaseMask( 64, 1 ), trace = [];
 for ( const pair of config.pairs ) { const local = localPhaseSwapDelta( mask, ...pair ), delta = Math.fround( local.delta ), accepted = delta < -config.epsilon; trace.push( { delta, affected: local.affectedPixels, status: 0, accepted } ); if ( accepted ) swapTilePhases( mask, ...pair ); }
 return { config, trace, finalPhases: mask.phases };
}
test( 'repeated passes use the exact deterministic color and pair order', () => {
 const config = fullScheduleOptions( 64, 1, 2e-6, 4 ), trace = config.pairs.map( () => ( { delta: 0, affected: 1, status: 0, accepted: false } ) ), result = { config, trace, finalPhases: createPhaseMask( 64, 1 ).phases };
 const prepared = prepareColorAudit( result );
 assert.equal( prepared.passes.length, 4 ); assert.deepEqual( prepared.passes.flat( 2 ), config.pairs );
 assert.deepEqual( prepared.passes[ 0 ], prepared.passes[ 3 ] );
 const reordered = structuredClone( result ); [ reordered.config.pairs[ 0 ], reordered.config.pairs[ 1 ] ] = [ reordered.config.pairs[ 1 ], reordered.config.pairs[ 0 ] ]; assert.throws( () => prepareColorAudit( reordered ), /order/ );
 delete trace[ 0 ].status; assert.throws( () => prepareColorAudit( result ), /strict acceptance/ );
 trace[ 0 ].status = 1; assert.throws( () => prepareColorAudit( result ), /strict acceptance/ );
 trace[ 0 ].status = 0;
 trace[ 0 ].delta = -config.epsilon; trace[ 0 ].accepted = true; assert.throws( () => prepareColorAudit( result ), /strict acceptance/ );
 trace[ 0 ].accepted = false; prepareColorAudit( result );
 trace[ 0 ].delta = Math.fround( -config.epsilon * 2 ); trace[ 0 ].accepted = false; assert.throws( () => prepareColorAudit( result ), /strict acceptance/ );
 assert.throws( () => prepareColorAudit( { ...result, config: { ...config, epsilon: 1e-5 } } ), /epsilon/ );
} );
test( 'full energy independently audits four complete synthetic passes and rejects corrupted trace', () => {
 const result = fixture( 4 ), audited = auditFullScheduleColors( result );
 assert.equal( audited.proposals, result.trace.length );
 const changed = structuredClone( result ); changed.trace[ 0 ].delta = Math.fround( 0.25 );
 assert.throws( () => auditFullScheduleColors( changed ), /delta/ );
 const reordered = structuredClone( result ); [ reordered.trace[ 0 ], reordered.trace[ 1 ] ] = [ reordered.trace[ 1 ], reordered.trace[ 0 ] ];
 assert.throws( () => auditFullScheduleColors( reordered ), /delta|count|phases/ );
} );
