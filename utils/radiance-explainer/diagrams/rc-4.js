import { C, HUES, circle, full, group, line, polygon, range, rect, text } from './_flat.js';
import { pictures } from '../shared/flat.js';

const S = 230; // the spacing of the near probes
const P = [ 620, 600 ];
const far = [[ - 0.5, - 0.5 ], [ 1.5, - 0.5 ], [ - 0.5, 1.5 ], [ 1.5, 1.5 ]].map( ( [ i, j ] ) => [ P[ 0 ] + ( i ) * S * 1, P[ 1 ] - ( j ) * S * 1 ] );

export default function ( d ) {

	const t = d.tl, A = 0, spread = Math.PI / 8;
	const ray = ( [ x, y ], a, r0, r1, opts ) => line( x + Math.cos( a ) * r0, y + Math.sin( a ) * r0, x + Math.cos( a ) * r1, y + Math.sin( a ) * r1, opts );
	const weights = [ 9, 3, 3, 1 ];

	d.add( group( 'stage', [
		group( 'near', [ ray( P, A, 0, 210, { stroke: HUES[ 0 ], sw: 12 } ), circle( ...P, 22, { fill: HUES[ 0 ] } ), text( P[ 0 ], P[ 1 ] + 64, 'Near probe', { size: 28, weight: 700, anchor: 'middle', fill: HUES[ 0 ] } ) ] ),
		group( 'wall', [ polygon( [[ 806, 500 ], [ 856, 500 ], [ 856, 700 ], [ 806, 700 ]], { fill: C.sun, stroke: C.ink, sw: 4 } ), text( 890, 612, 'Hit: that’s the answer', { size: 34, weight: 700, fill: C.sun } ) ] ),
		group( 'through', text( 860, 612, 'Clear: ask the next cascade', { size: 34, weight: 700, fill: HUES[ 1 ] } ) ),
		group( 'far', far.map( ( p, i ) => [ line( ...P, ...p, { stroke: HUES[ 1 ], sw: weights[ i ] + 2, opacity: 0.35 } ), circle( ...p, 26, { fill: HUES[ 1 ] } ) ] ) ),
		group( 'weights', far.map( ( [ x, y ], i ) => text( x - 44, y + 10, weights[ i ] + '⁄16', { size: 30, weight: 900, anchor: 'end' } ) ) ),
		far.map( ( p, i ) => group( `cone${ i }`, range( 4, ( k ) => ray( p, A + ( ( k + 0.5 ) / 4 - 0.5 ) * 2 * spread, 210, 460, { stroke: HUES[ 1 ], sw: 5 } ) + ray( p, A + ( ( k + 0.5 ) / 4 - 0.5 ) * 2 * spread, 30, 210, { stroke: HUES[ 1 ], sw: 2, opacity: 0.35, dash: '6 8' } ) ), { cls: 'cone' } ) ),
		group( 'mean', [ rect( 1390, 420, 430, 150, { fill: C.panel, stroke: C.edge, sw: 2, rx: 14 } ), text( 1605, 482, '4 probes, blended', { size: 32, weight: 700, anchor: 'middle' } ), text( 1605, 534, '4 directions, averaged', { size: 32, weight: 700, anchor: 'middle', fill: HUES[ 1 ] } ) ] ),
	] ) );
	d.add( full( 'image', pictures.cascades() ) );

	t.show( '#wall', d.cue( 'If its interval hit' ) );
	t.hide( '#wall', d.cue( 'If it got through' ) );
	t.show( '#through', d.cue( 'If it got through' ) );
	t.show( '#far', d.cue( 'Our probe sits' ) );
	t.hide( '#through', d.cue( 'Our probe sits' ) );
	t.show( '#weights', d.cue( 'we blend them' ) );
	t.show( '#stage .cone', d.cue( 'Each has four' ), { stagger: 0.15 } );
	t.show( '#mean', d.cue( 'we average those' ) );
	t.show( '#image', d.cue( 'the finest cascade ends' ), { duration: 1.4 } );

}
