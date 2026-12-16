// Interleaved gradient noise against a hash. The nine values of a 3 by 3 block, sorted on a line with their average:
// spread evenly for the one, clumped for the other. Then the pairs made of them: lines for the one, the square for the other.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';
import { hash, ign, phi } from '../shared/noise.js';
import { fract, outline, pixels } from './_pix.js';

export default function ( d ) {

	const { tl } = d;
	const LX = 120, RX = 1080, GY = 240, CELL = 36, COLS = 20, ROWS = 12, W = COLS * CELL, H = ROWS * CELL;
	const BX = 7, BY = 4; // the block
	const LY = 770; // the number line
	const SQ = 400, SY = 262; // the square of pairs
	const K = 4 / phi( 2 ) ** 2; // the second number is the first, scaled

	const white = ( i, j ) => hash( i, j )[ 0 ];

	const numbers = ( id, x, value, fill ) => {

		const values = [];
		for ( let j = 0; j < 3; j ++ ) for ( let i = 0; i < 3; i ++ ) values.push( value( BX + i, BY + j ) );
		values.sort( ( a, b ) => a - b );

		const mean = values.reduce( ( sum, v ) => sum + v, 0 ) / 9, mx = x + mean * W;

		return group( id, [
			line( x, LY, x + W, LY, { stroke: C.dim, sw: 3 } ),
			[ 0, 1 ].map( ( v ) => [ line( x + v * W, LY - 14, x + v * W, LY + 14, { stroke: C.dim, sw: 3 } ), text( x + v * W, LY + 50, String( v ), { size: 26, mono: true, fill: C.dim, anchor: 'middle' } ) ] ),
			line( x + W / 2, LY - 34, x + W / 2, LY + 34, { stroke: C.dim, sw: 2.5, dash: '6 7' } ),
			values.map( ( v ) => circle( x + v * W, LY, 12, { fill, stroke: C.ground, sw: 2.5, cls: `${ id }-v` } ) ),
			group( `${ id }-mean`, [
				polygon( [ [ mx, LY + 20 ], [ mx - 15, LY + 46 ], [ mx + 15, LY + 46 ] ], { fill: C.ink } ),
				text( mx, LY + 82, 'average', { size: 28, weight: 700, anchor: 'middle' } ),
			] ),
		] );

	};

	const pairs = ( id, x, pair, fill ) => {

		const points = [];
		for ( let j = 0; j < 16; j ++ ) for ( let i = 0; i < 16; i ++ ) points.push( pair( i, j ) );

		return group( id, [
			rect( x, SY, SQ, SQ, { fill: C.panel, stroke: C.edge, sw: 2 } ),
			points.map( ( [ u, v ] ) => circle( x + u * SQ, SY + SQ - v * SQ, 5, { fill } ) ),
			text( x, SY + SQ + 36, 'first number →', { size: 26, fill: C.dim } ),
			text( x - 16, SY + SQ, 'second number →', { size: 26, fill: C.dim, transform: `rotate(-90 ${ x - 16 } ${ SY + SQ })` } ),
		] );

	};

	const row = ( id, x, y, label, fill ) => group( id, [ circle( x, y - 11, 9, { fill } ), text( x + 26, y, label, { size: 34, weight: 700, fill } ) ] );
	const PL = LX + 160, PR = RX + 160; // the left of the squares

	d.add(
		group( 'ignhead', [
			text( LX, 205, 'Interleaved gradient noise', { size: 40, weight: 700, fill: C.sun } ),
			text( LX + W, 205, 'Jimenez, 2014', { id: 'credit', size: 28, fill: C.dim, anchor: 'end' } ),
		] ),
		text( RX, 205, 'Hash', { id: 'hashhead', size: 40, weight: 700, fill: C.bounce } ),

		group( 'igngrid', [ pixels( LX, GY, COLS, ROWS, CELL, ign ), outline( LX, GY, CELL, BX, BY, 3, 3, { id: 'ignblock', sw: 5 } ) ] ),
		group( 'hashgrid', [ pixels( RX, GY, COLS, ROWS, CELL, white ), outline( RX, GY, CELL, BX, BY, 3, 3, { id: 'hashblock', sw: 5, stroke: C.bounce } ) ] ),
		numbers( 'ignline', LX, ign, C.sun ),
		numbers( 'hashline', RX, white, C.bounce ),

		pairs( 'ignpairs', PL, ( i, j ) => [ ign( i, j ), fract( ign( i, j ) * K ) ], C.sun ),
		pairs( 'hashpairs', PR, ( i, j ) => hash( i, j ), C.bounce ),
		text( PL + SQ + 24, SY + 40, 'lines', { id: 'lines', size: 34, weight: 700, fill: C.warn } ),

		row( 'r-even', LX, 770, 'even in 3 × 3', C.good ),
		row( 'r-one', LX, 834, 'one dimension', C.warn ),
		row( 'r-any', RX, 834, 'any number of dimensions', C.good ),
		row( 'r-help', RX, 770, 'neighbors do not help', C.warn ),
	);

	tl.show( '#ignhead', d.cue( 'Interleaved gradient noise' ), { y: 12 } );
	tl.show( '#igngrid', d.cue( 'Interleaved gradient noise' ) + 0.2, { duration: 0.8 } );
	tl.show( '#credit', d.cue( 'Jorge Jimenez' ) );
	tl.show( '#ignblock', d.cue( 'three by three block' ) );
	tl.show( '#ignline', d.cue( 'its nine values' ) );
	tl.show( '.ignline-v', d.cue( 'its nine values' ) + 0.2, { stagger: 0.08, scale: 0.3 } );
	tl.show( '#ignline-mean', d.cue( 'spread evenly' ) + 0.5 );

	// the same block of the hash
	tl.show( '#hashblock', d.cue( 'so a small blur' ) );
	tl.show( '#hashline', d.cue( 'so a small blur' ) + 0.2 );
	tl.show( '.hashline-v', d.cue( 'so a small blur' ) + 0.4, { stagger: 0.08, scale: 0.3 } );
	tl.show( '#hashline-mean', d.cue( 'removes far more' ) );

	const one = d.cue( 'But it is one dimension' );

	tl.hide( '#ignline, #hashline', one - 0.3 );
	tl.show( '#r-even', one - 0.1 );
	tl.show( '#r-one', one + 0.3 );
	tl.hide( '#igngrid', d.cue( 'Use it for a second' ) - 0.3 );
	tl.show( '#ignpairs', d.cue( 'Use it for a second' ) );
	tl.show( '#lines', d.cue( 'back on the lines' ) );

	tl.hide( '#hashgrid', d.cue( 'A hash has no structure' ) - 0.3 );
	tl.show( '#hashpairs', d.cue( 'A hash has no structure' ) );
	tl.show( '#r-any', d.cue( 'as many dimensions' ) );
	tl.show( '#r-help', d.cue( 'its neighbors' ) );

}
