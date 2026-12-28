import { C, Z, circle, full, group, label, range } from './_flat.js';
import { H, POSTS, W, pictures } from '../shared/flat.js';

export default function ( d ) {

	const t = d.tl, S = 16; // the cascade that sees the lamp from the right half has probes 16 pixels apart

	d.add( full( 'posts', pictures.postsCascades(), { scene: POSTS } ), label( 'Radiance cascades', 'tag' ) );
	d.add( circle( 20 * Z, 90 * Z, 60, { id: 'lamp', fill: 'none', stroke: C.warn, sw: 9, dash: '18 14' } ) );
	d.add( group( 'probes', range( Math.ceil( H / S ), ( j ) => range( W / S, ( i ) => circle( ( i + 0.5 ) * S * Z, ( j + 0.5 ) * S * Z, 9, { fill: C.ink, stroke: C.ground, sw: 3 } ) ) ) ) );

	t.show( '#lamp', d.cue( 'a small lamp' ) );
	t.hide( '#lamp', d.cue( 'These shadows' ) );
	t.show( '#probes', d.cue( 'widely spaced probes' ) );

}
