// Two bones and a skin, skinned twice: by linear blend skinning, which blends the positions the two bones give a vertex,
// and by dual quaternion linear blending (Kavan et al. 2007), which blends the two rigid motions as dual quaternions,
// normalizes, and applies the result. Three pictures, all computed in three dimensions with the same two functions:
// an arm bent at the elbow, a tube twisted about its axis and seen from the side, and the cross-section of that tube at
// the joint, where the blended vertex is on a chord for the first method and on the arc for the second.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const BEND = 100, TWIST = 170, STEP = 10; // degrees; a turn is tweened in pieces of STEP
const ELBOW = [ 760, 880, 0 ], LENGTH = 440, HALF = 90, COLUMNS = 13, ZONE = 147; // the arm, in pixels
const TUBE = { x0: 110, x1: 970, r: 105, zone: 215, lines: 6, samples: 44 }; // the twisted tube
const RING = { c: [ 540, 780 ], r: 270, from: 185 }; // the cross-section, and where on it the vertex is at rest, in degrees

const rad = ( deg ) => deg * Math.PI / 180;
const smooth = ( t ) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * ( 3 - 2 * t );
const fmt = ( p ) => `${ p[ 0 ].toFixed( 1 ) } ${ p[ 1 ].toFixed( 1 ) }`;

// quaternions, as x, y, z, w
const mul = ( a, b ) => [
	a[ 3 ] * b[ 0 ] + a[ 0 ] * b[ 3 ] + a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ],
	a[ 3 ] * b[ 1 ] - a[ 0 ] * b[ 2 ] + a[ 1 ] * b[ 3 ] + a[ 2 ] * b[ 0 ],
	a[ 3 ] * b[ 2 ] + a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] + a[ 2 ] * b[ 3 ],
	a[ 3 ] * b[ 3 ] - a[ 0 ] * b[ 0 ] - a[ 1 ] * b[ 1 ] - a[ 2 ] * b[ 2 ],
];
const conjugate = ( q ) => [ - q[ 0 ], - q[ 1 ], - q[ 2 ], q[ 3 ] ];
const rotate = ( q, v ) => mul( mul( q, [ ...v, 0 ] ), conjugate( q ) ).slice( 0, 3 );

// A rigid motion, a turn of `deg` about `axis` through `center`: its rotation r, its translation t, and the dual part d = t r / 2 of its dual quaternion.
function motion( axis, deg, center ) {

	const r = [ ...axis.map( ( c ) => c * Math.sin( rad( deg ) / 2 ) ), Math.cos( rad( deg ) / 2 ) ];
	const t = rotate( r, center ).map( ( c, i ) => center[ i ] - c );

	return { r, t, d: mul( [ ...t, 0 ], r ).map( ( c ) => c / 2 ) };

}

const REST = motion( [ 1, 0, 0 ], 0, [ 0, 0, 0 ] );
const apply = ( m, p ) => rotate( m.r, p ).map( ( c, i ) => c + m.t[ i ] );

// Linear blend skinning: the positions of the two bones, blended. It is the same as blending their matrices.
function linear( a, b, w, p ) {

	const pa = apply( a, p ), pb = apply( b, p );

	return pa.map( ( c, i ) => c * ( 1 - w ) + pb[ i ] * w );

}

// Dual quaternion linear blending: the two dual quaternions, blended and normalized, and then applied.
function dual( a, b, w, p ) {

	const sign = a.r.reduce( ( sum, c, i ) => sum + c * b.r[ i ], 0 ) < 0 ? - 1 : 1; // the two are kept on the same half of the sphere of quaternions
	const blend = ( u, v ) => u.map( ( c, i ) => c * ( 1 - w ) + sign * v[ i ] * w );
	const length = Math.hypot( ...blend( a.r, b.r ) ), r = blend( a.r, b.r ).map( ( c ) => c / length ), dq = blend( a.d, b.d ).map( ( c ) => c / length );
	const t = mul( dq, conjugate( r ) ).slice( 0, 3 ).map( ( c ) => c * 2 );

	return rotate( r, p ).map( ( c, i ) => c + t[ i ] );

}

// The arm, bent up by `deg`: its outline, its rungs and what is measured of it.
function arm( skin, deg ) {

	const bone = motion( [ 0, 0, 1 ], - deg, ELBOW ), top = [], bottom = [];

	for ( let c = 0; c < COLUMNS; c ++ ) {

		const x = ELBOW[ 0 ] - LENGTH + c * 2 * LENGTH / ( COLUMNS - 1 ), w = smooth( ( x - ELBOW[ 0 ] + ZONE ) / ( 2 * ZONE ) );

		top.push( skin( REST, bone, w, [ x, ELBOW[ 1 ] - HALF, 0 ] ) );
		bottom.push( skin( REST, bone, w, [ x, ELBOW[ 1 ] + HALF, 0 ] ) );

	}

	const joint = ( COLUMNS - 1 ) / 2, away = ( p ) => Math.hypot( p[ 0 ] - ELBOW[ 0 ], p[ 1 ] - ELBOW[ 1 ] );

	return {
		outline: 'M ' + [ ...top, ...bottom.toReversed() ].map( fmt ).join( ' L ' ) + ' Z',
		rungs: top.map( ( p, i ) => `M ${ fmt( p ) } L ${ fmt( bottom[ i ] ) }` ).join( ' ' ),
		across: [ top[ joint ], bottom[ joint ] ],
		width: Math.hypot( top[ joint ][ 0 ] - bottom[ joint ][ 0 ], top[ joint ][ 1 ] - bottom[ joint ][ 1 ] ) / ( 2 * HALF ), // across the joint, as a fraction of the arm
		outside: Math.max( ...bottom.slice( joint - 1, joint + 2 ).map( away ) ) / HALF, // the farthest the outside of the elbow is from the joint
		wrist: apply( bone, [ ELBOW[ 0 ] + LENGTH, ELBOW[ 1 ], 0 ] ),
	};

}

// The tube, twisted by `deg` over its middle and seen from the side, around `cy`.
function tube( skin, deg, cy ) {

	const bone = motion( [ 1, 0, 0 ], deg, [ 0, 0, 0 ] ), middle = ( TUBE.x0 + TUBE.x1 ) / 2, columns = [];

	for ( let i = 0; i <= TUBE.samples; i ++ ) {

		const x = TUBE.x0 + ( TUBE.x1 - TUBE.x0 ) * i / TUBE.samples, w = smooth( ( x - middle + TUBE.zone ) / ( 2 * TUBE.zone ) );
		const ring = Array.from( { length: TUBE.lines }, ( _, k ) => skin( REST, bone, w, [ x, TUBE.r * Math.cos( rad( 10 + k * 360 / TUBE.lines ) ), TUBE.r * Math.sin( rad( 10 + k * 360 / TUBE.lines ) ) ] ) );

		columns.push( { x, ring, r: Math.hypot( ring[ 0 ][ 1 ], ring[ 0 ][ 2 ] ) } );

	}

	const edge = ( side ) => columns.map( ( c ) => fmt( [ c.x, cy + side * c.r ] ) );

	return {
		outline: 'M ' + [ ...edge( - 1 ), ...edge( 1 ).toReversed() ].join( ' L ' ) + ' Z',
		mesh: [
			...Array.from( { length: TUBE.lines }, ( _, k ) => 'M ' + columns.map( ( c ) => fmt( [ c.x, cy + c.ring[ k ][ 1 ] ] ) ).join( ' L ' ) ),
			...columns.filter( ( _, i ) => i % 4 === 0 ).map( ( c ) => `M ${ fmt( [ c.x, cy - c.r ] ) } L ${ fmt( [ c.x, cy + c.r ] ) }` ),
		].join( ' ' ),
		width: Math.min( ...columns.map( ( c ) => c.r ) ) / TUBE.r, // at its narrowest, as a fraction of the tube
	};

}

export default function ( d ) {

	const { tl } = d, percent = ( v ) => Math.round( v * 100 );

	// the arm
	const bentL = arm( linear, BEND ), bentD = arm( dual, BEND );

	if ( bentL.width > 0.75 ) throw new Error( 'dual-quaternions: the elbow does not pinch with linear blending.' );
	if ( Math.abs( bentD.width - 1 ) > 1e-9 ) throw new Error( 'dual-quaternions: the elbow does not keep its width with dual quaternions.' );
	if ( bentD.outside < 1.05 || bentD.outside <= bentL.outside ) throw new Error( 'dual-quaternions: the elbow does not bulge with dual quaternions.' );

	const plate = ( id, y, name, value, fill ) => group( id, [
		rect( 130, y, 560, 76, { fill: C.panel, stroke: fill, sw: 5, rx: 12 } ),
		text( 154, y + 53, name, { size: 42, weight: 700 } ),
		text( 628, y + 54, value, { id: id + '-n', size: 46, weight: 700, mono: true, anchor: 'end' } ),
		text( 630, y + 54, '%', { size: 46, weight: 700, mono: true } ),
	] );

	d.add( group( 'bend', [
		path( bentL.outline, { id: 'lin', fill: C.warn, 'fill-opacity': 0.3, stroke: C.warn, sw: 7 } ),
		path( bentL.rungs, { id: 'lin-rungs', stroke: C.warn, sw: 4, opacity: 0.6 } ),
		`<line id="across" x1="${ bentL.across[ 0 ][ 0 ].toFixed( 1 ) }" y1="${ bentL.across[ 0 ][ 1 ].toFixed( 1 ) }" x2="${ bentL.across[ 1 ][ 0 ].toFixed( 1 ) }" y2="${ bentL.across[ 1 ][ 1 ].toFixed( 1 ) }" stroke="${ C.ink }" stroke-width="10" stroke-linecap="round" />`,
		path( bentD.outline, { id: 'dq', stroke: C.good, sw: 8 } ),
		line( ELBOW[ 0 ] - LENGTH, ELBOW[ 1 ], ELBOW[ 0 ], ELBOW[ 1 ], { stroke: C.dim, sw: 12 } ),
		`<line id="bone" x1="${ ELBOW[ 0 ] }" y1="${ ELBOW[ 1 ] }" x2="${ bentL.wrist[ 0 ].toFixed( 1 ) }" y2="${ bentL.wrist[ 1 ].toFixed( 1 ) }" stroke="${ C.dim }" stroke-width="12" stroke-linecap="round" />`,
		circle( ELBOW[ 0 ], ELBOW[ 1 ], 18, { fill: C.ground, stroke: C.ink, sw: 6 } ),
		text( 690, 1030, 'joint width', { size: 40, fill: C.dim, anchor: 'end' } ),
		plate( 'lin-plate', 1046, 'linear blend', percent( bentL.width ), C.warn ),
		plate( 'dq-plate', 1130, 'dual quaternion', percent( bentD.width ), C.good ),
	] ) );

	// the twisted tube
	const LY = 640, DY = 1010, DROP = 170, twistL = tube( linear, TWIST, LY ), flat = tube( linear, 0, LY ), twistD = tube( dual, TWIST, DY );

	if ( twistL.width > 0.15 ) throw new Error( 'dual-quaternions: the twisted tube does not collapse with linear blending.' );
	if ( Math.abs( twistD.width - 1 ) > 1e-9 ) throw new Error( 'dual-quaternions: the twisted tube does not keep its width with dual quaternions.' );

	const tubes = ( id, shape, cy, name, value, fill ) => group( id, [
		path( shape.outline, { id: id + '-o', fill: fill, 'fill-opacity': 0.25, stroke: fill, sw: 7 } ),
		path( shape.mesh, { id: id + '-m', stroke: fill, sw: 4, opacity: 0.7 } ),
		text( TUBE.x0, cy - TUBE.r - 34, name, { size: 42, weight: 700 } ),
		text( TUBE.x1 - 32, cy - TUBE.r - 33, value, { id: id + '-n', size: 46, weight: 700, mono: true, anchor: 'end' } ),
		text( TUBE.x1 - 30, cy - TUBE.r - 33, '%', { size: 46, weight: 700, mono: true } ),
		text( TUBE.x1 - 150, cy - TUBE.r - 34, 'width', { size: 40, fill: C.dim, anchor: 'end' } ),
	] );

	d.add( group( 'twist', [ tubes( 'tl', flat, LY, 'linear blend', percent( flat.width ), C.warn ), tubes( 'td', twistD, DY, 'dual quaternion', percent( twistD.width ), C.good ) ] ) );

	// the cross-section at the joint: the vertex where the first bone leaves it, where the second takes it, and the blends between
	const about = motion( [ 0, 0, 1 ], TWIST, [ ...RING.c, 0 ] ), rest = [ RING.c[ 0 ] + RING.r * Math.cos( rad( RING.from ) ), RING.c[ 1 ] + RING.r * Math.sin( rad( RING.from ) ), 0 ];
	const taken = apply( about, rest ), off = ( p ) => Math.hypot( p[ 0 ] - RING.c[ 0 ], p[ 1 ] - RING.c[ 1 ] ) / RING.r;
	const chord = [ 1, 2, 3 ].map( ( k ) => linear( REST, about, k / 4, rest ) ), arc = Array.from( { length: 33 }, ( _, k ) => dual( REST, about, k / 32, rest ) );

	if ( off( chord[ 1 ] ) > 0.15 ) throw new Error( 'dual-quaternions: the blended position does not cut through the inside.' );
	if ( arc.some( ( p ) => Math.abs( off( p ) - 1 ) > 1e-9 ) ) throw new Error( 'dual-quaternions: the blended motion does not keep the vertex on the arc.' );

	const label = ( id, x, y, word, fill ) => group( id, [ rect( x - 90, y - 48, 180, 68, { fill: C.panel, stroke: fill, sw: 5, rx: 12 } ), text( x, y, word, { size: 42, weight: 700, anchor: 'middle' } ) ] );
	const box = ( id, x, w, word ) => group( id, [ rect( x, 1096, w, 84, { fill: C.panel, stroke: C.edge, sw: 4, rx: 12 } ), text( x + w / 2, 1152, word, { size: 40, weight: 700, anchor: 'middle' } ) ] );

	d.add( group( 'cause', [
		circle( ...RING.c, RING.r, { fill: C.panel, stroke: C.faint, sw: 6 } ),
		circle( ...RING.c, 12, { fill: C.dim } ),
		group( 'chord', [
			line( rest[ 0 ], rest[ 1 ], taken[ 0 ], taken[ 1 ], { id: 'chord-line', stroke: C.warn, sw: 8, draw: true } ),
			chord.map( ( p ) => circle( p[ 0 ], p[ 1 ], 14, { fill: C.warn, stroke: C.panel, sw: 4, cls: 'on-chord' } ) ),
			label( 'chord-name', RING.c[ 0 ], RING.c[ 1 ] + 120, 'chord', C.warn ),
		] ),
		group( 'arc', [
			path( 'M ' + arc.map( fmt ).join( ' L ' ), { id: 'arc-line', stroke: C.good, sw: 10, draw: true } ),
			[ 8, 16, 24 ].map( ( k ) => circle( arc[ k ][ 0 ], arc[ k ][ 1 ], 14, { fill: C.good, stroke: C.panel, sw: 4, cls: 'on-arc' } ) ),
			label( 'arc-name', RING.c[ 0 ], RING.c[ 1 ] - RING.r + 100, 'arc', C.good ),
		] ),
		circle( rest[ 0 ], rest[ 1 ], 18, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		circle( taken[ 0 ], taken[ 1 ], 18, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		text( rest[ 0 ] - 36, rest[ 1 ] + 14, 'bone 1', { size: 40, fill: C.dim, anchor: 'end' } ),
		text( taken[ 0 ] + 36, taken[ 1 ] + 14, 'bone 2', { size: 40, fill: C.dim } ),
		circle( rest[ 0 ], rest[ 1 ], 16, { id: 'vertex', fill: C.ink } ),
		box( 'part0', 110, 200, 'rotation' ), text( 340, 1154, '+', { id: 'plus', size: 50, weight: 700, anchor: 'middle' } ), box( 'part1', 370, 260, 'translation' ),
		text( 660, 1154, '=', { id: 'equals', size: 50, weight: 700, anchor: 'middle' } ), box( 'whole', 690, 280, 'rigid motion' ),
	] ) );

	// a turn of the bone, through the turns between
	function sweep( from, to, at, until, each ) {

		const pieces = Math.ceil( Math.abs( to - from ) / STEP ), duration = ( until - at ) / pieces;

		for ( let k = 1; k <= pieces; k ++ ) each( from + ( to - from ) * ( k - 1 ) / pieces, from + ( to - from ) * k / pieces, at + ( k - 1 ) * duration, { duration, ease: 'none' } );

	}

	const bending = ( from, to, at, until ) => sweep( from, to, at, until, ( before, deg, t, go ) => {

		const was = arm( linear, before ), now = arm( linear, deg );

		tl.to( '#lin', { attr: { d: now.outline }, ...go }, t );
		tl.to( '#lin-rungs', { attr: { d: now.rungs }, ...go }, t );
		tl.to( '#across', { attr: { x1: + now.across[ 0 ][ 0 ].toFixed( 1 ), y1: + now.across[ 0 ][ 1 ].toFixed( 1 ), x2: + now.across[ 1 ][ 0 ].toFixed( 1 ), y2: + now.across[ 1 ][ 1 ].toFixed( 1 ) }, ...go }, t );
		tl.to( '#bone', { attr: { x2: + now.wrist[ 0 ].toFixed( 1 ), y2: + now.wrist[ 1 ].toFixed( 1 ) }, ...go }, t );
		tl.count( '#lin-plate-n', t, percent( was.width ), percent( now.width ), go );

	} );

	const twisting = ( from, to, at, until ) => sweep( from, to, at, until, ( before, deg, t, go ) => {

		const was = tube( linear, before, LY ), now = tube( linear, deg, LY );

		tl.to( '#tl-o', { attr: { d: now.outline }, ...go }, t );
		tl.to( '#tl-m', { attr: { d: now.mesh }, ...go }, t );
		tl.count( '#tl-n', t, percent( was.width ), percent( now.width ), go );

	} );

	const twist = d.cue( 'Twist the wrist' ), cause = d.cue( 'The cause' ), straight = d.cue( 'averages positions' ), cuts = d.cue( 'cuts through' ), fix = d.cue( 'Dual quaternions fix' );
	const holds = d.cue( 'a rotation and' ), instead = d.cue( 'Blend those instead' ), travels = d.cue( 'travels around' ), not = d.cue( 'not across' ), kept = d.cue( 'Volume is kept' ), side = d.cue( 'The side effect' );

	tl.set( '#chord-name, .on-chord, #arc-name, .on-arc, #part0, #part1, #whole, #plus, #equals, #td', { opacity: 0 }, 0 );
	tl.set( '#tl', { y: DROP }, 0 );

	// the arm, by linear blending alone: it bends, and its elbow pinches
	tl.to( '#dq, #dq-plate', { opacity: 0, duration: 0.3 }, 0.3 );
	bending( BEND, 0, 0.4, 0.9 );
	bending( 0, BEND, 1, 2.3 );
	tl.pulse( '#lin-plate', d.cue( 'pinches' ), { amount: 1.08 } );

	// the tube, twisted
	tl.to( '#bend', { opacity: 0, duration: 0.3 }, twist - 0.3 );
	tl.show( '#twist', twist );
	twisting( 0, TWIST, twist + 0.4, d.cue( 'like a candy' ) + 0.3 );

	// the cross-section: the blend is on the chord
	tl.hide( '#twist', cause - 0.1 );
	tl.show( '#cause', cause + 0.2 );
	tl.draw( '#chord-line', straight, { duration: 1 } );
	tl.to( '#vertex', { attr: { cx: + chord[ 1 ][ 0 ].toFixed( 1 ), cy: + chord[ 1 ][ 1 ].toFixed( 1 ) }, duration: 1, ease: 'power1.inOut' }, straight );
	tl.to( '.on-chord', { opacity: 1, duration: 0.2, stagger: 0.15 }, straight + 1 );
	tl.to( '#chord-name', { opacity: 1, duration: 0.3 }, cuts );
	tl.pulse( '#vertex', d.cue( 'loses volume' ), { amount: 1.6 } );
	tl.to( '#chord', { opacity: 0.35, duration: 0.3 }, fix );
	tl.to( '#vertex', { attr: { cx: + rest[ 0 ].toFixed( 1 ), cy: + rest[ 1 ].toFixed( 1 ) }, duration: 0.5, ease: 'power1.inOut' }, fix );

	// one rigid motion
	tl.to( '#part0', { opacity: 1, duration: 0.3 }, holds );
	tl.to( '#plus, #part1', { opacity: 1, duration: 0.3 }, d.cue( 'a translation' ) );
	tl.to( '#equals, #whole', { opacity: 1, duration: 0.3 }, d.cue( 'as one rigid' ) );
	tl.to( '#part0, #part1, #whole, #plus, #equals', { opacity: 0, duration: 0.3 }, instead + 0.6 );

	// the blend of the motions is on the arc
	tl.draw( '#arc-line', travels - 0.4, { duration: 1.2, ease: 'none' } );
	for ( let k = 1; k <= 32; k ++ ) tl.to( '#vertex', { attr: { cx: + arc[ k ][ 0 ].toFixed( 1 ), cy: + arc[ k ][ 1 ].toFixed( 1 ) }, duration: 1.2 / 32, ease: 'none' }, travels - 0.4 + ( k - 1 ) * 1.2 / 32 );
	tl.to( '.on-arc, #arc-name', { opacity: 1, duration: 0.3 }, travels + 0.8 );
	tl.to( '#chord', { opacity: 1, duration: 0.3 }, not );

	// both tubes
	tl.hide( '#cause', kept - 0.3 );
	tl.set( '#tl', { y: 0 }, kept - 0.1 );
	tl.set( '#td', { opacity: 1 }, kept - 0.1 );
	tl.show( '#twist', kept );

	// and both arms: the first picture
	tl.hide( '#twist', side - 0.2 );
	tl.to( '#dq, #dq-plate', { opacity: 1, duration: 0.1 }, side - 0.1 );
	tl.to( '#bend', { opacity: 1, duration: 0.4 }, side + 0.1 );
	tl.pulse( '#dq-plate', d.cue( 'bulge' ), { amount: 1.08 } );

}
