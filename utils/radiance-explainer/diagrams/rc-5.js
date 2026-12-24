import { C, Z, circle, full, group, label, reveal, tag } from './_flat.js';
import { pictures } from '../shared/flat.js';

export default function ( d ) {

	const t = d.tl, right = d.cue( 'Here is the right answer' ), back = d.cue( 'The near and far pieces', - 0.2 );

	d.add( full( 'first', pictures.cascades() ), label( 'Radiance cascades', 'tag', { fill: C.good } ) );
	reveal( d, 'exact', full( 'exact-image', pictures.reference() ), right, 1.4 );
	d.add( label( 'The right answer', 'tag-exact' ) );
	reveal( d, 'again', full( 'again-image', pictures.cascades() ), back, 1.4 );

	const ring = ( id, x, y, r ) => circle( x * Z, y * Z, r * Z, { id, fill: 'none', stroke: C.warn, sw: 9, dash: '18 14' } );
	d.add( label( 'Radiance cascades', 'tag-again', { fill: C.good } ), ring( 'ring0', 52, 62, 42 ), ring( 'ring1', 270, 128, 42 ), ring( 'torn', 214, 74, 27 ) );
	d.add( group( 'ship', tag( 960, 800, 'Path of Exile 2 · in screen space', { anchor: 'middle' } ) ) );

	t.hide( '#tag', right, { duration: 0.15 } );
	t.show( '#tag-exact', right + 0.5 );
	t.hide( '#tag-exact', back, { duration: 0.15 } );
	t.show( '#tag-again', back + 0.5 );
	t.show( '#ring0, #ring1', d.cue( 'rings around' ) );
	t.show( '#torn', d.cue( 'shadows that come apart' ) );
	t.hide( '#ring0, #ring1, #torn', d.cue( 'Later papers' ) );
	t.show( '#ship', d.cue( 'Path of Exile 2' ) );

}
