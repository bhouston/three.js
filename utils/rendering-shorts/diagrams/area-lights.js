// Linearly transformed cosines (Heitz, Dupuy, Hill and Neubelt, 2016) from the side, where a rectangle of light is a
// segment and a lobe is a polar plot over the half circle. A glossy lobe (GGX slopes, seen at an angle) is fitted by a
// cosine lobe transformed by a 2 by 2 matrix; the sum of that lobe over the light is then the sum of the plain cosine
// over the light transformed by the inverse, which has a closed form. The row of pixels under the floor is the
// highlight, from the closed form. The fit, every lobe, the transformed light and the sums are computed and checked.

import { C, AREA, circle, group, line, path, rect, text } from '../shared/draw.js';

const P = [ 440, 1020 ], LIGHT = { y: 680, x0: 710, x1: 960 }, VIEW = 50, ALPHA = 0.25; // the eye is far away, at VIEW degrees from the normal; ALPHA is the width of the GGX slopes
const LOBE = 360, STEPS = 16, CELL = 30, EXPOSURE = 2.5, N = 720;

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );
const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const grey = ( v ) => `rgb(${ Array( 3 ).fill( Math.round( encode( Math.min( 1, v ) ) * 255 ) ).join( ',' ) })`;

// Directions are angles from the normal, toward the right; points are [ right, up ] from the shaded point.
const THETAS = Array.from( { length: N }, ( _, i ) => - Math.PI / 2 + ( i + 0.5 ) * Math.PI / N ), STEP = Math.PI / N;

// the glossy lobe: light reflected by facets whose slopes follow GGX, toward an eye at VIEW to the left
const glossyRaw = ( theta ) => {

	const m = ( theta - rad( VIEW ) ) / 2, s = Math.tan( m ); return ALPHA ** 2 / ( 2 * ( ALPHA ** 2 + s * s ) ** 1.5 ) / Math.cos( m ) ** 2 / 2;

};

const WHOLE = THETAS.reduce( ( sum, theta ) => sum + glossyRaw( theta ), 0 ) * STEP, glossy = ( theta ) => glossyRaw( theta ) / WHOLE;

// a matrix [[ a, b ], [ c, 1 ]] as [ a, b, c ], its inverse applied to a point, and the cosine lobe it transforms
const inverse = ( [ a, b, c ], [ x, y ] ) => [ ( x - b * y ) / ( a - b * c ), ( a * y - c * x ) / ( a - b * c ) ];
const times = ( [ a, b, c ], [ x, y ] ) => [ a * x + b * y, c * x + y ];

function ltc( M, theta ) {

	const det = M[ 0 ] - M[ 1 ] * M[ 2 ];
	if ( det <= 0 ) return 0;

	const o = inverse( M, [ Math.sin( theta ), Math.cos( theta ) ] ), l2 = o[ 0 ] ** 2 + o[ 1 ] ** 2;

	return Math.max( 0, o[ 1 ] / Math.sqrt( l2 ) ) / 2 / det / l2; // the cosine lobe, times how the transform squeezes directions

}

// the sum of a lobe between the directions of two points, by brute force
const brute = ( lobe, a, b ) => {

	const from = Math.atan2( a[ 0 ], a[ 1 ] ), to = Math.atan2( b[ 0 ], b[ 1 ] ); return Array.from( { length: 400 }, ( _, i ) => lobe( from + ( to - from ) * ( i + 0.5 ) / 400 ) ).reduce( ( sum, v ) => sum + v, 0 ) * ( to - from ) / 400;

};

// the same sum for a cosine lobe, in closed form: half the difference of two sines
const clamp = ( angle ) => Math.max( - Math.PI / 2, Math.min( Math.PI / 2, angle ) );
const easy = ( a, b ) => ( Math.sin( clamp( Math.atan2( b[ 0 ], b[ 1 ] ) ) ) - Math.sin( clamp( Math.atan2( a[ 0 ], a[ 1 ] ) ) ) ) / 2;

// The least of a function of three numbers, by Nelder and Mead's simplex.
function minimize( fn, start ) {

	const n = start.length, at = ( x ) => ( { x, f: fn( x ) } );
	let simplex = [ start, ...start.map( ( _, i ) => start.map( ( v, j ) => j === i ? v * 1.2 + 0.05 : v ) ) ].map( at );

	for ( let i = 0; i < 400; i ++ ) {

		simplex.sort( ( p, q ) => p.f - q.f );

		const worst = simplex[ n ], centre = start.map( ( _, j ) => simplex.slice( 0, n ).reduce( ( sum, p ) => sum + p.x[ j ], 0 ) / n );
		const toward = ( k ) => at( centre.map( ( v, j ) => v + k * ( worst.x[ j ] - v ) ) ), mirrored = toward( - 1 );

		if ( mirrored.f < simplex[ 0 ].f ) {

			const farther = toward( - 2 ); simplex[ n ] = farther.f < mirrored.f ? farther : mirrored;

		} else if ( mirrored.f < simplex[ n - 1 ].f ) simplex[ n ] = mirrored;
		else {

			const nearer = toward( 0.5 ); simplex = nearer.f < worst.f ? [ ...simplex.slice( 0, n ), nearer ] : simplex.map( ( p, k ) => k === 0 ? p : at( p.x.map( ( v, j ) => ( v + simplex[ 0 ].x[ j ] ) / 2 ) ) );

		}

	}

	return simplex.sort( ( p, q ) => p.f - q.f )[ 0 ];

}

export default function ( d ) {

	const { tl } = d;

	// stretch and skew the cosine until it matches the glossy lobe
	const fit = minimize( ( M ) => THETAS.reduce( ( sum, theta ) => sum + ( ltc( M, theta ) - glossy( theta ) ) ** 2, 0 ), [ 0.4, Math.tan( rad( VIEW ) ), 0 ] ), M = fit.x;

	if ( Math.sqrt( fit.f / THETAS.reduce( ( sum, theta ) => sum + glossy( theta ) ** 2, 0 ) ) > 0.06 ) throw new Error( 'area-lights: the transformed cosine does not match the glossy lobe.' );

	// the highlight: for every pixel of the floor, the sum of the lobe over the light, from the closed form
	const ends = ( x ) => [[ LIGHT.x0 - x, P[ 1 ] - LIGHT.y ], [ LIGHT.x1 - x, P[ 1 ] - LIGHT.y ]];
	const sum = ( x ) => easy( ...ends( x ).map( ( p ) => inverse( M, p ) ) );
	const cells = Array.from( { length: AREA.w / CELL }, ( _, i ) => AREA.x + ( i + 0.5 ) * CELL );

	for ( const x of cells ) {

		if ( Math.abs( sum( x ) - brute( ( theta ) => ltc( M, theta ), ...ends( x ) ) ) > 2e-3 ) throw new Error( 'area-lights: the easy sum is not the sum of the transformed lobe over the light.' );
		if ( Math.abs( sum( x ) - brute( glossy, ...ends( x ) ) ) > 0.03 ) throw new Error( 'area-lights: the easy sum is not the glossy highlight.' );

	}

	const answer = sum( P[ 0 ] ), sums = cells.map( sum );

	if ( Math.max( ...sums ) < 4 * Math.min( ...sums ) || answer < 0.2 ) throw new Error( 'area-lights: there is no highlight on the floor.' );

	// from the cosine to the fitted lobe, and the light that gives the same sum under each of them
	const between = ( s ) => [ 1 + ( M[ 0 ] - 1 ) * s, M[ 1 ] * s, M[ 2 ] * s ];
	const original = ends( P[ 0 ] ), moved = original.map( ( p ) => inverse( M, p ) ), grow = 410 / Math.min( ...moved.map( ( p ) => Math.hypot( ...p ) ) );
	const lightAt = ( s ) => original.map( ( p ) => times( between( s ), inverse( M, p ) ).map( ( v ) => v * ( grow + ( 1 - grow ) * s ) ) ); // as far as the frame allows: only its directions count
	const screen = ( p ) => [ P[ 0 ] + p[ 0 ], P[ 1 ] - p[ 1 ] ];

	for ( let k = 0; k <= STEPS; k ++ ) {

		const Ms = between( k / STEPS ), light = lightAt( k / STEPS );

		if ( Math.abs( easy( ...light.map( ( p ) => inverse( Ms, p ) ) ) - answer ) > 1e-9 ) throw new Error( 'area-lights: transforming the light does not keep the sum.' );
		if ( light.some( ( p ) => p[ 1 ] <= 0 || screen( p )[ 1 ] < AREA.y || screen( p )[ 0 ] < AREA.x || screen( p )[ 0 ] > AREA.right ) ) throw new Error( 'area-lights: the transformed light leaves the frame.' );

	}

	const polar = ( lobe ) => {

		const peak = Math.max( ...THETAS.map( lobe ) );
		return 'M ' + f( P[ 0 ] ) + ' ' + f( P[ 1 ] ) + ' L ' + THETAS.filter( ( _, i ) => i % 4 === 0 ).map( ( theta ) => screen( [ Math.sin( theta ), Math.cos( theta ) ].map( ( v ) => v * LOBE * lobe( theta ) / peak ) ).map( f ).join( ' ' ) ).join( ' L ' ) + ' Z';

	};

	const raw = ( id, a, b, stroke, width, more = '' ) => `<line id="${ id }" x1="${ f( a[ 0 ] ) }" y1="${ f( a[ 1 ] ) }" x2="${ f( b[ 0 ] ) }" y2="${ f( b[ 1 ] ) }" stroke="${ stroke }" stroke-width="${ width }" stroke-linecap="round" ${ more }/>`;
	const A = screen( original[ 0 ] ), B = screen( original[ 1 ] ), eye = screen( [ - Math.sin( rad( VIEW ) ) * 400, Math.cos( rad( VIEW ) ) * 400 ] );
	const word = ( id, content, fill ) => text( AREA.cx, 1180, content, { id, size: 56, weight: 700, anchor: 'middle', fill } );

	d.add(
		cells.map( ( x, i ) => rect( x - CELL / 2, P[ 1 ] + 6, CELL + 0.5, 56, { fill: grey( sums[ i ] * EXPOSURE ) } ) ),
		line( AREA.x, P[ 1 ], AREA.right, P[ 1 ], { stroke: C.ink, sw: 6 } ),
		group( 'eye', [ line( ...P, eye[ 0 ] + 50, eye[ 1 ] + 42, { stroke: C.dim, sw: 5, dash: '4 14' } ), path( `M ${ f( eye[ 0 ] - 46 ) } ${ f( eye[ 1 ] ) } q 46 -44 92 0 q -46 44 -92 0 Z`, { fill: C.ground, stroke: C.ink, sw: 6 } ), circle( ...eye, 15, { fill: C.ink } ) ] ),
		group( 'fan', Array.from( { length: 7 }, ( _, i ) => line( A[ 0 ] + ( B[ 0 ] - A[ 0 ] ) * i / 6, A[ 1 ], ...P, { stroke: C.ink, sw: 4, opacity: 0.7, cls: 'shine' } ) ) ),
		path( polar( glossy ), { id: 'gloss', fill: C.sun, 'fill-opacity': 0.3, stroke: C.sun, sw: 7, 'stroke-linejoin': 'round' } ),
		Array.from( { length: STEPS + 1 }, ( _, k ) => path( polar( ( theta ) => ltc( between( k / STEPS ), theta ) ), { id: 'm' + k, fill: C.bounce, 'fill-opacity': 0.2, stroke: C.bounce, sw: 7, 'stroke-linejoin': 'round' } ) ),
		raw( 'edgeA', P, A, C.ink, 5, 'stroke-dasharray="14 12"' ), raw( 'edgeB', P, B, C.ink, 5, 'stroke-dasharray="14 12"' ),
		raw( 'halo', A, B, C.sun, 52, 'opacity="0.4"' ), raw( 'lamp', A, B, C.ink, 24 ),
		circle( ...P, 12, { fill: C.ink } ),
		word( 'hard', 'no formula', C.warn ), word( 'credit', 'Heitz et al. 2016', C.ink ), word( 'cosine', 'cosine lobe', C.bounce ),
		word( 'same', [ 'same sum: ', [ answer.toFixed( 2 ), C.good ]], C.ink ),
	);

	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const every = d.cue( 'Every point' ), heitz = d.cue( 'Eric Heitz' ), take = d.cue( 'Take the one' ), stretch = d.cue( 'stretch and' ), matches = d.cue( 'until it matches' ), apply = d.cue( 'Apply the inverse' ), becomes = d.cue( 'and the hard' );

	tl.set( Array.from( { length: STEPS + 1 }, ( _, k ) => '#m' + k ).join( ', ' ) + ', .shine, #hard, #credit, #cosine, #same', { opacity: 0 }, 0 );
	tl.pulse( '#lamp', d.cue( 'glowing rectangle' ), { amount: 1.08 } );

	// every point of the light, and the glossy lobe
	tl.to( '.shine', { opacity: 0.7, duration: 0.25, stagger: 0.1 }, every );
	tl.pulse( '#gloss', d.cue( 'a glossy highlight' ), { amount: 1.05 } );
	on( '#hard', d.cue( 'too hard' ) );
	off( '#hard, .shine', heitz - 0.2 );
	on( '#credit', heitz );
	off( '#credit', take - 0.2 );

	// a cosine lobe, stretched and skewed until it matches
	tl.to( '#gloss', { opacity: 0.4, duration: 0.3 }, take );
	on( '#m0', d.cue( 'easy to sum' ) );
	on( '#cosine', d.cue( 'a cosine lobe' ) );
	off( '#cosine', stretch - 0.2 );

	const move = ( id, a, b, at, duration ) => tl.to( '#' + id, { attr: { x1: + f( a[ 0 ] ), y1: + f( a[ 1 ] ), x2: + f( b[ 0 ] ), y2: + f( b[ 1 ] ) }, duration, ease: 'none' }, at );
	const lightTo = ( s, at, duration ) => {

		const [ a, b ] = lightAt( s ).map( screen );
		move( 'lamp', a, b, at, duration ); move( 'halo', a, b, at, duration ); move( 'edgeA', P, a, at, duration ); move( 'edgeB', P, b, at, duration );

	};

	for ( let k = 1; k <= STEPS; k ++ ) {

		// forward: the lobe changes. Back: the lobe returns to the cosine and the light goes with it
		const forward = stretch + ( matches - stretch ) * k / STEPS, back = apply + ( becomes - 0.3 - apply ) * ( k - 1 ) / STEPS, slot = ( becomes - 0.3 - apply ) / STEPS;

		tl.set( '#m' + k, { opacity: 1 }, forward ); tl.set( '#m' + ( k - 1 ), { opacity: 0 }, forward );
		tl.set( '#m' + ( STEPS - k ), { opacity: 1 }, back + slot ); tl.set( '#m' + ( STEPS - k + 1 ), { opacity: 0 }, back + slot );
		lightTo( 1 - k / STEPS, back, slot );

	}

	tl.pulse( '#m' + STEPS, d.cue( 'the glossy highlight.' ), { amount: 1.05 } );
	off( '#gloss', apply );
	on( '#same', becomes );

	// back to the first picture
	off( '#same, #m0', d.end - 0.4 );
	lightTo( 1, d.end - 0.4, 0.4 );
	on( '#gloss', d.end - 0.3 );

}
