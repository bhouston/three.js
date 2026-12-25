// A white furnace test: a ball of large pixels in a room that is equally white in every direction. What a pixel of the
// ball sends to the eye is then the share of the light its material reflects, toward the eye (its directional albedo),
// and the room is exactly 1. First a white Lambert term plus a GGX specular term, simply added: over 1 everywhere.
// Then the diffuse term scaled by what the specular term leaves: exactly the room, so the ball vanishes. Then a rough
// white metal with single-scattering GGX: under 1, and with the multiple-scattering term of Kulla and Conty, 1 again.
// The bar is the same, averaged over the directions. The albedos are integrated numerically and the claims checked.

import { C, AREA, circle, group, line, rect, text } from '../shared/draw.js';

const ADDED = { f0: 0.5, roughness: 0.5 }, METAL = { f0: 1, roughness: 1 }; // the two specular terms. The width of GGX is the roughness squared
const NODES = 32; // the cosines the albedo is tabulated at
const BALL = { x: 540, y: 700, n: 11, px: 32 }, ROOM = { y: 495, h: 410 };
const BAR = { x: AREA.x, y: 985, h: 60, unit: 600 }, EXPOSURE = 0.5;

// the room is drawn as a middle grey, so that there is room above it
const grey = ( radiance ) => `rgb(${ Array( 3 ).fill( Math.round( Math.min( 1, radiance * EXPOSURE ) * 255 ) ).join( ',' ) })`;

// The share of the light of a white room that GGX with Smith's height-correlated shadowing reflects toward a direction
// whose cosine with the normal is `mu`: the integral of the BRDF times the cosine over the hemisphere.
function albedo( mu, { f0, roughness } ) {

	const a2 = roughness ** 4, T = 128, P = 96, v = [ Math.sqrt( 1 - mu * mu ), 0, mu ];
	let sum = 0;

	for ( let i = 0; i < T; i ++ ) {

		const theta = ( i + 0.5 ) / T * Math.PI / 2, nl = Math.cos( theta ), sin = Math.sin( theta );

		for ( let j = 0; j < P; j ++ ) {

			const phi = ( j + 0.5 ) / P * Math.PI, l = [ sin * Math.cos( phi ), sin * Math.sin( phi ), nl ];
			const hl = Math.hypot( l[ 0 ] + v[ 0 ], l[ 1 ], l[ 2 ] + v[ 2 ] ), nh = ( l[ 2 ] + v[ 2 ] ) / hl, vh = ( v[ 0 ] * ( l[ 0 ] + v[ 0 ] ) + v[ 2 ] * ( l[ 2 ] + v[ 2 ] ) ) / hl;
			const ggx = a2 / ( Math.PI * ( nh * nh * ( a2 - 1 ) + 1 ) ** 2 );
			const visibility = 0.5 / ( nl * Math.sqrt( mu * mu * ( 1 - a2 ) + a2 ) + mu * Math.sqrt( nl * nl * ( 1 - a2 ) + a2 ) );
			const fresnel = f0 + ( 1 - f0 ) * ( 1 - vh ) ** 5;

			sum += ggx * visibility * fresnel * nl * sin;

		}

	}

	return sum * ( Math.PI / 2 / T ) * ( Math.PI / P ) * 2; // the other half of the turn is the same

}

// The albedo of a term at every cosine, by a table, and its average over the directions.
function tabulate( term ) {

	const table = Array.from( { length: NODES }, ( _, i ) => albedo( ( i + 0.5 ) / NODES, term ) );
	const at = ( mu ) => {

		const k = Math.min( NODES - 1, Math.max( 0, mu * NODES - 0.5 ) ), i = Math.min( NODES - 2, Math.floor( k ) ); return table[ i ] + ( table[ i + 1 ] - table[ i ] ) * ( k - i );

	};

	const average = table.reduce( ( sum, e, i ) => sum + e * 2 * ( i + 0.5 ) / NODES / NODES, 0 );

	return { table, at, average };

}

export default function ( d ) {

	const { tl } = d;

	const added = tabulate( ADDED ), metal = tabulate( METAL );

	// the multiple-scattering term of Kulla and Conty for a white metal, integrated over the room in its turn
	const compensated = ( mu ) => metal.at( mu ) + ( 1 - metal.at( mu ) ) * metal.table.reduce( ( sum, e, i ) => sum + ( 1 - e ) * 2 * ( i + 0.5 ) / NODES / NODES, 0 ) / ( 1 - metal.average );

	// the ball: a pixel per cosine
	const { n: N, px } = BALL, left = BALL.x - N * px / 2, top = BALL.y - N * px / 2, cosines = [];

	for ( let j = 0; j < N; j ++ ) for ( let i = 0; i < N; i ++ ) {

		const x = ( i + 0.5 ) / N * 2 - 1, y = ( j + 0.5 ) / N * 2 - 1, r2 = x * x + y * y;
		if ( r2 < 1 ) cosines.push( [ i, j, Math.sqrt( 1 - r2 ) ] );

	}

	const ball = ( id, radiance ) => group( id, cosines.map( ( [ i, j, mu ] ) => rect( left + i * px, top + j * px, px + 0.5, px + 0.5, { fill: grey( radiance( mu ) ) } ) ) );

	// what the narration says
	if ( cosines.some( ( [ , , mu ] ) => 1 + added.at( mu ) < 1.2 ) ) throw new Error( 'energy-conservation: the two terms added do not glow.' );
	if ( cosines.some( ( [ , , mu ] ) => metal.at( mu ) > 0.9 ) || metal.average > 0.85 ) throw new Error( 'energy-conservation: the rough metal is not too dark.' );
	if ( cosines.some( ( [ , , mu ] ) => Math.abs( compensated( mu ) - 1 ) > 0.02 ) ) throw new Error( 'energy-conservation: the compensation does not add the lost energy back.' );
	if ( added.table.some( ( e ) => e > 1 ) || metal.table.some( ( e ) => e > 1 ) ) throw new Error( 'energy-conservation: a specular term alone reflects more than arrives.' );

	const px0 = ( v ) => BAR.x + v * BAR.unit, percent = ( v ) => `${ Math.round( v * 100 ) }%`;

	// the three places of the bar: the two terms added, the light split between them, and the metal
	const states = {
		added: { diffuse: 1, at: 1, specular: added.average },
		split: { diffuse: 1 - added.average, at: 1 - added.average, specular: added.average },
		metal: { diffuse: 0, at: 0, specular: metal.average },
	};

	const plate = ( id, label, fill ) => group( id, [ rect( AREA.x + 20, ROOM.y + ROOM.h - 84, label.length * 23 + 44, 64, { fill: C.ground, rx: 10 } ), text( AREA.x + 42, ROOM.y + ROOM.h - 38, label, { size: 40, weight: 700, fill } ) ] );

	d.add(
		rect( AREA.x, ROOM.y, AREA.w, ROOM.h, { fill: grey( 1 ), rx: 14 } ),
		ball( 'glows', ( mu ) => 1 + added.at( mu ) ),
		ball( 'dark', ( mu ) => metal.at( mu ) ),
		circle( BALL.x, BALL.y, N * px / 2 + 4, { fill: 'none', stroke: C.ground, sw: 5, dash: '16 14', opacity: 0.7 } ),
		plate( 'p-added', 'added', C.warn ),
		plate( 'p-split', 'split', C.good ),
		plate( 'p-single', 'one bounce', C.warn ),
		plate( 'p-multi', 'all bounces', C.good ),

		rect( BAR.x, BAR.y, BAR.unit * 1.5, BAR.h, { fill: C.panel, rx: 6 } ),
		rect( BAR.x, BAR.y, states.added.diffuse * BAR.unit, BAR.h, { id: 'diffuse', fill: C.bounce } ),
		rect( px0( states.added.at ), BAR.y, states.added.specular * BAR.unit, BAR.h, { id: 'specular', fill: C.sun } ),
		rect( px0( metal.average ), BAR.y, ( 1 - metal.average ) * BAR.unit, BAR.h, { id: 'back', fill: C.good } ),
		rect( px0( metal.average ) + 3, BAR.y + 3, ( 1 - metal.average ) * BAR.unit - 6, BAR.h - 6, { id: 'lost', stroke: C.warn, sw: 6, dash: '14 10' } ),
		line( px0( 1 ), BAR.y - 14, px0( 1 ), BAR.y + BAR.h + 14, { stroke: C.ink, sw: 6 } ),
		text( px0( 1 ), BAR.y + BAR.h + 56, 'arrives', { size: 40, weight: 700, anchor: 'middle' } ),
		text( BAR.x + 6, BAR.y - 22, 'diffuse', { id: 'n-diffuse', size: 40, weight: 700, fill: C.bounce } ),
		text( px0( states.added.at ) + 14, BAR.y - 22, 'specular', { id: 'n-specular', size: 40, weight: 700, fill: C.sun } ),
		text( px0( 1 ) - 8, BAR.y - 22, 'lost', { id: 'n-lost', size: 40, weight: 700, anchor: 'end', fill: C.warn } ),
		text( AREA.x, 1190, [ 'reflects ', [ percent( 1 + added.average ), C.warn ]], { id: 's-added', size: 52, weight: 700 } ),
		text( AREA.x, 1190, [ 'reflects ', [ percent( metal.average ), C.warn ]], { id: 's-single', size: 52, weight: 700 } ),
		text( AREA.x, 1190, [ 'reflects ', [ '100%', C.good ]], { id: 's-whole', size: 52, weight: 700 } ),
	);

	const bar = ( state, at, duration = 0.6 ) => {

		const { diffuse, at: x, specular } = states[ state ];

		tl.to( '#diffuse', { attr: { width: diffuse * BAR.unit }, duration, ease: 'power2.inOut' }, at );
		tl.to( '#specular', { attr: { x: px0( x ), width: specular * BAR.unit }, duration, ease: 'power2.inOut' }, at );
		tl.to( '#n-specular', { attr: { x: px0( x ) + ( x === 0 ? 6 : 14 ) }, duration, ease: 'power2.inOut' }, at );

	};

	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );

	const easy = d.cue( 'it is easy to break' ), strong = d.cue( 'add a strong diffuse' ), specular = d.cue( 'to a strong specular term' ), glows = d.cue( 'glows brighter' );
	const splits = d.cue( 'An energy-conserving material' ), other = d.cue( 'It runs the other way' ), dark = d.cue( 'rough metals come out too dark' ), adds = d.cue( 'Multiple-scattering compensation' );

	tl.set( '#dark, #p-split, #p-single, #p-multi, #back, #lost, #n-lost, #s-single, #s-whole', { opacity: 0 }, 0 );

	// the two terms, one after the other
	fade( '#glows, #p-added, #s-added, #n-diffuse, #n-specular', 0, easy );
	tl.to( '#diffuse, #specular', { attr: { width: 0 }, duration: 0.4 }, easy );
	tl.to( '#diffuse', { attr: { width: BAR.unit }, duration: 0.6, ease: 'power2.out' }, strong );
	fade( '#n-diffuse', 1, strong );
	tl.to( '#specular', { attr: { width: states.added.specular * BAR.unit }, duration: 0.6, ease: 'power2.out' }, specular );
	fade( '#n-specular, #p-added', 1, specular );
	fade( '#glows', 1, specular + 0.2 );
	fade( '#s-added', 1, glows );

	// the light is split
	bar( 'split', splits + 0.3 );
	fade( '#glows, #p-added, #s-added', 0, splits + 0.3 );
	fade( '#p-split, #s-whole', 1, splits + 0.7 );
	tl.pulse( '#specular', d.cue( 'Whatever is reflected' ), { amount: 1.06 } );
	tl.pulse( '#diffuse', d.cue( 'not available to the diffuse' ), { amount: 1.06 } );

	// a rough metal, with one bounce and with all of them
	fade( '#p-split, #s-whole, #n-diffuse', 0, other );
	bar( 'metal', other + 0.2 );
	fade( '#dark, #p-single', 1, d.cue( 'counts only a single bounce' ) );
	fade( '#lost, #n-lost, #s-single', 1, dark );
	fade( '#p-single, #s-single, #dark, #lost, #n-lost', 0, adds + 0.5 );
	fade( '#back, #p-multi, #s-whole', 1, adds + 0.6 );

	// back to the first picture
	fade( '#back, #p-multi, #s-whole', 0, d.end - 0.1 );
	bar( 'added', d.end, 0.5 );
	fade( '#glows, #p-added, #s-added, #n-diffuse', 1, d.end + 0.3 );

}
