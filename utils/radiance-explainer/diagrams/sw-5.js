import { BACKDROP } from '../shared/draw.js';
import { C, arrow, circle, group, line, polygon, range, text, label } from './_flat.js';

// Slices of a volume, seen from the side: ( i, j ) of a slice and its depth k, in the frame.
const at = ( k, i, j ) => [ 250 + k * 250 + i * 46, 330 + j * 74 - i * 34 ];
const slice = ( k, opts ) => [ polygon( [ at( k, 0, 0 ), at( k, 5, 0 ), at( k, 5, 5 ), at( k, 0, 5 ) ], { fill: C.panel, 'fill-opacity': 0.85, stroke: C.dim, sw: 3, ...opts } ), range( 4, ( n ) => [ line( ...at( k, n + 1, 0 ), ...at( k, n + 1, 5 ), { stroke: C.faint, sw: 2 } ), line( ...at( k, 0, n + 1 ), ...at( k, 5, n + 1 ), { stroke: C.faint, sw: 2 } ) ] ) ];
const tile = ( k, i, j, fill, opacity = 0.8 ) => polygon( [ at( k, i, j ), at( k, i + 1, j ), at( k, i + 1, j + 1 ), at( k, i, j + 1 ) ], { fill, 'fill-opacity': opacity, stroke: fill, sw: 3 } );

export default function ( d ) {

	const t = d.tl, clip = d.cue( 'The sun and the lamps' ), alone = d.cue( 'Here are the bounces' );

	d.video( 'room-gi', { at: clip - 0.3, duration: alone - clip + 0.8, rect: [ 0, 0, 1920, 1080 ] } );
	d.video( 'room-bounce', { at: alone, rect: [ 0, 0, 1920, 1080 ] } );

	// a cube with four directions through each face that is seen
	const cx = 1540, cy = 500, r = 150, dirs = [];
	for ( const axis of [ 0, 1, 2 ] ) for ( const n of [ - 1, 1 ] ) for ( const u of [ - 1, 1 ] ) for ( const v of [ - 1, 1 ] ) {

		const p = [ 0, 0, 0 ];
		p[ axis ] = n; p[ ( axis + 1 ) % 3 ] = u * 0.4023; p[ ( axis + 2 ) % 3 ] = v * 0.4023;
		dirs.push( p );

	}

	const flat = ( [ x, y, z ], s = r ) => [ cx + ( x * 0.86 - z * 0.62 ) * s, cy - ( y * 0.92 - x * 0.3 - z * 0.42 ) * s ];
	const edges = range( 8, ( a ) => range( 3, ( b ) => a ^ ( 1 << b ) ).filter( ( b ) => b > a ).map( ( b ) => [ a, b ] ) ).flat().map( ( pair ) => pair.map( ( c ) => flat( [ c & 1 ? 1 : - 1, c & 2 ? 1 : - 1, c & 4 ? 1 : - 1 ] ) ) );
	const depth = ( p ) => p[ 0 ] * 0.5 + p[ 1 ] * 0.4 + p[ 2 ] * 0.77;

	const [ x, y ] = at( 3, 2.5, 2.5 ), [ bx, by ] = at( 2, 1.98, 1.98 );

	d.add( group( 'stage', [
		BACKDROP,
		group( 'slices', range( 4, ( k ) => group( `slice${ k }`, slice( k ), { cls: 'slice' } ) ) ),
		group( 'four', [ tile( 2, 1, 1, C.bounce ), tile( 2, 2, 1, C.bounce ), tile( 2, 1, 2, C.bounce ), tile( 2, 2, 2, C.bounce ) ] ),
		group( 'target', [ tile( 3, 2, 2, C.sun ) ] ),
		arrow( x, y, bx, by, { id: 'back', stroke: C.ink, sw: 7, head: 24 } ),
		group( 'cube', [
			edges.map( ( [ a, b ] ) => line( ...a, ...b, { stroke: C.faint, sw: 3 } ) ),
			dirs.sort( ( a, b ) => depth( a ) - depth( b ) ).map( ( p ) => arrow( ...flat( p, 0 ), ...flat( p, r * 1.55 ), { stroke: depth( p ) > 0 ? C.sun : '#8a854f', sw: 4, head: 16 } ) ),
			circle( cx, cy, 9, { fill: C.ink } ),
			text( cx, 830, '24 directions', { size: 38, weight: 700, anchor: 'middle' } ),
		] ),
	] ) );
	d.add( label( 'Bounced light alone', 'alone', { fill: C.good } ) );

	t.show( '#slices .slice', 0.2, { stagger: 0.25 } );
	t.show( '#target, #back', d.cue( 'one step back' ) );
	t.show( '#four', d.cue( 'between four cells' ) );
	t.show( '#cube', d.cue( 'twenty-four directions' ) );
	t.hide( '#stage', clip, { duration: 0.4 } );
	t.show( '#alone', alone );

}
