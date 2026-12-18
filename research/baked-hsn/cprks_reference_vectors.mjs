import process from 'node:process';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve( process.argv[ 2 ] );
const { hashRd } = await import( pathToFileURL( join( root, 'src/noise/rd.js' ) ).href );
const steps = { 1: [ 2654435769 ], 2: [ 3242174889, 2447445413 ] };
const vectors = [];
for ( const seed of [ 1, 2, 3, 4 ] ) for ( const dimensions of [ 1, 2 ] ) for ( const [ x, y ] of [ [ 0, 0 ], [ 1, 127 ], [ 127, 1 ] ] ) for ( const frame of [ 0, 7, 31, 32, 1023 ] ) for ( let d = 0; d < dimensions; d ++ ) {
 vectors.push( { seed, dimensions, x, y, frame, dimension: d, value: hashRd( x, y, frame, d, steps[ dimensions ][ d ], seed ) } );
}
process.stdout.write( JSON.stringify( vectors ) );
