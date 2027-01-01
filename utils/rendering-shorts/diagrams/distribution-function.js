// A jagged microsurface from the side, each facet with its normal, and above it the normal distribution function as it
// is measured: a histogram of the tilt of the facets, the share of them in each bin of tilt. The slopes are GGX slopes
// from a seeded generator, the same facets at two roughnesses, so the surface and the bars morph from rough to smooth.
// The bars count many more facets than the few that are drawn, which are an even sample of the same distribution.
// On the first and the last frame, light is reflected by the facets of the tallest bar, each about its own normal, toward the eye.

import { C, AREA, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const ROUGH = 0.35, SMOOTH = 0.02; // the width of the GGX slopes
const DRAWN = 12, WIDTH = AREA.w / DRAWN, BASE = 1085, NORMAL = 76; // the facets that are drawn
const MANY = 4000, BINS = 21, BIN = 6, SEED = 18; // the facets that are counted, and the bins of tilt, in degrees
const FLOOR = 850, FULL = 410, BAR = AREA.w / BINS; // the histogram: its base, and the height of a share of one
const LIGHT = 30, RAY = 520; // the angle of the light from the vertical, and the length of a ray

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// GGX in one dimension: the slope that a share `u` of the facets is below, and the share below a slope
const slopeAt = ( u, alpha ) => alpha * ( 2 * u - 1 ) / Math.sqrt( 1 - ( 2 * u - 1 ) ** 2 );
const below = ( slope, alpha ) => 0.5 * ( 1 + slope / Math.hypot( alpha, slope ) );

// the tilt of the normal of a facet from straight up, to the right, in degrees, and the bin it falls in
const tilt = ( slope ) => - Math.atan( slope ) * 180 / Math.PI;
const bin = ( slope ) => Math.floor( ( tilt( slope ) + BINS * BIN / 2 ) / BIN );

export default function ( d ) {

	const { tl } = d, random = mulberry32( SEED );

	// the facets that are counted
	const us = Array.from( { length: MANY }, random );

	const measure = ( alpha ) => {

		const shares = Array( BINS ).fill( 0 );

		for ( const u of us ) {

			const i = bin( slopeAt( u, alpha ) );
			if ( i >= 0 && i < BINS ) shares[ i ] += 1 / MANY;

		}

		// the measurement agrees with the distribution the slopes were drawn from
		const edge = ( i ) => Math.tan( rad( BINS * BIN / 2 - i * BIN ) );
		if ( shares.some( ( share, i ) => Math.abs( share - ( below( edge( i ), alpha ) - below( edge( i + 1 ), alpha ) ) ) > 0.025 ) ) throw new Error( 'distribution-function: the histogram is not the distribution of the facets.' );

		return shares;

	};

	const shares = { rough: measure( ROUGH ), smooth: measure( SMOOTH ) }, middle = ( BINS - 1 ) / 2;

	// what the narration says of them
	if ( shares.smooth[ middle ] < 0.9 ) throw new Error( 'distribution-function: the facets of the smooth surface do not nearly all face up.' );
	if ( Math.max( ...shares.rough ) > 0.2 || shares.rough.filter( ( share ) => share > 0.01 ).length < 9 ) throw new Error( 'distribution-function: the histogram of the rough surface is not low and wide.' );
	if ( shares.rough.indexOf( Math.max( ...shares.rough ) ) !== middle ) throw new Error( 'distribution-function: the largest share is not straight up.' );

	// the facets that are drawn: an even sample of the distribution, put in an order that keeps the surface near its base
	const pool = Array.from( { length: DRAWN }, ( _, k ) => ( k + 0.5 ) / DRAWN ), order = [];
	let height = 0;

	while ( pool.length > 0 ) {

		const toward = pool.filter( ( u ) => ( slopeAt( u, ROUGH ) > 0 ) === ( height <= 0 ) ), from = toward.length > 0 ? toward : pool;
		const u = from[ Math.floor( random() * from.length ) ];

		pool.splice( pool.indexOf( u ), 1 );
		order.push( u );
		height += slopeAt( u, ROUGH );

	}

	const surface = ( alpha ) => {

		const slopes = order.map( ( u ) => slopeAt( u, alpha ) ), corners = [[ AREA.x, BASE ]];

		for ( const slope of slopes ) corners.push( [ corners.at( - 1 )[ 0 ] + WIDTH, corners.at( - 1 )[ 1 ] - slope * WIDTH ] );

		if ( corners.some( ( p ) => Math.abs( p[ 1 ] - BASE ) > 95 ) ) throw new Error( 'distribution-function: the surface leaves its band.' );

		const facets = slopes.map( ( slope, i ) => {

			const a = corners[ i ], b = corners[ i + 1 ], length = Math.hypot( slope, 1 );

			return { a, b, slope, centre: [ ( a[ 0 ] + b[ 0 ] ) / 2, ( a[ 1 ] + b[ 1 ] ) / 2 ], normal: [ - slope / length, - 1 / length ] }; // y is down

		} );

		const points = ( list ) => list.map( ( p ) => f( p[ 0 ] ) + ',' + f( p[ 1 ] ) ).join( ' ' );

		return {
			facets,
			profile: points( corners ),
			body: points( [ ...corners, [ AREA.right, AREA.bottom ], [ AREA.x, AREA.bottom ]] ),
			normals: facets.map( ( { centre, normal } ) => `M ${ f( centre[ 0 ] ) } ${ f( centre[ 1 ] ) } L ${ f( centre[ 0 ] + normal[ 0 ] * NORMAL ) } ${ f( centre[ 1 ] + normal[ 1 ] * NORMAL ) }` ).join( ' ' ),
		};

	};

	const rough = surface( ROUGH ), smooth = surface( SMOOTH );
	const bar = ( i, share, opts ) => rect( AREA.x + i * BAR + 3, FLOOR - FULL * share, BAR - 6, FULL * share, opts );

	// a direction to ask about: the bin, off the middle, with the most of the facets that are drawn
	const counts = Array.from( { length: BINS }, ( _, i ) => rough.facets.filter( ( facet ) => bin( facet.slope ) === i ).length );
	const asked = counts.indexOf( Math.max( ...counts.filter( ( _, i ) => Math.abs( i - middle ) > 1 ) ) ), up = rough.facets.filter( ( facet ) => bin( facet.slope ) === middle );

	if ( up.length < 2 ) throw new Error( 'distribution-function: fewer than two of the drawn facets face up.' );

	const mark = ( facets, color ) => facets.map( ( { a, b, centre, normal } ) => [ line( ...a, ...b, { stroke: color, sw: 11 } ), arrow( ...centre, centre[ 0 ] + normal[ 0 ] * 96, centre[ 1 ] + normal[ 1 ] * 96, { stroke: color, sw: 7, head: 24 } ) ] );

	// the light, mirrored by each facet that faces up about its own normal. It comes from the side that keeps the rays in the frame
	const side = up.reduce( ( sum, facet ) => sum + facet.centre[ 0 ], 0 ) / up.length < AREA.cx ? - 1 : 1, L = [ - side * Math.sin( rad( LIGHT ) ), Math.cos( rad( LIGHT ) ) ]; // the way the light travels
	const span = up.map( ( facet ) => facet.centre[ 0 ] ), eye = [ ( Math.min( ...span ) + Math.max( ...span ) ) / 2 - side * Math.sin( rad( LIGHT ) ) * ( RAY + 70 ), BASE - Math.cos( rad( LIGHT ) ) * ( RAY + 70 ) ];

	const rays = up.map( ( { centre, normal } ) => {

		const k = 2 * ( L[ 0 ] * normal[ 0 ] + L[ 1 ] * normal[ 1 ] ), out = [ L[ 0 ] - k * normal[ 0 ], L[ 1 ] - k * normal[ 1 ] ], tip = [ centre[ 0 ] + out[ 0 ] * RAY, centre[ 1 ] + out[ 1 ] * RAY ];

		// it leaves within a few degrees of the direction of the eye
		if ( Math.abs( Math.atan2( out[ 0 ], - out[ 1 ] ) * 180 / Math.PI + side * LIGHT ) > BIN ) throw new Error( 'distribution-function: a facet that faces up does not mirror the light to the eye.' );
		if ( tip[ 0 ] < AREA.x || tip[ 0 ] > AREA.right || centre[ 0 ] - L[ 0 ] * RAY < AREA.x || centre[ 0 ] - L[ 0 ] * RAY > AREA.right ) throw new Error( 'distribution-function: a ray leaves the frame.' );

		return [ line( centre[ 0 ] - L[ 0 ] * RAY, centre[ 1 ] - L[ 1 ] * RAY, ...centre, { stroke: C.ink, sw: 6 } ), arrow( ...centre, ...tip, { stroke: C.good, sw: 8, head: 28 } ) ];

	} );

	const lightAt = [ Math.min( ...span ) - L[ 0 ] * RAY, BASE - L[ 1 ] * RAY ];

	d.add(
		group( 'hist', [
			line( AREA.x, FLOOR, AREA.right, FLOOR, { stroke: C.dim, sw: 5 } ),
			group( 'axis-names', [
				text( AREA.x, FLOOR + 50, '← tilted', { size: 38, weight: 700, fill: C.dim } ),
				text( AREA.cx, FLOOR + 50, 'straight up', { size: 38, weight: 700, fill: C.dim, anchor: 'middle' } ),
				text( AREA.right, FLOOR + 50, 'tilted →', { size: 38, weight: 700, fill: C.dim, anchor: 'end' } ),
			] ),
			shares.rough.map( ( share, i ) => bar( i, share, { id: 'bar' + i, fill: C.sun } ) ),
		] ),
		path( `M ${ f( AREA.x + middle * BAR + 3 ) } ${ FLOOR } V ${ f( FLOOR - FULL * shares.smooth[ middle ] ) } H ${ f( AREA.x + ( middle + 1 ) * BAR - 3 ) } V ${ FLOOR }`, { id: 'ghost', stroke: C.dim, sw: 4, dash: '12 10' } ),
		bar( asked, shares.rough[ asked ], { id: 'asked-bar', fill: C.bounce } ),
		bar( middle, shares.rough[ middle ], { id: 'most-bar', fill: C.good } ),
		group( 'rays', [ rays, text( lightAt[ 0 ], lightAt[ 1 ] - 24, 'light', { size: 44, weight: 700, anchor: 'middle' } ),
			path( `M ${ eye[ 0 ] - 44 } ${ eye[ 1 ] } Q ${ eye[ 0 ] } ${ eye[ 1 ] - 40 } ${ eye[ 0 ] + 44 } ${ eye[ 1 ] } Q ${ eye[ 0 ] } ${ eye[ 1 ] + 40 } ${ eye[ 0 ] - 44 } ${ eye[ 1 ] } Z`, { fill: C.ground, stroke: C.ink, sw: 5 } ), circle( ...eye, 13, { fill: C.ink } ) ] ),
		`<polygon id="body" points="${ rough.body }" fill="${ C.panel }" />`,
		`<polyline id="profile" points="${ rough.profile }" fill="none" stroke="${ C.ink }" stroke-width="8" stroke-linejoin="round" stroke-linecap="round" />`,
		`<path id="normals" d="${ rough.normals }" fill="none" stroke="${ C.sun }" stroke-width="5" stroke-linecap="round" />`,
		group( 'asked', mark( rough.facets.filter( ( facet ) => bin( facet.slope ) === asked ), C.bounce ) ),
		group( 'most', mark( up, C.good ) ),
	);

	// the surface and its histogram, at a roughness
	const morph = ( alpha, state, at ) => {

		const duration = 0.8, ease = 'power2.inOut';

		tl.to( '#body', { attr: { points: state.body }, duration, ease }, at );
		tl.to( '#profile', { attr: { points: state.profile }, duration, ease }, at );
		tl.to( '#normals', { attr: { d: state.normals }, duration, ease }, at );
		shares[ alpha ].forEach( ( share, i ) => tl.to( '#bar' + i, { attr: { y: FLOOR - FULL * share, height: FULL * share }, duration, ease }, at ) );

	};

	const store = d.cue( 'It stores statistics' ), all = d.cue( 'of all the tiny mirrors' ), given = d.cue( 'what share' ), smoothAt = d.cue( 'On a smooth surface' ), roughAt = d.cue( 'On a rough one' ), brightest = d.cue( 'A highlight is brightest' ), lined = d.cue( 'where many facets' );

	tl.set( '#asked-bar, #asked, #ghost, #axis-names', { opacity: 0 }, 0 );
	tl.set( '#normals', { opacity: 0.3 }, 0 );

	// tiny mirrors, then their statistics
	tl.to( '#hist, #most-bar, #most, #rays, #normals', { opacity: 0, duration: 0.4 }, 0.7 );
	tl.to( '#hist, #axis-names', { opacity: 1, duration: 0.5 }, store );

	// one question: the share that faces a direction
	tl.to( '#normals', { opacity: 1, duration: 0.4 }, all );
	tl.to( '#asked-bar, #asked', { opacity: 1, duration: 0.3 }, given );
	tl.to( '#asked-bar, #asked', { opacity: 0, duration: 0.3 }, smoothAt - 0.3 );

	// smooth, then rough
	morph( 'smooth', smooth, smoothAt );
	morph( 'rough', rough, roughAt );
	tl.to( '#ghost', { opacity: 1, duration: 0.3 }, d.cue( 'low and wide' ) );

	// the highlight: the facets of the largest share mirror the light to the eye
	tl.to( '#ghost', { opacity: 0, duration: 0.3 }, brightest );
	tl.to( '#most-bar', { opacity: 1, duration: 0.3 }, d.cue( 'that share is largest' ) );
	tl.to( '#normals', { opacity: 0.3, duration: 0.3 }, lined );
	tl.to( '#most', { opacity: 1, duration: 0.3 }, lined );
	tl.to( '#axis-names', { opacity: 0, duration: 0.3 }, lined );
	tl.to( '#rays', { opacity: 1, duration: 0.5 }, d.cue( 'to mirror the light' ) ); // which is the first picture

}
