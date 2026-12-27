import { C, label } from './_flat.js';

export default function ( d ) {

	const levels = d.cue( 'nested' );

	// both shots have the same camera, so the second goes on where the first is
	d.video( 'short-voxels', { duration: levels, rect: [ 0, 0, 1920, 1080 ] } );
	d.video( 'short-levels', { at: levels, in: levels, rect: [ 0, 0, 1920, 1080 ] } );

	d.add( label( 'The scene as voxels', 'voxels' ), label( 'One color per level', 'levels', { fill: C.sun } ) );
	d.tl.hide( '#voxels', levels, { duration: 0.1 } );
	d.tl.show( '#levels', levels, { duration: 0.1 } );

}
