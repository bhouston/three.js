// Diffuse light probes in a side view: a room with a skylight and a red wall, and a hallway behind a partition.
// The bounced light on the walls is a radiosity solution of the 2D scene. Each probe gathers that light over a circle
// of directions and keeps it as a constant and one band of circular harmonics (the 2D analogue of low-order spherical
// harmonics); its disc is drawn from those numbers. The figure is tinted by the blend of the four probes around it.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const XL = 100, XR = 980, YC = 600, YF = 1150, XP = 640, YD = 920; // the walls, the ceiling, the floor, the partition and its lower end
const SKY = [ 320, 540 ], SUN = [ - 0.1, 0.995 ], POWER = [ 4, 3.9, 3.7 ]; // the skylight, and the direction and the colour of the sunlight
const COLS = [ 190, 290, 390, 490, 590, 690, 790, 890 ], ROWS = [ 700, 880, 1060 ];
const FROM = 200, TO = 860, BODY = 1030; // where the figure walks, and the height of its middle
const DIRS = 64;

const css = ( c, k ) => `rgb(${ c.map( ( v ) => Math.round( ( 1 - Math.exp( - k * Math.max( 0, v ) ) ) ** ( 1 / 1.6 ) * 255 ) ).join( ',' ) })`;
const lum = ( c ) => 0.2126 * c[ 0 ] + 0.7152 * c[ 1 ] + 0.0722 * c[ 2 ];

// The faces of the scene, cut into patches. A patch has a middle, a normal into the room, a length and an albedo.
function patches() {

	const all = [], face = ( name, a, b, n, albedo ) => {

		const length = Math.hypot( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] ), count = Math.round( length / 25 );

		for ( let i = 0; i < count; i ++ ) all.push( { name, n, albedo, len: length / count, a: [ 0, 1 ].map( ( k ) => a[ k ] + ( b[ k ] - a[ k ] ) * i / count ), b: [ 0, 1 ].map( ( k ) => a[ k ] + ( b[ k ] - a[ k ] ) * ( i + 1 ) / count ), p: [ 0, 1 ].map( ( k ) => a[ k ] + ( b[ k ] - a[ k ] ) * ( i + 0.5 ) / count ), B: [ 0, 0, 0 ] } );

	};

	const grey = [ 0.72, 0.75, 0.78 ], dark = [ 0.38, 0.4, 0.42 ]; // the hallway is painted darker

	face( 'floor', [ XL, YF ], [ XP, YF ], [ 0, - 1 ], grey );
	face( 'floor', [ XP, YF ], [ XR, YF ], [ 0, - 1 ], dark );
	face( 'left', [ XL, YC ], [ XL, YF ], [ 1, 0 ], [ 0.75, 0.06, 0.04 ] );
	face( 'right', [ XR, YC ], [ XR, YF ], [ - 1, 0 ], dark );
	face( 'ceiling', [ XL, YC ], [ SKY[ 0 ], YC ], [ 0, 1 ], grey );
	face( 'ceiling', [ SKY[ 1 ], YC ], [ XP, YC ], [ 0, 1 ], grey );
	face( 'ceiling', [ XP, YC ], [ XR, YC ], [ 0, 1 ], dark );
	face( 'room side', [ XP, YC ], [ XP, YD ], [ - 1, 0 ], grey );
	face( 'hall side', [ XP, YC ], [ XP, YD ], [ 1, 0 ], dark );

	return all;

}

// Whether the partition is between two points.
function blocked( p, q ) {

	if ( ( p[ 0 ] - XP ) * ( q[ 0 ] - XP ) >= 0 ) return false;

	const y = p[ 1 ] + ( q[ 1 ] - p[ 1 ] ) * ( XP - p[ 0 ] ) / ( q[ 0 ] - p[ 0 ] );
	return y > YC && y < YD;

}

// The light that leaves each patch: the sunlight it reflects, and the light of the other patches it reflects, to convergence.
function solve( all ) {

	const sunlit = all.map( ( patch ) => patch.name === 'floor' && patch.p[ 0 ] - SUN[ 0 ] / SUN[ 1 ] * ( YF - YC ) > SKY[ 0 ] && patch.p[ 0 ] - SUN[ 0 ] / SUN[ 1 ] * ( YF - YC ) < SKY[ 1 ] ? POWER.map( ( v ) => v * SUN[ 1 ] ) : [ 0, 0, 0 ] );

	// the form factor of two patches in a plane: cos cos / 2r, times the length of the sender
	const factors = all.map( ( i ) => all.map( ( j ) => {

		const dx = j.p[ 0 ] - i.p[ 0 ], dy = j.p[ 1 ] - i.p[ 1 ], r = Math.hypot( dx, dy );

		if ( r < 1 || blocked( i.p, j.p ) ) return 0;

		return Math.max( 0, ( i.n[ 0 ] * dx + i.n[ 1 ] * dy ) / r ) * Math.max( 0, - ( j.n[ 0 ] * dx + j.n[ 1 ] * dy ) / r ) / ( 2 * r ) * j.len;

	} ) );

	for ( let pass = 0; pass < 12; pass ++ ) {

		const next = all.map( ( patch, i ) => patch.albedo.map( ( albedo, ch ) => albedo * ( sunlit[ i ][ ch ] + all.reduce( ( sum, other, j ) => sum + factors[ i ][ j ] * other.B[ ch ], 0 ) ) ) );
		all.forEach( ( patch, i ) => patch.B = next[ i ] );

	}

	return sunlit;

}

// What a ray from `p` along ( dx, dy ) hits: the point, and the radiance that comes back along it (none from the sky: a probe keeps indirect light).
function cast( all, p, dx, dy ) {

	let t = Infinity, name = null;
	const hit = ( distance, face ) => {

		if ( distance > 1e-6 && distance < t ) {

			t = distance; name = face;

		}

	};

	if ( dx !== 0 ) {

		hit( ( XL - p[ 0 ] ) / dx, 'left' ); hit( ( XR - p[ 0 ] ) / dx, 'right' );

	}

	if ( dy !== 0 ) {

		hit( ( YC - p[ 1 ] ) / dy, 'ceiling' ); hit( ( YF - p[ 1 ] ) / dy, 'floor' );

	}

	const across = dx !== 0 ? ( XP - p[ 0 ] ) / dx : - 1, y = p[ 1 ] + across * dy;
	if ( across > 1e-6 && across < t && y > YC && y < YD ) {

		t = across; name = dx > 0 ? 'room side' : 'hall side';

	}

	const point = [ p[ 0 ] + t * dx, p[ 1 ] + t * dy ];

	if ( name === 'ceiling' && point[ 0 ] > SKY[ 0 ] && point[ 0 ] < SKY[ 1 ] ) return { point, L: [ 0, 0, 0 ], sky: true };

	const patch = all.filter( ( candidate ) => candidate.name === name ).reduce( ( best, candidate ) => Math.hypot( candidate.p[ 0 ] - point[ 0 ], candidate.p[ 1 ] - point[ 1 ] ) < Math.hypot( best.p[ 0 ] - point[ 0 ], best.p[ 1 ] - point[ 1 ] ) ? candidate : best );

	return { point, L: patch.B.map( ( v ) => v / 2 ), sky: false };

}

// A probe: the light from every direction, and the three numbers per channel it is kept as.
function probe( all, p ) {

	const rays = Array.from( { length: DIRS }, ( _, k ) => ( { angle: ( k + 0.5 ) / DIRS * Math.PI * 2 } ) ).map( ( ray ) => ( { ...ray, ...cast( all, p, Math.cos( ray.angle ), Math.sin( ray.angle ) ) } ) );
	const mean = ( weight ) => [ 0, 1, 2 ].map( ( ch ) => rays.reduce( ( sum, ray ) => sum + ray.L[ ch ] * weight( ray.angle ), 0 ) / DIRS );
	const a0 = mean( () => 1 ), a1 = mean( ( a ) => 2 * Math.cos( a ) ), b1 = mean( ( a ) => 2 * Math.sin( a ) );

	// toward a direction: the light a matte surface facing it receives, which weighs the band by pi / 4, and less when that would go below zero
	const band = Math.min( 1, ...a0.map( ( v, ch ) => v / ( Math.PI / 4 * Math.hypot( a1[ ch ], b1[ ch ] ) ) ) ) * Math.PI / 4;

	return { p, rays, a0, toward: ( a ) => a0.map( ( v, ch ) => v + band * ( a1[ ch ] * Math.cos( a ) + b1[ ch ] * Math.sin( a ) ) ) };

}

export default function ( d ) {

	const { tl } = d, all = patches(), sunlit = solve( all );
	const probes = ROWS.map( ( y ) => COLS.map( ( x ) => probe( all, [ x, y ] ) ) );

	// the ambient light at the middle of the figure: the four probes around it, blended by distance
	const ambient = ( x ) => {

		const col = Math.min( COLS.length - 2, Math.floor( ( x - COLS[ 0 ] ) / 100 ) ), u = ( x - COLS[ col ] ) / 100, v = ( BODY - ROWS[ 1 ] ) / ( ROWS[ 2 ] - ROWS[ 1 ] );
		return [ 0, 1, 2 ].map( ( ch ) => ( probes[ 1 ][ col ].a0[ ch ] * ( 1 - u ) + probes[ 1 ][ col + 1 ].a0[ ch ] * u ) * ( 1 - v ) + ( probes[ 2 ][ col ].a0[ ch ] * ( 1 - u ) + probes[ 2 ][ col + 1 ].a0[ ch ] * u ) * v );

	};

	// the claims: the hallway is in shadow, and the figure is redder by the red wall
	const tint = ( c ) => c[ 0 ] / c[ 1 ];

	if ( all.some( ( patch, i ) => patch.p[ 0 ] > XP && lum( sunlit[ i ] ) > 0 ) ) throw new Error( 'light-probes: the sun reaches the hallway.' );
	if ( ! ( lum( ambient( 400 ) ) > 3 * lum( ambient( TO ) ) ) ) throw new Error( 'light-probes: the hallway is not darker than the room.' );
	if ( ! ( tint( ambient( FROM ) ) > 1.3 * tint( ambient( 450 ) ) ) ) throw new Error( 'light-probes: the figure does not pick up the red of the wall.' );

	const k = 1.3 / lum( ambient( 450 ) ), color = ( c ) => css( c, k );

	// the room: the sunlight, and the walls in the light that leaves them
	const patch = ( SKY[ 0 ] + SKY[ 1 ] ) / 2;

	d.add(
		polygon( [[ SKY[ 0 ], YC ], [ SKY[ 1 ], YC ], [ SKY[ 1 ] + SUN[ 0 ] / SUN[ 1 ] * ( YF - YC ), YF ], [ SKY[ 0 ] + SUN[ 0 ] / SUN[ 1 ] * ( YF - YC ), YF ]], { fill: C.sun, opacity: 0.16 } ),
		circle( patch - SUN[ 0 ] / SUN[ 1 ] * 110, YC - 110, 34, { fill: C.sun } ),
		path( `M ${ SKY[ 0 ] } ${ YC - 12 } H ${ XL - 12 } V ${ YF + 12 } H ${ XR + 12 } V ${ YC - 12 } H ${ SKY[ 1 ] }`, { stroke: C.faint, sw: 4 } ),
		all.map( ( p ) => line( ...p.a, ...p.b, { stroke: color( p.B.map( ( v ) => v / 2 ) ), sw: p.name.endsWith( 'side' ) ? 10 : 18, 'stroke-linecap': 'butt', transform: p.name === 'room side' ? 'translate(-5 0)' : p.name === 'hall side' ? 'translate(5 0)' : undefined } ) ),
		path( `M ${ SKY[ 0 ] } ${ YC + 16 } H ${ XL + 16 } V ${ YF - 16 } H ${ XR - 16 } V ${ YC + 16 } H ${ SKY[ 1 ] }`, { id: 'baked', stroke: C.sun, sw: 6, dash: '18 12' } ),
	);

	// the figure, in the light of the probes around it
	d.add(
		group( 'figure', [
			circle( FROM, BODY - 54, 36, { fill: color( ambient( FROM ) ), stroke: C.ink, sw: 5, cls: 'skin' } ),
			rect( FROM - 36, BODY - 10, 72, YF - BODY - 2, { fill: color( ambient( FROM ) ), stroke: C.ink, sw: 5, rx: 30, cls: 'skin' } ),
		] ),
		text( TO, BODY - 116, '?', { id: 'ask', size: 84, weight: 900, anchor: 'middle', fill: C.warn } ),
	);

	// the light one probe gathers, a ray in four
	const SHOWN = probes[ 1 ][ 2 ];

	d.add( SHOWN.rays.filter( ( _, i ) => i % 4 === 0 ).map( ( ray ) => `<line class="ray" x1="${ SHOWN.p[ 0 ] }" y1="${ SHOWN.p[ 1 ] }" x2="${ ray.point[ 0 ].toFixed( 1 ) }" y2="${ ray.point[ 1 ].toFixed( 1 ) }" stroke="${ ray.sky || lum( ray.L ) * k < 0.05 ? C.faint : color( ray.L ) }" stroke-width="5" stroke-linecap="round" />` ) );

	// the probes that are blended, column by column
	const cells = COLS.slice( 0, - 1 ).map( ( x, col ) => group( `cell${ col }`, [ 1, 2 ].flatMap( ( row ) => [ col, col + 1 ].map( ( c ) => [
		`<line x1="${ FROM }" y1="${ BODY }" x2="${ COLS[ c ] }" y2="${ ROWS[ row ] }" stroke="${ C.sun }" stroke-width="5" stroke-linecap="round" />`,
		circle( COLS[ c ], ROWS[ row ], 44, { fill: 'none', stroke: C.sun, sw: 6 } ),
	] ) ) ) );

	const R = 34, WEDGES = 16, wedge = ( pr, i ) => {

		const a0 = i / WEDGES * Math.PI * 2, a1 = ( i + 1 ) / WEDGES * Math.PI * 2, [ x, y ] = pr.p, fill = color( pr.toward( ( a0 + a1 ) / 2 ) );
		return path( `M ${ x } ${ y } L ${ ( x + R * Math.cos( a0 ) ).toFixed( 1 ) } ${ ( y + R * Math.sin( a0 ) ).toFixed( 1 ) } A ${ R } ${ R } 0 0 1 ${ ( x + R * Math.cos( a1 ) ).toFixed( 1 ) } ${ ( y + R * Math.sin( a1 ) ).toFixed( 1 ) } Z`, { fill, stroke: fill, sw: 1.5 } );

	};

	d.add(
		cells,
		probes.flat().map( ( pr ) => group( pr === SHOWN ? 'shown' : null, [ Array.from( { length: WEDGES }, ( _, i ) => wedge( pr, i ) ), circle( ...pr.p, R, { fill: 'none', stroke: C.dim, sw: 4 } ) ], { cls: 'probe' } ) ),
	);

	// the walk: the figure moves and takes the colour of the blend, a short step at a time
	const walk = ( from, to, start, end, marks ) => {

		const steps = Math.round( Math.abs( to - from ) / 20 ), dt = ( end - start ) / steps;

		for ( let i = 1; i <= steps; i ++ ) {

			const x = from + ( to - from ) * i / steps;

			tl.to( '#figure', { x: x - FROM, duration: dt, ease: 'none' }, start + ( i - 1 ) * dt );
			tl.to( '.skin', { fill: color( ambient( x ) ), duration: dt, ease: 'none' }, start + ( i - 1 ) * dt );

		}

		if ( ! marks ) return;

		COLS.slice( 0, - 1 ).forEach( ( left, col ) => {

			const a = Math.min( Math.max( left + 100, to ), from ), b = Math.min( Math.max( left, to ), from ); // the part of the walk in this column, right to left

			if ( a === b ) return;

			const t0 = start + ( from - a ) / ( from - to ) * ( end - start ), t1 = start + ( from - b ) / ( from - to ) * ( end - start );

			tl.set( `#cell${ col }`, { opacity: 1 }, t0 );
			tl.fromTo( `#cell${ col } line`, { attr: { x1: a } }, { attr: { x1: b }, duration: t1 - t0, ease: 'none', immediateRender: false }, t0 );
			tl.set( `#cell${ col }`, { opacity: 0 }, t1 );

		} );

	};

	const baked = d.cue( 'Baked lighting lives' ), moving = d.cue( 'but a moving object' ), sample = d.cue( 'samples the light' ), records = d.cue( 'each one records' ), few = d.cue( 'compressed to a few' );

	tl.set( `#baked, #ask, .ray, ${ cells.map( ( _, col ) => `#cell${ col }` ).join( ', ' ) }`, { opacity: 0 }, 0 );
	walk( FROM, TO, 0.5, d.cue( 'How does the lighting', 1 ), false );

	// the baked light is on the walls, and the figure was not there
	tl.to( '.probe', { opacity: 0, duration: 0.3 }, baked - 0.2 );
	tl.to( '#baked', { opacity: 1, duration: 0.3 }, baked + 0.2 );
	tl.to( '#baked', { opacity: 0, duration: 0.3 }, moving - 0.2 );
	tl.to( '#ask', { opacity: 1, duration: 0.3 }, moving );
	tl.to( '#ask', { opacity: 0, duration: 0.3 }, sample - 0.2 );

	// the probes, and what one of them keeps
	tl.to( '.probe', { opacity: 1, duration: 0.3, stagger: 0.04 }, sample );
	tl.to( '.probe:not(#shown)', { opacity: 0.3, duration: 0.3 }, records - 0.2 );
	tl.to( '.ray', { opacity: 1, duration: 0.25, stagger: 0.06 }, records );
	tl.to( '.ray', { attr: { x2: SHOWN.p[ 0 ], y2: SHOWN.p[ 1 ] }, duration: 0.6, ease: 'power2.in' }, few );
	tl.to( '.ray', { opacity: 0, duration: 0.15 }, few + 0.6 );
	tl.pulse( '#shown', few + 0.6, { amount: 1.5 } );
	tl.to( '.probe', { opacity: 1, duration: 0.3 }, few + 1.1 );

	// back through the room, toward the red wall: the first picture again
	walk( TO, FROM, d.cue( 'a moving object finds' ), d.end - 0.3, true );

}
