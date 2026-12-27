import { C, tag } from './_flat.js';

export default function ( d ) {

	d.video( 'short-sun', { rect: [ 0, 0, 1920, 1080 ] } );

	d.add( tag( 96, 176, 'Split Radiance Cascades', { id: 'name', fill: C.sun } ), tag( 96, 248, 'Freeman, Sannikov and Pitt-Francis, 2026', { id: 'paper' } ) );
	d.tl.show( '#name', d.cue( 'Nothing is baked' ), { x: - 24 } );
	d.tl.show( '#paper', d.cue( 'Nothing is baked', 0.3 ), { x: - 24 } );

}
