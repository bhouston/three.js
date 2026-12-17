// The two kinds of probes, in a room seen from the side (100 pixels to the metre) whose walls are coloured panels.
// A light probe is a small disc: the walls gathered over a cosine lobe, per direction. A reflection probe is a cube
// map, here a square of texels, each the wall seen through it from the probe. A mirror away from the probe reflects a
// point of the wall that the cube map, looked up by direction alone, misses by a computed distance; intersecting the
// reflected ray with the box of the room and looking up toward that point removes the error.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const X0 = 110, X1 = 970, Y0 = 480, Y1 = 1150, O = [ 540, 815 ]; // the room, and the reflection probe
const ACROSS = 20, DOWN = 16, PALETTE = [ '#ff6b5e', '#ffd84d', '#8df0a0', '#f4f1ea', '#c58bff', '#ff9a3d' ];
const TEXEL = 32, FACE = 6, HALF = TEXEL * FACE / 2;
const R = [ 0.5, - Math.sqrt( 3 ) / 2 ], NEAR = [ 510, 890 ], SLIDE = 320; // the reflected direction, the mirror by the probe, and how far it moves away

function mulberry32( seed ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// Where a ray from inside the room leaves its box.
function exit( p, [ dx, dy ] ) {

	const tx = dx > 0 ? ( X1 - p[ 0 ] ) / dx : dx < 0 ? ( X0 - p[ 0 ] ) / dx : Infinity, ty = dy > 0 ? ( Y1 - p[ 1 ] ) / dy : dy < 0 ? ( Y0 - p[ 1 ] ) / dy : Infinity, t = Math.min( tx, ty );

	return [ p[ 0 ] + t * dx, p[ 1 ] + t * dy ];

}

const decode = ( hex ) => [ 1, 3, 5 ].map( ( i ) => ( parseInt( hex.slice( i, i + 2 ), 16 ) / 255 ) ** 2.2 );
const encode = ( c ) => `rgb(${ c.map( ( v ) => Math.round( v ** ( 1 / 2.2 ) * 255 ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d, random = mulberry32( 5 );

	// the panels of the walls, in runs of a colour: top, right, bottom, left
	const panels = [];

	for ( const [ count, a, b ] of [[ ACROSS, [ X0, Y0 ], [ X1, Y0 ]], [ DOWN, [ X1, Y0 ], [ X1, Y1 ]], [ ACROSS, [ X1, Y1 ], [ X0, Y1 ]], [ DOWN, [ X0, Y1 ], [ X0, Y0 ]]] ) {

		for ( let i = 0; i < count; i ++ ) {

			const last = panels.at( - 1 ), same = last !== undefined && last.run > 0;
			let color = same ? last.color : PALETTE[ Math.floor( random() * PALETTE.length ) ];

			while ( ! same && last !== undefined && color === last.color ) color = PALETTE[ Math.floor( random() * PALETTE.length ) ];

			panels.push( { color, run: same ? last.run - 1 : Math.floor( random() * 3 ), a: [ 0, 1 ].map( ( k ) => a[ k ] + ( b[ k ] - a[ k ] ) * i / count ), b: [ 0, 1 ].map( ( k ) => a[ k ] + ( b[ k ] - a[ k ] ) * ( i + 1 ) / count ) } );

		}

	}

	// the colour of the wall at a point of it
	const wall = ( p ) => panels.reduce( ( best, panel ) => Math.hypot( ( panel.a[ 0 ] + panel.b[ 0 ] ) / 2 - p[ 0 ], ( panel.a[ 1 ] + panel.b[ 1 ] ) / 2 - p[ 1 ] ) < Math.hypot( ( best.a[ 0 ] + best.b[ 0 ] ) / 2 - p[ 0 ], ( best.a[ 1 ] + best.b[ 1 ] ) / 2 - p[ 1 ] ) ? panel : best ).color;

	// a light probe: the walls from a point, gathered over a cosine lobe around each direction
	const blurry = ( p, a ) => {

		const sum = [ 0, 0, 0 ];
		let total = 0;

		for ( let i = 0; i < 90; i ++ ) {

			const angle = ( i + 0.5 ) / 90 * Math.PI * 2, w = Math.max( 0, Math.cos( angle - a ) );

			total += w;
			decode( wall( exit( p, [ Math.cos( angle ), Math.sin( angle ) ] ) ) ).forEach( ( v, ch ) => sum[ ch ] += v * w );

		}

		return encode( sum.map( ( v ) => v / total ) );

	};

	const disc = ( [ x, y ], r, wedges, cls ) => group( null, [
		Array.from( { length: wedges }, ( _, i ) => {

			const a0 = i / wedges * Math.PI * 2, a1 = ( i + 1 ) / wedges * Math.PI * 2, fill = blurry( [ x, y ], ( a0 + a1 ) / 2 );
			return path( `M ${ x } ${ y } L ${ ( x + r * Math.cos( a0 ) ).toFixed( 1 ) } ${ ( y + r * Math.sin( a0 ) ).toFixed( 1 ) } A ${ r } ${ r } 0 0 1 ${ ( x + r * Math.cos( a1 ) ).toFixed( 1 ) } ${ ( y + r * Math.sin( a1 ) ).toFixed( 1 ) } Z`, { fill, stroke: fill, sw: 1.5 } );

		} ),
		circle( x, y, r, { fill: 'none', stroke: C.ink, sw: 4 } ),
	], { cls } );

	const clear = ( x, y, margin ) => Math.abs( x - O[ 0 ] ) > HALF + TEXEL + margin || Math.abs( y - O[ 1 ] ) > HALF + TEXEL + margin;
	const some = [ 190, 330, 470, 610, 750, 890 ].flatMap( ( x ) => [ 565, 690, 815, 940, 1065 ].map( ( y ) => [ x, y ] ) ).filter( ( [ x, y ] ) => clear( x, y, 26 ) );
	const more = [ 260, 400, 540, 680, 820 ].flatMap( ( x ) => [ 565, 627, 690, 752, 815, 877, 940, 1002, 1065 ].map( ( y ) => [ x, y ] ) ).concat( [ 190, 330, 470, 610, 750, 890 ].flatMap( ( x ) => [ 627, 752, 877, 1002 ].map( ( y ) => [ x, y ] ) ) ).filter( ( [ x, y ] ) => clear( x, y, 16 ) );

	// the reflection probe: a square of texels, each the wall seen through its middle
	const texels = [[ 1, 0, 0, - 1 ], [ 0, 1, 1, 0 ], [ - 1, 0, 0, 1 ], [ 0, - 1, - 1, 0 ]].flatMap( ( [ ux, uy, nx, ny ] ) => Array.from( { length: FACE }, ( _, i ) => {

		const s = ( i + 0.5 - FACE / 2 ) * TEXEL, dir = [ ux * s + nx * HALF, uy * s + ny * HALF ], hit = exit( O, dir );
		return { hit, color: wall( hit ), x: O[ 0 ] + ux * s + nx * ( HALF + TEXEL / 2 ), y: O[ 1 ] + uy * s + ny * ( HALF + TEXEL / 2 ) };

	} ) );

	// the flaw, measured on the wall: where the mirror's ray goes, and where the cube map looks
	const FAR = [ NEAR[ 0 ] - SLIDE, NEAR[ 1 ] ], seen = exit( O, R ), near = exit( NEAR, R ), far = exit( FAR, R ), metres = ( a, b ) => Math.hypot( a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ] ) / 100;
	const fixed = exit( O, [ far[ 0 ] - O[ 0 ], far[ 1 ] - O[ 1 ] ] ); // box projection: toward the point of the box that the ray hits

	if ( near[ 1 ] !== Y0 || far[ 1 ] !== Y0 ) throw new Error( 'reflection-probes: the ray leaves the top wall.' );
	if ( ! ( metres( near, seen ) < 0.5 && metres( far, seen ) > 3 ) ) throw new Error( 'reflection-probes: the lookup is not right by the probe and wrong away from it.' );
	if ( metres( fixed, far ) > 1e-9 ) throw new Error( 'reflection-probes: box projection does not fix the lookup.' );

	// the first and the last picture: the room, many light probes and one reflection probe
	d.add(
		panels.map( ( panel ) => line( ...panel.a, ...panel.b, { stroke: panel.color, sw: 28, 'stroke-linecap': 'butt' } ) ),
		panels.map( ( { a, b } ) => line( a[ 0 ] - Math.sign( b[ 1 ] - a[ 1 ] ) * 14, a[ 1 ] + Math.sign( b[ 0 ] - a[ 0 ] ) * 14, a[ 0 ] + Math.sign( b[ 1 ] - a[ 1 ] ) * 14, a[ 1 ] - Math.sign( b[ 0 ] - a[ 0 ] ) * 14, { stroke: C.ground, sw: 4, 'stroke-linecap': 'butt' } ) ),
		more.map( ( p ) => circle( ...p, 10, { fill: blurry( p, 0 ), cls: 'more' } ) ),
		some.map( ( p ) => disc( p, 26, 8, 'some' ) ),
		texels.map( ( texel ) => line( ...O, ...texel.hit, { stroke: C.sun, sw: 4, cls: 'seen' } ) ),
		group( 'cube', [
			rect( O[ 0 ] - HALF - TEXEL, O[ 1 ] - HALF - TEXEL, 2 * ( HALF + TEXEL ), 2 * ( HALF + TEXEL ), { fill: C.ground, stroke: C.ink, sw: 4 } ),
			texels.map( ( texel ) => rect( texel.x - TEXEL / 2, texel.y - TEXEL / 2, TEXEL, TEXEL, { fill: texel.color, stroke: C.ground, sw: 2 } ) ),
			rect( O[ 0 ] - HALF, O[ 1 ] - HALF, 2 * HALF, 2 * HALF, { fill: C.ground, stroke: C.ink, sw: 4 } ),
			circle( ...O, 16, { fill: C.sun } ),
		] ),
	);

	// the mirror and its ray, which move as one, and the lookup of the cube map
	const raw = ( id, a, b, stroke ) => `<line id="${ id }" x1="${ a[ 0 ] }" y1="${ a[ 1 ] }" x2="${ b[ 0 ].toFixed( 1 ) }" y2="${ b[ 1 ].toFixed( 1 ) }" stroke="${ stroke }" stroke-width="7" stroke-linecap="round" />`;

	d.add(
		rect( X0 + 26, Y0 + 26, X1 - X0 - 52, Y1 - Y0 - 52, { id: 'box', stroke: C.good, sw: 6, dash: '22 14' } ),
		raw( 'look', O, seen, C.warn ),
		`<circle id="spot" cx="${ seen[ 0 ].toFixed( 1 ) }" cy="${ seen[ 1 ] }" r="24" fill="none" stroke="${ C.warn }" stroke-width="7" />`,
		group( 'mirror', [
			line( NEAR[ 0 ] + R[ 0 ] * - 130, NEAR[ 1 ] + R[ 1 ] * 130, ...NEAR, { stroke: C.dim, sw: 5, dash: '12 10' } ),
			line( ...NEAR, ...near, { stroke: C.bounce, sw: 7 } ),
			circle( ...near, 24, { fill: 'none', stroke: C.bounce, sw: 7 } ),
			line( NEAR[ 0 ] - 46, NEAR[ 1 ], NEAR[ 0 ] + 46, NEAR[ 1 ], { stroke: C.ink, sw: 12 } ),
		] ),
		text( ( FAR[ 0 ] + far[ 0 ] ) / 2 + 30, ( FAR[ 1 ] + far[ 1 ] ) / 2 + 30, 'true', { id: 'true', size: 42, weight: 700, fill: C.bounce } ),
		text( ( O[ 0 ] + seen[ 0 ] ) / 2 + 30, ( O[ 1 ] + seen[ 1 ] ) / 2 + 30, 'cube map', { id: 'looked', size: 42, weight: 700, fill: C.warn } ),
		group( 'off', [
			rect( 560, 1000, 370, 100, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
			`<text id="by" x="745" y="1066" font-size="46" font-weight="700" text-anchor="middle" fill="${ C.warn }">off by <tspan id="error">${ metres( near, seen ).toFixed( 1 ) }</tspan> m</text>`,
		] ),
	);

	const light = d.cue( 'A diffuse light probe' ), reflection = d.cue( 'A reflection probe' ), flaw = d.cue( 'And it has a flaw' ), slide = d.cue( 'so reflections slide around' ), fix = d.cue( 'Box projection fixes' ), bend = d.cue( 'bending each lookup' );
	const origin = O.join( ' ' ), gone = '#box, #look, #spot, #mirror, #true, #looked, #off';

	tl.set( `.more, .seen, ${ gone }`, { opacity: 0 }, 0 );

	// blurry, small and many
	tl.to( '#cube', { opacity: 0.25, duration: 0.3 }, light );
	tl.pulse( '.some', light + 0.2, { amount: 1.25 } );
	tl.to( '.more', { opacity: 1, duration: 0.2, stagger: 0.015 }, d.cue( 'you can place thousands' ) );

	// sharp, big and few
	tl.to( '.some, .more', { opacity: 0, duration: 0.3 }, reflection - 0.3 );
	tl.to( '#cube', { opacity: 1, duration: 0.3 }, reflection );
	tl.to( '.seen', { opacity: 0.8, duration: 0.2, stagger: 0.05 }, reflection + 0.2 );
	tl.pulse( '#cube', d.cue( 'a cube map' ), { amount: 1.08 } );
	tl.to( '.seen', { opacity: 0, duration: 0.3 }, d.cue( 'for shiny surfaces' ) );
	tl.pulse( '#cube', d.cue( 'It is big' ), { amount: 1.08 } );

	// the flaw: the mirror moves away, its reflection moves along the wall, and the lookup does not
	tl.to( '#cube', { scale: 0.33, svgOrigin: origin, duration: 0.4, ease: 'power2.inOut' }, flaw - 0.3 );
	tl.to( '#mirror, #off', { opacity: 1, duration: 0.3 }, flaw + 0.2 );
	tl.to( '#look, #spot', { opacity: 1, duration: 0.3 }, d.cue( 'the picture is taken from one spot' ) );

	const moving = Math.min( 2.2, fix - slide - 1 );

	tl.to( '#mirror', { x: - SLIDE, duration: moving, ease: 'power1.inOut' }, slide );
	tl.count( '#error', slide, + metres( near, seen ).toFixed( 1 ), + metres( far, seen ).toFixed( 1 ), { duration: moving, step: 0.1, ease: 'power1.inOut' } );
	tl.to( '#true, #looked', { opacity: 1, duration: 0.3 }, slide + moving );

	// the fix: the lookup is bent to the point of the box that the ray hits
	tl.to( '#box', { opacity: 1, duration: 0.4 }, fix );
	tl.to( '#looked', { opacity: 0, duration: 0.3 }, bend - 0.2 );
	tl.to( '#look', { attr: { x2: + far[ 0 ].toFixed( 1 ) }, stroke: C.good, duration: 0.9, ease: 'power2.inOut' }, bend );
	tl.to( '#spot', { attr: { cx: + far[ 0 ].toFixed( 1 ) }, stroke: C.good, duration: 0.9, ease: 'power2.inOut' }, bend );
	tl.count( '#error', bend, + metres( far, seen ).toFixed( 1 ), 0, { duration: 0.9, step: 0.1, ease: 'power2.inOut' } );
	tl.to( '#by', { fill: C.good, duration: 0.3 }, bend + 0.7 );

	// back to the first picture
	tl.to( gone, { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#cube', { scale: 1, svgOrigin: origin, duration: 0.4, ease: 'power2.inOut' }, d.end + 0.2 );
	tl.to( '.some', { opacity: 1, duration: 0.3 }, d.end + 0.4 );

}
