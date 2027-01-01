// A thin sheet (a leaf) from the side, lit from above and seen from below. A seeded random walk scatters the light
// through it, and it leaves the far side as a Lambert lobe: the polar plot of the cosine, the diffuse lobe mirrored to
// the back. What the eye sees is the light on the front (its cosine) times the tint, for four materials, and black
// with ordinary diffuse shading alone. The walk, the lobe and the shades are computed.

import { C, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const SHEET = { x0: 150, x1: 930, top: 740, bottom: 850 }, ENTER = 540;
const INCIDENCE = 30, SPACING = 70, FROM = 480; // the light: its angle from the normal, between its rays, where they start
const LOBE = 340, FAN = [ - 60, - 40, - 20, 0, 20, 40, 60 ]; // the length of the lobe along the normal, and the directions drawn
const STEP = 32, EYE = [ 180, 1080 ];
const MATERIALS = [[ 'leaf', [ 0.3, 0.75, 0.12 ]], [ 'paper', [ 0.92, 0.86, 0.7 ]], [ 'curtain', [ 0.85, 0.16, 0.2 ]], [ 'lampshade', [ 1, 0.62, 0.22 ]]];

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );
const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( encode( Math.min( 1, v ) ) * 255 ) ).join( ',' ) })`;

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// Light that enters the top of the sheet and scatters in a random direction at every step, until it leaves.
function walk( seed ) {

	const random = mulberry32( seed ), points = [[ ENTER, SHEET.top ]];
	let angle = rad( INCIDENCE ); // from the normal, into the sheet

	for ( let i = 0; i < 40; i ++ ) {

		const [ x, y ] = points[ points.length - 1 ], to = [ x + Math.sin( angle ) * STEP, y + Math.cos( angle ) * STEP ];

		// it leaves where its step crosses a face
		if ( to[ 1 ] >= SHEET.bottom || to[ 1 ] <= SHEET.top ) {

			const face = to[ 1 ] >= SHEET.bottom ? SHEET.bottom : SHEET.top, k = ( face - y ) / ( to[ 1 ] - y );
			points.push( [ x + ( to[ 0 ] - x ) * k, face ] );
			return { points, through: face === SHEET.bottom };

		}

		points.push( to );
		angle = random() * Math.PI * 2;

	}

	return { points, through: false };

}

const CLIP = [ 90, 500, 900, 690 ]; // where the three.js renders are shown

export default function ( d ) {

	const { tl } = d;
	const parts = [];

	// the first walk that gets through, after enough scattering to forget where it came from
	let seed = 1, scattered = walk( seed );

	while ( ! scattered.through || scattered.points.length < 9 || Math.abs( scattered.points.at( - 1 )[ 0 ] - ENTER ) > 50 ) scattered = walk( ++ seed );

	const E = scattered.points.at( - 1 ); // where the light leaves
	const toLight = [ - Math.sin( rad( INCIDENCE ) ), - Math.cos( rad( INCIDENCE ) ) ], front = [ 0, - 1 ], back = [ 0, 1 ]; // the normals of the two faces (y is down)
	const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ];
	const onFront = Math.max( 0, dot( front, toLight ) ), onBack = Math.max( 0, dot( back, toLight ) ); // the cosine of Lambert, on each face

	if ( onBack !== 0 ) throw new Error( 'diffuse-transmission: ordinary diffuse shading lights the back of a backlit sheet.' );
	if ( Math.abs( onFront - Math.cos( rad( INCIDENCE ) ) ) > 1e-12 ) throw new Error( 'diffuse-transmission: the light on the front is not the cosine.' );

	// a Lambert lobe on the far side: as much toward every eye, so its polar plot is the cosine
	const lobe = ( deg ) => LOBE * Math.cos( rad( deg ) ), tip = ( deg, side = 1 ) => [ E[ 0 ] + Math.sin( rad( deg ) ) * lobe( deg ), ( side === 1 ? SHEET.bottom : SHEET.top ) + side * Math.cos( rad( deg ) ) * lobe( deg ) ];
	const outline = ( side ) => 'M ' + Array.from( { length: 61 }, ( _, i ) => tip( - 90 + i * 3, side ).map( f ).join( ' ' ) ).join( ' L ' ) + ' Z';

	if ( FAN.some( ( deg ) => Math.abs( Math.hypot( tip( deg )[ 0 ] - E[ 0 ], tip( deg )[ 1 ] - SHEET.bottom - LOBE / 2 ) - LOBE / 2 ) > 1e-9 ) ) throw new Error( 'diffuse-transmission: the lobe is not a cosine.' );

	const swatch = ( fill ) => rect( EYE[ 0 ] - 44, EYE[ 1 ] + 46, 88, 66, { fill, stroke: C.ink, sw: 5, rx: 8 } );
	const sheet = ( rgb ) => rect( SHEET.x0, SHEET.top, SHEET.x1 - SHEET.x0, SHEET.bottom - SHEET.top, { fill: css( rgb.map( ( v ) => v * 0.45 ) ), stroke: C.ink, sw: 6, rx: 10 } );

	const material = ( [ name, tint ], i ) => {

		const seen = tint.map( ( v ) => v * onFront ), fill = css( seen ); // the back face, lit with the light on the front

		if ( Math.max( ...seen ) < 0.5 ) throw new Error( 'diffuse-transmission: the backlit sheet does not glow.' );

		return group( 'm' + i, [
			path( outline( 1 ), { fill, 'fill-opacity': 0.3, stroke: fill, sw: 6, cls: 'lobe' } ),
			FAN.map( ( deg ) => group( null, arrow( ...E, ...tip( deg ), { stroke: fill, sw: 7, head: 24 } ), { cls: 'out' } ) ),
			sheet( tint ),
			swatch( fill ),
			group( null, [ text( 896, 968, '× tint', { size: 44, weight: 700, anchor: 'end' } ), rect( 916, 914, 74, 74, { fill: css( tint ), stroke: C.ink, sw: 5, rx: 8 } ) ], { cls: 'tint' } ),
			text( 990, 1176, name, { size: 52, weight: 700, anchor: 'end', fill, cls: 'name' } ),
		] );

	};

	const sun = [ 250, 500 ], hits = [ - 2, - 1, 0, 1, 2 ].map( ( k ) => ENTER + k * SPACING ), drop = ( SHEET.top - FROM ) * Math.tan( rad( INCIDENCE ) );

	parts.push(
		group( 'sun', [ circle( ...sun, 40, { fill: C.sun } ), ...Array.from( { length: 8 }, ( _, i ) => line( sun[ 0 ] + Math.cos( i * Math.PI / 4 ) * 54, sun[ 1 ] + Math.sin( i * Math.PI / 4 ) * 54, sun[ 0 ] + Math.cos( i * Math.PI / 4 ) * 76, sun[ 1 ] + Math.sin( i * Math.PI / 4 ) * 76, { stroke: C.sun, sw: 7 } ) ) ] ),
		group( 'beams', hits.map( ( x ) => arrow( x - drop, FROM, x, SHEET.top - 4, { stroke: C.sun, sw: 6, head: 22 } ) ) ),
		group( 'ghost', [ path( outline( - 1 ), { stroke: C.ink, sw: 6, dash: '14 12' } ), text( E[ 0 ], SHEET.top - LOBE / 2 + 14, 'diffuse lobe', { size: 44, weight: 700, anchor: 'middle', stroke: C.ground, sw: 10, 'paint-order': 'stroke' } ) ] ),
		group( 'thru', hits.filter( ( _, i ) => i % 2 === 0 ).map( ( x ) => line( x, SHEET.bottom + 8, x + 250 * Math.tan( rad( INCIDENCE ) ), SHEET.bottom + 258, { stroke: C.warn, sw: 6, dash: '6 16' } ) ).concat( text( 990, 1180, 'not glass', { size: 52, weight: 700, fill: C.warn, anchor: 'end' } ) ) ),
		MATERIALS.map( material ),
		group( 'none', [ sheet( MATERIALS[ 0 ][ 1 ] ), swatch( css( MATERIALS[ 0 ][ 1 ].map( ( v ) => v * onBack ) ) ), text( 990, 1176, 'black', { size: 52, weight: 700, anchor: 'end', fill: C.warn } ) ] ),
		path( 'M ' + scattered.points.map( ( p ) => p.map( f ).join( ' ' ) ).join( ' L ' ), { id: 'walk', stroke: C.ink, sw: 6, draw: true } ),
		text( 990, 706, [ 'light × ', [ onFront.toFixed( 2 ), C.sun ]], { id: 'front', size: 44, weight: 700, anchor: 'end' } ),
		group( 'eye', [ path( `M ${ EYE[ 0 ] - 46 } ${ EYE[ 1 ] } q 46 -44 92 0 q -46 44 -92 0 Z`, { fill: C.ground, stroke: C.ink, sw: 6 } ), circle( ...EYE, 15, { fill: C.ink } ) ] ),
	);

	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const glass = d.cue( 'A leaf is not glass' ), lobeCue = d.cue( 'It is the diffuse lobe' ), thin = d.cue( 'For thin things' ), without = d.cue( 'Without it' );

	tl.set( '#m1, #m2, #m3, #none, #ghost, #thru, #front, .tint, .name', { opacity: 0 }, 0 );

	// not glass: nothing goes straight through
	off( '.lobe, .out', glass );
	on( '#thru', d.cue( 'you cannot see' ) );
	off( '#thru', d.cue( 'But light does' ) );

	// in one side, scattered, out of the other in every direction
	tl.pulse( '#beams', d.cue( 'It enters one side' ), { amount: 1.05 } );
	tl.draw( '#walk', d.cue( 'scatters inside' ), { duration: 1 } );
	tl.to( '.out', { opacity: 1, duration: 0.3, stagger: 0.1 }, d.cue( 'leaves the other' ) );
	on( '.lobe', d.cue( 'That is diffuse' ) );

	// the diffuse lobe, mirrored
	tl.to( '#beams, #sun', { opacity: 0.2, duration: 0.3 }, lobeCue );
	on( '#ghost', lobeCue );
	tl.pulse( '.lobe', d.cue( 'mirrored to' ), { amount: 1.06 } );
	off( '#ghost, #walk', thin - 0.2 );
	on( '#beams, #sun', thin - 0.2 );

	// the light on the front, tinted
	on( '#front', d.cue( 'with the light that hits' ) );
	on( '.tint', d.cue( 'tinted by' ) );

	// leaves, paper, curtains and lampshades
	on( '.name', d.cue( 'Leaves,' ) );
	[ 'paper,', 'curtains', 'lampshades' ].forEach( ( word, i ) => {

		off( '#m' + i, d.cue( word ) ); on( '#m' + ( i + 1 ), d.cue( word ) );

	} );

	// without it
	off( '#m3, #front', without );
	on( '#none', without );

	// back to the first picture
	off( '#none', d.end - 0.3 );
	on( '#m0', d.end - 0.3 );
	tl.set( '.tint, .name', { opacity: 0 }, without + 0.4 );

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

	render( 'diffuse-transmission', 0, glass );
	render( 'diffuse-transmission-off', without, d.duration );

}
