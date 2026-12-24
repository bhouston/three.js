// A point light gives a hard edge. A light with a size gives an umbra and a penumbra.

import { C, SAFE, group, text } from '../shared/draw.js';
import { lightPoint, truth, view } from '../shared/shadow2d.js';

// The floor positions right of the occluder where the shadow ends: [ end of the umbra, end of the penumbra ].
export function shadowEdges( scene ) {

	let umbra = null, penumbra = null;

	for ( let x = 0; x < scene.floor[ 1 ]; x += 0.01 ) {

		const value = truth( scene, { x, y: 0 }, 200 );

		if ( umbra === null && value > 0 ) umbra = x;
		if ( penumbra === null && value === 1 ) penumbra = x;

	}

	return [ umbra, penumbra ];

}

export default function ( d ) {

	const { tl } = d;
	const v = view( 960, 760, 96 );
	const point = { light: { x: 0, y: 5.6, r: 0 }, boxes: [ { x0: - 1.3, y0: 2.6, x1: 1.3, y1: 2.9 } ], floor: [ - 8.5, 8.5 ] };
	const area = { ...point, light: { ...point.light, r: 1 } };
	const corner = { x: 1.3, y: 2.9 }, mirror = ( p ) => ( { x: - p.x, y: p.y } );

	d.add( v.scene( point, { light: false } ) );

	// the point light: one ray past each edge of the occluder, and a shadow that is either on or off

	const [ hardEdge ] = shadowEdges( point ), end = { x: hardEdge, y: 0 };

	d.add( group( 'point', [
		v.region( [ point.light, end, mirror( end ) ], { fill: C.sun, 'fill-opacity': 0.07 } ),
		v.ray( point.light, end, { cls: 'edge', draw: true } ), v.ray( point.light, mirror( end ), { cls: 'edge', draw: true } ),
		v.light( point ),
		v.band( point, ( p ) => truth( point, p ), { id: 'hard-band' } ),
		text( 960, 760 + 112, 'hard edge', { size: 30, weight: 700, anchor: 'middle', id: 'hard-note' } ),
	] ) );

	// the light with a size: the rays from its two ends bound the umbra and the penumbra

	const [ umbra, penumbra ] = shadowEdges( area ), a = { x: umbra, y: 0 }, b = { x: penumbra, y: 0 };
	const left = lightPoint( area, - 1 ), right = lightPoint( area, 1 );

	d.add( group( 'area', [
		v.light( area, { id: 'bar' } ),
		group( 'wedges', [
			v.region( [ corner, a, b ], { fill: C.sun, 'fill-opacity': 0.22 } ), v.region( [ mirror( corner ), mirror( a ), mirror( b ) ], { fill: C.sun, 'fill-opacity': 0.22 } ),
			v.region( [ corner, mirror( corner ), mirror( a ), a ], { fill: C.ground, 'fill-opacity': 0.55 } ),
		] ),
		group( 'bounds', [[ right, a ], [ left, b ], [ left, mirror( a ) ], [ right, mirror( b ) ]].map( ( [ from, to ] ) => v.ray( from, to, { sw: 2.5, opacity: 0.8, cls: 'bound', draw: true } ) ) ),
		v.band( area, ( p ) => truth( area, p, 200 ), { id: 'soft-band' } ),
		text( 960, 760 + 112, 'umbra', { size: 30, weight: 700, anchor: 'middle', id: 'umbra-note' } ),
		group( 'penumbra-note', [ - 1, 1 ].map( ( side ) => text( v.pt( { x: side * ( umbra + penumbra ) / 2, y: 0 } )[ 0 ], 760 + 112, 'penumbra', { size: 30, weight: 700, anchor: 'middle', fill: C.sun } ) ) ),
	] ) );

	// a spot of the floor in the penumbra, and how much of the light it sees

	const spot = { x: ( umbra + penumbra ) / 2, y: 0 }, seen = truth( area, spot, 200 ), split = lightPoint( area, 1 - 2 * seen );

	d.add( group( 'eye', [
		v.region( [ spot, split, right ], { fill: C.good, 'fill-opacity': 0.3 } ),
		v.region( [ spot, left, split ], { fill: C.warn, 'fill-opacity': 0.2 } ),
		v.dot( spot, 10, { fill: C.ink, stroke: C.ground, sw: 3 } ),
	] ) );

	d.add( text( SAFE.x, 230, 'A point light', { id: 'head-point', size: 52, weight: 900 } ), text( SAFE.x, 230, 'A light with a size', { id: 'head-area', size: 52, weight: 900 } ) );

	tl.show( '#head-point', 0.3, { x: - 24 } );
	tl.draw( '#point .edge', d.cue( 'either visible' ), { duration: 0.7 } );
	tl.show( '#hard-band .cell', d.cue( 'hard edge', - 0.4 ), { stagger: 0.004 } );
	tl.show( '#hard-note', d.cue( 'hard edge' ) );

	const size = d.cue( 'Real lights have a size' );

	tl.hide( '#point, #head-point', size - 0.3 );
	tl.show( '#head-area', size, { x: - 24 } );
	tl.show( '#bar', size, { duration: 0.6, scale: 0.05 } );
	tl.draw( '#bounds .bound', d.cue( 'From the floor' ), { duration: 0.7, stagger: 0.1 } );
	tl.show( '#soft-band .cell', d.cue( 'From the floor', 0.5 ), { stagger: 0.004 } );
	tl.show( '#eye', d.cue( 'just part of it' ), { duration: 0.5 } );
	tl.show( '#wedges', d.cue( 'Where you see none' ) );
	tl.show( '#umbra-note', d.cue( 'umbra' ) );
	tl.show( '#penumbra-note', d.cue( 'penumbra' ) );

}
