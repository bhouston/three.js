// Two pictures, one above the other. Above, radiance: a camera, the cone that one of its pixels sees, and the ray along
// its axis from a wall. The camera moves near and far: the patch of wall in the cone grows with the square of the
// distance and the light each bit of it sends into the lens shrinks by the same, so the pixel is unchanged (checked).
// Below, irradiance: rays of equal radiance land on a point from every direction, and each is cut to the cosine of
// its angle from the normal. The sum over the hemisphere is checked to be pi times the radiance.

import { C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const WALL = 930, AXIS = 715, FAR = 250, NEAR = 620, SPREAD = 0.13; // the wall, the height of the ray, the lens far and near, the tangent of half the angle of a pixel
const P = [ 650, 1160 ], GAP = 26, LENGTH = 235; // the point that is lit, where the arrows stop, the length of an arrow of full weight
const DIRECTIONS = [ - 75, - 60, - 45, - 30, - 15, 0, 15, 30, 45, 60, 75 ];

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );

// what a pixel collects from a wall of radiance 1 at a distance: the area it sees, times the solid angle of the lens from there
const pixel = ( distance ) => ( 2 * distance * SPREAD ) ** 2 * ( 1 / distance ** 2 );

export default function ( d ) {

	const { tl } = d;

	if ( Math.abs( pixel( WALL - FAR ) - pixel( WALL - NEAR ) ) > 1e-12 ) throw new Error( 'radiance-vs-irradiance: the pixel fades with distance.' );

	// the irradiance under a sky of radiance 1: the cosine over the hemisphere, in rings
	const rings = 2000, sum = Array.from( { length: rings }, ( _, i ) => ( i + 0.5 ) / rings * Math.PI / 2 ).reduce( ( total, theta ) => total + Math.cos( theta ) * 2 * Math.PI * Math.sin( theta ) * Math.PI / 2 / rings, 0 );
	if ( Math.abs( sum - Math.PI ) > 1e-3 ) throw new Error( 'radiance-vs-irradiance: the weighted sum is not pi.' );

	const half = ( lens ) => ( WALL - lens ) * SPREAD, toward = ( deg, r ) => [ P[ 0 ] + Math.sin( rad( deg ) ) * r, P[ 1 ] - Math.cos( rad( deg ) ) * r ];
	const raw = ( id, x1, y1, x2, y2, rest ) => `<line id="${ id }" x1="${ f( x1 ) }" y1="${ f( y1 ) }" x2="${ f( x2 ) }" y2="${ f( y2 ) }" stroke-linecap="round" ${ rest } />`;

	d.add(
		`<defs><marker id="ray-tip" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ C.sun }" /></marker></defs>`,

		group( 'radiance', [
			rect( WALL, 560, 60, 310, { fill: C.panel, stroke: C.ink, sw: 5 } ),
			`<rect id="patch" x="${ WALL - 9 }" y="${ f( AXIS - half( FAR ) ) }" width="18" height="${ f( 2 * half( FAR ) ) }" fill="${ C.sun }" />`,
			raw( 'edge-a', FAR, AXIS, WALL, AXIS - half( FAR ), `stroke="${ C.dim }" stroke-width="4" stroke-dasharray="12 10"` ),
			raw( 'edge-b', FAR, AXIS, WALL, AXIS + half( FAR ), `stroke="${ C.dim }" stroke-width="4" stroke-dasharray="12 10"` ),
			raw( 'ray', WALL - 12, AXIS, FAR + 16, AXIS, `stroke="${ C.sun }" stroke-width="9" marker-end="url(#ray-tip)"` ),
			group( 'camera', [
				polygon( [[ FAR - 44, AXIS - 22 ], [ FAR, AXIS - 40 ], [ FAR, AXIS + 40 ], [ FAR - 44, AXIS + 22 ]], { fill: C.panel, stroke: C.ink, sw: 5, 'stroke-linejoin': 'round' } ),
				rect( FAR - 160, AXIS - 52, 118, 104, { fill: C.panel, stroke: C.ink, sw: 5, rx: 10 } ),
				rect( FAR - 136, AXIS - 22, 44, 44, { id: 'pixel', fill: C.sun } ),
			] ),
			text( 90, 620, 'radiance', { size: 56, weight: 700, fill: C.sun } ),
			text( 90, 850, 'pixel unchanged', { id: 'same', size: 42, weight: 700, fill: C.ink } ),
		] ),

		group( 'irradiance', [
			rect( 90, P[ 1 ], 900, 1200 - P[ 1 ], { fill: C.panel } ),
			line( 90, P[ 1 ], 990, P[ 1 ], { stroke: C.ink, sw: 8 } ),
			group( 'equal', DIRECTIONS.map( ( deg ) => group( null, [ arrow( ...toward( deg, GAP + LENGTH ), ...toward( deg, GAP ), { stroke: C.bounce, sw: 6, head: 22 } ) ], { cls: 'one' } ) ), { opacity: 0.3 } ),
			path( 'M ' + Array.from( { length: 171 }, ( _, i ) => toward( - 85 + i, GAP + LENGTH * Math.cos( rad( - 85 + i ) ) ).map( f ).join( ' ' ) ).join( ' L ' ), { id: 'cosine', stroke: C.dim, sw: 4, dash: '12 10' } ),
			group( 'weighted', DIRECTIONS.map( ( deg ) => arrow( ...toward( deg, GAP + LENGTH * Math.cos( rad( deg ) ) ), ...toward( deg, GAP ), { stroke: C.bounce, sw: 8, head: 24 } ) ) ),
			circle( ...P, 13, { id: 'point', fill: C.ink } ),
			text( 90, 940, 'irradiance', { size: 56, weight: 700, fill: C.bounce } ),
			text( 90, 1010, '× cos θ', { id: 'cos-name', size: 48, weight: 700, fill: C.ink } ),
		] ),
	);

	// the camera, and the cone of its pixel, at a distance from the wall
	const move = ( lens, at, duration ) => {

		const ease = 'power2.inOut';

		tl.to( '#camera', { x: lens - FAR, duration, ease }, at );
		tl.to( '#edge-a, #edge-b', { attr: { x1: lens }, duration, ease }, at );
		tl.to( '#edge-a', { attr: { y2: AXIS - half( lens ) }, duration, ease }, at );
		tl.to( '#edge-b', { attr: { y2: AXIS + half( lens ) }, duration, ease }, at );
		tl.to( '#ray', { attr: { x2: lens + 16 }, duration, ease }, at );
		tl.to( '#patch', { attr: { y: AXIS - half( lens ), height: 2 * half( lens ) }, duration, ease }, at );

	};

	const one = d.cue( 'Radiance is the light' ), measures = d.cue( 'It is what a camera' ), fade = d.cue( 'it does not fade' ), bright = d.cue( 'a wall looks' );
	const all = d.cue( 'Irradiance is all' ), every = d.cue( 'added up' ), cosine = d.cue( 'each ray weighted' ), see = d.cue( 'Radiance is what you see' ), receives = d.cue( 'Irradiance is what a surface' ), renderer = d.cue( 'A renderer' );

	tl.set( '#same, #cos-name', { opacity: 0 }, 0 );

	// radiance: one ray, one pixel, at any distance
	tl.to( '#irradiance', { opacity: 0.15, duration: 0.3 }, one );
	tl.pulse( '#ray', d.cue( 'a single ray' ), { amount: 1.06 } );
	move( NEAR, measures, 0.9 );
	tl.pulse( '#pixel', measures + 0.9, { amount: 1.5 } );
	move( FAR, fade, bright - fade + 0.8 );
	tl.to( '#same', { opacity: 1, duration: 0.3 }, bright + 0.2 );

	// irradiance: every ray that lands, each cut to its cosine
	tl.to( '#radiance', { opacity: 0.15, duration: 0.3 }, all );
	tl.to( '#same', { opacity: 0, duration: 0.3 }, all );
	tl.set( '.one, #weighted, #cosine', { opacity: 0 }, all );
	tl.to( '#irradiance', { opacity: 1, duration: 0.3 }, all );
	tl.pulse( '#point', d.cue( 'a point of a surface' ), { amount: 1.8 } );
	tl.to( '#equal', { opacity: 1, duration: 0.2 }, every - 0.2 );
	tl.to( '.one', { opacity: 1, duration: 0.25, stagger: 0.09 }, every );
	tl.to( '#equal', { opacity: 0.3, duration: 0.4 }, cosine );
	tl.to( '#weighted, #cosine', { opacity: 1, duration: 0.4 }, cosine );
	tl.to( '#cos-name', { opacity: 1, duration: 0.3 }, d.cue( 'the cosine' ) );

	// one, the other, and both
	tl.to( '#radiance', { opacity: 1, duration: 0.3 }, see );
	tl.to( '#irradiance', { opacity: 0.15, duration: 0.3 }, see );
	tl.to( '#radiance', { opacity: 0.15, duration: 0.3 }, receives );
	tl.to( '#irradiance', { opacity: 1, duration: 0.3 }, receives );
	tl.to( '#radiance', { opacity: 1, duration: 0.3 }, renderer );
	tl.to( '#cos-name', { opacity: 0, duration: 0.3 }, renderer );
	tl.pulse( '#ray', d.cue( 'at every bounce' ), { amount: 1.06 } );
	tl.pulse( '#weighted', d.cue( 'at every bounce' ), { amount: 1.06 } );

}
