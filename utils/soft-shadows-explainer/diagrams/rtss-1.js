// The definition: rays from a point of the floor to points of the light, and the fraction that get through.

import { C, SAFE, circle, group, text } from '../shared/draw.js';
import { castRay, lightPoint, truth, visible } from '../shared/shadow2d.js';
import { receiver, scene, stage, v } from './_rtss.js';

export default function ( d ) {

	const { tl } = d, count = 8;
	const from = { x: receiver.x, y: 1e-3 };

	stage( d );

	// what the point sees of the light, as in soft-1

	const seen = truth( scene, receiver, 200 ), split = lightPoint( scene, 1 - 2 * seen );

	d.add( group( 'eye', [
		v.region( [ receiver, split, lightPoint( scene, 1 ) ], { fill: C.good, 'fill-opacity': 0.3 } ),
		v.region( [ receiver, lightPoint( scene, - 1 ), split ], { fill: C.warn, 'fill-opacity': 0.2 } ),
	] ) );

	// one ray to each point of the light: it ends where the scene stops it

	const rays = Array.from( { length: count }, ( _, k ) => {

		const target = lightPoint( scene, ( k + 0.5 ) / count * 2 - 1 ), direction = { x: target.x - from.x, y: target.y - from.y };
		const t = Math.min( 1, castRay( scene, from, direction ) );

		return { target, lit: visible( scene, from, target ), end: { x: from.x + direction.x * t, y: from.y + direction.y * t } };

	} );

	const lit = rays.filter( ( ray ) => ray.lit ).length;

	d.add( group( 'rays', rays.map( ( ray ) => v.ray( receiver, ray.end, { stroke: ray.lit ? C.good : C.warn, sw: 3.5, cls: 'ray', draw: true } ) ) ) );
	d.add( group( 'ends', rays.filter( ( ray ) => ! ray.lit ).map( ( ray ) => circle( ...v.pt( ray.end ), 8, { fill: C.warn, stroke: C.ground, sw: 2.5, cls: 'end' } ) ) ) );
	d.add( group( 'targets', rays.map( ( ray ) => circle( ...v.pt( ray.target ), 9, { fill: C.ink, stroke: C.ground, sw: 3, cls: 'target' } ) ) ) );
	d.add( v.dot( receiver, 11, { id: 'receiver', stroke: C.ground, sw: 3 } ) );

	d.add( group( 'fraction', [
		text( 1440, 480, '0', { id: 'n', size: 96, weight: 900, mono: true, fill: C.good } ),
		text( 1516, 480, `of ${ count } rays`, { size: 40, weight: 700 } ),
	] ) );
	d.add( text( 1440, 550, `→ ${ Math.round( lit / count * 100 ) }% lit`, { id: 'visibility', size: 40, weight: 700, fill: C.good } ) );

	d.add( group( 'tracer', [
		text( SAFE.x, 460, 'Path tracer', { size: 40, weight: 700 } ),
		text( SAFE.x, 508, 'exact, but needs the scene\'s triangles', { size: 26, fill: C.dim } ),
	] ) );

	d.add( text( SAFE.x, 230, 'Rays toward the light', { id: 'head', size: 52, weight: 900 } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#receiver', d.cue( 'A shadow is' ), { scale: 0.2 } );
	tl.show( '#eye', d.cue( 'the part of the light' ), { duration: 0.5 } );

	const pick = d.cue( 'pick points' );

	tl.hide( '#eye', pick - 0.2 );
	tl.show( '#targets .target', pick, { stagger: 0.08, scale: 0.2 } );
	tl.draw( '#rays .ray', d.cue( 'trace a ray' ), { duration: 0.5, stagger: 0.18 } );
	tl.show( '#ends .end', d.cue( 'trace a ray', 0.5 ), { stagger: 0.18, duration: 0.2 } );

	const fraction = d.cue( 'The fraction' );

	tl.show( '#fraction', fraction );
	tl.count( '#n', fraction + 0.2, 0, lit, { duration: 0.9 } );
	tl.show( '#visibility', d.cue( 'is the visibility' ), { y: 12 } );
	tl.show( '#tracer', d.cue( 'path tracer' ), { x: - 24 } );

}
