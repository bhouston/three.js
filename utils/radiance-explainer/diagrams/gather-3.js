import { C, Z, circle, dark, full, group, label, range, text, rect, css, reveal, fan, line, lamp, isLit } from './_flat.js';
import { H, W, inside, SCENE, pictures } from '../shared/flat.js';

export default function ( d ) {

	const S = 20, coarse = pictures.coarse();
	const spots = range( W / S * H / S, ( i ) => [ ( i % ( W / S ) + 0.5 ) * S, ( Math.floor( i / ( W / S ) ) + 0.5 ) * S ] ).filter( ( [ x, y ] ) => ! inside( SCENE, x, y ) );
	const at = ( x, y ) => {

		const k = ( Math.floor( y ) * W + Math.floor( x ) ) * 3; return [ coarse[ k ], coarse[ k + 1 ], coarse[ k + 2 ] ];

	};

	const one = fan( 150, 130, 64 );

	d.add(
		dark( 'dark' ),
		full( 'blend', coarse ),
		group( 'rays', one.map( ( { x, y, light } ) => line( 150 * Z, 130 * Z, x, y, { cls: 'ray', stroke: isLit( light ) ? lamp( light ) : C.faint, sw: isLit( light ) ? 5 : 2 } ) ) ),
		group( 'probes', spots.map( ( [ x, y ] ) => circle( x * Z, y * Z, 13, { cls: 'probe', fill: css( at( x, y ) ), stroke: C.ink, sw: 3 } ) ) ),
	);

	d.tl.show( '#probes .probe', d.cue( 'Place probes' ), { stagger: 0.008, duration: 0.2 } );
	d.tl.show( '#blend', d.cue( 'blend between' ), { duration: 0.8 } );
	d.tl.show( '#rays', d.cue( 'each probe can have' ) );
	d.tl.hide( '#rays', d.cue( 'But a grid' ) );

	// the two dials
	const dial = ( id, y, name ) => group( id, [ text( 1240, y + 12, name, { size: 34, weight: 700, anchor: 'end' } ), rect( 1280, y - 5, 440, 10, { fill: C.faint, rx: 5 } ), circle( 1500, y, 20, { id: id + '-knob', fill: C.sun } ) ] );
	d.add( group( 'dials', [ rect( 960, 150, 820, 190, { fill: C.ground, 'fill-opacity': 0.92, stroke: C.edge, sw: 3 } ), dial( 'space', 205, 'Probes' ), dial( 'angle', 285, 'Directions' ) ] ) );
	const panel = '#dials';

	const far = d.cue( 'Too far apart' ), few = d.cue( 'Too few directions' ), both = d.cue( 'Turn both dials' );

	reveal( d, 'streaks', full( 'streaks-image', pictures.streaks() ), few, 1.2 );
	d.add( full( 'exact', pictures.reference() ), label( 'Probes too far apart', 'far', { fill: C.warn } ), label( 'Too few directions', 'few', { fill: C.warn } ), label( 'Too slow again', 'slow', { fill: C.warn } ), '<use href="#dials" />' );

	d.tl.show( panel, d.cue( 'two dials' ) );
	d.tl.to( '#space-knob', { x: - 190, duration: 0.6 }, far );
	d.tl.to( '#angle-knob', { x: 190, duration: 0.6 }, far );
	d.tl.show( '#far', far );
	d.tl.hide( '#probes', far, { duration: 0.6 } );
	d.tl.to( '#space-knob', { x: 190, duration: 0.6 }, few );
	d.tl.to( '#angle-knob', { x: - 190, duration: 0.6 }, few );
	d.tl.hide( '#far', few, { duration: 0.15 } );
	d.tl.show( '#few', few + 0.5 );
	d.tl.to( '#angle-knob', { x: 190, duration: 0.6 }, both );
	d.tl.show( '#exact', both, { duration: 0.6 } );
	d.tl.hide( '#few', both, { duration: 0.15 } );
	d.tl.show( '#slow', d.cue( 'back where' ) );

}
