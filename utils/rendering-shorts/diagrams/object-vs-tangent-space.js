// A surface from the side, an arc that bends, with the normals of a normal map on it and the map as a strip of
// colours under it. Stored in object space, the directions are fixed to the model's axes: they stay as they were
// when the surface bends, and no longer fit it. Stored in tangent space, they are measured in the frame of the
// surface at each texel (along it, across it toward the viewer, straight out) and turn with it. The arc, its frames,
// both sets of directions and both strips are computed.

import { C, AREA, arrow, circle, group, path, rect, text } from '../shared/draw.js';

const TEXELS = 9, LENGTH = 760, STEP = LENGTH / TEXELS; // texels of the map, and the length of the surface
const REST = 15, BENT = 55, OTHER = - 35; // half the angle the arc turns through, in degrees: as modelled, bent, and bent the other way
const STRIP = { y: 1070, h: 70 }, ARROW = 120, AXIS = 150, PIECES = 4;

const rad = ( degrees ) => degrees * Math.PI / 180;
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( v * 255 ) ).join( ',' ) })`;

// The normal of texel i in the frame of the surface, as its angle from straight out, toward the tangent.
const tilt = ( i ) => 18 * Math.sin( 2 * Math.PI * i / 4.5 + 0.6 );

// The surface, bent by `bend`, at the distance s from its middle: where it is on the screen, and the angle its tangent has turned by.
function surface( bend, s ) {

	const turn = rad( bend ) * 2 * s / LENGTH, radius = LENGTH / ( 2 * rad( bend ) ), sag = radius * ( 1 - Math.cos( rad( bend ) ) );

	return { x: AREA.cx + radius * Math.sin( turn ), y: 770 - 0.4 * sag + radius * ( 1 - Math.cos( turn ) ), turn: turn * 180 / Math.PI };

}

const along = ( i ) => ( i + 0.5 - TEXELS / 2 ) * STEP;
const outline = ( bend ) => 'M ' + Array.from( { length: 25 }, ( _, k ) => surface( bend, ( k / 24 - 0.5 ) * LENGTH ) ).map( ( { x, y } ) => `${ x.toFixed( 1 ) } ${ y.toFixed( 1 ) }` ).join( ' L ' );

export default function ( d ) {

	const { tl } = d, texels = Array.from( { length: TEXELS }, ( _, i ) => i ), FRAMES = [ 1, 4, 7 ];

	// what each map stores: the direction in the frame of the surface, and in the axes of the model as it was modelled
	const tangent = texels.map( ( i ) => [ Math.sin( rad( tilt( i ) ) ), 0, Math.cos( rad( tilt( i ) ) ) ] ); // along, across, out
	const baked = texels.map( ( i ) => surface( REST, along( i ) ).turn + tilt( i ) ); // the angle from the model's up
	const object = baked.map( ( angle ) => [ Math.sin( rad( angle ) ), Math.cos( rad( angle ) ), 0 ] ); // x, y (up), z

	if ( tangent.some( ( [ x, y, z ] ) => z <= Math.abs( x ) || z <= Math.abs( y ) ) ) throw new Error( 'object-vs-tangent-space: straight out is not the largest part of every normal.' );

	// bent, the object-space directions are off by what the surface turned, and the tangent-space ones by nothing
	const off = texels.map( ( i ) => Math.abs( baked[ i ] - ( surface( BENT, along( i ) ).turn + tilt( i ) ) ) );

	if ( Math.max( ...off ) < 30 ) throw new Error( 'object-vs-tangent-space: the bend does not turn the surface enough.' );

	// An arrow that points up from the origin: the timeline puts it on the surface and turns it.
	const upright = ( length, stroke, sw = 7 ) => arrow( 0, 0, 0, - length, { stroke, sw, head: 20 } );
	const strip = ( id, colours ) => group( id, colours.map( ( colour, i ) => rect( AREA.x + i * 100, STRIP.y, 100.5, STRIP.h, { fill: css( colour.map( ( v ) => v * 0.5 + 0.5 ) ) } ) ) );

	d.add(
		path( outline( BENT ), { id: 'surface', stroke: C.ink, sw: 12 } ),

		// the frame of the surface at three texels: along it, across it (toward the viewer) and straight out
		FRAMES.map( ( i ) => group( `frame${ i }`, [
			group( null, upright( AXIS, C.ink, 6 ), { cls: 'out' } ),
			group( null, arrow( 0, 0, AXIS, 0, { stroke: C.bounce, sw: 6, head: 20 } ), { cls: 'along' } ),
			group( null, [ circle( 0, 0, 20, { fill: C.ground, stroke: C.good, sw: 6 } ), circle( 0, 0, 7, { fill: C.good } ) ], { cls: 'across' } ),
		] ) ),

		texels.map( ( i ) => group( `t${ i }`, upright( ARROW, C.sun ), { cls: 'tangent' } ) ),
		texels.map( ( i ) => group( `o${ i }`, upright( ARROW, C.sun ), { cls: 'object' } ) ),

		// the map, in both encodings
		strip( 'map-tangent', tangent ), strip( 'map-object', object ),
		rect( AREA.x, STRIP.y, AREA.w, STRIP.h, { stroke: C.ink, sw: 4 } ),
		text( AREA.x, STRIP.y + STRIP.h + 50, 'normal map', { size: 40, weight: 700 } ),
		text( AREA.right, STRIP.y + STRIP.h + 50, 'tangent space', { id: 'in-tangent', size: 40, weight: 700, anchor: 'end', fill: C.sun } ),
		text( AREA.right, STRIP.y + STRIP.h + 50, 'object space', { id: 'in-object', size: 40, weight: 700, anchor: 'end', fill: C.sun } ),

		// the axes of the model
		group( 'model', [
			arrow( 130, 1030, 130, 920, { stroke: C.ink, sw: 6, head: 20 } ),
			arrow( 130, 1030, 240, 1030, { stroke: C.ink, sw: 6, head: 20 } ),
			text( 160, 960, 'model up', { id: 'model-up', size: 40, weight: 700 } ),
		] ),

		text( AREA.cx, 930, 'wrong', { id: 'wrong', size: 56, weight: 700, anchor: 'middle', fill: C.warn } ),
		text( AREA.cx, 520, 'straight out', { id: 'name-out', size: 42, weight: 700, anchor: 'middle' } ),
		text( AREA.cx + 50, 860, 'along', { id: 'name-along', size: 42, weight: 700, fill: C.bounce } ),
		text( AREA.cx - 50, 860, 'across', { id: 'name-across', size: 42, weight: 700, anchor: 'end', fill: C.good } ),
		text( AREA.cx, 960, 'blue = straight out', { id: 'blue', size: 44, weight: 700, anchor: 'middle' } ),
	);

	// Where everything is when the surface is bent by `bend`.
	const pose = ( bend ) => {

		const all = [];

		for ( const i of texels ) {

			const { x, y, turn } = surface( bend, along( i ) ), at = { x: + x.toFixed( 1 ), y: + ( y - 6 ).toFixed( 1 ) };

			all.push( [ `#t${ i }`, { ...at, rotation: + ( turn + tilt( i ) ).toFixed( 2 ) } ] ); // turns with the surface
			all.push( [ `#o${ i }`, { ...at, rotation: + baked[ i ].toFixed( 2 ) } ] ); // fixed to the model
			if ( FRAMES.includes( i ) ) all.push( [ `#frame${ i }`, { ...at, rotation: + turn.toFixed( 2 ) } ] );

		}

		return all;

	};

	// Bends the surface, in pieces: the arc in between is computed too.
	function bend( from, to, at, duration ) {

		for ( let k = 1; k <= PIECES; k ++ ) {

			const t = k / PIECES, eased = t * t * ( 3 - 2 * t ), now = from + ( to - from ) * eased, vars = { duration: duration / PIECES, ease: 'none' }, start = at + duration * ( k - 1 ) / PIECES;

			tl.to( '#surface', { attr: { d: outline( now ) }, ...vars }, start );
			for ( const [ selector, where ] of pose( now ) ) tl.to( selector, { ...where, ...vars }, start );

		}

	}

	const stores = d.cue( 'A normal map stores' ), inObject = d.cue( 'In object space' ), bends = d.cue( 'until the surface bends' ), inTangent = d.cue( 'In tangent space' ), largest = d.cue( 'Straight out is almost' ), still = d.cue( 'And the map still' );

	for ( const [ selector, where ] of pose( BENT ) ) tl.set( selector, { ...where, svgOrigin: '0 0' }, 0 ); // the origin is set once
	tl.set( '.object, .out, .along, .across, #map-object, #in-object, #model, #model-up, #wrong, #name-out, #name-along, #name-across, #blue', { opacity: 0 }, 0 );

	// the surface as it was modelled, and the directions of its map
	tl.to( '#in-tangent', { opacity: 0, duration: 0.3 }, stores - 0.3 );
	bend( BENT, REST, stores, 1 );
	tl.pulse( '#map-tangent', d.cue( 'directions' ), { amount: 1.03 } );

	// object space: measured against the axes of the model
	tl.to( '#map-object, #in-object, .object', { opacity: 1, duration: 0.3 }, inObject );
	tl.to( '.tangent', { opacity: 0, duration: 0.3 }, inObject + 0.3 );
	tl.to( '#model', { opacity: 1, duration: 0.3 }, d.cue( 'the model itself' ) );
	tl.to( '#model-up', { opacity: 1, duration: 0.3 }, d.cue( 'up is the model' ) );

	// the surface bends, and the directions do not
	bend( REST, BENT, bends, 1 );
	tl.to( '.tangent', { opacity: 0.4, duration: 0.3 }, bends + 0.8 ); // where they should point now
	tl.to( '.object path', { stroke: C.warn, duration: 0.3 }, bends + 0.8 );
	tl.to( '.object polygon', { fill: C.warn, duration: 0.3 }, bends + 0.8 );
	tl.to( '#wrong', { opacity: 1, duration: 0.3 }, bends + 1.1 );

	// tangent space: measured against the frame of the surface
	tl.to( '.object, .tangent, #model, #wrong, #map-object, #in-object', { opacity: 0, duration: 0.3 }, inTangent - 0.3 );
	tl.to( '#in-tangent', { opacity: 1, duration: 0.3 }, inTangent );
	tl.to( '.along, #name-along', { opacity: 1, duration: 0.3 }, d.cue( 'one axis along' ) );
	tl.to( '.across, #name-across', { opacity: 1, duration: 0.3 }, d.cue( 'one across' ) );
	tl.to( '.out, #name-out', { opacity: 1, duration: 0.3 }, d.cue( 'and one straight out' ) );

	// straight out is the largest part, and it is the blue channel
	tl.to( '#name-along, #name-across, #name-out', { opacity: 0, duration: 0.3 }, largest - 0.3 );
	tl.to( '.along, .across', { opacity: 0.35, duration: 0.3 }, largest );
	tl.to( '.tangent', { opacity: 1, duration: 0.3 }, largest );
	tl.to( '#blue', { opacity: 1, duration: 0.3 }, d.cue( 'stored in the blue' ) );
	tl.pulse( '#map-tangent', d.cue( 'Hence the blue' ), { amount: 1.03 } );

	// the surface bends the other way and back, and the directions turn with it: back to the first picture
	tl.to( '.along, .across, .out, #blue', { opacity: 0, duration: 0.3 }, still - 0.3 );
	bend( BENT, OTHER, still + 0.1, 0.9 );
	bend( OTHER, BENT, still + 1.2, 0.9 );

}
