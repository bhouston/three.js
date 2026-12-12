// A regular grid of 64 samples in a pixel: as a vertical edge sweeps across it, whole columns switch at once, so it measures 8 levels.

import { C, group, line, path, rect, text } from '../shared/draw.js';
import { gridPoints } from '../shared/taa2d.js';
import { edge, head, pixel, sweep } from './_alias.js';

export default function ( d ) {

	const { tl } = d, N = 8, size = 520, lead = 0.02;
	const p = pixel( 'p', 96, 300, size ), offsets = gridPoints( N ), measured = sweep( offsets );

	d.add( head( 'head', 'A regular grid' ) );
	d.add( p.square(), p.shapes( edge( - lead ) ), p.frame() );
	d.add( p.dots( offsets, { id: 'samples', r: 11, mark: ( k ) => `c${ k % N }` } ) );
	d.add( text( 96 + size / 2, 300 + size + 50, `${ offsets.length } samples`, { id: 'count', size: 36, weight: 900, anchor: 'middle' } ) );

	// one column of the grid: its samples all switch together

	const column = 5, cx = p.v.X( ( column + 0.5 ) / N );

	d.add( group( 'column', [
		rect( cx - 26, 300 + 10, 52, size - 20, { stroke: C.warn, sw: 4, rx: 26 } ),
		text( cx, 282, `${ N } samples, one answer`, { size: 26, weight: 700, fill: C.warn, anchor: 'middle' } ),
	] ) );

	// what the grid measures against where the edge is: a staircase around the true coverage

	const gx = 800, gy = 330, gw = 940, gh = 440, X = ( e ) => gx + e * gw, Y = ( value ) => gy + gh - value * gh;
	const stairs = `M ${ X( 0 ) } ${ Y( 0 ) }` + measured.values.map( ( [ e, value ] ) => ` H ${ X( e ).toFixed( 1 ) } V ${ Y( value ).toFixed( 1 ) }` ).join( '' );

	d.add( group( 'graph', [
		line( X( 0 ), Y( 0 ), X( 1 ), Y( 1 ), { stroke: C.dim, sw: 3, dash: '10 10' } ),
		path( stairs, { stroke: C.warn, sw: 5, 'stroke-linejoin': 'miter' } ),
		rect( gx - lead * gw, gy - 10, gw * ( 1 + lead ) + 6, gh + 20, { id: 'cover', fill: C.ground } ),
		path( `M ${ gx } ${ gy - 20 } V ${ gy + gh } H ${ gx + gw + 20 }`, { stroke: C.ink, sw: 3 } ),
		text( gx + gw, gy + gh + 46, 'edge position →', { size: 30, fill: C.dim, anchor: 'end' } ),
		text( gx + 24, gy + 6, 'coverage measured', { size: 30, fill: C.dim } ),
		text( X( 0.56 ), Y( 0.3 ), 'true coverage', { id: 'true', size: 30, fill: C.dim } ),
		text( X( 0.12 ), Y( 0.62 ), `only ${ measured.levels } levels`, { id: 'levels', size: 52, weight: 900, fill: C.warn } ),
	] ) );

	tl.show( '#head', d.cue( 'regular grid' ), { x: - 24 } );
	tl.show( '#samples .dot', d.cue( 'regular grid' ), { stagger: 0.015, duration: 0.2, scale: 0.2 } );
	tl.show( '#count', d.cue( 'sixty four' ) );

	// the sweep: the edge crosses the pixel, each column lights up as it is passed, and the graph is uncovered with it

	const start = d.cue( 'But a grid' ), length = d.duration - 0.3 - start, when = ( e ) => start + length * ( e + lead ) / ( 1 + lead );

	tl.show( '#graph', start );
	tl.fromTo( '#p-shapes', { x: 0 }, { x: size * ( 1 + lead ), duration: length, ease: 'none' }, start );
	tl.fromTo( '#cover', { scaleX: 1 }, { scaleX: 0, transformOrigin: '100% 50%', duration: length, ease: 'none' }, start );

	for ( let c = 0; c < N; c ++ ) tl.to( `#samples .c${ c }`, { fill: C.sun, duration: 0.1 }, when( ( c + 0.5 ) / N ) );

	tl.show( '#true', when( 0.4 ) );
	tl.show( '#column', d.cue( 'line up' ), { scale: 0.8 } );
	tl.show( '#levels', d.cue( 'measure the same thing' ), { x: - 16 } );

}
