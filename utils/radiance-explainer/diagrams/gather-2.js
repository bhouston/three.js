import { C, Z, circle, full, label, mixed, reveal } from './_flat.js';
import { SCENE, cached, pictures, random, traced } from '../shared/flat.js';

// the amber lamp moves, and the history still holds three parts of the old light to one of the new
const MOVED = SCENE.map( ( shape, i ) => i === 0 ? { ...shape, circle: [ 140, 158, 13 ] } : shape );
const many = () => cached( 'many', () => traced( SCENE, 160, random( 3 ) ) );
const lag = () => cached( 'lag', () => mixed( many(), traced( MOVED, 40, random( 5 ) ), 0.25 ) );

export default function ( d ) {

	d.add( full( 'noisy', pictures.noisy() ), label( '8 rays per pixel', 'few' ) );

	reveal( d, 'many', full( 'many-image', many() ), d.cue( 'average over many frames' ) );
	d.add( label( 'Averaged over 20 frames', 'averaged' ) );
	d.tl.hide( '#few', d.cue( 'average over many frames' ), { duration: 0.15 } );
	d.tl.show( '#averaged', d.cue( 'average over many frames', 0.6 ) );

	const move = d.cue( 'Move a lamp' );

	d.add(
		full( 'lag', lag(), { scene: MOVED } ),
		circle( 52 * Z, 62 * Z, 150, { id: 'old', fill: 'none', stroke: C.warn, sw: 6, dash: '18 14' } ),
		label( 'Old light lingers', 'late', { fill: C.warn } ),
	);
	d.tl.show( '#lag', move, { duration: 0.15 } );
	d.tl.hide( '#averaged', move, { duration: 0.15 } );
	d.tl.show( '#old, #late', d.cue( 'old light lingers' ) );

}
