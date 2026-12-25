// Fresnel reflectance at grazing angles, in five pictures. A lake seen almost edge-on, which mirrors the far shore. A
// sheet of paper that tilts toward a window, from the side, and the blurry reflection the eye sees in it. An eye that
// sweeps from head-on to grazing over water: its view ray splits into a reflected and a transmitted arrow as thick as
// their shares, the transmitted one bent by Snell's law. A road that mirrors the sky far away, and two spheres, one with
// and one without the rise toward the rim. Every share is the exact Fresnel reflectance of unpolarised light.

import { C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const WATER = 1.33, GLASS = 1.5; // the indices of water, and of the paper, the road and the spheres
const HORIZON = 810, SURFACE = 940, BED = 1180, HIT = [ 660, SURFACE ];
const SWEEP = [ 0, 20, 40, 55, 65, 75, 82, 88 ], TILTS = [ 50, 65, 76, 83, 87 ]; // the view angles, from the normal

const rad = ( deg ) => deg * Math.PI / 180;
const percent = ( v ) => Math.round( v * 100 ) + '%';
const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;

// The share of unpolarised light that a smooth surface of index n reflects, seen `deg` from its normal.
function fresnel( n, deg ) {

	const ci = Math.cos( rad( deg ) ), ct = Math.sqrt( 1 - ( Math.sin( rad( deg ) ) / n ) ** 2 );
	const rs = ( ci - n * ct ) / ( ci + n * ct ), rp = ( n * ci - ct ) / ( n * ci + ct );

	return ( rs * rs + rp * rp ) / 2;

}

// a sky seen in a dark surface that reflects `share` of it, as the display shows it
const SKY = [ 0.62, 0.8, 1 ];
const mirrored = ( share, sky ) => `rgb(${ sky.map( ( v ) => Math.round( encode( v * share ) * 255 ) ).join( ',' ) })`;

const eye = ( x, y ) => [
	path( `M ${ x - 30 } ${ y } Q ${ x } ${ y - 32 } ${ x + 30 } ${ y } Q ${ x } ${ y + 32 } ${ x - 30 } ${ y } Z`, { fill: C.ground, stroke: C.ink, sw: 5 } ),
	circle( x, y, 9, { fill: C.ink } ),
];

export default function ( d ) {

	const { tl } = d;

	if ( Math.round( fresnel( WATER, 0 ) * 100 ) !== 2 ) throw new Error( 'grazing-angles: water does not reflect about two percent head-on.' );
	if ( fresnel( WATER, 89.99 ) < 0.995 || fresnel( GLASS, 89.99 ) < 0.995 ) throw new Error( 'grazing-angles: the reflectance does not approach one at grazing.' );
	if ( SWEEP.some( ( a, i ) => i > 0 && fresnel( WATER, a ) <= fresnel( WATER, SWEEP[ i - 1 ] ) ) ) throw new Error( 'grazing-angles: the reflectance should rise along the sweep.' );

	// 1. A lake seen within four degrees of edge-on: each row of water mirrors the far shore by its own share.

	const far = [
		'<defs><linearGradient id="dusk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27356b" /><stop offset="1" stop-color="#f0a561" /></linearGradient></defs>',
		rect( 90, 420, 900, HORIZON - 420, { fill: 'url(#dusk-sky)' } ),
		circle( 660, 700, 44, { fill: '#ffe7b0' } ),
		polygon( [[ 90, 810 ], [ 90, 705 ], [ 215, 620 ], [ 330, 725 ], [ 450, 575 ], [ 590, 750 ], [ 760, 660 ], [ 900, 735 ], [ 990, 695 ], [ 990, 810 ]], { fill: '#141a30' } ),
	];

	const ROWS = 13, ROW = ( 1200 - HORIZON ) / ROWS, FOCAL = ( 1200 - HORIZON ) / Math.tan( rad( 4 ) ), rows = [];
	let nearest = 1;

	for ( let k = 0; k < ROWS; k ++ ) {

		const angle = 90 - Math.atan( ( k + 0.5 ) * ROW / FOCAL ) * 180 / Math.PI, share = fresnel( WATER, angle );

		rows.push( rect( 90, HORIZON + k * ROW, 900, ROW + 0.5, { fill: '#0a1122', opacity: 1 - share } ) );
		nearest = share;

	}

	if ( nearest < 0.6 ) throw new Error( 'grazing-angles: the lake of the first frame should be mostly a mirror.' );

	d.add( group( 'lake', [
		'<defs><clipPath id="lake-water"><rect x="90" y="810" width="900" height="390" /></clipPath></defs>',
		far,
		group( null, [ group( null, far.slice( 1 ), { transform: `translate(0 ${ 2 * HORIZON }) scale(1 -1)` } ), rows ], { 'clip-path': 'url(#lake-water)' } ),
		line( 90, HORIZON, 990, HORIZON, { stroke: '#0a1122', sw: 4 } ),
		rect( 250, 1092, 580, 76, { fill: C.ground, 'fill-opacity': 0.82, rx: 12 } ),
		text( 540, 1144, 'seen almost edge-on', { size: 44, weight: 700, anchor: 'middle' } ),
	] ) );

	// 2. A sheet of paper from the side: the eye looks along +x at its middle, and the sheet turns toward the window.

	const EYE = [ 150, 800 ], MID = [ 520, 800 ], HALF = 170, WINDOW = 930;

	const tilt = ( deg, i ) => {

		const graze = rad( 90 - deg ), share = fresnel( GLASS, deg ), out = 2 * graze; // the mirror direction is 2 × the grazing angle above the view ray
		const reach = Math.min( ( WINDOW - MID[ 0 ] ) / Math.cos( out ), 200 / Math.sin( out ) );
		const toward = ( a, r ) => [ MID[ 0 ] + Math.cos( a ) * r, MID[ 1 ] - Math.sin( a ) * r ], along = [ Math.cos( graze ) * HALF, Math.sin( graze ) * HALF ];

		return group( `tilt${ i }`, [
			polygon( [ MID, toward( out - rad( 9 ), reach ), toward( out + rad( 9 ), reach ) ], { fill: C.sun, opacity: 0.12 + 0.6 * share } ), // a rough surface: a lobe, not a ray
			arrow( ...MID, ...toward( out, reach ), { stroke: C.sun, sw: 4 + 14 * share, head: 22 + 18 * share, opacity: 0.45 + 0.55 * share } ),
			line( MID[ 0 ] - along[ 0 ], MID[ 1 ] - along[ 1 ], MID[ 0 ] + along[ 0 ], MID[ 1 ] + along[ 1 ], { stroke: '#efe9dc', sw: 16 } ),
			circle( ...MID, 10, { fill: C.ground } ),
			rect( 340, 1002, 200, 136, { fill: '#cfe4ff', opacity: share, filter: 'url(#soft)', 'clip-path': 'url(#sheet)' } ),
			text( 830, 1080, percent( share ), { size: 84, weight: 900, fill: C.sun, anchor: 'middle', cls: 'share' } ),
		] );

	};

	if ( fresnel( GLASS, TILTS[ 0 ] ) > 0.1 || fresnel( GLASS, TILTS.at( - 1 ) ) < 0.6 ) throw new Error( 'grazing-angles: the paper should go from matte to mostly a mirror.' );

	d.add( group( 'paper', [
		'<defs><filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22" /></filter><clipPath id="sheet"><rect x="180" y="960" width="520" height="220" /></clipPath></defs>',
		rect( WINDOW, 600, 34, 250, { fill: '#cfe4ff', rx: 6 } ),
		text( 985, 904, 'window', { size: 40, weight: 700, fill: C.dim, anchor: 'end' } ),
		line( ...EYE, ...MID, { stroke: C.ink, sw: 5, dash: '14 12' } ),
		eye( ...EYE ),
		rect( 180, 960, 520, 220, { fill: '#efe9dc', rx: 6 } ),
		TILTS.map( tilt ),
		text( 830, 1140, 'reflected', { size: 40, weight: 700, fill: C.dim, anchor: 'middle' } ),
	] ) );

	// 3. An eye that sweeps over water: the view ray, and its reflected and transmitted parts.

	const part = ( to, share, stroke ) => arrow( ...HIT, ...to, { stroke, sw: 4 + 18 * share, head: 22 + 22 * share, opacity: 0.45 + 0.55 * share } );

	const view = ( deg, i ) => {

		const a = rad( deg ), share = fresnel( WATER, deg ), bent = Math.asin( Math.sin( a ) / WATER );
		const back = Math.min( 340 / Math.cos( a ), 510 / Math.sin( a ) ), up = Math.min( 340 / Math.cos( a ), 325 / Math.sin( a ) ), down = ( BED - 12 - SURFACE ) / Math.cos( bent );
		const from = [ HIT[ 0 ] - Math.sin( a ) * back, HIT[ 1 ] - Math.cos( a ) * back ];

		return group( `view${ i }`, [
			line( ...from, ...HIT, { stroke: C.ink, sw: 5, dash: '14 12' } ),
			part( [ HIT[ 0 ] + Math.sin( a ) * up, HIT[ 1 ] - Math.cos( a ) * up ], share, C.sun ),
			part( [ HIT[ 0 ] + Math.sin( bent ) * down, HIT[ 1 ] + Math.cos( bent ) * down ], 1 - share, C.bounce ),
			circle( ...HIT, 10, { fill: C.ink } ),
			eye( ...from ),
			text( 120, 1030, [[ percent( share ), C.sun ], ' reflected' ], { size: 50, weight: 900 } ),
			text( 120, 1096, [[ percent( 1 - share ), C.bounce ], ' goes through' ], { size: 44, weight: 700 } ),
		] );

	};

	d.add( group( 'sweep', [
		rect( 90, SURFACE, 900, BED - SURFACE, { fill: C.bounce, opacity: 0.16 } ),
		line( 90, BED, 990, BED, { stroke: C.dim, sw: 10 } ),
		line( 90, SURFACE, 990, SURFACE, { stroke: C.bounce, sw: 6 } ),
		text( 985, 500, 'sky', { id: 'sky', size: 48, weight: 700, fill: C.dim, anchor: 'end' } ),
		text( 120, 1160, 'bottom', { id: 'bed', size: 40, weight: 700, fill: C.dim } ),
		SWEEP.map( view ),
	] ) );

	// 4. A road toward the horizon: each strip mirrors the sky by the share of its view angle.

	const ROAD = { horizon: 700, bottom: 1190, strips: 14 }, DROP = 30, strips = [], shares = [];
	const depth = ROAD.bottom - ROAD.horizon, focal = depth / Math.tan( rad( DROP ) ), half = ( y ) => 10 + 370 * ( y - ROAD.horizon ) / depth;

	for ( let k = 0; k < ROAD.strips; k ++ ) {

		const y0 = ROAD.horizon + k * depth / ROAD.strips, y1 = y0 + depth / ROAD.strips, angle = 90 - Math.atan( ( ( y0 + y1 ) / 2 - ROAD.horizon ) / focal ) * 180 / Math.PI;

		shares.push( fresnel( GLASS, angle ) );
		strips.push( polygon( [[ 540 - half( y0 ), y0 ], [ 540 + half( y0 ), y0 ], [ 540 + half( y1 ), y1 + 0.5 ], [ 540 - half( y1 ), y1 + 0.5 ]], { fill: mirrored( 0.02 + 0.98 * shares[ k ], SKY ) } ) );

	}

	if ( shares[ 0 ] < 5 * shares.at( - 1 ) ) throw new Error( 'grazing-angles: the far road should mirror far more of the sky than the near road.' );

	const plate = ( x, y, label, value ) => [ rect( x, y, 290, 70, { fill: C.ground, 'fill-opacity': 0.85, rx: 12 } ), text( x + 145, y + 49, [ label + ' ', [ percent( value ), C.sun ]], { size: 44, weight: 700, anchor: 'middle' } ) ];

	// the dashes of the centre line, at even distances along the road
	const dashes = [ 1, 1.7, 2.9, 4.9, 8.3 ].map( ( z ) => {

		const y0 = ROAD.horizon + depth / ( z * 1.3 ), y1 = ROAD.horizon + depth / z;

		return polygon( [[ 540 - half( y0 ) * 0.03, y0 ], [ 540 + half( y0 ) * 0.03, y0 ], [ 540 + half( y1 ) * 0.03, y1 ], [ 540 - half( y1 ) * 0.03, y1 ]], { fill: '#f1ead8' } );

	} );

	d.add( group( 'road', [
		rect( 90, 520, 900, ROAD.horizon - 520, { fill: mirrored( 1, SKY ) } ),
		rect( 90, ROAD.horizon, 900, depth, { fill: '#10131f' } ),
		strips, dashes,
		plate( 620, 730, 'far', shares[ 0 ] ),
		plate( 660, 1090, 'near', shares.at( - 1 ) ),
	] ) );

	// 5. A smooth dark sphere under a bright sky, with the rise toward its rim and without it.

	const RINGS = 48, ball = ( x, flat ) => Array.from( { length: RINGS }, ( _, k ) => {

		const sin = 1 - ( k + 0.5 ) / RINGS, share = fresnel( GLASS, flat ? 0 : Math.asin( sin ) * 180 / Math.PI );

		return circle( x, 800, 200 * ( 1 - k / RINGS ), { fill: mirrored( share, [ 1, 1, 1 ] ) } );

	} );

	d.add( group( 'rim', [
		ball( 300, false ),
		text( 300, 1090, 'with Fresnel', { size: 44, weight: 700, fill: C.sun, anchor: 'middle' } ),
		group( 'skipped', [ ball( 780, true ), text( 780, 1090, 'without', { size: 44, weight: 700, fill: C.warn, anchor: 'middle' } ) ] ),
	] ) );

	// one state of a sequence is shown at a time
	const stepper = ( name, count ) => {

		let shown = 0;

		tl.set( Array.from( { length: count - 1 }, ( _, i ) => `#${ name }${ i + 1 }` ).join( ', ' ), { opacity: 0 }, 0 );

		return ( i, at, duration = 0.25 ) => {

			if ( i === shown ) return;
			tl.to( `#${ name }${ shown }`, { opacity: 0, duration }, at );
			tl.to( `#${ name }${ i }`, { opacity: 1, duration }, at );
			shown = i;

		};

	};

	const turn = stepper( 'tilt', TILTS.length ), look = stepper( 'view', SWEEP.length );
	const every = d.cue( 'Every surface' ), edge = d.cue( 'Edge-on' ), why = d.cue( 'It\'s why' ), rim = d.cue( 'why objects' ), back = d.cue( 'At grazing angles, everything' );
	const swap = ( from, to, at ) => {

		tl.to( from, { opacity: 0, duration: 0.3 }, at - 0.15 );
		tl.to( to, { opacity: 1, duration: 0.3 }, at );

	};

	tl.set( '#paper, #sweep, #road, #rim, #skipped', { opacity: 0 }, 0 );

	// the paper turns until the eye looks along it
	swap( '#lake', '#paper', 1 );
	[ 'toward a window', 'until you are', 'looking almost', 'along it' ].forEach( ( phrase, i ) => turn( i + 1, d.cue( phrase ) ) );
	tl.pulse( '.share', d.cue( 'has become a mirror' ), { amount: 1.2 } );

	// head-on over water, then down to grazing
	swap( '#paper', '#sweep', every );
	tl.pulse( '#bed', d.cue( 'so you see the bottom' ), { amount: 1.25 } );
	SWEEP.slice( 1 ).forEach( ( _, i ) => look( i + 1, edge + i * 0.24, 0.16 ) );
	tl.pulse( '#sky', d.cue( 'and you see the sky' ), { amount: 1.25 } );

	// the road, the rim, and a renderer without it
	swap( '#sweep', '#road', why );
	swap( '#road', '#rim', rim );
	tl.to( '#skipped', { opacity: 1, duration: 0.3 }, d.cue( 'and why renderers' ) );

	// back to the first picture
	swap( '#rim', '#lake', back );

}
