// The mip bias in three.js: the storefronts of Littlest Tokyo through TAAU at half resolution, and the bias wiped in over them.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	d.strips( [ 'store-plain', 'store-bias' ], { wipe: [ 0.76, 0.24 ] } );
	d.add( tag( 96, 176, 'TAAU · no mip bias', { fill: C.warn } ), tag( 1824, 176, 'TAAU · mip bias', { anchor: 'end', fill: C.good } ) );

}
