// An HDR environment map, drawn as the reflection probe of reflection-probes.js: a square of texels around one point,
// each the surroundings seen through it, here a sky, a ground and the sun, in linear light (1 is a white card in that
// sun). With the surroundings on the walls of a room, a mirror away from the probe needs box projection: its lookup is
// bent toward where its ray hits the box. As the room grows without bound that point's direction from the probe tends
// to the direction of the ray itself, so two parallel rays from different places read one texel, which is checked.
// The sun texel is the sun's light averaged over the solid angle of a texel; the blurred copies are the ring
// gathered over a cosine lobe of two widths, in linear light.

import { C, AREA, circle, group, line, rect, text } from '../shared/draw.js';

const O = [ 540, 770 ], HX = 430, HY = 300; // the probe, and half of the room around it
const ACROSS = 20, DOWN = 14, TEXEL = 32, FACE = 6, HALF = TEXEL * FACE / 2;
const R = [ 48, - 96 ].map( ( v ) => v / Math.hypot( 48, 96 ) ); // the reflected direction: through the middle of a texel
const A = [ 250, 930 ], B = [ 740, 1020 ]; // two mirrors
const FACES = [[ 1, 0, 0, - 1 ], [ 0, 1, 1, 0 ], [ - 1, 0, 0, 1 ], [ 0, - 1, - 1, 0 ]]; // along each face, and out of it
const SHIFT = 322; // between the sharp probe and its blurred copies

// the sun and the sky, in candela per square metre, and the half angle of the sun
const SUN = 1.6e9, SKY = 8000, SUN_ANGLE = 0.2665 * Math.PI / 180;

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// Where a ray leaves the room, grown `scale` times about the probe.
function exit( p, [ dx, dy ], scale = 1 ) {

	const tx = dx > 0 ? ( O[ 0 ] + HX * scale - p[ 0 ] ) / dx : dx < 0 ? ( O[ 0 ] - HX * scale - p[ 0 ] ) / dx : Infinity;
	const ty = dy > 0 ? ( O[ 1 ] + HY * scale - p[ 1 ] ) / dy : dy < 0 ? ( O[ 1 ] - HY * scale - p[ 1 ] ) / dy : Infinity, t = Math.min( tx, ty );

	return [ p[ 0 ] + t * dx, p[ 1 ] + t * dy ];

}

// The texel of the probe that a direction looks through.
function texelOf( [ dx, dy ] ) {

	const face = FACES.findIndex( ( [ ux, uy, nx, ny ] ) => nx * dx + ny * dy > 0 && Math.abs( ux * dx + uy * dy ) <= nx * dx + ny * dy ), [ ux, uy, nx, ny ] = FACES[ face ];
	const s = ( ux * dx + uy * dy ) / ( nx * dx + ny * dy ) * HALF;

	return face * FACE + Math.min( FACE - 1, Math.floor( s / TEXEL + FACE / 2 ) );

}

// linear light to a colour of the screen: an exposure, a shoulder, and the curve of the display
const shown = ( c ) => `rgb(${ c.map( ( v ) => Math.round( ( 1 - Math.exp( - 2.4 * v ) ) ** ( 1 / 2.2 ) * 255 ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d, random = mulberry32( 9 );

	// a white card in the sun and under the sky, and the sun averaged over a texel of a cube map of this size
	const sunSolid = Math.PI * Math.tan( SUN_ANGLE ) ** 2, white = SUN * sunSolid / Math.PI + SKY, texelSolid = 4 * Math.PI / ( 6 * FACE * FACE );
	const sunTexel = SUN * sunSolid / texelSolid / white;

	// the surroundings, as panels of the walls: top, right, bottom, left
	const panels = [];

	for ( const [ count, a, b ] of [[ ACROSS, [ - 1, - 1 ], [ 1, - 1 ]], [ DOWN, [ 1, - 1 ], [ 1, 1 ]], [ ACROSS, [ 1, 1 ], [ - 1, 1 ]], [ DOWN, [ - 1, 1 ], [ - 1, - 1 ]]] ) {

		for ( let i = 0; i < count; i ++ ) {

			const at = ( t ) => [ O[ 0 ] + HX * ( a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * t ), O[ 1 ] + HY * ( a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * t ) ];
			const p = at( ( i + 0.5 ) / count ), up = Math.atan2( O[ 1 ] - p[ 1 ], Math.abs( p[ 0 ] - O[ 0 ] ) ) / ( Math.PI / 2 ), grain = 0.9 + 0.2 * random();
			const value = up > 0 ? [ 0.3, 0.36, 0.46 ].map( ( v, k ) => v + ( [ 0.07, 0.15, 0.42 ][ k ] - v ) * up ** 0.6 ) : [ 0.13, 0.1, 0.06 ].map( ( v, k ) => v + ( [ 0.05, 0.08, 0.04 ][ k ] - v ) * - up );

			panels.push( { a: at( i / count ), b: at( ( i + 1 ) / count ), p, value: value.map( ( v ) => v * grain ) } );

		}

	}

	const wall = ( p ) => panels.reduce( ( best, panel ) => Math.hypot( panel.p[ 0 ] - p[ 0 ], panel.p[ 1 ] - p[ 1 ] ) < Math.hypot( best.p[ 0 ] - p[ 0 ], best.p[ 1 ] - p[ 1 ] ) ? panel : best );

	wall( exit( O, R ) ).value = [ 1, 0.95, 0.85 ].map( ( v ) => v * sunTexel ); // the sun

	// the probe: a square of texels, each the surroundings seen through its middle
	const texels = FACES.flatMap( ( [ ux, uy, nx, ny ] ) => Array.from( { length: FACE }, ( _, i ) => {

		const s = ( i + 0.5 - FACE / 2 ) * TEXEL, dir = [ ux * s + nx * HALF, uy * s + ny * HALF ], length = Math.hypot( ...dir );
		const angle = Math.abs( Math.atan2( s + TEXEL / 2, HALF ) - Math.atan2( s - TEXEL / 2, HALF ) ); // what it spans, seen from the probe

		return { dir: dir.map( ( v ) => v / length ), angle, value: wall( exit( O, dir ) ).value, x: ux * s + nx * ( HALF + TEXEL / 2 ), y: uy * s + ny * ( HALF + TEXEL / 2 ) };

	} ) );

	// the lookups: bent by box projection in the room, and what they tend to as the room grows
	const lookup = ( p, scale ) => texelOf( exit( p, R, scale ).map( ( v, k ) => v - O[ k ] ) ), sun = texelOf( R );
	const hitA = exit( A, R ), seen = exit( O, R );

	if ( lookup( A, 1 ) === sun || lookup( B, 1 ) === sun ) throw new Error( 'environment-maps: in the room, the lookups need no bending.' );
	if ( lookup( A, 1e6 ) !== sun || lookup( B, 1e6 ) !== sun ) throw new Error( 'environment-maps: at infinity, parallel rays do not read one texel.' );
	if ( Math.max( ...texels[ sun ].value ) < 10 || texels.some( ( texel, i ) => i !== sun && Math.max( ...texel.value ) > 1 ) ) throw new Error( 'environment-maps: the sun texel is not far above white.' );

	// a blurred copy: each texel gathers the ring over a cosine lobe around its direction
	const blurred = ( power ) => texels.map( ( texel ) => {

		const sum = [ 0, 0, 0 ];
		let total = 0;

		for ( const other of texels ) {

			const w = Math.max( 0, texel.dir[ 0 ] * other.dir[ 0 ] + texel.dir[ 1 ] * other.dir[ 1 ] ) ** power * other.angle;

			total += w;
			other.value.forEach( ( v, k ) => sum[ k ] += v * w );

		}

		return sum.map( ( v ) => v / total );

	} );

	const ring = ( id, cx, values, cls ) => group( id, [
		rect( cx - HALF - TEXEL, O[ 1 ] - HALF - TEXEL, 2 * ( HALF + TEXEL ), 2 * ( HALF + TEXEL ), { fill: C.ground, stroke: C.ink, sw: 4 } ),
		texels.map( ( texel, i ) => rect( cx + texel.x - TEXEL / 2, O[ 1 ] + texel.y - TEXEL / 2, TEXEL, TEXEL, { fill: shown( values[ i ] ), stroke: C.ground, sw: 2 } ) ),
		rect( cx - HALF, O[ 1 ] - HALF, 2 * HALF, 2 * HALF, { fill: C.ground, stroke: C.ink, sw: 4 } ),
		circle( cx, O[ 1 ], 16, { fill: C.sun } ),
	], { cls } );

	const raw = ( id, a, b, stroke ) => `<line id="${ id }" x1="${ a[ 0 ] }" y1="${ a[ 1 ] }" x2="${ b[ 0 ].toFixed( 1 ) }" y2="${ b[ 1 ].toFixed( 1 ) }" stroke="${ stroke }" stroke-width="7" stroke-linecap="round" />`;
	const mirror = ( p, size = 46 ) => [
		line( p[ 0 ] - R[ 0 ] * 110, p[ 1 ] + R[ 1 ] * 110, ...p, { stroke: C.dim, sw: 5, dash: '12 10' } ),
		line( p[ 0 ] - size, p[ 1 ], p[ 0 ] + size, p[ 1 ], { stroke: C.ink, sw: 12 } ),
	];
	const away = ( p ) => { // a ray, followed to the edge of the frame

		const t = Math.min( ( p[ 1 ] - 432 ) / - R[ 1 ], ( AREA.right - 8 - p[ 0 ] ) / R[ 0 ] );
		return [ p[ 0 ] + R[ 0 ] * t, p[ 1 ] + R[ 1 ] * t ];

	};

	const BY = 1140, BW = AREA.w - 40, name = ( x, content ) => text( x, O[ 1 ] + HALF + TEXEL + 62, content, { size: 42, weight: 700, anchor: 'middle', cls: 'copy' } );
	const few = [[ 170, 640 ], [ 330, 1090 ], [ 800, 560 ], [ 920, 880 ], [ 330, 560 ], [ 890, 1110 ]];

	d.add(
		`<defs><clipPath id="stage"><rect x="${ AREA.x - 20 }" y="${ AREA.y }" width="${ AREA.w + 40 }" height="${ AREA.h }" /></clipPath></defs>`,
		group( null, [ group( 'walls', [
			panels.map( ( panel ) => line( ...panel.a, ...panel.b, { stroke: shown( panel.value ), sw: 28, 'stroke-linecap': 'butt' } ) ),
			panels.map( ( { a, b } ) => line( a[ 0 ] - Math.sign( b[ 1 ] - a[ 1 ] ) * 14, a[ 1 ] + Math.sign( b[ 0 ] - a[ 0 ] ) * 14, a[ 0 ] + Math.sign( b[ 1 ] - a[ 1 ] ) * 14, a[ 1 ] - Math.sign( b[ 0 ] - a[ 0 ] ) * 14, { stroke: C.ground, sw: 4, 'stroke-linecap': 'butt' } ) ),
		] ) ], { 'clip-path': 'url(#stage)' } ),
		texels.map( ( texel ) => line( ...O, ...exit( O, texel.dir ), { stroke: C.sun, sw: 4, opacity: 0.8, cls: 'seen' } ) ),
		few.map( ( p ) => group( null, [ mirror( p, 34 ), line( ...p, p[ 0 ] + R[ 0 ] * 110, p[ 1 ] + R[ 1 ] * 110, { stroke: C.bounce, sw: 7 } ) ], { cls: 'few' } ) ),
		ring( 'cube', O[ 0 ], texels.map( ( texel ) => texel.value ) ),
		ring( null, O[ 0 ], blurred( 24 ), 'copy' ), ring( null, O[ 0 ] + SHIFT, blurred( 3 ), 'copy' ),
		text( O[ 0 ] - SHIFT, O[ 1 ] + HALF + TEXEL + 62, 'shiny', { id: 'l-shiny', size: 42, weight: 700, anchor: 'middle' } ), name( O[ 0 ], 'rough' ), name( O[ 0 ] + SHIFT, 'rougher' ),
		rect( O[ 0 ] - HX + 26, O[ 1 ] - HY + 26, 2 * HX - 52, 2 * HY - 52, { id: 'box', stroke: C.good, sw: 6, dash: '22 14' } ),
		group( 'a', [ mirror( A ) ] ), raw( 'ray-a', A, hitA, C.bounce ),
		group( 'b', [ mirror( B ), line( ...B, ...away( B ), { stroke: C.bounce, sw: 7 } ) ] ),
		raw( 'look', O, seen, C.warn ),
		group( 'same', [
			rect( O[ 0 ] + texels[ sun ].x - TEXEL / 2 - 4, O[ 1 ] + texels[ sun ].y - TEXEL / 2 - 4, TEXEL + 8, TEXEL + 8, { stroke: C.good, sw: 7 } ),
			rect( O[ 0 ] - 128, O[ 1 ] + HALF + TEXEL + 14, 256, 64, { fill: C.panel, stroke: C.edge, sw: 4, rx: 12 } ),
			text( O[ 0 ], O[ 1 ] + HALF + TEXEL + 60, 'same texel', { size: 40, weight: 700, anchor: 'middle', fill: C.good } ),
		] ),
		group( 'bar', [
			text( AREA.x + 20, BY - 16, 'white', { size: 38, weight: 700 } ),
			text( AREA.x + 20 + BW, BY - 16, `sun texel: ${ Math.round( sunTexel ) } × white`, { size: 38, weight: 700, anchor: 'end', fill: C.sun } ),
			rect( AREA.x + 20, BY, BW, 44, { fill: C.sun } ), rect( AREA.x + 20, BY, BW / sunTexel, 44, { fill: '#ffffff' } ),
		] ),
	);

	const probe = d.cue( 'A reflection probe stores' ), bend = d.cue( 'box projection bends' ), skip = d.cue( 'An environment map skips' ), far = d.cue( 'infinitely far away' ), direction = d.cue( 'so a lookup needs' ), one = d.cue( 'One probe' ), shiny = d.cue( 'Shiny surfaces' ), blur = d.cue( 'blurred copies' );
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );
	const end = ( id, p, at, vars = {} ) => tl.to( id, { attr: { x2: + p[ 0 ].toFixed( 1 ), y2: + p[ 1 ].toFixed( 1 ) }, duration: 0.9, ease: 'power2.inOut', ...vars }, at );

	tl.set( '#walls', { opacity: 0, scale: 1.5, svgOrigin: O.join( ' ' ) }, 0 );
	tl.set( '.few, .copy, #l-shiny, #box, #a, #ray-a, #b, #look, #same', { opacity: 0 }, 0 );
	tl.pulse( '#bar', d.cue( 'with the true brightness' ), { amount: 1.05 } );

	// a reflection probe: the surroundings are the walls of a room, and a lookup is bent to its box
	fade( '#bar', 0, probe - 0.3 );
	tl.to( '#walls', { opacity: 1, scale: 1, duration: 0.7, ease: 'power2.out' }, probe );
	fade( '.seen', 0, bend - 0.4 );
	fade( '#a, #ray-a, #look, #box', 1, bend );
	end( '#look', hitA, bend + 0.8, { stroke: C.good } );

	// the room pushed out to infinity: the lookup is the direction of the ray
	fade( '#box', 0, skip );
	tl.to( '#walls', { opacity: 0, scale: 2.4, duration: 1.2, ease: 'power2.in' }, far - 0.4 );
	end( '#look', away( O ), far );
	end( '#ray-a', away( A ), far );
	fade( '#b', 1, direction );
	fade( '#same', 1, direction + 0.5 );

	// one probe for every surface
	tl.to( '.few', { opacity: 1, duration: 0.3, stagger: 0.08 }, one );
	tl.pulse( '#cube', one, { amount: 1.08 } );

	// sharp for the shiny, blurred copies for the rough
	fade( '.few, #a, #ray-a, #b, #look, #same', 0, shiny - 0.4 );
	tl.to( '#cube', { x: - SHIFT, duration: 0.5, ease: 'power2.inOut' }, shiny - 0.2 );
	fade( '#l-shiny', 1, shiny + 0.3 );
	fade( '.copy', 1, blur );

	// back to the first picture
	fade( '.copy, #l-shiny', 0, d.end - 0.2 );
	tl.to( '#cube', { x: 0, duration: 0.5, ease: 'power2.inOut' }, d.end );
	fade( '.seen', 0.8, d.end + 0.4 );
	fade( '#bar', 1, d.end + 0.4 );

}
