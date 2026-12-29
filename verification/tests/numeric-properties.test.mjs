import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import * as fc from 'fast-check';
import { verify } from '@verifyscript/core';
import { properties } from '../scripts/three-numerics.mjs';

const dir = mkdtempSync( join( tmpdir(), 'three-numeric-' ) );
afterAll( () => rmSync( dir, { recursive: true, force: true } ) );

const failures = new Map( [
	[ 'mapLinear', 1e200 ],
	[ 'inverseLerp', 1e308 ],
	[ 'smoothstep', 1e308 ],
	[ 'smootherstep', 1e308 ],
	[ 'Box2.getCenter', 1e308 ],
	[ 'Box3.getCenter', 1e308 ]
] );

for ( const { name, accepts, holds, symbolic } of properties ) {

	test( name + ' on boundary and generated inputs', () => {

		const finite = fc.double( { noNaN: true, noDefaultInfinity: true } ).filter( accepts );
		const examples = [ 0, - 0, 1, - 1, 2 * Number.MIN_VALUE, 1e16, 1e200, 1e308, Number.MAX_VALUE ]
			.filter( accepts ).map( x => [ x ] );
		const inputs = fc.sample( finite, { seed: 114, numRuns: 128 } );
		const generatedFailures = inputs.filter( x => ! holds( x ) ).map( x => [ x ] );
		const run = fc.check( fc.property( finite, holds ), { seed: 114, numRuns: 128, examples: [ ...generatedFailures, ...examples ] } );
		const known = failures.get( name );
		if ( known === undefined ) {

			expect( run.counterexample ).toBeNull();
			expect( run.failed ).toBe( false );
			return;

		}

		// Replay both the recorded input and the value after shrinking.
		expect( accepts( known ) ).toBe( true );
		expect( holds( known ) ).toBe( false );
		expect( run.failed ).toBe( true );
		const [ x ] = run.counterexample;
		expect( accepts( x ) ).toBe( true );
		expect( holds( x ) ).toBe( false );

	} );

	if ( symbolic ) test( name + ' midpoint contract', async () => {

		const path = join( dir, name + '.js' );
		writeFileSync( path, symbolic.source );
		const report = await verify( [ path ], { isolated: true, numericMode: 'float64' } );
		const [ diagnostic ] = report.diagnostics;
		expect( diagnostic?.message ).toBe( 'Postcondition failed' );
		expect( diagnostic.abstract ).toBeFalsy();
		const witness = Number( diagnostic.counterexample[ symbolic.parameter ] );
		expect( accepts( witness ) ).toBe( true );
		expect( holds( witness ) ).toBe( false );

	} );

}

test( 'identity map underflows on the smallest positive midpoint', () => {

	const map = properties.find( p => p.name === 'mapLinear' );
	expect( map.holds( 2 * Number.MIN_VALUE ) ).toBe( false );

} );
