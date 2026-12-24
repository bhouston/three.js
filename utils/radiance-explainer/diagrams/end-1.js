import { C, full, label, tag } from './_flat.js';
import { pictures } from '../shared/flat.js';

export default function ( d ) {

	const t = d.tl, sweep = d.cue( 'Sweeping stops' ), split = d.cue( 'And splitting stops' );

	d.video( 'room-gi', { at: sweep, duration: split - sweep, in: 2, rect: [ 0, 0, 1920, 1080 ] } );
	d.video( 'sponza-gi', { at: split, in: 0, rect: [ 0, 0, 1920, 1080 ] } );
	d.add( full( 'flat', pictures.cascades() ), label( 'Radiance cascades', 'a' ), label( 'Radiance sweeping', 'b' ), label( 'Split radiance cascades', 'c' ) );

	t.set( '#flat, #a', { opacity: 0 }, sweep );
	t.show( '#b', sweep, { duration: 0.1 } );
	t.set( '#b', { opacity: 0 }, split );
	t.show( '#c', split, { duration: 0.1 } );
	d.add( tag( 960, 790, 'Papers and live demos in the description', { id: 'links', anchor: 'middle', fill: C.sun } ) );
	t.show( '#links', d.cue( 'The papers and' ) );

}
