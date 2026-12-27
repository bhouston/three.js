import { C, arrow, dark, full, group, label, line, range, rect } from './_flat.js';
import { pictures } from '../shared/flat.js';

export default function ( d ) {

	const walk = d.cue( 'Now let the light walk' ), sweep = d.duration - walk + 1.2, t = d.tl;

	d.add( dark( 'dark' ) );
	d.add( `<clipPath id="lit">${ rect( 0, 0, 0, 1080, { id: 'edge' } ) }</clipPath>`, group( null, full( 'beam', pictures.beam() ), { 'clip-path': 'url(#lit)' } ) );
	d.add( group( 'columns', range( 47, ( i ) => line( ( i + 1 ) * 40, 0, ( i + 1 ) * 40, 1080, { stroke: C.ink, sw: 1.5, opacity: 0.28 } ) ) ) );
	d.add( group( 'direction', [ rect( 1330, 150, 460, 210, { fill: C.ground, 'fill-opacity': 0.92, stroke: C.edge, sw: 3 } ), arrow( 1390, 190, 1390 + 340, 190 + 340 * 0.38, { stroke: C.sun, sw: 10, head: 34 } ) ] ) );
	d.add( rect( - 40, 0, 40, 1080, { id: 'front', fill: C.ink, 'fill-opacity': 0.55 } ) );

	t.show( '#columns', d.cue( 'Cut the scene' ) );
	t.show( '#direction', d.cue( 'pick one direction' ) );

	// one column of the picture at a time, so the front steps
	const steps = 48;
	t.to( '#edge', { attr: { width: 1920 }, duration: sweep - 1.4, ease: `steps(${ steps })` }, walk );
	t.to( '#front', { x: 1960, duration: ( sweep - 1.4 ) * 49 / 48, ease: `steps(${ steps + 1 })` }, walk );
	t.hide( '#columns', d.duration - 0.8, { duration: 0.4 } );
	d.add( label( 'One direction', 'tag' ) );
	t.show( '#tag', walk );

}
