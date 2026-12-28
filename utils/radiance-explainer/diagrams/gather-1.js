import { C, Z, circle, css, dark, fan, full, group, isLit, label, lamp, line } from './_flat.js';
import { pictures } from '../shared/flat.js';

export default function ( d ) {

	const x = 150, y = 130, rays = fan( x, y, 40 );
	const mean = rays.reduce( ( sum, { light } ) => sum.map( ( v, c ) => v + light[ c ] / rays.length ), [ 0, 0, 0 ] );

	d.add(
		dark( 'dark' ),
		group( 'rays', rays.map( ( { x: rx, y: ry, light } ) => line( x * Z, y * Z, rx, ry, { cls: 'ray', draw: true, stroke: isLit( light ) ? lamp( light ) : C.faint, sw: isLit( light ) ? 6 : 2.5 } ) ) ),
		circle( x * Z, y * Z, 16, { id: 'point', fill: C.ink } ),
		circle( x * Z, y * Z, 44, { id: 'mean', fill: css( mean ), stroke: C.ink, sw: 5 } ),
		full( 'image', pictures.reference() ),
		label( 'The right answer', 'tag' ),
	);

	d.tl.show( '#point', d.cue( 'The light at any point' ) );
	d.tl.draw( '#rays .ray', d.cue( 'send out rays' ), { duration: 0.5, stagger: 0.03 } );
	d.tl.show( '#mean', d.cue( 'take the average' ), { scale: 0.2 } );
	d.tl.show( '#image', d.cue( 'at every pixel' ), { duration: 1.4 } );
	d.tl.show( '#tag', d.cue( 'you get this' ) );

}
