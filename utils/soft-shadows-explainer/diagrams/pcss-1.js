// Fernando's figure: two similar triangles give the width of the penumbra.

import { C, SAFE, arrow, group, line, rect, text } from '../shared/draw.js';
import { A, B, FLOOR, bracket, corner, expr, figure, flatRow, formula, head, left, right, triangles, v } from './_pcss.js';

export default function ( d ) {

	const { tl } = d;

	d.add( head( 'head', 'PCSS' ), text( SAFE.x, 280, 'Randima Fernando · NVIDIA, 2005 · Percentage-Closer Soft Shadows', { id: 'credit', size: 26, fill: C.dim } ) );

	// PCF, with a filter that has no width yet

	const row = flatRow( 960, 540, 1200, { h: 64 } ), wide = ( n ) => ( { x: 960 - n * row.w / 2 - 5, width: n * row.w + 10 } );

	d.add( group( 'intro', [
		row.svg,
		rect( wide( 5 ).x, 540 - 44, wide( 5 ).width, 88, { id: 'filter', stroke: C.sun, sw: 5, rx: 6 } ),
		text( 960, 460, 'PCF filter', { size: 30, weight: 700, anchor: 'middle' } ),
		text( 960, 640, 'how wide?', { id: 'ask', size: 30, weight: 700, anchor: 'middle', fill: C.sun } ),
	] ) );

	// the figure

	const [ cx, cy ] = v.pt( corner ), [ ax ] = v.pt( A ), [ bx ] = v.pt( B ), [ lx, ly ] = v.pt( right ), dx = 1500;

	d.add( triangles(), figure() );

	d.add( group( 'names', [
		text( lx + 24, ly + 10, 'light', { id: 'n-light', size: 30, fill: C.sun } ),
		text( v.pt( { x: - 2.2, y: 0 } )[ 0 ] - 20, cy + 24, 'occluder', { id: 'n-box', size: 30, fill: C.bounce, anchor: 'end' } ),
		text( SAFE.x + 20, FLOOR - 22, 'receiver', { id: 'n-floor', size: 30 } ),
	] ) );

	const dimension = ( id, y0, y1, parts, from ) => group( id, [
		line( from, y0, dx + 20, y0, { stroke: C.faint, sw: 2, dash: '6 8' } ), line( y1 === FLOOR ? dx - 20 : from, y1, dx + 20, y1, { stroke: C.faint, sw: 2, dash: '6 8' } ),
		arrow( dx, ( y0 + y1 ) / 2, dx, y0 + 3, { sw: 2.5 } ), arrow( dx, ( y0 + y1 ) / 2, dx, y1 - 3, { sw: 2.5 } ),
		expr( dx + 24, ( y0 + y1 ) / 2 + 10, parts, { size: 30, gap: 10 } ).svg,
	] );

	d.add(
		group( 'm-light', [ bracket( v.pt( left )[ 0 ], lx, ly - 22, { tick: 10 } ), expr( 1060, ly - 38, [[ 'w', 'light', null, C.sun ]], { size: 30, anchor: 'middle' } ).svg ] ),
		group( 'm-penumbra', [ bracket( ax, bx, FLOOR + 30, { stroke: C.bounce } ), expr( ( ax + bx ) / 2, FLOOR + 76, [[ 'w', 'penumbra', null, C.bounce ]], { size: 30, anchor: 'middle' } ).svg ] ),
		dimension( 'm-blocker', ly, cy, [[ 'd', 'blocker' ]], lx + 8 ),
		dimension( 'm-gap', cy, FLOOR, [[ 'd', 'receiver' ], '−', [ 'd', 'blocker' ]], cx + 8 ),
		formula().svg,
	);

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#credit', d.cue( 'Randima Fernando' ) );

	tl.show( '#intro', d.cue( 'keep PCF' ), { y: 16 } );
	tl.show( '#ask', d.cue( 'choose the width' ) );
	[ 2, 9, 5 ].forEach( ( n, k ) => tl.to( '#filter', { attr: wide( n ), duration: 0.6, ease: 'power2.inOut' }, d.cue( 'choose the width', k * 0.75 ) ) );

	const draw = d.cue( 'Draw the light' );

	tl.hide( '#intro', draw - 0.4 );
	tl.show( '#bar', draw, { scale: 0.05 } ).show( '#n-light', draw );
	tl.show( '.boxes, #n-box', d.cue( 'the edge of the occluder' ) );
	tl.show( '.floor, #n-floor', d.cue( 'the receiver' ) );

	const similar = d.cue( 'These two triangles' );

	tl.draw( '#rays .ray', similar - 0.9, { duration: 0.7, stagger: 0.15 } );
	tl.hide( '#names', similar - 0.3 );
	tl.show( '#tri-up', similar ).show( '#tri-down', similar + 0.35 );

	tl.show( '#m-penumbra, #f-lhs', d.cue( 'the width of the penumbra' ) );
	tl.show( '#m-light, #f-wl', d.cue( 'the size of the light' ) );
	tl.show( '#m-gap, #f-times, #f-num', d.cue( 'times the distance' ) );
	tl.show( '#m-blocker, #f-bar, #f-den', d.cue( 'divided by' ) );

}
