// A slab of glass from the side, between the eye and the opaque scene, which is a row of pixels that was drawn first and
// kept. Under the slab, the row of pixels of the glass: each traces its view ray through the slab with Snell's law (in and
// out), reads the texel of the scene it lands on, and is tinted. Rough glass averages rays through GGX facets, and the
// reflection adds a GGX highlight with Fresnel. The rays and every pixel are computed.

import { C, AREA, circle, group, line, path, rect, text } from '../shared/draw.js';

const IOR = 1.5, VIEW = 40; // the angle of the view rays from the normal, in degrees
const CELL = 60, SCENE = { y: 620, n: 15 }, SLAB = { top: 740, bottom: 1020 }, GLASS = { n: 10, h: 50 }, HERO = 5;
const ROUGH = 0.45, SAMPLES = 96, SEED = 5, FAN = 7; // the width of the GGX slopes of frosted glass
const TINT = [ 0.35, 0.85, 0.7 ];
const PICTURE = [ '#3b4675', '#ffb347', '#ffb347', '#3b4675', '#f5f5f5', '#3b4675', '#58c86a', '#58c86a', '#e0483a', '#f2d33c', '#3b4675', '#e0483a', '#3b4675', '#f5f5f5', '#ffb347' ];
const GLOSS = 0.12, LAMP = 1.5; // the highlight: the width of GGX, and the light

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );
const decode = ( v ) => v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4, encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const linear = ( hex ) => [ 1, 3, 5 ].map( ( i ) => decode( parseInt( hex.slice( i, i + 2 ), 16 ) / 255 ) );
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( encode( Math.min( 1, v ) ) * 255 ) ).join( ',' ) })`;

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// a slope of a GGX surface in one dimension, from a uniform number
const slopeAt = ( u, alpha ) => alpha * ( 2 * u - 1 ) / Math.sqrt( 1 - ( 2 * u - 1 ) ** 2 );

// Snell's law for a direction `d` through a surface of normal `n` (against d). `eta` is the ratio of the indices. Null when all of it reflects.
function refract( d, n, eta ) {

	const cos = - ( d[ 0 ] * n[ 0 ] + d[ 1 ] * n[ 1 ] ), k = 1 - eta * eta * ( 1 - cos * cos );

	if ( k < 0 || cos <= 0 ) return null;

	return [ eta * d[ 0 ] + ( eta * cos - Math.sqrt( k ) ) * n[ 0 ], eta * d[ 1 ] + ( eta * cos - Math.sqrt( k ) ) * n[ 1 ] ];

}

const D = [ Math.sin( rad( VIEW ) ), - Math.cos( rad( VIEW ) ) ]; // the view ray, toward the scene (y is down)
const BEHIND = SCENE.y + CELL; // the scene is the bottom of its row
const facet = ( slope ) => [ slope / Math.hypot( slope, 1 ), 1 / Math.hypot( slope, 1 ) ];

// The view ray that meets the glass at x, through two facets of the given slopes: where it leaves the slab and where it meets the scene.
function trace( x, s1 = 0, s2 = 0 ) {

	const inside = refract( D, facet( s1 ), 1 / IOR );
	if ( inside === null || inside[ 1 ] >= 0 ) return null;

	const leave = x + inside[ 0 ] / - inside[ 1 ] * ( SLAB.bottom - SLAB.top ), out = refract( inside, facet( s2 ), IOR );
	if ( out === null || out[ 1 ] >= 0 ) return null;

	return { inside, out, leave, at: leave + out[ 0 ] / - out[ 1 ] * ( SLAB.top - BEHIND ) };

}

const CLIP = [ 90, 430, 900, 690 ]; // where the three.js renders are shown

export default function ( d ) {

	const { tl } = d, scene = PICTURE.map( linear ), xOf = ( i ) => AREA.x + ( i + 0.5 ) * CELL;
	const parts = [];
	const read = ( x ) => scene[ Math.min( SCENE.n - 1, Math.max( 0, Math.floor( ( x - AREA.x ) / CELL ) ) ) ];
	const straightAt = ( x ) => x + D[ 0 ] / - D[ 1 ] * ( SLAB.bottom - BEHIND );

	const smooth = trace( xOf( HERO ) ), shift = smooth.at - xOf( HERO ), unbent = straightAt( xOf( HERO ) ) - xOf( HERO );

	if ( Math.hypot( smooth.out[ 0 ] - D[ 0 ], smooth.out[ 1 ] - D[ 1 ] ) > 1e-9 ) throw new Error( 'transmission: the ray does not leave the slab parallel to how it entered.' );
	if ( Math.abs( Math.sin( rad( VIEW ) ) - IOR * smooth.inside[ 0 ] ) > 1e-9 ) throw new Error( 'transmission: Snell\'s law does not hold inside the glass.' );
	if ( ! ( shift > 0 && unbent - shift > CELL * 0.75 ) ) throw new Error( 'transmission: bending does not shift what the glass reads sideways.' );
	if ( straightAt( xOf( GLASS.n - 1 ) ) > AREA.right ) throw new Error( 'transmission: a ray misses the scene.' );

	// frosted glass: the mean of rays through facets
	const random = mulberry32( SEED ), pairs = Array.from( { length: SAMPLES }, () => [ slopeAt( random(), ROUGH ), slopeAt( random(), ROUGH ) ] );
	const frosted = ( x ) => {

		const hits = pairs.map( ( [ s1, s2 ] ) => trace( x, s1, s2 ) ).filter( ( hit ) => hit !== null && hit.at > AREA.x && hit.at < AREA.right );
		return [ 0, 1, 2 ].map( ( k ) => hits.reduce( ( sum, hit ) => sum + read( hit.at )[ k ], 0 ) / hits.length );

	};

	// the reflection of a small light, on top: GGX and Schlick's Fresnel
	const eye = [ xOf( HERO ) - 150 * Math.tan( rad( VIEW ) ), SLAB.bottom + 150 ], lamp = [ xOf( HERO ) + 125 * Math.tan( rad( VIEW ) ), SLAB.bottom + 125 ];
	const F0 = ( ( IOR - 1 ) / ( IOR + 1 ) ) ** 2;
	const highlight = ( x ) => {

		const l = [ lamp[ 0 ] - x, lamp[ 1 ] - SLAB.bottom ], ll = Math.hypot( ...l ), h = [ l[ 0 ] / ll - D[ 0 ], l[ 1 ] / ll - D[ 1 ] ], hl = Math.hypot( ...h );
		const nh = h[ 1 ] / hl, vh = - ( D[ 0 ] * h[ 0 ] + D[ 1 ] * h[ 1 ] ) / hl, a2 = GLOSS ** 4;

		return ( F0 + ( 1 - F0 ) * ( 1 - vh ) ** 5 ) * a2 / ( Math.PI * ( nh * nh * ( a2 - 1 ) + 1 ) ** 2 ) * l[ 1 ] / ll * LAMP;

	};

	const tint = ( rgb ) => rgb.map( ( v, k ) => v * TINT[ k ] );
	const rows = {
		S: ( x ) => read( straightAt( x ) ),
		B: ( x ) => read( trace( x ).at ),
		T: ( x ) => tint( read( trace( x ).at ) ),
		R: ( x ) => tint( frosted( x ) ),
		H: ( x ) => tint( read( trace( x ).at ) ).map( ( v ) => v + highlight( x ) ),
	};

	const values = ( row ) => Array.from( { length: GLASS.n }, ( _, i ) => rows[ row ]( xOf( i ) ) );
	const contrast = ( row ) => { // how much neighbours differ

		const v = values( row );
		return v.slice( 1 ).reduce( ( sum, rgb, i ) => sum + Math.abs( rgb[ 0 ] - v[ i ][ 0 ] ) + Math.abs( rgb[ 1 ] - v[ i ][ 1 ] ) + Math.abs( rgb[ 2 ] - v[ i ][ 2 ] ), 0 );

	};

	if ( contrast( 'R' ) > contrast( 'T' ) * 0.6 ) throw new Error( 'transmission: rough glass does not blur what it reads.' );
	if ( values( 'S' ).every( ( rgb, i ) => rgb === values( 'B' )[ i ] ) ) throw new Error( 'transmission: the bent rays read what the straight ones do.' );
	if ( ! ( highlight( xOf( HERO ) ) > 0.5 && highlight( xOf( 0 ) ) < 0.02 ) ) throw new Error( 'transmission: the highlight is not a highlight.' );

	const strip = ( row ) => group( 'row' + row, values( row ).map( ( rgb, i ) => rect( AREA.x + i * CELL, SLAB.bottom, CELL, GLASS.h, { fill: css( rgb ), stroke: C.ground, sw: 4 } ) ) );
	const ray = ( a, b, opts = {} ) => line( ...a, ...b, { stroke: C.sun, sw: 8, ...opts } );
	const dot = ( x, stroke ) => circle( x, SCENE.y + CELL / 2, 14, { fill: 'none', stroke, sw: 7 } );
	const hero = [ xOf( HERO ), SLAB.bottom ], glassW = GLASS.n * CELL;

	// the facets of frosted glass, and a few of the rays through them
	const jag = ( y ) => 'M ' + Array.from( { length: 31 }, ( _, i ) => `${ AREA.x + i * 30 } ${ y + ( i % 2 === 0 ? - 7 : 7 ) }` ).join( ' L ' );
	const fan = pairs.map( ( [ s1, s2 ] ) => trace( hero[ 0 ], s1, s2 ) ).filter( ( hit ) => hit !== null && hit.at > AREA.x && hit.at < AREA.right ).slice( 0, FAN );

	parts.push(
		group( 'scene', [
			PICTURE.map( ( fill, i ) => rect( AREA.x + i * CELL, SCENE.y, CELL, CELL, { fill, stroke: C.ground, sw: 4 } ) ),
			text( AREA.x, SCENE.y - 22, 'opaque scene', { size: 40, weight: 700, fill: C.dim } ),
		] ),
		rect( AREA.x, SLAB.top, AREA.w, SLAB.bottom - SLAB.top, { id: 'tint', fill: css( TINT ), opacity: 0.4 } ),
		line( AREA.x, SLAB.top, AREA.right, SLAB.top, { stroke: C.ink, sw: 6 } ),
		line( AREA.x, SLAB.bottom, AREA.right, SLAB.bottom, { stroke: C.ink, sw: 6 } ),
		group( 'jag', [ path( jag( SLAB.top ), { stroke: C.ink, sw: 5 } ), path( jag( SLAB.bottom ), { stroke: C.ink, sw: 5 } ) ] ),
		text( AREA.right - 16, SLAB.bottom - 26, 'glass', { size: 40, weight: 700, fill: C.dim, anchor: 'end' } ),
		rect( AREA.x, SLAB.bottom, glassW, GLASS.h, { id: 'rowE', fill: C.panel, stroke: C.edge, sw: 4 } ),
		[ 'S', 'B', 'T', 'R', 'H' ].map( strip ),
		rect( AREA.x, SLAB.bottom, glassW, GLASS.h, { stroke: C.ink, sw: 5 } ),
	);

	parts.push(
		group( 'straight', [ line( ...hero, straightAt( hero[ 0 ] ), BEHIND, { stroke: C.ink, sw: 6, dash: '4 16' } ), dot( straightAt( hero[ 0 ] ), C.ink ) ] ),
		group( 'fan', fan.map( ( hit ) => [ ray( hero, [ hit.leave, SLAB.top ], { sw: 4 } ), ray( [ hit.leave, SLAB.top ], [ hit.at, BEHIND ], { sw: 4 } ) ] ) ),
		group( 'bent', [ ray( hero, [ smooth.leave, SLAB.top ] ), ray( [ smooth.leave, SLAB.top ], [ smooth.at, BEHIND ] ), dot( smooth.at, C.sun ) ] ),
		group( 'refl', [
			ray( hero, lamp, { stroke: C.ink, sw: 6 } ),
			circle( ...lamp, 26, { fill: C.ink } ),
			...Array.from( { length: 8 }, ( _, i ) => line( lamp[ 0 ] + Math.cos( i * Math.PI / 4 ) * 36, lamp[ 1 ] + Math.sin( i * Math.PI / 4 ) * 36, lamp[ 0 ] + Math.cos( i * Math.PI / 4 ) * 52, lamp[ 1 ] + Math.sin( i * Math.PI / 4 ) * 52, { stroke: C.ink, sw: 6 } ) ),
		] ),
		group( 'view', [
			ray( eye, hero ),
			path( `M ${ f( eye[ 0 ] - 46 ) } ${ f( eye[ 1 ] ) } q 46 -44 92 0 q -46 44 -92 0 Z`, { fill: C.ground, stroke: C.ink, sw: 6 } ),
			circle( ...eye, 15, { fill: C.ink } ),
		] ),
		circle( ...hero, 11, { fill: C.sun } ),
		[ 'straight', 'shifted', 'tinted', 'blurred', 'reflection' ].map( ( word, i ) => text( AREA.right, 1180, word, { id: 'l' + i, size: 56, weight: 700, anchor: 'end', fill: i === 0 ? C.ink : C.sun } ) ),
	);

	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const every = d.cue( 'So for every pixel' ), reads = d.cue( 'then the glass' ), shifted = d.cue( 'shifted sideways' ), tinted = d.cue( 'tinted by' ), blurred = d.cue( 'blurred if' ), reflection = d.cue( 'On top goes' );

	tl.set( '#rowS, #rowB, #rowR, #rowH, #fan, #jag, #refl, #l0, #l1, #l2, #l3, #l4', { opacity: 0 }, 0 );
	tl.pulse( '#bent', d.cue( 'lets light through' ), { amount: 1.05 } );

	// a pixel of the glass, and what is behind it
	off( '#rowT, #bent, #straight', every );
	tl.to( '#tint', { opacity: 0.12, duration: 0.3 }, every );
	on( '#straight', d.cue( 'what is behind' ) );
	tl.pulse( '#scene', d.cue( 'keeps that picture' ), { amount: 1.04 } );

	// the glass reads the picture: straight, then bent, tinted and blurred
	on( '#rowS, #l0', reads );
	off( '#rowS, #l0', shifted );
	on( '#rowB, #l1, #bent', shifted );
	tl.pulse( '#bent', d.cue( 'the ray bends' ), { amount: 1.05 } );
	off( '#rowB, #l1', tinted );
	on( '#rowT, #l2', tinted );
	tl.to( '#tint', { opacity: 0.4, duration: 0.3 }, tinted );
	off( '#rowT, #l2, #bent, #straight', blurred );
	on( '#rowR, #l3, #fan, #jag', blurred );

	// the reflection, on top
	off( '#rowR, #l3, #fan, #jag', reflection );
	on( '#rowH, #l4, #bent, #refl', reflection );
	tl.pulse( '#refl', d.cue( 'full highlights' ), { amount: 1.08 } );

	// back to the first picture
	off( '#rowH, #l4, #refl', d.end - 0.3 );
	on( '#rowT, #straight', d.end - 0.3 );

	// The three.js renders. A clip is drawn over the diagram, which is hidden while it shows; `labels` are shown under it.
	d.add( group( 'dia', parts ) );

	const render = ( name, at, until, labels = [] ) => {

		const ids = labels.map( ( label, i ) => `${ name }-l${ i }` );

		d.add( labels.map( ( [ x, y, word, fill ], i ) => text( x, y, word, { id: ids[ i ], size: 44, weight: 700, anchor: 'middle', fill: fill ?? C.ink } ) ) );
		d.video( name, { at, duration: until - at, rect: CLIP } );

		if ( at === 0 ) tl.set( '#dia', { opacity: 0 }, 0 );
		else tl.to( '#dia', { opacity: 0, duration: 0.25 }, at );

		if ( at > 0 && ids.length > 0 ) tl.fromTo( '#' + ids.join( ', #' ), { opacity: 0 }, { opacity: 1, duration: 0.25 }, at );

		if ( until < d.duration ) tl.to( '#dia', { opacity: 1, duration: 0.25 }, until - 0.25 );
		if ( until < d.duration && ids.length > 0 ) tl.to( '#' + ids.join( ', #' ), { opacity: 0, duration: 0.25 }, until - 0.25 );

	};

	render( 'transmission', 0, every );
	render( 'transmission-sweep', tinted, reflection, [[ 540, 1176, 'tinted, then frosted', C.sun ]] );
	render( 'transmission-end', d.end - 0.3, d.duration );

}
