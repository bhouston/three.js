import { C, HUES, circle, group, line, rect, text } from './_flat.js';

// Each cascade as it lies in memory: a square of probes, each a block with one texel per direction.
const SIZE = 420, N = 16;

export default function ( d ) {

	const cues = [ d.cue( 'Now count' ), d.cue( 'twice the spacing' ), d.cue( 'its rays reach', - 0.3 ) ];

	for ( let n = 0; n < 3; n ++ ) {

		const x = 210 + n * 540, y = 205, probes = N / 2 ** n, side = 2 ** ( n + 1 ), block = SIZE / probes, texel = block / side, cells = [];

		for ( let j = 0; j < probes; j ++ ) for ( let i = 0; i < probes; i ++ ) for ( let k = 0; k < side * side; k ++ ) {

			// a direction has one hue in every cascade: its angle
			cells.push( rect( x + i * block + k % side * texel, y + j * block + Math.floor( k / side ) * texel, texel - 0.6, texel - 0.6, { fill: `hsl(${ Math.round( ( k + 0.5 ) / ( side * side ) * 360 ) } 62% 58%)` } ) );

		}

		for ( let i = 0; i <= probes; i ++ ) cells.push( line( x + i * block, y, x + i * block, y + SIZE, { stroke: C.ground, sw: 3 } ), line( x, y + i * block, x + SIZE, y + i * block, { stroke: C.ground, sw: 3 } ) );

		const count = 4 ** ( n + 1 ), reach = 26 * 4 ** n;
		d.add( group( `c${ n }`, [
			cells,
			text( x + SIZE / 2, y + SIZE + 56, `Cascade ${ n }`, { size: 38, weight: 900, anchor: 'middle', fill: HUES[ n ] } ),
			text( x + SIZE / 2, y + SIZE + 102, `${ probes * probes } probes × ${ count } directions`, { size: 28, anchor: 'middle', fill: C.dim } ),
		] ) );
		d.add( group( `same${ n }`, text( x + SIZE / 2, y + SIZE + 154, '= 1024 rays', { size: 36, weight: 900, anchor: 'middle', fill: C.good } ) ) );
		d.add( group( `reach${ n }`, [ line( x + 2, 858, x + reach, 858, { stroke: HUES[ n ], sw: 12 } ), circle( x + 2, 858, 10, { fill: HUES[ n ] } ) ] ) );

		d.tl.show( `#c${ n }`, n === 0 ? cues[ 0 ] : cues[ 1 ] + ( n - 1 ) * 1.6 );
		d.tl.show( `#same${ n }`, d.cue( 'the same number of rays', n * 0.2 ) );
		d.tl.show( `#reach${ n }`, d.cue( 'its rays reach', n * 0.3 ) );

	}

}
