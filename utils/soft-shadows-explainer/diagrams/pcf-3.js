// The filter of PCF has one width: the same blur at a contact as far from the occluder.

import { C, SAFE, circle, group, path, text } from '../shared/draw.js';
import { makeMap, pcf, truth, view } from '../shared/shadow2d.js';
import { band } from './_band.js';


export default function ( d ) {

	const { tl } = d;
	const pier = { x0: 4.2, y0: 0, x1: 5, y1: 1.2 }, slab = { x0: - 1.4, y0: 3, x1: 1, y1: 3.3 };
	const scene = { light: { x: 0, y: 5.6, r: 0.8 }, boxes: [ slab, pier ], floor: [ - 7, 7 ] };
	const map = makeMap( scene, 64, 1.25 ), v = view( 960, 735, 100 ), floorY = 735;
	const texel = 2 * map.tan * scene.light.y / map.n, sx = ( x ) => v.pt( { x, y: 0 } )[ 0 ];

	const label = ( offset, content, opts = {} ) => text( sx( scene.floor[ 0 ] ) - 14, floorY + offset + 26, content, { size: 24, anchor: 'end', fill: C.dim, ...opts } );
	const bracket = ( x0, x1, y, opts = {} ) => path( `M ${ sx( x0 ) } ${ y - 9 } V ${ y + 9 } M ${ sx( x0 ) } ${ y } H ${ sx( x1 ) } M ${ sx( x1 ) } ${ y - 9 } V ${ y + 9 }`, { stroke: C.sun, sw: 4, ...opts } );

	// the filter is as wide at the edge of the far shadow as at the foot of the pier
	const edge = slab.x0 * scene.light.y / ( scene.light.y - slab.y0 );
	const widths = ( radius ) => [ edge, pier.x0 ].map( ( x ) => bracket( x - ( radius + 0.5 ) * texel, x + ( radius + 0.5 ) * texel, floorY + 122 ) );
	const blur = ( radius ) => band( v, scene, ( p ) => pcf( scene, map, p, radius ).visibility, { count: 175, offset: 58, h: 36 } );

	d.add( v.scene( scene ) );

	const [ lx, ly ] = v.pt( scene.light ), dx = sx( - 0.2 );

	d.add( group( 'light-size', [ bracket( - scene.light.r, scene.light.r, ly + 30, { stroke: C.dim, sw: 3 } ), text( lx + scene.light.r * v.scale + 22, ly + 39, 'light size', { size: 26, fill: C.dim } ) ] ) );
	d.add( group( 'distance', [
		path( `M ${ dx - 9 } ${ floorY - slab.y0 * v.scale + 8 } H ${ dx + 9 } M ${ dx } ${ floorY - slab.y0 * v.scale + 8 } V ${ floorY - 8 } M ${ dx - 9 } ${ floorY - 8 } H ${ dx + 9 }`, { stroke: C.dim, sw: 3 } ),
		text( dx + 20, floorY - slab.y0 * v.scale / 2 + 9, 'distance', { size: 26, fill: C.dim } ),
	] ) );

	d.add( group( 'real', [ band( v, scene, ( p ) => truth( scene, p, 200 ), { count: 175, offset: 14, h: 36 } ), label( 14, 'real' ) ] ) );
	d.add( group( 'narrow', [ blur( 2 ), widths( 2 ), label( 58, 'PCF' ) ] ) );
	d.add( group( 'wide', [ blur( 5 ), widths( 5 ), label( 58, 'PCF, wider' ) ] ) );
	d.add( label( 104, 'fixed width', { id: 'fixed', fill: C.sun, weight: 700 } ) );

	d.add( group( 'contact', [
		circle( sx( pier.x0 ), floorY, 20, { fill: 'none', stroke: C.warn, sw: 5 } ),
		text( sx( ( pier.x0 + pier.x1 ) / 2 ), floorY - pier.y1 * v.scale - 28, 'blurry at contact', { size: 30, weight: 700, anchor: 'middle', fill: C.warn } ),
	] ) );

	d.add( text( SAFE.x, 230, 'A fixed filter', { id: 'head', size: 52, weight: 900 } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#narrow, #fixed', d.cue( 'width of that filter' ) );
	tl.show( '#real', d.cue( 'It knows nothing' ) );
	tl.show( '#light-size', d.cue( 'size of the light' ) );
	tl.show( '#distance', d.cue( 'distance to the occluder' ) );

	const wider = d.cue( 'Make it wider' );

	tl.hide( '#narrow, #light-size, #distance', wider );
	tl.show( '#wide', wider, { duration: 0.6 } );
	tl.show( '#contact', d.cue( 'point of contact' ), { scale: 0.6 } );

}
