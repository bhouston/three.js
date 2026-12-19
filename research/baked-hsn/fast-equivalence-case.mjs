/** Correctness-only case selection; seed and endpoint are independently checkpointable. */
export function parseEquivalenceCase( args ) {
 if ( args.length !== 0 && args.length !== 2 && args.length !== 4 ) throw new Error( 'Expected [SIZE DEPTH [SEED ITERATIONS]]' );
 const [ sizeText = '8', depthText = '2', seedText, iterationsText ] = args;
 if ( ! [ '8', '32', '128' ].includes( sizeText ) || ! [ '2', '4', '32' ].includes( depthText ) ) throw new Error( 'Unsupported volume' );
 if ( sizeText === '128' && seedText === undefined ) throw new Error( 'Full volume requires a single seed and endpoint' );
 if ( sizeText === '128' && depthText !== '32' || depthText === '32' && sizeText !== '128' ) throw new Error( 'Full volume must be 128 x 128 x 32' );
 if ( seedText !== undefined && ( ! [ '1', '2' ].includes( seedText ) || ! [ '100', '200', '300' ].includes( iterationsText ) ) ) throw new Error( 'Expected development seed 1 or 2 and iteration 100, 200 or 300' );
 return { size: Number( sizeText ), depth: Number( depthText ), seeds: seedText === undefined ? [ 1, 2 ] : [ Number( seedText ) ], iterations: iterationsText === undefined ? [ 100, 200, 300 ] : [ Number( iterationsText ) ] };
}
