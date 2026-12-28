import { C, full, label, reveal } from './_flat.js';
import { H, SCENE, W, cached, pictures, trace } from '../shared/flat.js';

// The beam of sw-1 as it should be: a ray against the direction from every pixel.
const exact = () => cached( 'exact-beam', () => {

	const out = new Float64Array( W * H * 3 ), length = Math.hypot( 1, 0.38 );
	for ( let k = 0; k < W * H; k ++ ) out.set( trace( SCENE, k % W + 0.5, Math.floor( k / W ) + 0.5, - 1 / length, - 0.38 / length )?.light ?? [ 0, 0, 0 ], k * 3 );
	return out;

} );

export default function ( d ) {

	const t = d.tl, few = d.cue( 'With too few directions' ), beam = d.cue( 'This beam should' ), slow = d.cue( 'But every step' ), last = d.cue( 'Oddly enough' );

	d.add( full( 'good', pictures.sweep( 8 ) ), label( 'Discrete ordinates method', 'name' ), full( 'spokes', pictures.sweep( 1 ) ), label( '8 directions', 'eight' ), label( 'Ray effect', 'ray', { fill: C.warn } ), full( 'exact', exact(), { exposure: 0.35 } ), label( 'What it should be', 'should' ) );
	reveal( d, 'spread', full( 'spread-image', pictures.beam(), { exposure: 0.35 } ), slow, 1.6 );
	d.add( label( 'False scattering', 'false', { fill: C.warn } ), full( 'both', pictures.sweep( 1 ) ), label( 'Blurred spokes', 'blurred' ) );

	t.show( '#name', d.cue( 'discrete ordinates' ) );
	t.hide( '#name', few, { duration: 0.15 } );
	t.show( '#spokes', few, { duration: 0.6 } );
	t.show( '#eight', few + 0.2 );
	t.hide( '#eight', d.cue( 'the ray effect' ), { duration: 0.15 } );
	t.show( '#ray', d.cue( 'the ray effect' ) );
	t.show( '#exact', beam, { duration: 0.6 } );
	t.hide( '#ray', beam, { duration: 0.15 } );
	t.show( '#should', beam + 0.3 );
	t.hide( '#should', slow, { duration: 0.15 } );
	t.show( '#false', d.cue( 'That\'s false scattering' ) );
	t.show( '#both', last, { duration: 0.6 } );
	t.show( '#blurred', last + 0.4 );

}
