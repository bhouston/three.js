// Points on a sphere, in orthographic views: uniform random points, a latitude and longitude grid, and the Fibonacci
// lattice (the golden spiral on a sphere: point i is at an even step down the height and i golden angles round the axis).
// Then the lattice is built with a few points, seen from the side, where the steps of height are equal slices, and from
// above, where each point is a golden angle on from the last; and filled in. The distance from every point to its nearest
// neighbour is computed for the three, and the lattice has to be the most even.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const N = 200, ROWS = 10, COLUMNS = 20; // points of each sphere: the grid is ROWS by COLUMNS
const BIG = { c: [ 540, 770 ], r: 280, tilt: 30 }; // the sphere of the first picture, and how far down on it the camera looks, in degrees
const SIDE = [ 305, 790 ], ABOVE = [ 775, 790 ], RADIUS = 195; // the two views of the construction
const BUILD = 12; // points of the construction
const GOLDEN = Math.PI * ( 3 - Math.sqrt( 5 ) ); // the golden angle

const rad = ( deg ) => deg * Math.PI / 180;
const f = ( v ) => v.toFixed( 1 );

function mulberry32( seed ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const onSphere = ( z, phi ) => [ Math.sqrt( 1 - z * z ) * Math.cos( phi ), Math.sqrt( 1 - z * z ) * Math.sin( phi ), z ]; // z is the height

// The Fibonacci lattice of `count` points: equal steps of height, and a golden angle between one point and the next.
const lattice = ( count ) => Array.from( { length: count }, ( _, i ) => onSphere( 1 - ( 2 * i + 1 ) / count, i * GOLDEN ) );

// The distance from each point to its nearest neighbour, over the even spacing of that many points (that of a square lattice of the same density).
function nearest( points ) {

	const even = Math.sqrt( 4 * Math.PI / points.length );

	return points.map( ( a, i ) => Math.min( ...points.map( ( b, j ) => i === j ? Infinity : Math.hypot( a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ], a[ 2 ] - b[ 2 ] ) ) ) / even );

}

// The big view: from the front (the viewer is toward −y) and above. The third number is how much a point faces the viewer.
function view( [ x, y, z ] ) {

	const c = Math.cos( rad( BIG.tilt ) ), s = Math.sin( rad( BIG.tilt ) );
	return [ BIG.c[ 0 ] + BIG.r * x, BIG.c[ 1 ] - BIG.r * ( z * c + y * s ), z * s - y * c ];

}

const fromSide = ( [ x, , z ] ) => [ SIDE[ 0 ] + RADIUS * x, SIDE[ 1 ] - RADIUS * z ];
const fromAbove = ( [ x, y ] ) => [ ABOVE[ 0 ] + RADIUS * x, ABOVE[ 1 ] - RADIUS * y ];

export default function ( d ) {

	const { tl } = d, random = mulberry32( 7 );

	const sets = {
		random: Array.from( { length: N }, () => onSphere( 1 - 2 * random(), 2 * Math.PI * random() ) ),
		grid: Array.from( { length: ROWS * COLUMNS }, ( _, i ) => onSphere( Math.sin( rad( 90 - ( Math.floor( i / COLUMNS ) + 0.5 ) * 180 / ROWS ) ), ( i % COLUMNS ) * 2 * Math.PI / COLUMNS ) ),
		fibonacci: lattice( N ),
	};

	if ( sets.grid.length !== N ) throw new Error( 'fibonacci-sphere: the three spheres do not have as many points.' );
	if ( ( GOLDEN * 180 / Math.PI ).toFixed( 1 ) !== '137.5' ) throw new Error( 'fibonacci-sphere: the golden angle is not about 137.5 degrees.' );

	// how even each is: its closest pair of points
	const near = Object.fromEntries( Object.entries( sets ).map( ( [ name, points ] ) => [ name, nearest( points ) ] ) );
	const closest = Object.fromEntries( Object.entries( near ).map( ( [ name, distances ] ) => [ name, Math.min( ...distances ) ] ) );

	if ( closest.fibonacci < 2 * closest.random || closest.fibonacci < 2 * closest.grid ) throw new Error( 'fibonacci-sphere: the Fibonacci lattice is not the most even of the three.' );
	if ( closest.fibonacci < 0.6 ) throw new Error( 'fibonacci-sphere: two points of the Fibonacci lattice crowd together.' );

	// any number of points
	for ( const count of [ 12, 50, 1000 ] ) if ( Math.min( ...nearest( lattice( count ) ) ) < 0.6 ) throw new Error( `fibonacci-sphere: ${ count } points are not nearly even.` );

	const dots = ( id, points, fill ) => group( id, points.map( view ).filter( ( p ) => p[ 2 ] > 0.03 ).map( ( [ x, y, facing ] ) => circle( x, y, 8 + 3 * facing, { fill, opacity: 0.45 + 0.55 * facing } ) ) );

	// rings about the tightest clumps of the random points that are seen well
	const clumps = [];

	for ( const i of near.random.map( ( _, i ) => i ).sort( ( a, b ) => near.random[ a ] - near.random[ b ] ) ) {

		const [ x, y, facing ] = view( sets.random[ i ] );

		if ( facing > 0.3 && clumps.length < 4 && clumps.every( ( [ cx, cy ] ) => Math.hypot( cx - x, cy - y ) > 90 ) ) clumps.push( [ x, y ] );

	}

	const pole = view( [ 0, 0, 1 ] ), name = ( id, label, fill ) => text( 540, 1150, label, { id, size: 56, weight: 700, anchor: 'middle', fill } );

	d.add(
		circle( ...BIG.c, BIG.r, { id: 'disc', fill: C.panel, stroke: C.faint, sw: 6 } ),
		group( 'sRandom', [ dots( null, sets.random, C.ink ), group( 'clumps', clumps.map( ( [ x, y ] ) => circle( x, y, 36, { fill: 'none', stroke: C.warn, sw: 7 } ) ) ), name( null, 'random', C.ink ) ] ),
		group( 'sGrid', [ dots( null, sets.grid, C.ink ), circle( pole[ 0 ], pole[ 1 ], 78, { id: 'pole', fill: 'none', stroke: C.warn, sw: 7 } ), name( null, 'latitude, longitude', C.ink ) ] ),
		dots( 'sFibonacci', sets.fibonacci, C.sun ),
	);

	// how even: three bars
	const columns = [[ 'random', 'random', C.warn ], [ 'grid', 'grid', C.warn ], [ 'fibonacci', 'Fibonacci', C.good ]];

	d.add( group( 'bars', [
		text( 540, 1104, 'nearest neighbour', { size: 38, weight: 700, anchor: 'middle', fill: C.dim } ),
		columns.map( ( [ key, label, fill ], i ) => [
			text( 235 + i * 305, 1152, label, { size: 42, weight: 700, anchor: 'middle', fill } ),
			rect( 105 + i * 305, 1168, 260, 28, { fill: C.panel, stroke: C.faint, sw: 4 } ),
			rect( 105 + i * 305, 1168, Math.max( 8, 260 * Math.min( 1, closest[ key ] ) ), 28, { fill } ),
		] ),
	] ) );

	// the construction, from the side and from above
	const few = lattice( BUILD ), many = sets.fibonacci, plate = ( id, x, label, fill ) => group( id, [ rect( x - 170, 1050, 340, 84, { fill: C.panel, stroke: fill, sw: 5, rx: 14 } ), text( x, 1108, label, { size: 46, weight: 700, anchor: 'middle', fill } ) ] );
	const spoke = ( i, r = RADIUS ) => [ ABOVE[ 0 ] + r * Math.cos( i * GOLDEN ), ABOVE[ 1 ] - r * Math.sin( i * GOLDEN ) ];

	const slices = Array.from( { length: BUILD - 1 }, ( _, j ) => {

		const z = 1 - 2 * ( j + 1 ) / BUILD, half = Math.sqrt( 1 - z * z );
		return line( ...fromSide( [ - half, 0, z ] ), ...fromSide( [ half, 0, z ] ), { stroke: C.faint, sw: 4, cls: 'slice' } );

	} );

	const steps = few.map( ( p, i ) => {

		const half = Math.sqrt( 1 - p[ 2 ] * p[ 2 ] ), [ ax, ay ] = spoke( i - 1, 70 ), [ bx, by ] = spoke( i, 70 );

		return [
			group( 'hop' + i, [
				line( ...fromSide( [ - half, 0, p[ 2 ] ] ), ...fromSide( [ half, 0, p[ 2 ] ] ), { stroke: C.bounce, sw: 8, opacity: 0.6 } ),
				i > 0 ? line( ...ABOVE, ...spoke( i - 1 ), { stroke: C.dim, sw: 5, dash: '4 14' } ) : '',
				line( ...ABOVE, ...spoke( i ), { stroke: C.bounce, sw: 6 } ),
				i > 0 ? path( `M ${ f( ax ) } ${ f( ay ) } A 70 70 0 0 0 ${ f( bx ) } ${ f( by ) }`, { stroke: C.bounce, sw: 8 } ) : '',
			], { cls: 'hop' } ),
			group( 'few' + i, [
				circle( ...fromSide( p ), 13, { fill: C.sun, opacity: p[ 1 ] < 0 ? 1 : 0.45 } ),
				circle( ...fromAbove( p ), 13, { fill: C.sun, opacity: p[ 2 ] > 0 ? 1 : 0.45 } ),
			], { cls: 'few' } ),
		];

	} );

	d.add( group( 'build', [
		text( SIDE[ 0 ], 550, 'from the side', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
		text( ABOVE[ 0 ], 550, 'from above', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
		circle( ...SIDE, RADIUS, { fill: C.panel, stroke: C.faint, sw: 6 } ),
		circle( ...ABOVE, RADIUS, { fill: C.panel, stroke: C.faint, sw: 6 } ),
		group( 'slices', slices ),
		steps,
		many.filter( ( p ) => p[ 1 ] < 0 ).map( ( p ) => circle( ...fromSide( p ), 7.5, { fill: C.sun, cls: 'manySide' } ) ),
		many.filter( ( p ) => p[ 2 ] > 0 ).map( ( p ) => circle( ...fromAbove( p ), 7.5, { fill: C.sun, cls: 'manyAbove' } ) ),
		circle( ...ABOVE, 9, { fill: C.ink } ),
		plate( 'pSlices', SIDE[ 0 ], 'equal slices', C.bounce ),
		plate( 'pAngle', ABOVE[ 0 ], '137.5° turn', C.bounce ),
		plate( 'pFlower', ABOVE[ 0 ], 'a sunflower', C.sun ),
	] ) );

	const clump = d.cue( 'Random points' ), grid = d.cue( 'A latitude' ), better = d.cue( 'Here\'s a better' ), down = d.cue( 'Step down' ), each = d.cue( 'and at each step' ), never = d.cue( 'The golden angle never' ), flower = d.cue( 'It\'s the same spiral' ), any = d.cue( 'Any number' );
	const fade = { duration: 0.3 };

	tl.set( '#sRandom, #sGrid, #clumps, #pole, #bars, #build, .slice, .hop, .few, .manySide, .manyAbove, #pSlices, #pAngle, #pFlower', { opacity: 0 }, 0 );

	// random points, and a grid
	tl.to( '#sFibonacci', { opacity: 0, ...fade }, clump - 0.3 );
	tl.to( '#sRandom', { opacity: 1, ...fade }, clump );
	tl.to( '#clumps', { opacity: 1, ...fade }, d.cue( 'clump.' ) - 0.3 );
	tl.to( '#sRandom', { opacity: 0, duration: 0.2 }, grid - 0.1 );
	tl.to( '#sGrid', { opacity: 1, ...fade }, grid + 0.1 );
	tl.to( '#pole', { opacity: 1, ...fade }, d.cue( 'bunches up' ) );

	// the construction: equal slices of the height
	tl.to( '#sGrid, #disc', { opacity: 0, ...fade }, better - 0.1 );
	tl.to( '#build', { opacity: 1, ...fade }, better + 0.3 );
	tl.to( '.slice', { opacity: 1, duration: 0.2, stagger: ( each - down - 0.8 ) / BUILD }, down + 0.3 );
	tl.to( '#pSlices', { opacity: 1, ...fade }, d.cue( 'in equal slices' ) );

	// a point a slice, each a golden angle on from the last
	const pace = ( never - 0.3 - each - 0.2 ) / BUILD;

	for ( let i = 0; i < BUILD; i ++ ) {

		const t = each + 0.2 + i * pace;

		tl.to( '#hop' + i, { opacity: 1, duration: 0.12 }, t );
		tl.to( '#few' + i, { opacity: 1, duration: 0.12 }, t + 0.08 );
		tl.to( '#hop' + i, { opacity: 0, duration: 0.12 }, t + pace );

	}

	tl.to( '#pAngle', { opacity: 1, ...fade }, d.cue( 'turn by the golden' ) );

	// more points: none crowd
	tl.to( '.few, .slice', { opacity: 0, ...fade }, never );
	tl.to( '.manySide', { opacity: 1, duration: 0.15, stagger: ( flower - never - 0.9 ) / ( N / 2 ) }, never + 0.3 );
	tl.to( '.manyAbove', { opacity: 1, duration: 0.15, stagger: ( flower - never - 0.9 ) / ( N / 2 ) }, never + 0.3 );
	tl.to( '#pAngle', { opacity: 0, duration: 0.2 }, flower - 0.1 );
	tl.to( '#pFlower', { opacity: 1, duration: 0.2 }, flower + 0.1 );

	// back to the first picture, and how even it is
	tl.to( '#build', { opacity: 0, ...fade }, any - 0.3 );
	tl.to( '#disc, #sFibonacci', { opacity: 1, ...fade }, any );
	tl.to( '#bars', { opacity: 1, ...fade }, d.cue( 'nearly even' ) );
	tl.to( '#bars', { opacity: 0, duration: 0.4 }, d.end - 0.5 );

}
