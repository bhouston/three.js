// Two walls, each washed by two downlights in the ceiling in front of it, computed: on the left the lights are plain
// cones, on the right their intensity by angle is looked up in a profile. The profile is illustrative, not that of a
// product: a main lobe and two side lobes with a seeded ripple, tabulated every five degrees from straight down as an
// IES file tabulates it, and read with linear interpolation. Then where the shape comes from (a lamp in a parabolic
// reflector behind a thin diverging lens, the rays traced), how it is measured (a detector on an arc, the polar curve
// of the table), the table as a strip of cells, and the lookup for a lit point: its angle from the light, the value
// of the table there, the light scaled by it.

import { C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

function mulberry32( seed ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const RAD = Math.PI / 180, STEP = 5, random = mulberry32( 11 );

// the profile: intensity every STEP degrees from straight down to the horizon, the largest 1
const lobes = ( a ) => a >= 80 ? 0 : Math.exp( - ( ( a / 22 ) ** 2 ) ) + 0.5 * Math.exp( - ( ( ( a - 45 ) / 5 ) ** 2 ) ) + 0.25 * Math.exp( - ( ( ( a - 65 ) / 4 ) ** 2 ) );
const RAW = Array.from( { length: 90 / STEP + 1 }, ( _, i ) => lobes( i * STEP ) * ( 1 + 0.1 * ( random() - 0.5 ) ) ), TABLE = RAW.map( ( v ) => v / Math.max( ...RAW ) );
const measured = ( degrees ) => {

	const f = Math.min( Math.abs( degrees ), 90 ) / STEP, i = Math.min( Math.floor( f ), TABLE.length - 2 );
	return TABLE[ i ] + ( TABLE[ i + 1 ] - TABLE[ i ] ) * ( f - i );

};

const CONE = 35, cone = ( degrees ) => Math.abs( degrees ) < CONE ? 1 : 0;

if ( TABLE.filter( ( v, i ) => i > 0 && i < TABLE.length - 1 && v > TABLE[ i - 1 ] && v > TABLE[ i + 1 ] ).length < 2 ) throw new Error( 'ies-profiles: the profile has no side lobes, so it would draw no rings.' );

// a wall of 2.4 by 2.67, its lights in the ceiling half a unit in front of it: what reaches a point of the wall
// is the intensity toward it, over the distance squared, times the cosine at the wall
const COLS = 54, ROWS = 60, CELL = 8, UNIT = COLS * CELL / 2.4, LIGHTS = [ 0.6, 1.8 ], AWAY = 0.5;
const wash = ( profile ) => {

	const grid = Array.from( { length: ROWS }, ( _, r ) => Array.from( { length: COLS }, ( _, c ) => {

			const x = ( c + 0.5 ) * CELL / UNIT, y = ( r + 0.5 ) * CELL / UNIT;
			return LIGHTS.reduce( ( sum, lx ) => {

				const distance = Math.hypot( x - lx, y, AWAY );
				return sum + profile( Math.acos( y / distance ) / RAD ) * ( AWAY / distance ) / distance ** 2;

			}, 0 );

		} ) ), most = Math.max( ...grid.flat() );

	return grid.map( ( row ) => row.map( ( v ) => Math.round( 47 * ( v / most ) ** ( 1 / 2.2 ) ) ) ); // levels, for the display

};

const PLAIN = wash( cone ), REAL = wash( measured );

// "featureless": down the wall under a light, it brightens only where the edge of a cone is crossed. Rings: with the profile, it brightens more often.
const rises = ( levels, c ) => levels.map( ( row ) => row[ c ] ).filter( ( v, r, column ) => r > 0 && v > column[ r - 1 ] + 1 ).length;
const BELOW = Math.floor( LIGHTS[ 0 ] * UNIT / CELL );

if ( rises( PLAIN, BELOW ) > LIGHTS.length ) throw new Error( 'ies-profiles: the cones draw more than their own edges.' );
if ( rises( REAL, BELOW ) <= rises( PLAIN, BELOW ) ) throw new Error( 'ies-profiles: the profile draws no rings on the wall.' );
const CLIP = [ 90, 490, 900, 640 ]; // where the three.js renders are shown

export default function ( d ) {

	const { tl } = d, warm = ( v ) => `rgb(${ [ 255, 232, 190 ].map( ( c ) => Math.round( c * ( 0.07 + 0.93 * v ) ) ).join( ',' ) })`;
	const parts = [];

	// the walls: runs of cells of one level
	const WY = 604, wall = ( id, x0, levels, label ) => group( id, [
		levels.map( ( row, r ) => {

			const runs = [];
			row.forEach( ( v, c ) => runs.length && runs.at( - 1 ).v === v ? runs.at( - 1 ).n ++ : runs.push( { v, c, n: 1 } ) );
			return runs.map( ( { v, c, n } ) => rect( x0 + c * CELL, WY + r * CELL, n * CELL + 0.6, CELL + 0.6, { fill: warm( v / 47 ) } ) );

		} ),
		rect( x0, WY, COLS * CELL, ROWS * CELL, { stroke: C.ink, sw: 5 } ),
		LIGHTS.map( ( lx ) => rect( x0 + lx * UNIT - 26, WY - 16, 52, 18, { fill: C.ink, rx: 4 } ) ),
		rect( x0 + 66, 1104, 300, 64, { fill: C.panel, stroke: C.edge, sw: 4, rx: 10 } ),
		text( x0 + 216, 1150, label, { size: 40, weight: 700, anchor: 'middle' } ),
	] );

	parts.push( group( 'walls', [ wall( 'wallA', 90, PLAIN, 'plain cone' ), wall( 'wallB', 558, REAL, 'measured' ) ] ) );

	// the fixture in section: w runs down from the top of the reflector, u to the right
	const OX = 540, OY = 610, FOCAL = 62, MOUTH = 175, DEPTH = MOUTH * MOUTH / ( 4 * FOCAL ), LAMP = 80, LENS = - 520, FLOOR = 1190;
	const rays = Array.from( { length: 22 }, ( _, i ) => {

		const phi = ( i + 0.5 ) / 22 * 2 * Math.PI, du = Math.sin( phi ), dw = Math.cos( phi ), points = [[ 0, LAMP ]];
		let u = dw > 0 ? ( DEPTH - LAMP ) / dw * du : Infinity, slope = du / dw;

		if ( Math.abs( u ) > MOUTH ) {

			// it meets the reflector first, and leaves it mirrored about its normal
			const a = du * du / ( 4 * FOCAL ), t = a < 1e-9 ? - LAMP / dw : ( dw + Math.sqrt( dw * dw + 4 * a * LAMP ) ) / ( 2 * a ), hit = [ t * du, LAMP + t * dw ];
			const length = Math.hypot( hit[ 0 ] / ( 2 * FOCAL ), 1 ), n = [ - hit[ 0 ] / ( 2 * FOCAL ) / length, 1 / length ], along = du * n[ 0 ] + dw * n[ 1 ];
			const out = [ du - 2 * along * n[ 0 ], dw - 2 * along * n[ 1 ] ];

			if ( out[ 1 ] <= 0.05 ) return null;
			points.push( hit );
			slope = out[ 0 ] / out[ 1 ];
			u = hit[ 0 ] + ( DEPTH - hit[ 1 ] ) * slope;
			if ( Math.abs( u ) > MOUTH ) return null;

		}

		// a thin lens turns a ray by its distance from the axis over the focal length
		points.push( [ u, DEPTH ] );
		slope -= u / LENS;
		const reach = Math.min( FLOOR - OY - DEPTH, slope > 0 ? ( 990 - OX - u ) / slope : slope < 0 ? ( 90 - OX - u ) / slope : Infinity );
		points.push( [ u + reach * slope, DEPTH + reach ] );

		return path( points.map( ( [ pu, pw ], k ) => `${ k ? 'L' : 'M' } ${ ( OX + pu ).toFixed( 1 ) } ${ ( OY + pw ).toFixed( 1 ) }` ).join( ' ' ), { stroke: C.sun, sw: 4, opacity: 0.85 } );

	} ).filter( Boolean );

	if ( rays.length < 12 ) throw new Error( 'ies-profiles: too few rays leave the fixture.' );

	const plate = ( id, x, y, label, fill = C.ink ) => group( id, [ rect( x - label.length * 13 - 22, y - 46, label.length * 26 + 44, 64, { fill: C.ground, stroke: C.edge, sw: 4, rx: 10 } ), text( x, y, label, { size: 40, weight: 700, anchor: 'middle', fill } ) ] );

	parts.push( group( 'optics', [
		group( 'rays', rays ),
		path( Array.from( { length: 41 }, ( _, i ) => ( i - 20 ) / 20 * MOUTH ).map( ( u, k ) => `${ k ? 'L' : 'M' } ${ OX + u } ${ ( OY + u * u / ( 4 * FOCAL ) ).toFixed( 1 ) }` ).join( ' ' ), { stroke: C.ink, sw: 9 } ),
		`<ellipse cx="${ OX }" cy="${ OY + DEPTH }" rx="${ MOUTH }" ry="10" fill="${ C.bounce }" />`,
		circle( OX, OY + LAMP, 16, { fill: C.sun, stroke: C.ground, sw: 4 } ),
		plate( 'lab-reflector', 800, 690, 'reflector' ), plate( 'lab-lens', 830, 790, 'lens', C.bounce ),
	] ) );

	// the measurement: the light, a detector on an arc about it, and the polar curve of the table
	const LX = 540, LY = 640, R = 380, polar = ( degrees, radius ) => [ LX + radius * Math.sin( degrees * RAD ), LY + radius * Math.cos( degrees * RAD ) ];
	const curve = Array.from( { length: 73 }, ( _, i ) => - 90 + i * 2.5 ).map( ( a, k ) => `${ k ? 'L' : 'M' } ${ polar( a, R * measured( a ) ).map( ( v ) => v.toFixed( 1 ) ).join( ' ' ) }` ).join( ' ' );

	parts.push(
		path( curve, { id: 'curve', stroke: C.sun, sw: 7, draw: true } ),
		group( 'samples', TABLE.map( ( v, i ) => v * R > 24 ? circle( ...polar( i * STEP, R * v ), 9, { fill: C.ink, stroke: C.ground, sw: 3 } ) : '' ) ),
		group( 'gonio', [ line( LX, LY + 40, LX, LY + 400, { stroke: C.dim, sw: 4, dash: '10 12' } ), rect( LX - 30, LY + 400, 60, 36, { fill: C.bounce, stroke: C.ground, sw: 4, rx: 6 } ) ] ),
		group( 'fixture', [ rect( LX - 150, LY - 34, 300, 10, { fill: C.dim, rx: 3 } ), polygon( [[ LX - 34, LY - 26 ], [ LX + 34, LY - 26 ], [ LX + 24, LY + 8 ], [ LX - 24, LY + 8 ]], { fill: C.ink } ) ] ),
	);

	// the table as a strip of cells, straight down first: the file, and the texture
	const SX = 93, SW = 47, SY = 1122;

	parts.push(
		group( 'strip', [
			text( SX, 1104, '0°', { size: 38, weight: 700, fill: C.dim } ), text( SX + SW * TABLE.length, 1104, '90°', { size: 38, weight: 700, anchor: 'end', fill: C.dim } ),
			TABLE.map( ( v, i ) => rect( SX + i * SW, SY, SW, 62, { fill: warm( v ** ( 1 / 2.2 ) ), stroke: C.edge, sw: 4, cls: 'texel t' + i } ) ),
		] ),
		plate( 'texlab', 540, 1100, 'texture', C.sun ),
	);

	// the lookup, for a point on a floor under the light
	const GROUND = 1030, DEGREES = 45, PX = LX + ( GROUND - LY ) * Math.tan( DEGREES * RAD ), VALUE = measured( DEGREES ), onCurve = polar( DEGREES, R * VALUE ), arc = polar( DEGREES, 130 );

	parts.push(
		group( 'floor', [ line( 90, GROUND, 990, GROUND, { stroke: C.ink, sw: 6 } ), circle( PX, GROUND, 16, { id: 'lit', fill: C.bounce, stroke: C.ground, sw: 4 } ) ] ),
		group( 'ray', arrow( ...polar( DEGREES, 30 ), ...polar( DEGREES, Math.hypot( PX - LX, GROUND - LY ) - 22 ), { stroke: C.bounce, sw: 8, head: 26 } ) ),
		group( 'angle', [
			line( LX, LY + 20, LX, LY + 200, { stroke: C.dim, sw: 4, dash: '10 12' } ),
			path( `M ${ LX } ${ LY + 130 } A 130 130 0 0 0 ${ arc[ 0 ].toFixed( 1 ) } ${ arc[ 1 ].toFixed( 1 ) }`, { stroke: C.ink, sw: 5 } ),
			plate( null, LX + 40, LY + 215, `${ DEGREES }°` ),
		] ),
		group( 'marker', [
			circle( ...onCurve, 14, { fill: C.sun, stroke: C.ground, sw: 4 } ),
			polygon( [[ - 18, - 28 ], [ 18, - 28 ], [ 0, - 2 ]].map( ( [ x, y ] ) => [ SX + ( DEGREES / STEP + 0.5 ) * SW + x, SY + y ] ), { fill: C.sun } ),
			rect( SX + DEGREES / STEP * SW, SY, SW, 62, { stroke: C.sun, sw: 6 } ),
		] ),
		plate( 'scale', 720, 985, `× ${ VALUE.toFixed( 2 ) }`, C.sun ),
	);

	const on = ( selector, at, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const real = d.cue( 'when a real one' ), fixture = d.cue( 'A real fixture' ), lab = d.cue( 'Manufacturers' ), result = d.cue( 'The result is' ), texture = d.cue( 'A renderer loads' );
	const each = d.cue( 'For each point' ), direction = d.cue( 'it takes the direction' ), looks = d.cue( 'looks up' ), scales = d.cue( 'and scales' ), plain = d.cue( 'A plain point light' );
	const SWEEP = 3.4;

	tl.set( '#gonio', { svgOrigin: `${ LX } ${ LY }`, rotation: 80 }, 0 );
	tl.set( '#optics, #samples, #gonio, #fixture, #strip, #texlab, #floor, #ray, #angle, #marker, #scale', { opacity: 0 }, 0 );

	// the cone, then the scallops and rings
	on( '#wallB', 0.5, 0.25 );
	on( '#wallB', real - 0.2 );
	on( '#wallA', real - 0.2, 0.25 );

	// what shapes the beam
	off( '#walls', fixture - 0.3 );
	tl.set( '#wallA', { opacity: 1 }, fixture + 0.2 );
	tl.set( '#rays, #lab-reflector, #lab-lens', { opacity: 0 }, fixture - 0.2 );
	on( '#optics', fixture );
	on( '#lab-reflector', d.cue( 'a reflector' ) );
	on( '#lab-lens', d.cue( 'a lens' ) );
	on( '#rays', d.cue( 'that shape the beam' ) );

	// measured: a detector goes around the fixture, and the curve is what it reads
	off( '#optics', lab - 0.3 );
	on( '#fixture, #gonio', lab );
	tl.to( '#gonio', { rotation: - 80, duration: SWEEP, ease: 'none' }, lab + 0.3 );
	tl.draw( '#curve', lab + 0.3, { duration: SWEEP, ease: 'none' } );
	off( '#gonio', lab + SWEEP + 0.4 );

	// the profile: the curve as a table, and the table as a texture
	on( '#strip', result );
	tl.fromTo( '.texel', { opacity: 0 }, { opacity: 1, duration: 0.15, stagger: 0.05, immediateRender: false }, result );
	on( '#samples', d.cue( 'a small text file' ) );
	on( '#texlab', texture + 0.3 );
	tl.pulse( '#strip', texture + 0.4, { amount: 1.04 } );

	// the lookup
	off( '#samples, #texlab', each - 0.3 );
	on( '#curve', each - 0.3, 0.35 );
	on( '#floor', each );
	tl.pulse( '#lit', each + 0.3, { amount: 1.6 } );
	on( '#ray, #angle', direction );
	on( '#marker', looks );
	on( '#scale', scales );

	// back to the first picture
	off( '#fixture, #curve, #strip, #floor, #ray, #angle, #marker, #scale', plain - 0.3 );
	on( '#walls', plain );
	tl.set( '#gonio', { rotation: 80 }, plain );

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

	const fixtures = [[ 240, 1176, 'plain spot' ], [ 690, 1176, 'IES profiles', C.sun ]];

	render( 'ies-profiles', 0, d.cue( 'A real fixture' ), fixtures );
	render( 'ies-profiles-end', d.cue( 'A plain point light' ), d.duration, fixtures );

}
