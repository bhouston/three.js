// The translucency of Barré-Brisebois and Bouchard (Frostbite, GDC 2011). First, a head with two thin ears, lit from
// behind, in chunky pixels: its glow is saturate( V · -( L + N × distortion ) ) to a power, times a thickness map that
// is baked by casting rays inward from the surface. Then the same sum from the side: the direction to the light, bent
// by the normal and flipped, against the view direction of an eye that swings, and the lobe that the power tightens.
// The pixels, the thickness map, the vectors and the glow are computed.

import { C, AREA, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const DISTORTION = 0.2, POWER = 6, SCALE = 4, AMBIENT = 0.12, REACH = 6; // the model, and how far the rays of the bake go, in cells
const CELL = 36, COLS = 25, ROWS = 21;
const HEAD = { c: [ 12.5, 13.4, 0 ], r: [ 6.6, 6.6, 6.6 ] }, EARS = [ - 3.6, 3.6 ].map( ( x ) => ( { c: [ 12.5 + x, 5, 0 ], r: [ 2.2, 4.6, 0.55 ] } ) );
const TO_LIGHT = [ 0, 0, - 1 ], VIEW = [ 0, 0, 1 ], RAYS = 32; // the light is straight behind (z is toward the eye)
const ALBEDO = [ 0.8, 0.6, 0.5 ], GLOW = [ 1, 0.3, 0.15 ];

// the same sum from the side
const P = [ 540, 820 ], UNIT = 260, ORBIT = 330, LIGHT_AT = - 25, SWING = [ 70, 0, - 25 ], LOBE = 300; // degrees

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );
const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( encode( Math.min( 1, Math.max( 0, v ) ) ) * 255 ) ).join( ',' ) })`;
const dot = ( a, b ) => a.reduce( ( sum, v, i ) => sum + v * b[ i ], 0 ), unit = ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) );
const saturate = ( v ) => Math.min( 1, Math.max( 0, v ) );

// the glow of the model: the light direction bent by the normal and flipped, against the view direction
const translucency = ( l, n, v ) => saturate( - dot( v, l.map( ( x, i ) => x + n[ i ] * DISTORTION ) ) ) ** POWER;

// The front of an ellipsoid under the middle of a pixel: its point and its normal, or null.
function front( shape, x, y ) {

	const { c, r } = shape, q = 1 - ( ( x - c[ 0 ] ) / r[ 0 ] ) ** 2 - ( ( y - c[ 1 ] ) / r[ 1 ] ) ** 2;

	if ( q <= 0 ) return null;

	const p = [ x, y, c[ 2 ] + r[ 2 ] * Math.sqrt( q ) ];

	return { shape, p, n: unit( p.map( ( v, i ) => ( v - c[ i ] ) / r[ i ] ** 2 ) ) };

}

// The bake: the mean distance that rays cast inward from a point of the surface travel inside, as a thinness from 0 to 1.
function thinness( { shape, p, n } ) {

	const { c, r } = shape, helper = Math.abs( n[ 0 ] ) < 0.9 ? [ 1, 0, 0 ] : [ 0, 1, 0 ];
	const t1 = unit( [ n[ 1 ] * helper[ 2 ] - n[ 2 ] * helper[ 1 ], n[ 2 ] * helper[ 0 ] - n[ 0 ] * helper[ 2 ], n[ 0 ] * helper[ 1 ] - n[ 1 ] * helper[ 0 ] ] );
	const t2 = [ n[ 1 ] * t1[ 2 ] - n[ 2 ] * t1[ 1 ], n[ 2 ] * t1[ 0 ] - n[ 0 ] * t1[ 2 ], n[ 0 ] * t1[ 1 ] - n[ 1 ] * t1[ 0 ] ];
	let sum = 0;

	// cosine-weighted directions about the inward normal, on a Fibonacci spiral
	for ( let k = 0; k < RAYS; k ++ ) {

		const u = ( k + 0.5 ) / RAYS, radius = Math.sqrt( u ), phi = k * 2.399963, z = Math.sqrt( 1 - u );
		const dir = [ 0, 1, 2 ].map( ( i ) => t1[ i ] * radius * Math.cos( phi ) + t2[ i ] * radius * Math.sin( phi ) - n[ i ] * z );
		const o = p.map( ( v, i ) => ( v - c[ i ] ) / r[ i ] ), s = dir.map( ( v, i ) => v / r[ i ] ); // where the ellipsoid is a unit sphere

		sum += Math.min( REACH, Math.max( 0, - 2 * dot( o, s ) / dot( s, s ) ) );

	}

	return 1 - sum / RAYS / REACH;

}

export default function ( d ) {

	const { tl } = d, light = unit( TO_LIGHT ), pixels = [];

	for ( let j = 0; j < ROWS; j ++ ) for ( let i = 0; i < COLS; i ++ ) {

		// the shape nearest the eye
		const hit = [ HEAD, ...EARS ].map( ( shape ) => front( shape, i + 0.5, j + 0.5 ) ).filter( ( h ) => h !== null ).sort( ( a, b ) => b.p[ 2 ] - a.p[ 2 ] )[ 0 ];

		if ( hit === undefined ) continue;

		const thin = thinness( hit ), glow = translucency( light, hit.n, VIEW ) * thin * SCALE;
		const plain = ALBEDO.map( ( v ) => v * ( AMBIENT + Math.max( 0, dot( hit.n, light ) ) ) );

		pixels.push( { i, j, ear: hit.shape !== HEAD, thin, glow, plain, lit: plain.map( ( v, k ) => v + GLOW[ k ] * glow ) } );

	}

	const mean = ( list, key ) => list.reduce( ( sum, p ) => sum + p[ key ], 0 ) / list.length;
	const ears = pixels.filter( ( p ) => p.ear ), head = pixels.filter( ( p ) => ! p.ear );

	if ( ! ( mean( ears, 'thin' ) > 0.7 && mean( head, 'thin' ) < 0.1 ) ) throw new Error( 'fast-translucency: the thickness map does not say that the ears are thin.' );
	if ( ! ( mean( ears, 'glow' ) > 0.4 && mean( ears, 'glow' ) > 5 * mean( head, 'glow' ) ) ) throw new Error( 'fast-translucency: the ears do not glow.' );

	const layer = ( id, fill ) => group( id, pixels.map( ( p ) => rect( AREA.x + p.i * CELL, AREA.y + p.j * CELL, CELL + 0.5, CELL + 0.5, { fill: fill( p ) } ) ) );
	const plate = ( x, y, label, fill, anchor = 'start' ) => {

		const w = label.length * 44 * 0.6 + 40, left = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
		return [ rect( left, y - 48, w, 66, { fill: C.ground, stroke: C.edge, sw: 4, rx: 10 } ), text( left + w / 2, y, label, { size: 44, weight: 700, anchor: 'middle', fill } ) ];

	};

	d.add(
		layer( 'plain', ( p ) => css( p.plain ) ), layer( 'lit', ( p ) => css( p.lit ) ), layer( 'map', ( p ) => css( Array( 3 ).fill( 0.02 + 0.98 * p.thin ) ) ),
		group( 'mapNames', [ plate( 780, 620, 'thin', C.ink ), plate( 800, 920, 'thick', C.ink ), plate( AREA.cx, 1196, 'thickness map', C.sun, 'middle' ) ] ),
		group( 'credit', plate( AREA.cx, 1196, 'Barré-Brisebois, Bouchard', C.ink, 'middle' ) ),
	);

	// from the side. Angles are from straight down, toward the right; the normal at P points down, at the eye's side
	const dir = ( deg ) => [ Math.sin( rad( deg ) ), Math.cos( rad( deg ) ) ], at = ( v, length ) => [ P[ 0 ] + v[ 0 ] * length, P[ 1 ] + v[ 1 ] * length ];
	const N = [ 0, 1 ], L = dir( 180 + LIGHT_AT ), bent = L.map( ( v, i ) => v + N[ i ] * DISTORTION ), flipped = bent.map( ( v ) => - v );
	const axis = Math.atan2( flipped[ 0 ], flipped[ 1 ] ) * 180 / Math.PI, strength = Math.hypot( ...flipped );
	const view = ( swing ) => dir( axis + swing ), linear = ( swing ) => saturate( dot( view( swing ), flipped ) ) / strength; // the glow before the power, as a share of the most it can be

	if ( Math.abs( linear( 0 ) - 1 ) > 1e-9 || [ 10, 30, 50, 70 ].some( ( s ) => linear( s ) >= linear( s - 10 ) ) ) throw new Error( 'fast-translucency: the glow is not strongest when looking toward the light.' );
	if ( ! ( Math.acos( 0.5 ** ( 1 / POWER ) ) < Math.acos( 0.5 ) / 2 ) ) throw new Error( 'fast-translucency: the power does not tighten the glow.' );

	const seg = ( id, to, stroke, marker ) => `<line id="${ id }" x1="${ P[ 0 ] }" y1="${ P[ 1 ] }" x2="${ f( to[ 0 ] ) }" y2="${ f( to[ 1 ] ) }" stroke="${ stroke }" stroke-width="9" stroke-linecap="round" marker-end="url(#${ marker })" />`;
	const marker = ( id, fill ) => `<marker id="${ id }" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M 0 0 L 4 2 L 0 4 Z" fill="${ fill }" /></marker>`;
	const name = ( p, label, fill, id ) => text( p[ 0 ], p[ 1 ], label, { id, size: 48, weight: 700, anchor: 'middle', fill, stroke: C.ground, sw: 12, 'paint-order': 'stroke' } );
	const lobe = ( power ) => polygon( Array.from( { length: 61 }, ( _, i ) => at( view( - 90 + i * 3 ), LOBE * Math.cos( rad( - 90 + i * 3 ) ) ** power ) ), { fill: C.sun, 'fill-opacity': 0.25, stroke: C.sun, sw: 5, 'stroke-linejoin': 'round' } );
	const eyeAt = ( swing ) => at( view( swing ), ORBIT ), lamp = at( L, 390 ), BAR = { x: 250, y: 1150, w: 740, h: 40 };

	d.add( group( 'side', [
		`<defs>${ marker( 'tipL', C.sun ) }${ marker( 'tipV', C.bounce ) }</defs>`,
		group( 'lamp', [ circle( ...lamp, 34, { fill: C.sun } ), ...Array.from( { length: 8 }, ( _, i ) => line( ...[ 46, 66 ].flatMap( ( r ) => [ lamp[ 0 ] + Math.cos( i * Math.PI / 4 ) * r, lamp[ 1 ] + Math.sin( i * Math.PI / 4 ) * r ] ), { stroke: C.sun, sw: 7 } ) ) ] ),
		group( 'lobe1', lobe( 1 ) ), group( 'lobeP', lobe( POWER ) ),
		`<ellipse cx="${ P[ 0 ] }" cy="${ P[ 1 ] - 56 }" rx="380" ry="56" fill="${ css( ALBEDO.map( ( v ) => v * 0.5 ) ) }" stroke="${ C.ink }" stroke-width="6" />`,
		line( ...P, ...at( L, UNIT ), { id: 'ghost', stroke: C.sun, sw: 5, dash: '4 14' } ),
		group( 'normal', [ arrow( ...P, ...at( N, 200 ), { stroke: C.ink, sw: 7, head: 26 } ), name( at( N, 250 ), 'N', C.ink ) ] ),
		seg( 'toLight', at( L, UNIT ), C.sun, 'tipL' ),
		name( [ at( L, UNIT )[ 0 ] + 60, at( L, UNIT )[ 1 ] + 40 ], 'L', C.sun, 'nameL' ),
		seg( 'toEye', at( view( SWING[ 0 ] ), ORBIT - 60 ), C.bounce, 'tipV' ),
		group( 'eye', [ path( `M ${ f( eyeAt( 0 )[ 0 ] - 46 ) } ${ f( eyeAt( 0 )[ 1 ] ) } q 46 -44 92 0 q -46 44 -92 0 Z`, { fill: C.ground, stroke: C.ink, sw: 6 } ), circle( ...eyeAt( 0 ), 15, { fill: C.ink } ) ] ),
		circle( ...P, 12, { fill: C.ink } ),
		text( AREA.x, BAR.y + 36, 'glow', { size: 48, weight: 700 } ),
		rect( BAR.x, BAR.y, BAR.w, BAR.h, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ),
		rect( BAR.x, BAR.y, BAR.w * linear( SWING[ 0 ] ), BAR.h, { id: 'bar', fill: C.sun, rx: 8 } ),
	] ) );

	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const through = d.cue( 'Light shining through' ), strongest = d.cue( 'is strongest' ), take = d.cue( 'So take' ), bend = d.cue( 'bend it' ), flip = d.cue( 'flip it' ), compare = d.cue( 'compare that' );
	const raise = d.cue( 'Raise the result' ), tighten = d.cue( 'to tighten' ), scale = d.cue( 'scale it' ), glowCue = d.cue( 'Ears and candle' ), came = d.cue( 'It came from' );

	tl.set( '#map, #mapNames, #credit, #side, #lobe1, #lobeP, #ghost, #normal, #toLight, #nameL', { opacity: 0 }, 0 );

	// without the trick, and with it
	off( '#lit', 2.0 );
	on( '#lit', d.cue( 'a trick' ) );

	// the eye swings to where it looks toward the light, through the object
	off( '#lit, #plain', through - 0.2 );
	on( '#side', through );

	const place = ( swing ) => {

		const e = eyeAt( swing ), o = eyeAt( 0 ); return { x: + f( e[ 0 ] - o[ 0 ] ), y: + f( e[ 1 ] - o[ 1 ] ) };

	};

	const swingTo = ( from, to, start, length, value ) => {

		const steps = Math.ceil( Math.abs( to - from ) / 5 );

		for ( let k = 1; k <= steps; k ++ ) {

			const swing = from + ( to - from ) * k / steps, tip = at( view( swing ), ORBIT - 60 ), t = start + length * ( k - 1 ) / steps, duration = length / steps;

			tl.to( '#eye', { ...place( swing ), duration, ease: 'none' }, t );
			tl.to( '#toEye', { attr: { x2: + f( tip[ 0 ] ), y2: + f( tip[ 1 ] ) }, duration, ease: 'none' }, t );
			tl.to( '#bar', { attr: { width: + f( BAR.w * value( swing ) ) }, duration, ease: 'none' }, t );

		}

	};

	tl.set( '#eye', place( SWING[ 0 ] ), 0 );
	swingTo( SWING[ 0 ], SWING[ 1 ], strongest, 1.4, linear );

	// the direction to the light, bent by the normal and flipped
	const point = ( v, at ) => tl.to( '#toLight', { attr: { x2: + f( P[ 0 ] + v[ 0 ] * UNIT ), y2: + f( P[ 1 ] + v[ 1 ] * UNIT ) }, duration: 0.6, ease: 'power2.inOut' }, at );

	on( '#toLight, #nameL', take );
	on( '#normal, #ghost', bend );
	point( bent, bend + 0.3 );
	point( flipped, flip );
	swingTo( SWING[ 1 ], SWING[ 2 ], compare, 0.6, linear );
	tl.pulse( '#toEye', compare + 0.7, { amount: 1.05 } );

	// the power tightens the lobe
	off( '#normal, #ghost, #nameL', raise );
	on( '#lobe1', raise );
	off( '#lobe1', tighten );
	on( '#lobeP', tighten );
	tl.to( '#bar', { attr: { width: + f( BAR.w * linear( SWING[ 2 ] ) ** POWER ) }, duration: 0.5 }, tighten );

	// the thickness map, and the glow it gives
	off( '#side', scale - 0.2 );
	on( '#plain, #map', scale );
	on( '#mapNames', d.cue( 'thickness map' ) );
	off( '#map, #mapNames', glowCue );
	on( '#lit', glowCue );
	on( '#credit', came );
	off( '#credit', d.end - 0.2 );

}
