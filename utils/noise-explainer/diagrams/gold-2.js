// A step of one over the golden ratio: every new point splits the largest gap, the gaps come in at most
// three sizes, and a sunflower places its seeds the same way.

import { C, circle, group, line, rect, text } from '../shared/draw.js';
import { gaps, phi } from '../shared/noise.js';
import { arc, golden, range, ring } from './_gold.js';

const CX = 480, CY = 530, R = 290, COL = 920;
const FIRST = 13, ALL = 30; // points placed one at a time, and points in the end
const SIZES = [ C.sun, C.bounce, C.violet ]; // of a gap: large, medium, small

// The gap of the first `n` points that point `n` lands in, as [ from, to ] around the circle, and whether it is the largest.
function split( n ) {

	const sorted = range( n, golden ).sort( ( a, b ) => a - b ), p = golden( n );
	const k = ( sorted.findLastIndex( ( v ) => v <= p ) + n ) % n, all = gaps( sorted );

	return { from: sorted[ k ], to: sorted[ ( k + 1 ) % n ], largest: all[ k ] > Math.max( ...all ) - 1e-9 };

}

export default function ( d ) {

	const { tl } = d, step = d.cue( 'Step by one over' ), many = d.cue( 'However many' ), three = d.cue( 'at most three sizes' );
	const flower = d.cue( 'Sunflowers' ), names = d.cue( 'In the literature' );

	// the gaps of all the points, colored by size
	const points = range( ALL, golden ).sort( ( a, b ) => a - b ), all = gaps( points );
	const sizes = [ ...new Set( all.map( ( g ) => g.toFixed( 6 ) ) ) ].sort().reverse();

	d.add( ring( CX, CY, R ) );
	d.add( group( 'sizes', all.map( ( g, i ) => arc( CX, CY, R, points[ i ] + 0.004, points[ i ] + g - 0.004, { stroke: SIZES[ sizes.indexOf( g.toFixed( 6 ) ) ], sw: 22 } ) ) ) );

	// the points, and the gap that each of the first ones splits
	for ( let n = 2; n < FIRST; n ++ ) {

		const { from, to, largest } = split( n );
		if ( ! largest ) throw new Error( `gold-2: point ${ n } does not land in the largest gap.` );
		d.add( arc( CX, CY, R, from, to, { id: `gap${ n }`, stroke: C.sun, sw: 22, opacity: 0.55 } ) );

	}

	d.add( range( ALL, ( n ) => circle( CX + R * Math.sin( golden( n ) * Math.PI * 2 ), CY - R * Math.cos( golden( n ) * Math.PI * 2 ), 13, { id: `p${ n }`, cls: n < FIRST ? '' : 'rest', fill: C.ink, stroke: C.ground, sw: 4 } ) ) );

	const pace = ( many - step - 0.6 ) / ( FIRST - 1 );

	for ( let n = 0; n < FIRST; n ++ ) {

		const at = step + 0.3 + n * pace;

		tl.show( `#p${ n }`, at, { scale: 2.5, duration: 0.25 } );

		if ( n >= 2 ) {

			tl.show( `#gap${ n }`, at - pace * 0.55, { duration: 0.15 } );
			tl.hide( `#gap${ n }`, at + pace * 0.3, { duration: 0.15 } );

		}

	}

	tl.show( '.rest', many, { stagger: ( three - many - 0.5 ) / ( ALL - FIRST ), duration: 0.2, scale: 2.5 } );
	tl.show( '#sizes', three, { duration: 0.6 } );

	// the golden ratio and its step
	d.add( group( 'ratio', [
		text( COL, 330, 'ϕ = 1.618…', { size: 110, weight: 900, mono: true, fill: C.sun } ),
		text( COL, 410, 'the golden ratio', { size: 44, weight: 700 } ),
		text( COL, 560, [ 'step = ', [ '1/ϕ', C.sun ]], { id: 'step', size: 64, weight: 900, mono: true } ),
		text( COL, 650, 'into the largest gap', { id: 'largest', size: 44, weight: 700, fill: C.sun } ),
	] ) );

	tl.show( '#ratio', 0.3 );
	tl.show( '#step', step, { y: 16 } );
	tl.show( '#largest', d.cue( 'lands in the largest gap' ), { y: 16 } );
	tl.hide( '#ratio', three - 0.4 );

	// the three sizes, to scale
	d.add( group( 'theorem', [
		text( COL, 330, 'three gap theorem', { size: 64, weight: 900 } ),
		sizes.map( ( size, i ) => [
			rect( COL, 420 + i * 90, Number( size ) * 6000, 34, { fill: SIZES[ i ], rx: 6 } ),
			text( COL + Number( size ) * 6000 + 28, 448 + i * 90, [ 'large', 'medium', 'small' ][ i ], { size: 34, fill: SIZES[ i ], weight: 700 } ),
		] ),
	] ) );

	tl.show( '#theorem', three, { y: 16 } );
	tl.hide( '#theorem', flower - 0.4 );

	// a sunflower: seed k is k steps around and the root of k out
	const SEEDS = 400, FX = 1370, FY = 470, FR = 250;

	d.add( group( 'flower', [
		range( SEEDS, ( k ) => {

			const a = ( k + 1 ) / phi( 1 ) * Math.PI * 2, r = FR * Math.sqrt( ( k + 0.5 ) / SEEDS );
			return circle( FX + r * Math.sin( a ), FY - r * Math.cos( a ), 7.5, { fill: C.sun, cls: 'seed' } );

		} ),
	] ) );

	d.add( group( 'names', [
		line( COL, 760, 1824, 760, { stroke: C.edge, sw: 3 } ),
		text( FX, 825, 'Kronecker sequence', { id: 'kronecker', size: 52, weight: 900, anchor: 'middle' } ),
		text( FX, 882, 'or Weyl sequence', { id: 'weyl', size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
	] ) );

	tl.show( '.seed', flower, { stagger: Math.min( 0.006, ( names - flower - 0.6 ) / SEEDS ), duration: 0.2 } );
	tl.show( '#names', names - 0.2 );
	tl.show( '#kronecker', d.cue( 'Kronecker sequence' ), { y: 16 } );
	tl.show( '#weyl', d.cue( 'Weyl sequence' ), { y: 16 } );

}
