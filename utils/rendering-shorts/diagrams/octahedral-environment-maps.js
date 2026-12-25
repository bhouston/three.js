// One environment (a sky, a ground and a sun) stored three ways, as chunky texels: the six faces of a cube map, an
// octahedral map (Engelhardt and Dachsbacher 2008) and a latitude and longitude map. The texels of the octahedral map
// are drawn on the octahedron itself, laid flat from above, and the bottom half is folded into the corners. Every
// texel is the environment in the direction that its map gives it; the solid angle and the stretch of the texels of
// the two flat maps are computed and compared. Then a few hundred small squares, side by side.

import { C, circle, group, polygon, rect, text } from '../shared/draw.js';

const AZ = 20 * Math.PI / 180, EL = 24 * Math.PI / 180; // the oblique view
const N = 16, T = 34, CX = 540, CY = 800, HALF = N * T / 2; // the octahedral map: texels across, their size, its middle
const R = 300; // the octahedron in the oblique view
const FACE = 220, K = 7, LEFT = 100, TOP = 470; // a face of the cube, its texels across, and the corner of the cross
const COLS = 24, ROWS = 12, CELL = 36, LX = 108, LY = 765; // the latitude and longitude map
const SMALL = { scale: 0.6, x: 253, y: 590 }; // the octahedral map beside it
const TILE = 50, PITCH = 56, AX = 16, AY = 13, ATLAS = [ 95, 450 ]; // the atlas
const SUN = [ 0.24, - 0.29, 0.927 ], CORE = 13, GLOW = 21; // where the sun is, and its sizes in degrees

const sign = ( v ) => v < 0 ? - 1 : 1;
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];

function norm( v ) {

	const length = Math.hypot( ...v );
	return v.map( ( c ) => c / length );

}

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

function mix( a, b, t ) {

	return '#' + [ 1, 3, 5 ].map( ( i ) => Math.round( parseInt( a.slice( i, i + 2 ), 16 ) * ( 1 - t ) + parseInt( b.slice( i, i + 2 ), 16 ) * t ).toString( 16 ).padStart( 2, '0' ) ).join( '' );

}

// The point of the octahedron that a point of the square [ -1, 1 ]² is: z is up.
function lift( [ u, v ] ) {

	const z = 1 - Math.abs( u ) - Math.abs( v );
	return z >= 0 ? [ u, v, z ] : [ ( 1 - Math.abs( v ) ) * sign( u ), ( 1 - Math.abs( u ) ) * sign( v ), z ];

}

function view( [ x, y, z ] ) {

	const xr = x * Math.cos( AZ ) - y * Math.sin( AZ ), yr = x * Math.sin( AZ ) + y * Math.cos( AZ );
	return [ xr, - ( z * Math.cos( EL ) + yr * Math.sin( EL ) ), z * Math.sin( EL ) - yr * Math.cos( EL ) ];

}

// The environment in a direction.
function environment( n ) {

	const sun = Math.acos( Math.min( 1, dot( n, norm( SUN ) ) ) ) * 180 / Math.PI;

	if ( sun < CORE ) return '#fff6b8';
	if ( sun < GLOW ) return '#ffc24d';
	return n[ 2 ] >= 0 ? mix( '#d9ecff', '#4a90ea', n[ 2 ] ** 0.7 ) : mix( '#c29a5f', '#6a4d2c', ( - n[ 2 ] ) ** 0.7 );

}

const isSun = ( n ) => dot( n, norm( SUN ) ) > Math.cos( GLOW * Math.PI / 180 );
const points = ( list ) => list.map( ( [ x, y ] ) => `${ x.toFixed( 1 ) },${ y.toFixed( 1 ) }` ).join( ' ' );

// How unequal the two stretches of a map are where its direction is n( a, b ): the ratio of its singular values.
function stretch( n, a, b ) {

	const E = 1e-5, here = n( a, b ), da = n( a + E, b ).map( ( c, i ) => ( c - here[ i ] ) / E ), db = n( a, b + E ).map( ( c, i ) => ( c - here[ i ] ) / E );
	const p = dot( da, da ), q = dot( da, db ), r = dot( db, db ), mean = ( p + r ) / 2, spread = Math.sqrt( ( ( p - r ) / 2 ) ** 2 + q * q );

	return Math.sqrt( ( mean + spread ) / ( mean - spread ) );

}

export default function ( d ) {

	const { tl } = d;

	// the texels of the octahedral map: one on the edge of the diamond is two triangles, one in each half
	const flat = ( [ u, v ] ) => [ CX + HALF * u, CY - HALF * v ];
	const solid = ( p ) => [ CX + R * view( p )[ 0 ], CY + R * view( p )[ 1 ] ];
	const pieces = [], octa = [];

	for ( let j = 0; j < N; j ++ ) for ( let i = 0; i < N; i ++ ) {

		const u = [ - 1 + 2 * i / N, - 1 + 2 * ( i + 1 ) / N ], v = [ - 1 + 2 * j / N, - 1 + 2 * ( j + 1 ) / N ], middle = [ ( u[ 0 ] + u[ 1 ] ) / 2, ( v[ 0 ] + v[ 1 ] ) / 2 ];
		const su = sign( middle[ 0 ] ), sv = sign( middle[ 1 ] ), sum = Math.abs( middle[ 0 ] ) + Math.abs( middle[ 1 ] ), direction = norm( lift( middle ) ), fill = environment( direction );
		const inner = [ su > 0 ? u[ 0 ] : u[ 1 ], sv > 0 ? v[ 0 ] : v[ 1 ] ], outer = [ su > 0 ? u[ 1 ] : u[ 0 ], sv > 0 ? v[ 1 ] : v[ 0 ] ];
		const piece = ( top, corners ) => pieces.push( {
			top, fill, facing: view( [ su, sv, top ? 1 : - 1 ] )[ 2 ],
			folded: points( corners.map( flat ) ),
			above: points( corners.map( ( corner ) => flat( top ? corner : lift( corner ) ) ) ),
			solid: points( corners.map( ( corner ) => {

				const p = lift( corner );

				// a corner on the edge of the diamond is on the equator, whichever half its texel is in
				return solid( [ p[ 0 ], p[ 1 ], top ? Math.max( 0, p[ 2 ] ) : Math.min( 0, p[ 2 ] ) ] );

			} ) ),
		} );

		if ( Math.abs( sum - 1 ) < 1e-9 ) {

			piece( true, [ inner, [ inner[ 0 ], outer[ 1 ] ], [ outer[ 0 ], inner[ 1 ] ]] );
			piece( false, [ outer, [ inner[ 0 ], outer[ 1 ] ], [ outer[ 0 ], inner[ 1 ] ]] );

		} else piece( sum < 1, [ inner, [ inner[ 0 ], outer[ 1 ] ], outer, [ outer[ 0 ], inner[ 1 ] ]] );

		// its solid angle: a piece of the octahedron at p is seen under 1 / |p|³ of its area in the square
		let omega = 0;

		for ( let b = 0; b < 8; b ++ ) for ( let a = 0; a < 8; a ++ ) omega += ( 2 / N / 8 ) ** 2 / Math.hypot( ...lift( [ u[ 0 ] + ( a + 0.5 ) / 4 / N, v[ 0 ] + ( b + 0.5 ) / 4 / N ] ) ) ** 3;

		octa.push( { i, j, omega, sun: isSun( direction ), stretch: Math.abs( sum - 1 ) < 1e-9 ? 1 : stretch( ( a, b ) => norm( lift( [ a, b ] ) ), ...middle ) } );

	}

	pieces.sort( ( a, b ) => a.facing - b.facing ).forEach( ( piece, i ) => piece.id = `t${ i }` );

	// the latitude and longitude map
	const sphere = ( column, row ) => {

		const theta = row * Math.PI / ROWS, phi = column * 2 * Math.PI / COLS - Math.PI;
		return [ Math.sin( theta ) * Math.cos( phi ), Math.sin( theta ) * Math.sin( phi ), Math.cos( theta ) ];

	};

	const lat = [];

	for ( let row = 0; row < ROWS; row ++ ) for ( let column = 0; column < COLS; column ++ ) {

		const direction = sphere( column + 0.5, row + 0.5 );

		lat.push( { i: column, j: row, direction, sun: isSun( direction ), omega: 2 * Math.PI / COLS * ( Math.cos( row * Math.PI / ROWS ) - Math.cos( ( row + 1 ) * Math.PI / ROWS ) ), stretch: stretch( sphere, column + 0.5, row + 0.5 ) } );

	}

	// what the narration says of them
	const range = ( texels, key ) => Math.max( ...texels.map( ( texel ) => texel[ key ] ) ) / ( key === 'stretch' ? 1 : Math.min( ...texels.map( ( texel ) => texel[ key ] ) ) );
	const wide = ( texels ) => {

		const lit = texels.filter( ( texel ) => texel.sun ), span = ( key ) => Math.max( ...lit.map( ( texel ) => texel[ key ] ) ) - Math.min( ...lit.map( ( texel ) => texel[ key ] ) ) + 1;
		return span( 'i' ) / span( 'j' );

	};

	for ( const texels of [ octa, lat ] ) if ( Math.abs( texels.reduce( ( sum, texel ) => sum + texel.omega, 0 ) - 4 * Math.PI ) > 0.02 ) throw new Error( 'octahedral-environment-maps: a map does not cover every direction once.' );

	if ( range( octa, 'omega' ) >= range( lat, 'omega' ) || range( octa, 'stretch' ) * 2 > range( lat, 'stretch' ) ) throw new Error( 'octahedral-environment-maps: the octahedral map is not far less stretched.' );
	if ( wide( lat ) < 2.5 || wide( octa ) > 1.5 ) throw new Error( 'octahedral-environment-maps: the sun is not stretched in one map and round in the other.' );
	if ( AX * AY < 200 ) throw new Error( 'octahedral-environment-maps: the atlas does not hold hundreds.' );

	console.log( `octahedral-environment-maps: texel solid angle, largest over smallest: octahedral ${ range( octa, 'omega' ).toFixed( 2 ) }, latitude and longitude ${ range( lat, 'omega' ).toFixed( 2 ) }. Largest stretch: ${ range( octa, 'stretch' ).toFixed( 2 ) } and ${ range( lat, 'stretch' ).toFixed( 2 ) }. The sun is ${ wide( octa ).toFixed( 2 ) } and ${ wide( lat ).toFixed( 2 ) } times as wide as tall.` );

	// the octahedral map, with what is around it in the oblique view
	const sun = norm( SUN ), on = lift( [ sun[ 0 ] / ( Math.abs( sun[ 0 ] ) + Math.abs( sun[ 1 ] ) + Math.abs( sun[ 2 ] ) ), sun[ 1 ] / ( Math.abs( sun[ 0 ] ) + Math.abs( sun[ 1 ] ) + Math.abs( sun[ 2 ] ) ) ] );
	const far = solid( sun.map( ( c ) => c * 1.02 ) );

	if ( view( sun )[ 2 ] < 0.2 ) throw new Error( 'octahedral-environment-maps: the sun is behind the octahedron.' );

	d.add(
		circle( CX, CY, R, { id: 'ball', fill: 'none', stroke: C.dim, sw: 4, dash: '4 14' } ),
		group( 'oct', [
			pieces.map( ( piece ) => `<polygon id="${ piece.id }" points="${ piece.folded }" fill="${ piece.fill }" stroke="${ piece.fill }" stroke-width="1" />` ),
			rect( CX - HALF, CY - HALF, 2 * HALF, 2 * HALF, { id: 'frame', stroke: C.ink, sw: 6 } ),
		] ),
		group( 'ray', [
			`<line x1="${ CX }" y1="${ CY }" x2="${ far[ 0 ].toFixed( 1 ) }" y2="${ far[ 1 ].toFixed( 1 ) }" stroke="${ C.ground }" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 14" />`,
			circle( ...solid( on ), 12, { fill: C.ground } ),
			circle( ...far, 26, { fill: '#fff6b8', stroke: '#ffc24d', sw: 8 } ),
		] ),
	);

	// the cube map: a cross of six faces, each texel the environment along centre + a · right + b · down
	const X = [ 1, 0, 0 ], Y = [ 0, 1, 0 ], Z = [ 0, 0, 1 ], minus = ( v ) => v.map( ( c ) => - c );
	const cube = [
		[ 0, 1, minus( X ), minus( Y ), minus( Z ) ], [ 1, 1, minus( Y ), X, minus( Z ) ], [ 2, 1, X, Y, minus( Z ) ], [ 3, 1, Y, minus( X ), minus( Z ) ],
		[ 1, 0, Z, X, minus( Y ) ], [ 1, 2, minus( Z ), X, Y ],
	];

	d.add( group( 'cube', cube.map( ( [ column, row, centre, right, down ] ) => group( null, [
		Array.from( { length: K * K }, ( _, k ) => {

			const a = ( k % K + 0.5 ) * 2 / K - 1, b = ( Math.floor( k / K ) + 0.5 ) * 2 / K - 1, fill = environment( norm( centre.map( ( c, i ) => c + a * right[ i ] + b * down[ i ] ) ) );
			return rect( LEFT + column * FACE + ( k % K ) * FACE / K, TOP + row * FACE + Math.floor( k / K ) * FACE / K, FACE / K, FACE / K, { fill, stroke: fill, sw: 1 } );

		} ),
		rect( LEFT + column * FACE, TOP + row * FACE, FACE, FACE, { stroke: C.ink, sw: 6 } ),
	], { cls: 'face' } ) ) ) );

	const note = ( id, x, y, label, fill ) => group( id, [
		rect( x - 16, y - 54, label.length * 31 + 32, 76, { fill: C.ground, rx: 10 } ),
		text( x, y, label, { size: 50, weight: 700, fill } ),
	] );

	d.add(
		note( 'render', 570, 560, 'render × 6', C.ink ), note( 'filter', 570, 650, 'filter × 6', C.ink ), note( 'pack', 570, 1040, 'no atlas', C.warn ),
		note( 'one', 400, 1166, '1 texture', C.sun ),
	);

	// the latitude and longitude map, and the names of the two
	const smear = lat.filter( ( texel ) => texel.sun ), rows = Math.max( ...smear.map( ( texel ) => texel.j ) ) + 1;

	d.add(
		group( 'lat', [
			lat.map( ( texel ) => rect( LX + texel.i * CELL, LY + texel.j * CELL, CELL, CELL, { fill: environment( texel.direction ), stroke: environment( texel.direction ), sw: 1 } ) ),
			rect( LX, LY, COLS * CELL, ROWS * CELL, { stroke: C.ink, sw: 6 } ),
			rect( LX, LY, COLS * CELL, rows * CELL, { stroke: C.warn, sw: 8 } ),
			note( 'stretched', LX + 30, LY + ROWS * CELL - 40, 'stretched at the pole', C.warn ),
		] ),
		group( 'names', [
			text( 450, 530, 'octahedral', { size: 54, weight: 700, fill: C.sun } ),
			text( 450, 600, 'a round sun', { size: 46, weight: 700 } ),
			text( 450, 740, 'latitude, longitude', { size: 46, weight: 700 } ),
		] ),
	);

	// the atlas: the map itself is its first square, and the others are a sky in a diamond and a ground in the corners
	const random = mulberry32( 5 );

	d.add( group( 'atlas', Array.from( { length: AX * AY }, ( _, k ) => {

		const x = ATLAS[ 0 ] + ( k % AX ) * PITCH, y = ATLAS[ 1 ] + Math.floor( k / AX ) * PITCH, h = TILE / 2, dark = random() * 0.6, a = random() * 6.28, r = 3 + random() * 9;

		return k === 0 ? '' : group( null, [
			rect( x, y, TILE, TILE, { fill: mix( '#a8824e', '#2a2118', dark ) } ),
			polygon( [[ x + h, y ], [ x + TILE, y + h ], [ x + h, y + TILE ], [ x, y + h ]], { fill: mix( '#7db4f2', '#1b2f52', dark ) } ),
			circle( x + h + r * Math.cos( a ), y + h + r * Math.sin( a ), 6, { fill: mix( '#fff6b8', '#8a7a4a', dark ) } ),
		], { cls: 'tile' } );

	} ) ) );

	const faces = d.cue( 'That is six faces' ), same = d.cue( 'The same unfolding' ), map = d.cue( 'Map each direction' ), lay = d.cue( 'lay the top half' ), fold = d.cue( 'fold the bottom half' ), one = d.cue( 'One ordinary texture' ), less = d.cue( 'with far less' ), hundreds = d.cue( 'Hundreds of' );

	tl.set( '#oct', { scale: 1, x: 0, y: 0, svgOrigin: `${ CX } ${ CY }` }, 0 ); // the origin is set once
	tl.set( '#cube, #render, #filter, #pack, #one, #ball, #ray, #lat, #names, .tile', { opacity: 0 }, 0 );

	// six pictures
	tl.to( '#oct', { opacity: 0, duration: 0.3 }, 0.4 );
	tl.to( '#cube', { opacity: 1, duration: 0.4 }, 0.6 );
	tl.to( '#render', { opacity: 1, duration: 0.3 }, faces );
	tl.to( '#filter', { opacity: 1, duration: 0.3 }, d.cue( 'six to filter' ) );
	tl.to( '#pack', { opacity: 1, duration: 0.3 }, d.cue( 'you cannot pack' ) );

	// the environment on an octahedron
	tl.to( '#cube, #render, #filter, #pack', { opacity: 0, duration: 0.3 }, same - 0.3 );
	tl.set( '#frame', { opacity: 0 }, same );

	for ( const piece of pieces ) tl.set( '#' + piece.id, { attr: { points: piece.solid } }, same );

	tl.to( '#oct, #ball', { opacity: 1, duration: 0.4 }, same + 0.05 );
	tl.to( '#ray', { opacity: 1, duration: 0.3 }, map );

	// flat from above, and the bottom half folded out
	tl.to( '#ray, #ball', { opacity: 0, duration: 0.3 }, lay - 0.2 );

	for ( const piece of pieces ) tl.to( '#' + piece.id, { attr: { points: piece.above }, duration: 1, ease: 'power2.inOut' }, lay );
	for ( const piece of pieces ) if ( ! piece.top ) tl.to( '#' + piece.id, { attr: { points: piece.folded }, duration: 1.2, ease: 'power2.inOut' }, fold );

	tl.to( '#frame, #one', { opacity: 1, duration: 0.3 }, one );

	// beside a latitude and longitude map
	tl.to( '#one', { opacity: 0, duration: 0.3 }, less - 0.3 );
	tl.to( '#oct', { scale: SMALL.scale, x: SMALL.x - CX, y: SMALL.y - CY, duration: 0.5, ease: 'power2.inOut' }, less - 0.2 );
	tl.to( '#lat, #names', { opacity: 1, duration: 0.3 }, less + 0.2 );

	// an atlas of them
	tl.to( '#lat, #names', { opacity: 0, duration: 0.3 }, hundreds - 0.3 );
	tl.to( '#oct', { scale: TILE / ( 2 * HALF ), x: ATLAS[ 0 ] + TILE / 2 - CX, y: ATLAS[ 1 ] + TILE / 2 - CY, duration: 0.5, ease: 'power2.inOut' }, hundreds - 0.1 );
	tl.to( '.tile', { opacity: 1, duration: 0.15, stagger: 0.9 / ( AX * AY ) }, hundreds + 0.3 );

	// back to the first picture
	tl.to( '.tile', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#oct', { scale: 1, x: 0, y: 0, duration: 0.5, ease: 'power2.inOut' }, d.end + 0.1 );

}
