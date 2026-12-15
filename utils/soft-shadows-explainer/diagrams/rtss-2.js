// The shadow map is a heightfield, the surface that the light sees. Who traced rays through it before, and the name.

import { C, SAFE, group, panel, text } from '../shared/draw.js';
import { heightfield, map, scene, stage, v } from './_rtss.js';

// a card of a few lines: [ content, opts ]
function card( id, x, y, w, lines ) {

	return group( id, [ panel( x, y, w, 196, { accent: C.sun } ), lines.map( ( [ content, opts ], i ) => text( x + 32, y + [ 52, 96, 138, 170 ][ i ], content, opts ) ) ] );

}

export default function ( d ) {

	const { tl } = d;

	stage( d );

	const row = v.mapRow( scene, map, { distance: 1.6, id: 'row' } );

	d.add( heightfield( { draw: true } ) );
	d.add( row.svg, text( 960, row.y - 30, 'shadow map', { id: 'row-note', size: 26, fill: C.dim, anchor: 'middle' } ) );
	d.add( text( 1440, 800, 'heightfield', { id: 'surface-note', size: 30, weight: 700, fill: C.sun } ) );
	d.add( text( 960, 730, 'unknown', { id: 'hidden-note', size: 30, weight: 700, fill: C.dim, anchor: 'middle' } ) );

	d.add( card( 'paper', SAFE.x, 330, 560, [
		[ 'Agrawala, Ramamoorthi, Heirich, Moll', { size: 26, weight: 700 } ],
		[ 'SIGGRAPH 2000', { size: 26, fill: C.sun, weight: 700 } ],
		[ 'Efficient Image-Based Methods', { size: 24, fill: C.dim } ],
		[ 'for Rendering Soft Shadows', { size: 24, fill: C.dim } ],
	] ) );

	d.add( card( 'unreal', SAFE.right - 560, 330, 560, [
		[ 'Unreal Engine 5', { size: 30, weight: 700 } ],
		[ 'Virtual Shadow Maps', { size: 26 } ],
		[ 'Shadow Map Ray Tracing', { size: 26, fill: C.sun, weight: 700 } ],
	] ) );

	d.add( text( SAFE.x, 230, 'The shadow map is a heightfield', { id: 'head', size: 52, weight: 900 } ) );
	d.add( text( SAFE.x, 230, [[ 'RTSS', C.sun ], ' · ray traced soft shadows' ], { id: 'name', size: 52, weight: 900 } ) );

	tl.show( '#row .texel', d.cue( 'we do have a shadow map' ), { stagger: 0.012, duration: 0.25 } );
	tl.show( '#row-note', d.cue( 'we do have a shadow map', 0.3 ) );

	const field = d.cue( 'a depth map is a heightfield' );

	tl.show( '#head', field, { x: - 24 } );
	tl.to( '#world', { opacity: 0.35, duration: 0.5 }, field + 0.4 );
	tl.draw( '#surface', field + 0.4, { duration: 1.4 } );
	tl.show( '#surface-note', field + 1.2 );
	tl.show( '#hidden, #hidden-note', d.cue( 'the surface that the light sees', 0.9 ), { duration: 0.6 } );

	tl.show( '#paper', d.cue( 'In 2000' ), { x: - 24 } );
	tl.show( '#unreal', d.cue( 'Unreal Engine' ), { x: 24 } );

	const name = d.cue( 'I call the filter' );

	tl.hide( '#head', name - 0.3 );
	tl.show( '#name', name, { x: - 24 } );

}
