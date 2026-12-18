import test from 'node:test';
import assert from 'node:assert/strict';
import { candidateJob } from './ssr-candidate-jobs.mjs';

test( 'only the two pre-existing development SSR samplers are accepted', () => {

	assert.deepEqual( candidateJob( 'hsn' ), { name: 'candidate_hsn', query: 'noise=default', warmup: 128, frames: 256 } );
	assert.deepEqual( candidateJob( 'fast' ), { name: 'candidate_fast', query: 'noise=h', warmup: 128, frames: 256 } );
	for ( const value of [ 'white', '__proto__', '../hsn', 'hsn&seed=5', '', undefined ] ) assert.throws( () => candidateJob( value ) );

} );
