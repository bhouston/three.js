// A room in cross-section with a small light, path-traced in flatland twice. By chance: paths bounce at random and
// count the light only when they run into it, and the ones that do are counted. Next event estimation: at every bounce
// a shadow ray is aimed at a random point of the light, and a bounce that then runs into the light is not counted again.
// The two columns are the camera's image, a strip of pixels, with the same number of paths per pixel. The paths, the
// shadow rays, the pixels, the share of paths that hit, the two means and the two noises are computed.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const ROOM = { x0: 110, x1: 680, y0: 600, y1: 1100 };
const LIGHT = [ 565, 595 ], BOX = { x0: 400, x1: 500, y: 950 };
const CAMERA = [ 160, 680 ], AIM = 45 * Math.PI / 180, HALF = 30 * Math.PI / 180;
const PIXELS = 10, BOUNCES = 4, ALBEDO = 0.7, EMITTED = 1, PER_PIXEL = 8, SHOWN = 4, RUNS = 40000;
const STRIP = { xs: [ 730, 870 ], y: 640, w: 110, h: 40 };

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

// The surfaces, with a normal that points into the room. The light shines down.
const SCENE = [
	{ a: [ ROOM.x0, ROOM.y1 ], b: [ ROOM.x1, ROOM.y1 ], n: [ 0, - 1 ], floor: true },
	{ a: [ ROOM.x0, ROOM.y0 ], b: [ LIGHT[ 0 ], ROOM.y0 ], n: [ 0, 1 ] },
	{ a: [ LIGHT[ 0 ], ROOM.y0 ], b: [ LIGHT[ 1 ], ROOM.y0 ], n: [ 0, 1 ], emit: true },
	{ a: [ LIGHT[ 1 ], ROOM.y0 ], b: [ ROOM.x1, ROOM.y0 ], n: [ 0, 1 ] },
	{ a: [ ROOM.x0, ROOM.y0 ], b: [ ROOM.x0, ROOM.y1 ], n: [ 1, 0 ] },
	{ a: [ ROOM.x1, ROOM.y0 ], b: [ ROOM.x1, ROOM.y1 ], n: [ - 1, 0 ] },
	{ a: [ BOX.x0, BOX.y ], b: [ BOX.x0, ROOM.y1 ], n: [ - 1, 0 ], box: true },
	{ a: [ BOX.x0, BOX.y ], b: [ BOX.x1, BOX.y ], n: [ 0, - 1 ], box: true },
	{ a: [ BOX.x1, BOX.y ], b: [ BOX.x1, ROOM.y1 ], n: [ 1, 0 ], box: true },
];

// The first surface a ray meets.
function cast( o, dx, dy, skip ) {

	let best = Infinity, found = null;

	for ( const seg of SCENE ) {

		if ( seg === skip ) continue;

		const ex = seg.b[ 0 ] - seg.a[ 0 ], ey = seg.b[ 1 ] - seg.a[ 1 ], wx = seg.a[ 0 ] - o[ 0 ], wy = seg.a[ 1 ] - o[ 1 ], det = ex * dy - ey * dx;

		if ( Math.abs( det ) < 1e-9 ) continue;

		const t = ( ex * wy - ey * wx ) / det, s = ( dx * wy - dy * wx ) / det;

		if ( t > 1e-6 && s >= 0 && s <= 1 && t < best ) {

			best = t; found = seg;

		}

	}

	return found === null ? null : { seg: found, p: [ o[ 0 ] + best * dx, o[ 1 ] + best * dy ] };

}

// One path from the camera through a pixel, BOUNCES bounces long. Without `aimed` it is worth what it carries when a
// bounce runs into the light. With it, every bounce adds the light of one point of the lamp, if the shadow ray gets
// there, and a bounce that runs into the light adds nothing: that light is already counted.
function trace( pixel, random, aimed ) {

	const s = ( ( pixel + random() ) / PIXELS * 2 - 1 ) * Math.tan( HALF ), angle = AIM + Math.atan( s );
	const points = [ CAMERA ], shadows = [];
	let o = CAMERA, dx = Math.cos( angle ), dy = Math.sin( angle ), skip = null, carried = 1, value = 0, struck = false;

	for ( let k = 1; k <= BOUNCES + 1; k ++ ) {

		const hit = cast( o, dx, dy, skip );

		if ( hit === null ) break;

		points.push( hit.p );

		if ( hit.seg.emit ) {

			if ( ! aimed || k === 1 ) value += carried * EMITTED;
			struck = true;
			break;

		}

		if ( k > BOUNCES ) break;

		const [ nx, ny ] = hit.seg.n;

		if ( aimed ) {

			// a point of the light, the cosines at both ends and the distance: in flatland light falls off with the distance
			const y = [ LIGHT[ 0 ] + random() * ( LIGHT[ 1 ] - LIGHT[ 0 ] ), ROOM.y0 ], lx = y[ 0 ] - hit.p[ 0 ], ly = y[ 1 ] - hit.p[ 1 ], r = Math.hypot( lx, ly );
			const here = ( nx * lx + ny * ly ) / r, there = - ly / r, blocker = here > 0 ? cast( hit.p, lx / r, ly / r, hit.seg ) : null;
			const open = blocker !== null && blocker.seg.emit === true;

			if ( open ) value += carried * ALBEDO / 2 * EMITTED * here * there / r * ( LIGHT[ 1 ] - LIGHT[ 0 ] );
			shadows.push( { from: hit.p, to: open || blocker === null ? y : blocker.p, open, box: blocker !== null && blocker.seg.box === true } );

		}

		carried *= ALBEDO;

		const sin = 2 * random() - 1, cos = Math.sqrt( 1 - sin * sin );

		o = hit.p; skip = hit.seg;
		dx = nx * cos - ny * sin; dy = ny * cos + nx * sin;

	}

	return { points, shadows, value, struck };

}

const far = ( a, b ) => Math.hypot( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] );
const legs = ( points ) => points.slice( 1 ).map( ( p, i ) => [ points[ i ], p ] );

// The mean and the variance of one path of each estimator, pixel by pixel, and the share of the chance paths that hit.
function measure() {

	const stats = [], random = rng( 4242 );
	let struck = 0;

	for ( let i = 0; i < PIXELS; i ++ ) {

		const sums = [ 0, 0 ], squares = [ 0, 0 ];

		for ( let run = 0; run < RUNS; run ++ ) {

			[ false, true ].forEach( ( aimed, k ) => {

				const path = trace( i, random, aimed );

				sums[ k ] += path.value / RUNS; squares[ k ] += path.value ** 2 / RUNS;
				if ( ! aimed && path.struck ) struck ++;

			} );

		}

		stats.push( { mean: sums, variance: sums.map( ( mean, k ) => squares[ k ] - mean * mean ) } );

	}

	return { stats, share: struck / RUNS / PIXELS };

}

export default function ( d ) {

	const { tl } = d, { stats, share } = measure();
	const total = [ 0, 1 ].map( ( k ) => stats.reduce( ( sum, pixel ) => sum + pixel.mean[ k ], 0 ) );
	const noise = [ 0, 1 ].map( ( k ) => Math.sqrt( stats.reduce( ( sum, pixel ) => sum + pixel.variance[ k ], 0 ) / PIXELS ) ), times = noise[ 0 ] / noise[ 1 ];

	if ( share > 0.06 ) throw new Error( `next-event-estimation: ${ ( share * 100 ).toFixed( 1 ) }% of the paths hit the light by chance, which is not almost none.` );
	if ( Math.abs( total[ 0 ] / total[ 1 ] - 1 ) > 0.03 ) throw new Error( `next-event-estimation: the two estimators disagree (${ total }): light is lost or counted twice.` );
	if ( times < 3 ) throw new Error( `next-event-estimation: the noise only drops ${ times.toFixed( 1 ) } times.` );

	// the paths that are shown bouncing by chance: a few of them hit, as few as on average
	let seed = 1, chance;

	const hits = () => chance.filter( ( path ) => path.struck ).length;

	do {

		const random = rng( seed * 31 );
		chance = Array.from( { length: PIXELS * SHOWN }, ( _, i ) => trace( i % PIXELS, random, false ) );

	} while ( ( hits() < 1 || hits() !== Math.round( share * chance.length ) || chance.some( ( path ) => path.struck && path.points.length < 4 ) ) && ++ seed < 500 );

	if ( hits() < 1 || hits() !== Math.round( share * chance.length ) ) throw new Error( 'next-event-estimation: the paths shown do not show what is said.' );

	// the path that is followed: three bounces, a shadow ray that arrives, one that the box stops, and a last bounce into the light
	const fine = ( path ) => path.struck && path.points.length === 5 && legs( path.points ).every( ( [ a, b ] ) => far( a, b ) > 150 ) && path.shadows[ 0 ].open && path.shadows.some( ( shadow ) => ! shadow.open && shadow.box ) && path.shadows.filter( ( shadow ) => shadow.open ).length === 2 && path.shadows.every( ( shadow ) => far( shadow.from, shadow.to ) > 120 );
	let pick = 1, hero;

	do hero = trace( pick % PIXELS, rng( 900000 + pick ), true ); while ( ! fine( hero ) && ++ pick < 2000000 );

	if ( ! fine( hero ) ) throw new Error( 'next-event-estimation: no path to follow.' );

	// the image twice, with the same number of paths per pixel
	const random = rng( 7 ), image = [ false, true ].map( ( aimed ) => stats.map( ( _, i ) => Array.from( { length: PER_PIXEL }, () => trace( i, random, aimed ).value ).reduce( ( a, b ) => a + b ) / PER_PIXEL ) );
	const level = 1.1 * Math.max( ...stats.map( ( pixel ) => pixel.mean[ 1 ] ) ), shade = ( v ) => `rgb(${ Array( 3 ).fill( Math.round( 255 * Math.min( 1, v / level ) ** ( 1 / 2.2 ) ) ).join( ',' ) })`;
	const raw = ( id, [ a, b ], opts ) => `<line id="${ id }" x1="${ a[ 0 ].toFixed( 1 ) }" y1="${ a[ 1 ].toFixed( 1 ) }" x2="${ b[ 0 ].toFixed( 1 ) }" y2="${ b[ 1 ].toFixed( 1 ) }" stroke-linecap="round" ${ opts } />`;

	const lens = [ Math.cos( AIM ), Math.sin( AIM ) ], across = [ - lens[ 1 ], lens[ 0 ] ];
	const cam = ( along, side ) => [ CAMERA[ 0 ] + lens[ 0 ] * along + across[ 0 ] * side, CAMERA[ 1 ] + lens[ 1 ] * along + across[ 1 ] * side ];
	const end = hero.points.at( - 1 );

	d.add(
		rect( ROOM.x0, ROOM.y0, ROOM.x1 - ROOM.x0, ROOM.y1 - ROOM.y0, { fill: C.ground } ),
		group( 'chance', chance.map( ( path ) => legs( path.points ).map( ( [ a, b ] ) => line( ...a, ...b, path.struck ? { stroke: C.good, sw: 8 } : { stroke: C.faint, sw: 4, opacity: 0.6 } ) ) ) ),
		rect( ROOM.x0, ROOM.y0, ROOM.x1 - ROOM.x0, ROOM.y1 - ROOM.y0, { stroke: C.ink, sw: 8 } ),
		rect( BOX.x0, BOX.y, BOX.x1 - BOX.x0, ROOM.y1 - BOX.y, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		group( 'camera', [
			polygon( [ cam( 0, - 24 ), cam( - 56, - 24 ), cam( - 56, 24 ), cam( 0, 24 ) ], { fill: C.ink } ),
			polygon( [ cam( 0, - 10 ), cam( 24, - 22 ), cam( 24, 22 ), cam( 0, 10 ) ], { fill: C.ink } ),
		] ),

		// the path, and its shadow rays
		hero.shadows.map( ( shadow, i ) => group( `s${ i }`, [
			raw( `sl${ i }`, [ shadow.from, shadow.to ], `stroke="${ shadow.open ? C.good : C.warn }" stroke-width="6" stroke-dasharray="16 12"` ),
			shadow.open ? '' : group( `sx${ i }`, [ line( shadow.to[ 0 ] - 18, shadow.to[ 1 ] - 18, shadow.to[ 0 ] + 18, shadow.to[ 1 ] + 18, { stroke: C.warn, sw: 9 } ), line( shadow.to[ 0 ] - 18, shadow.to[ 1 ] + 18, shadow.to[ 0 ] + 18, shadow.to[ 1 ] - 18, { stroke: C.warn, sw: 9 } ) ] ),
		] ) ),
		legs( hero.points ).map( ( leg, i ) => raw( `h${ i }`, leg, `stroke="${ C.bounce }" stroke-width="9"` ) ),
		hero.shadows.map( ( shadow, i ) => circle( ...shadow.from, 22, { id: `g${ i }`, fill: 'none', stroke: shadow.open ? C.good : C.warn, sw: 6 } ) ),
		hero.points.slice( 1, - 1 ).map( ( p, i ) => circle( ...p, 12, { id: `hd${ i }`, fill: C.bounce, stroke: C.ground, sw: 4 } ) ),
		rect( LIGHT[ 0 ], ROOM.y0 - 14, LIGHT[ 1 ] - LIGHT[ 0 ], 28, { id: 'light', fill: C.sun, stroke: C.ground, sw: 4, rx: 6 } ),
		group( 'twice', [
			rect( end[ 0 ] - 290, ROOM.y0 + 34, 320, 62, { fill: C.ground, stroke: C.ink, sw: 4, rx: 10 } ),
			text( end[ 0 ] - 130, ROOM.y0 + 79, 'counted once', { size: 40, weight: 700, anchor: 'middle' } ),
		] ),
	);

	// the two images
	d.add(
		image.map( ( pixels, k ) => group( `image${ k }`, [
			pixels.map( ( v, i ) => rect( STRIP.xs[ k ], STRIP.y + i * STRIP.h, STRIP.w, STRIP.h + 0.5, { fill: shade( v ) } ) ),
			rect( STRIP.xs[ k ], STRIP.y, STRIP.w, PIXELS * STRIP.h, { stroke: k === 0 ? C.warn : C.good, sw: 5 } ),
			text( STRIP.xs[ k ] + STRIP.w / 2, STRIP.y + PIXELS * STRIP.h + 52, k === 0 ? 'chance' : 'aimed', { id: `name${ k }`, size: 34, weight: 700, anchor: 'middle', fill: k === 0 ? C.warn : C.good } ),
		] ) ),
		text( 540, 1182, [[ `${ hits() } of ${ chance.length }`, C.warn ], ' paths hit the light' ], { id: 'count', size: 46, weight: 700, anchor: 'middle' } ),
		text( 540, 1182, [ 'same paths, ', [ `${ Math.round( times ) }× less noise`, C.good ]], { id: 'less', size: 46, weight: 700, anchor: 'middle' } ),
	);

	const grow = ( id, [ a, b ], t, duration ) => {

		tl.set( id, { opacity: 1 }, t );
		tl.fromTo( id, { attr: { x2: + a[ 0 ].toFixed( 1 ), y2: + a[ 1 ].toFixed( 1 ) } }, { attr: { x2: + b[ 0 ].toFixed( 1 ), y2: + b[ 1 ].toFixed( 1 ) }, duration, ease: 'none', immediateRender: false }, t );

	};

	const so = d.cue( 'So at every bounce' ), point = d.cue( 'Pick a point' ), fire = d.cue( 'fire a shadow ray' ), add = d.cue( 'add that light' ), then = d.cue( 'Then keep bouncing' );
	const twice = d.cue( 'being careful' ), every = d.cue( 'Every bounce now' ), heroLegs = legs( hero.points ), path = '#h0, #h1, #h2, #h3, #hd0, #hd1, #hd2, #sl0, #sl1, #sl2, #sx0, #sx1, #sx2, #g0, #g1, #g2';

	tl.set( '#chance, #count, #twice', { opacity: 0 }, 0 );

	// by chance: almost none hit
	tl.to( path + ', #image1, #less', { opacity: 0, duration: 0.3 }, 0.3 );
	tl.to( '#chance', { opacity: 1, duration: 0.5 }, 0.5 );
	tl.pulse( '#light', d.cue( 'small lights' ), { amount: 1.5 } );
	tl.to( '#count', { opacity: 1, duration: 0.3 }, d.cue( 'almost no paths' ) );
	tl.to( '#chance, #count', { opacity: 0, duration: 0.3 }, so - 0.3 );

	// a bounce, and a shadow ray aimed at the light
	grow( '#h0', heroLegs[ 0 ], so + 0.1, 0.5 );
	tl.to( '#hd0', { opacity: 1, duration: 0.2 }, so + 0.6 );
	tl.pulse( '#light', point, { amount: 1.5 } );
	grow( '#sl0', [ hero.shadows[ 0 ].from, hero.shadows[ 0 ].to ], fire, 0.6 );
	tl.to( '#g0', { opacity: 1, duration: 0.3 }, add );
	tl.pulse( '#g0', add + 0.3, { amount: 1.4 } );

	// the next bounces do the same
	[ 1, 2 ].forEach( ( i ) => {

		const t = then + ( i - 1 ) * 0.75;

		grow( `#h${ i }`, heroLegs[ i ], t, 0.3 );
		tl.to( `#hd${ i }`, { opacity: 1, duration: 0.15 }, t + 0.3 );
		grow( `#sl${ i }`, [ hero.shadows[ i ].from, hero.shadows[ i ].to ], t + 0.35, 0.3 );
		tl.to( `#g${ i }, #sx${ i }`, { opacity: 1, duration: 0.15 }, t + 0.65 );

	} );

	// a bounce that runs into the light adds nothing
	grow( '#h3', heroLegs[ 3 ], twice, 0.4 );
	tl.to( '#twice', { opacity: 1, duration: 0.3 }, d.cue( 'not to count' ) );
	tl.to( '#twice', { opacity: 0, duration: 0.3 }, every - 0.2 );

	// the image of each
	tl.pulse( '#g0, #g1, #g2', every + 0.3, { amount: 1.4 } );
	tl.to( '#image1', { opacity: 1, duration: 0.4 }, d.cue( 'gathers direct light' ) );
	tl.pulse( '#name0', d.cue( 'instead of hoping' ), { amount: 1.2 } );
	tl.to( '#less', { opacity: 1, duration: 0.3 }, d.cue( 'Noise drops' ) );

}
