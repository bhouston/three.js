// A scene from the side: an area light, a plate high above the ground and a plate just over it. The shadow map is
// rendered from the centre of the light, and drawn as what it is: one depth per texel, a stepped height field of the
// scene as the light sees it. From a point of the ground, rays go to seeded spots of the light and are marched in even
// steps; at each step the ray is looked up in the map, and it is blocked when it is behind the stored depth (by less
// than the thickness a single layer of depth is assumed to have: the band under the steps). The strip under the ground is the share of the rays
// that pass, per cell, against the yes or no of the plain test of the map. The map, the marches and the strips are
// computed, and the widths of the two penumbras are checked against the geometry.

import { C, AREA, circle, group, line, path, rect, text } from '../shared/draw.js';

const GROUND = 1010, CENTRE = [ 200, 500 ], WIDTH = 160; // the light, whose length is across its direction to the scene
const PLATES = [ { x0: 220, x1: 350, y: 770 }, { x0: 680, x1: 800, y: 975 } ], THICK = 16;
const TEXELS = 72, STEP = 8, START = 12, BIAS = 12, SHELL = 44; // of the march: pixels
const CELLS = 30, RAYS = 64, SHOWN = 9, SEED = 3;
const STRIP = { y: 1075, h: 60 };

const f = ( v ) => v.toFixed( 1 );
const far = ( p ) => Math.hypot( p[ 0 ] - CENTRE[ 0 ], p[ 1 ] - CENTRE[ 1 ] );

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// the light: a segment across the direction from its centre to the middle of the ground
const AXIS = Math.atan2( GROUND - CENTRE[ 1 ], AREA.cx - CENTRE[ 0 ] );
const ENDS = [ - 1, 1 ].map( ( s ) => [ CENTRE[ 0 ] + s * Math.sin( AXIS ) * WIDTH / 2, CENTRE[ 1 ] - s * Math.cos( AXIS ) * WIDTH / 2 ] );
const spot = ( u ) => [ ENDS[ 0 ][ 0 ] + ( ENDS[ 1 ][ 0 ] - ENDS[ 0 ][ 0 ] ) * u, ENDS[ 0 ][ 1 ] + ( ENDS[ 1 ][ 1 ] - ENDS[ 0 ][ 1 ] ) * u ];

// the map: even steps across the image plane of a camera at the centre of the light that sees the whole ground
const EDGES = [ AREA.x, AREA.right ].map( ( x ) => Math.atan2( GROUND - CENTRE[ 1 ], x - CENTRE[ 0 ] ) ), MID = ( EDGES[ 0 ] + EDGES[ 1 ] ) / 2, HALF = Math.tan( ( EDGES[ 0 ] - EDGES[ 1 ] ) / 2 );
const angleOf = ( k ) => MID - Math.atan( ( k / TEXELS * 2 - 1 ) * HALF ); // of the edge k of the texels
const texelOf = ( p ) => {

	const off = MID - Math.atan2( p[ 1 ] - CENTRE[ 1 ], p[ 0 ] - CENTRE[ 0 ] ); return Math.abs( off ) >= Math.PI / 2 ? - 1 : Math.floor( ( Math.tan( off ) / HALF + 1 ) / 2 * TEXELS );

};

// Where the segment from a to b first meets a plate, as a share of the way, or null.
function meets( a, b ) {

	let first = null;

	for ( const { x0, x1, y } of PLATES ) {

		for ( const [ p, q ] of [[[ x0, y ], [ x1, y ]], [[ x0, y + THICK ], [ x1, y + THICK ]], [[ x0, y ], [ x0, y + THICK ]], [[ x1, y ], [ x1, y + THICK ]]] ) {

			const rx = b[ 0 ] - a[ 0 ], ry = b[ 1 ] - a[ 1 ], sx = q[ 0 ] - p[ 0 ], sy = q[ 1 ] - p[ 1 ], det = rx * sy - ry * sx;
			if ( det === 0 ) continue;
			const t = ( ( p[ 0 ] - a[ 0 ] ) * sy - ( p[ 1 ] - a[ 1 ] ) * sx ) / det, u = ( ( p[ 0 ] - a[ 0 ] ) * ry - ( p[ 1 ] - a[ 1 ] ) * rx ) / det;
			if ( t > 0 && t < 1 && u >= 0 && u <= 1 && ( first === null || t < first ) ) first = t;

		}

	}

	return first;

}

export default function ( d ) {

	const { tl } = d;

	// render the map: the distance to the first surface along the middle of each texel
	const depth = Array.from( { length: TEXELS }, ( _, i ) => {

		const angle = angleOf( i + 0.5 ), reach = ( GROUND - CENTRE[ 1 ] ) / Math.sin( angle ), end = [ CENTRE[ 0 ] + Math.cos( angle ) * reach, GROUND ];
		return reach * ( meets( CENTRE, end ) ?? 1 );

	} );

	// the plain test: farther than the map says
	const behind = ( p ) => {

		const i = texelOf( p ); return i < 0 || i >= TEXELS ? - Infinity : far( p ) - depth[ i ];

	};

	const hard = ( p ) => behind( p ) > BIAS ? 0 : 1;

	// the march from p to a spot s of the light: how far it gets before it is behind the stored depth, or null
	const march = ( p, s ) => {

		const length = Math.hypot( s[ 0 ] - p[ 0 ], s[ 1 ] - p[ 1 ] );

		for ( let t = START; t < length; t += STEP ) {

			const by = behind( [ p[ 0 ] + ( s[ 0 ] - p[ 0 ] ) * t / length, p[ 1 ] + ( s[ 1 ] - p[ 1 ] ) * t / length ] );
			if ( by > BIAS && by < SHELL ) return t;

		}

		return null;

	};

	const random = mulberry32( SEED );
	const spots = ( count ) => Array.from( { length: count }, ( _, k ) => spot( ( k + random() ) / count ) );
	const traced = ( x ) => spots( RAYS ).filter( ( s ) => march( [ x, GROUND ], s ) === null ).length / RAYS;
	const exact = ( x ) => Array.from( { length: 256 }, ( _, k ) => spot( ( k + 0.5 ) / 256 ) ).filter( ( s ) => meets( [ x, GROUND ], s ) === null ).length / 256;

	// the strips
	const cellW = AREA.w / CELLS, centres = Array.from( { length: CELLS }, ( _, i ) => AREA.x + ( i + 0.5 ) * cellW );
	const soft = centres.map( traced ), truth = centres.map( exact ), plain = centres.map( ( x ) => hard( [ x, GROUND ] ) );
	const worst = Math.max( ...soft.map( ( v, i ) => Math.abs( v - truth[ i ] ) ) );

	if ( worst > 0.2 ) throw new Error( `ray-traced-shadow-maps: the traced shadow is ${ worst.toFixed( 2 ) } from the true one.` );

	// the width of the penumbra past the right end of each plate: traced, and from the lines of the ends of the light
	const widths = PLATES.map( ( { x1, y }, k ) => {

		const partial = [];
		for ( let x = x1; x < ( k === 0 ? PLATES[ 1 ].x0 : AREA.right ); x += 2 ) {

			const v = traced( x ); if ( v > 0.03 && v < 0.97 ) partial.push( x );

		}

		const reach = ENDS.map( ( e ) => e[ 0 ] + ( x1 - e[ 0 ] ) * ( GROUND - e[ 1 ] ) / ( y - e[ 1 ] ) );

		return { traced: partial.length * 2, true: Math.abs( reach[ 0 ] - reach[ 1 ] ), middle: ( reach[ 0 ] + reach[ 1 ] ) / 2 };

	} );

	if ( Math.abs( widths[ 0 ].traced - widths[ 0 ].true ) > 0.25 * widths[ 0 ].true ) throw new Error( `ray-traced-shadow-maps: the soft edge is ${ widths[ 0 ].traced } wide, not ${ f( widths[ 0 ].true ) }.` );
	if ( widths[ 1 ].traced > cellW * 1.5 || widths[ 0 ].traced < 4 * cellW || widths[ 0 ].traced < 3 * widths[ 1 ].traced ) throw new Error( `ray-traced-shadow-maps: the edges are ${ widths[ 0 ].traced } and ${ widths[ 1 ].traced } wide: not soft far away and sharp at contact.` );
	if ( new Set( plain ).size !== 2 ) throw new Error( 'ray-traced-shadow-maps: the plain test has no shadow.' );

	// the point that is shaded: in the penumbra of the high plate, where about half of the rays pass
	const cell = soft.findIndex( ( v, i ) => centres[ i ] > widths[ 0 ].middle && v > 0.4 && v < 0.8 );

	if ( cell === - 1 ) throw new Error( 'ray-traced-shadow-maps: no cell is half lit.' );

	const P = [ centres[ cell ], GROUND ];
	const rays = spots( SHOWN ).map( ( s ) => {

		const length = Math.hypot( s[ 0 ] - P[ 0 ], s[ 1 ] - P[ 1 ] ), t = march( P, s ), at = ( k ) => [ P[ 0 ] + ( s[ 0 ] - P[ 0 ] ) * k / length, P[ 1 ] + ( s[ 1 ] - P[ 1 ] ) * k / length ]; return { s, t, length, at };

	} );
	const hero = rays.find( ( ray ) => ray.t !== null );

	if ( hero === undefined || rays.every( ( ray ) => ray.t !== null ) ) throw new Error( 'ray-traced-shadow-maps: the rays that are drawn do not both pass and stop.' );

	// the height field: a step per texel at its stored depth, and the cliffs between them
	const corner = ( i, k ) => [ CENTRE[ 0 ] + Math.cos( angleOf( k ) ) * depth[ i ], Math.min( GROUND, CENTRE[ 1 ] + Math.sin( angleOf( k ) ) * depth[ i ] ) ];
	const steps = depth.map( ( _, i ) => `M ${ corner( i, i ).map( f ).join( ' ' ) } L ${ corner( i, i + 1 ).map( f ).join( ' ' ) }` ).join( ' ' );
	const shell = depth.map( ( _, i ) => 'M ' + [[ 0, i ], [ 0, i + 1 ], [ SHELL, i + 1 ], [ SHELL, i ]].map( ( [ more, k ] ) => [ CENTRE[ 0 ] + Math.cos( angleOf( k ) ) * ( depth[ i ] + more ), CENTRE[ 1 ] + Math.sin( angleOf( k ) ) * ( depth[ i ] + more ) ].map( f ).join( ' ' ) ).join( ' L ' ) + ' Z' ).join( ' ' );
	const cliffs = depth.slice( 1 ).map( ( _, i ) => `M ${ corner( i, i + 1 ).map( f ).join( ' ' ) } L ${ corner( i + 1, i + 1 ).map( f ).join( ' ' ) }` ).join( ' ' );

	const shade = ( v ) => `rgb(${ [ 36, 27, 69 ].map( ( c ) => Math.round( c + ( 255 - c ) * v ) ).join( ',' ) })`;
	const strip = ( id, values ) => group( id, values.map( ( v, i ) => rect( AREA.x + i * cellW, STRIP.y, cellW + 0.5, STRIP.h, { fill: shade( v ) } ) ) );
	const stepsOf = ( ray ) => Array.from( { length: Math.floor( ( ( ray.t ?? ray.length ) - START ) / STEP / 2 ) + 1 }, ( _, k ) => ray.at( START + k * 2 * STEP ) );

	d.add(
		group( 'field', [ path( shell, { fill: C.bounce, 'fill-opacity': 0.32, stroke: 'none' } ), path( cliffs, { stroke: C.bounce, sw: 4, opacity: 0.5 } ), path( steps, { stroke: C.bounce, sw: 7, 'stroke-linecap': 'butt' } ) ] ),
		line( AREA.x, GROUND, AREA.right, GROUND, { stroke: C.ink, sw: 6 } ),
		PLATES.map( ( { x0, x1, y } ) => rect( x0, y + 4, x1 - x0, THICK - 4, { fill: C.ink } ) ),
		line( ...ENDS[ 0 ], ...ENDS[ 1 ], { id: 'light', stroke: C.sun, sw: 18 } ),
		text( ENDS[ 1 ][ 0 ] + 40, CENTRE[ 1 ] - 30, 'area light', { size: 40, weight: 700, fill: C.sun } ),
		text( 480, 800, 'height field', { id: 'name', size: 48, weight: 700, fill: C.bounce } ),

		rays.map( ( ray ) => group( null, [
			line( ...P, ...( ray.t === null ? ray.s : ray.at( ray.t ) ), { stroke: ray.t === null ? C.good : C.warn, sw: 5 } ),
			ray.t === null ? '' : circle( ...ray.at( ray.t ), 11, { fill: C.warn } ),
		], { cls: ray === hero ? 'ray hero' : 'ray' } ) ),
		group( 'aim', [ line( ...P, ...hero.s, { stroke: C.ink, sw: 4, dash: '10 10' } ), circle( ...hero.s, 13, { fill: C.ink } ) ] ),
		stepsOf( hero ).map( ( p ) => circle( ...p, 7, { fill: C.ink, cls: 'step' } ) ),
		circle( ...hero.at( hero.t ), 24, { id: 'stop', fill: 'none', stroke: C.warn, sw: 7 } ),
		circle( ...P, 18, { id: 'point', fill: C.sun, stroke: C.ground, sw: 5 } ),

		strip( 'soft', soft ),
		strip( 'plain', plain ),
		rect( AREA.x, STRIP.y, AREA.w, STRIP.h, { stroke: C.edge, sw: 4 } ),
		rect( AREA.x + cell * cellW, STRIP.y - 4, cellW, STRIP.h + 8, { id: 'cell', stroke: C.sun, sw: 6 } ),
		text( AREA.x, 1190, 'yes or no', { id: 'yesno', size: 48, weight: 700, fill: C.warn } ),
		text( widths[ 0 ].middle, 1190, 'soft', { id: 'softly', size: 48, weight: 700, anchor: 'middle', fill: C.good } ),
		text( widths[ 1 ].middle, 1190, 'sharp', { id: 'sharply', size: 48, weight: 700, anchor: 'middle', fill: C.good } ),
	);

	const fade = ( selector, opacity, at, more = {} ) => tl.to( selector, { opacity, duration: 0.3, ...more }, at );

	const holds = d.cue( 'But the map holds more' ), aims = d.cue( 'aim a ray' ), stepping = d.cue( 'step along it' ), many = d.cue( 'Many rays' ), fraction = d.cue( 'the fraction that get through' );

	tl.set( '#plain, #name, #aim, .step, #stop, #cell, #yesno, #softly, #sharply', { opacity: 0 }, 0 );

	// the plain test of the map
	fade( '.ray, #point, #soft', 0, 0.6 );
	fade( '#plain', 1, 0.6 );
	fade( '#field', 0.35, 0.6 );
	fade( '#yesno', 1, d.cue( 'Yes or no' ) );

	// the map as a height field
	fade( '#yesno', 0, holds );
	fade( '#field', 1, holds );
	fade( '#name', 1, d.cue( 'It is a height field' ) );
	tl.pulse( '#light', d.cue( 'as seen from the light' ), { amount: 1.2 } );

	// one ray, marched
	fade( '#point', 1, d.cue( 'From the point being shaded' ) );
	fade( '#name', 0, aims - 0.2 );
	fade( '#aim', 1, aims );
	fade( '.step', 1, stepping, { duration: 0.15, stagger: Math.min( 0.12, ( d.cue( 'checking whether' ) - stepping ) / stepsOf( hero ).length ) } );
	fade( '#stop', 1, d.cue( 'dips behind' ) );
	fade( '.hero', 1, d.cue( 'dips behind' ) );

	// all of them, and the share that passes
	fade( '#aim, .step, #stop', 0, many - 0.2 );
	fade( '.ray', 1, many, { stagger: 0.12 } );
	fade( '#plain', 0, fraction );
	fade( '#soft, #cell', 1, fraction );
	fade( '#sharply', 1, d.cue( 'sharp at contact' ) );
	fade( '#softly', 1, d.cue( 'soft farther away' ) );

	// back to the first picture
	fade( '#cell, #sharply, #softly', 0, d.end );

}
