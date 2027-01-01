// The octahedral encoding of a unit vector (Meyer et al. 2010). A sphere with an octahedron inside it, in an oblique
// view: a direction is divided by the sum of its absolute components, which puts it on the octahedron. The view turns
// to straight above, where the top four faces are a diamond in a square, and the bottom four fold out into the
// corners. Then the direction moves and its point in the square follows. The encoding, its decoding, the round trip
// and the solid angle of every cell of the square are computed.

import { C, circle, group, path, polygon, rect, text } from '../shared/draw.js';

const AZ = 20 * Math.PI / 180, EL = 24 * Math.PI / 180; // the view: turned about the up axis, and looking down
const CX = 300, CY = 800, R = 200; // the sphere of the first picture
const ZOOM = 1.4, MOVE = [ 240, - 30 ]; // and how it is drawn while it is alone
const SX = 770, SY = 800, H = 200; // the square: its middle and half its side
const M = 10; // cells across the square, in the last picture
const STEPS = 20; // straight pieces of the path of the direction, each way
const FROM = [ 0.45, - 0.55, 0.7 ], TO = [ 0.5, - 0.75, - 0.45 ]; // the direction, and where it goes

const sign = ( v ) => v < 0 ? - 1 : 1;

function norm( v ) {

	const length = Math.hypot( ...v );
	return v.map( ( c ) => c / length );

}

// A direction as a point of the square [ -1, 1 ]²: z is up.
function encode( [ x, y, z ] ) {

	const sum = Math.abs( x ) + Math.abs( y ) + Math.abs( z ), u = x / sum, v = y / sum;
	return z >= 0 ? [ u, v ] : [ ( 1 - Math.abs( v ) ) * sign( u ), ( 1 - Math.abs( u ) ) * sign( v ) ];

}

// The point of the octahedron that a point of the square is.
function lift( [ u, v ] ) {

	const z = 1 - Math.abs( u ) - Math.abs( v );
	return z >= 0 ? [ u, v, z ] : [ ( 1 - Math.abs( v ) ) * sign( u ), ( 1 - Math.abs( u ) ) * sign( v ), z ];

}

const decode = ( uv ) => norm( lift( uv ) );

// Where a point is seen, and how much it faces the viewer.
function view( [ x, y, z ] ) {

	const xr = x * Math.cos( AZ ) - y * Math.sin( AZ ), yr = x * Math.sin( AZ ) + y * Math.cos( AZ );
	return [ xr, - ( z * Math.cos( EL ) + yr * Math.sin( EL ) ), z * Math.sin( EL ) - yr * Math.cos( EL ) ];

}

const at = ( p ) => [ CX + R * view( p )[ 0 ], CY + R * view( p )[ 1 ] ]; // in the oblique view
const above = ( [ x, y ] ) => [ CX + R * x, CY - R * y ]; // from straight above, in the place of the sphere
const square = ( [ u, v ] ) => [ SX + H * u, SY - H * v ];
const zoomed = ( [ x, y ] ) => [ CX + MOVE[ 0 ] + ZOOM * ( x - CX ), CY + MOVE[ 1 ] + ZOOM * ( y - CY ) ];
const points = ( list ) => list.map( ( [ x, y ] ) => `${ x.toFixed( 1 ) },${ y.toFixed( 1 ) }` ).join( ' ' );
const number = ( v ) => ( v < 0 ? '' : '\u200b' ) + v.toFixed( 2 ).replace( '-', '−' ); // never a plain number: a timeline would drop its last zero

function mix( a, b, t ) {

	return '#' + [ 1, 3, 5 ].map( ( i ) => Math.round( parseInt( a.slice( i, i + 2 ), 16 ) * ( 1 - t ) + parseInt( b.slice( i, i + 2 ), 16 ) * t ).toString( 16 ).padStart( 2, '0' ) ).join( '' );

}

function slerp( a, b, t ) {

	const angle = Math.acos( a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ] ), ka = Math.sin( ( 1 - t ) * angle ) / Math.sin( angle ), kb = Math.sin( t * angle ) / Math.sin( angle );
	return a.map( ( c, i ) => c * ka + b[ i ] * kb );

}

export default function ( d ) {

	const { tl } = d, n0 = norm( FROM ), n1 = norm( TO ), uv0 = encode( n0 ), p0 = lift( uv0 );

	// the round trip, over the whole sphere
	for ( let i = 0; i < 4000; i ++ ) {

		const z = 1 - 2 * ( i + 0.5 ) / 4000, r = Math.sqrt( 1 - z * z ), phi = i * 2.399963, n = [ r * Math.cos( phi ), r * Math.sin( phi ), z ], back = decode( encode( n ) );

		if ( Math.hypot( back[ 0 ] - n[ 0 ], back[ 1 ] - n[ 1 ], back[ 2 ] - n[ 2 ] ) > 1e-12 ) throw new Error( 'octahedral-normals: a direction does not come back from the square.' );

	}

	if ( Math.abs( Math.abs( p0[ 0 ] ) + Math.abs( p0[ 1 ] ) + Math.abs( p0[ 2 ] ) - 1 ) > 1e-12 ) throw new Error( 'octahedral-normals: the divided direction is not on the octahedron.' );

	// the solid angle of each cell of the square: the area of a piece of the octahedron at p is seen under 1 / |p|³ of it
	const SUB = 16, cells = [];

	for ( let j = 0; j < M; j ++ ) for ( let i = 0; i < M; i ++ ) {

		let omega = 0;

		for ( let b = 0; b < SUB; b ++ ) for ( let a = 0; a < SUB; a ++ ) omega += ( 2 / M / SUB ) ** 2 / Math.hypot( ...lift( [ - 1 + 2 * ( i + ( a + 0.5 ) / SUB ) / M, - 1 + 2 * ( j + ( b + 0.5 ) / SUB ) / M ] ) ) ** 3;

		cells.push( { uv: [ - 1 + 2 * ( i + 0.5 ) / M, - 1 + 2 * ( j + 0.5 ) / M ], omega } );

	}

	const whole = cells.reduce( ( sum, cell ) => sum + cell.omega, 0 ), spread = Math.max( ...cells.map( ( cell ) => cell.omega ) ) / Math.min( ...cells.map( ( cell ) => cell.omega ) );

	if ( Math.abs( whole - 4 * Math.PI ) > 0.02 ) throw new Error( 'octahedral-normals: the cells do not cover the sphere once.' );
	if ( spread > 3 * Math.sqrt( 3 ) ) throw new Error( `octahedral-normals: the largest cell is ${ spread.toFixed( 1 ) } times the smallest.` );

	console.log( `octahedral-normals: the largest of ${ M * M } cells covers ${ spread.toFixed( 2 ) } times the solid angle of the smallest (a row of a latitude and longitude map of ${ M } rows: ${ ( Math.sin( Math.PI / M ) / ( 1 - Math.cos( Math.PI / M ) ) ).toFixed( 2 ) }).` );

	// the eight faces, hidden ones first: in the oblique view, from above, and folded
	const faces = [];

	for ( const sz of [ - 1, 1 ] ) for ( const sy of [ - 1, 1 ] ) for ( const sx of [ - 1, 1 ] ) {

		const facing = view( [ sx, sy, sz ] )[ 2 ] / Math.sqrt( 3 );

		faces.push( {
			top: sz > 0, facing, id: `f${ faces.length }`,
			fill: mix( C.ground, sz > 0 ? C.sun : C.bounce, 0.5 + 0.4 * Math.max( 0, facing ) ),
			solid: points( [[ sx, 0, 0 ], [ 0, sy, 0 ], [ 0, 0, sz ]].map( at ) ),
			flat: points( [[ sx, 0 ], [ 0, sy ], [ 0, 0 ]].map( above ) ),
			folded: points( [[ sx, 0 ], [ 0, sy ], sz > 0 ? [ 0, 0 ] : [ sx, sy ] ].map( above ) ),
			inSquare: [[ sx, 0 ], [ 0, sy ], sz > 0 ? [ 0, 0 ] : [ sx, sy ] ].map( square ),
		} );

	}

	faces.sort( ( a, b ) => a.facing - b.facing );

	const tip = at( n0 ), on = at( p0 ), flat = above( p0 ), spot = square( uv0 );
	const dots = cells.map( ( cell ) => decode( cell.uv ) ).filter( ( n ) => view( n )[ 2 ] > 0.08 );

	d.add( group( 'g3', [
		circle( CX, CY, R, { id: 'sphere', fill: C.panel, stroke: C.dim, sw: 4 } ),
		rect( CX - R, CY - R, 2 * R, 2 * R, { id: 'outline', stroke: C.ink, sw: 5 } ),
		group( 'solid', faces.map( ( face ) => `<polygon id="${ face.id }" class="${ face.top ? 'upper' : 'lower' }" points="${ face.solid }" fill="${ face.fill }" stroke="${ C.ink }" stroke-width="4" stroke-linejoin="round" />` ) ),
		group( 'sdots', dots.map( ( n ) => circle( ...at( n ), 7, { fill: C.ink } ) ) ),
		`<defs><marker id="mn" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ C.ink }" /></marker></defs>`,
		`<line id="arrow" x1="${ CX }" y1="${ CY }" x2="${ tip[ 0 ].toFixed( 1 ) }" y2="${ tip[ 1 ].toFixed( 1 ) }" stroke="${ C.ink }" stroke-width="7" stroke-linecap="round" marker-end="url(#mn)" />`,
		circle( ...on, 11, { id: 'pdot', fill: C.good, stroke: C.ground, sw: 4 } ),
	] ) );

	// the square
	d.add( group( 'sq', [
		faces.map( ( face ) => polygon( face.inSquare, { fill: mix( C.ground, face.top ? C.sun : C.bounce, 0.7 ), stroke: C.ink, sw: 4, 'stroke-linejoin': 'round' } ) ),
		rect( SX - H, SY - H, 2 * H, 2 * H, { stroke: C.ink, sw: 5 } ),
		group( 'qdots', cells.map( ( cell ) => circle( ...square( cell.uv ), 7, { fill: C.ground } ) ) ),
		circle( ...spot, 13, { id: 'sqdot', fill: C.good, stroke: C.ground, sw: 4 } ),
	] ) );

	// the numbers under each, and which way it goes
	const readout = ( id, x, rows ) => group( id, [
		rect( x, 1030, 400, 165, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		rows.map( ( [ name, value, fill ], i ) => [
			text( x + 110, 1082 + ( 3 - rows.length ) * 25 + i * 50, name, { size: 44, weight: 700, mono: true, fill } ),
			text( x + 300, 1082 + ( 3 - rows.length ) * 25 + i * 50, number( value ), { id: 'v' + name, size: 44, weight: 700, mono: true, anchor: 'end' } ),
		] ),
	] );

	const way = ( id, from, to, fill ) => group( id, [ path( `M ${ from } 800 H ${ to } M ${ to + Math.sign( from - to ) * 16 } 782 L ${ to } 800 L ${ to + Math.sign( from - to ) * 16 } 818`, { stroke: fill, sw: 7 } ) ] );

	d.add(
		readout( 'left', CX - 200, [[ 'x', n0[ 0 ], C.dim ], [ 'y', n0[ 1 ], C.dim ], [ 'z', n0[ 2 ], C.dim ]] ),
		readout( 'right', SX - 200, [[ 'u', uv0[ 0 ], C.good ], [ 'v', uv0[ 1 ], C.good ]] ),
		way( 'encode', 512, 558, C.ink ), way( 'decode', 558, 512, C.good ),
	);

	// under the sphere while it is alone: its three numbers, the two that replace them, the division, and the halves
	const strip = ( id, values, fill ) => group( id, values.map( ( [ name, value ], i ) => {

		const w = ( 900 - ( values.length - 1 ) * 30 ) / values.length, x = 90 + i * ( w + 30 );

		return [
			rect( x, 1096, w, 96, { fill: C.panel, stroke: fill, sw: 4, rx: 14 } ),
			text( x + w / 2, 1162, `${ name } ${ number( value ) }`, { size: 50, weight: 700, mono: true, anchor: 'middle', fill } ),
		];

	} ) );

	const chip = ( id, x, label, fill ) => group( id, [
		rect( x, 1112, 64, 64, { fill, stroke: C.ink, sw: 4 } ),
		text( x + 84, 1162, label, { size: 48, weight: 700 } ),
	] );

	const mid = zoomed( [ ( CX + tip[ 0 ] ) / 2, ( CY + tip[ 1 ] ) / 2 ] );

	d.add(
		strip( 'xyz', [[ 'x', n0[ 0 ] ], [ 'y', n0[ 1 ] ], [ 'z', n0[ 2 ] ]], C.ink ),
		strip( 'uv', [[ 'u', uv0[ 0 ] ], [ 'v', uv0[ 1 ] ]], C.good ),
		group( 'divide', [
			rect( 150, 1096, 780, 96, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
			text( 540, 1162, 'n ÷ ( |x| + |y| + |z| )', { size: 50, weight: 700, mono: true, anchor: 'middle' } ),
		] ),
		chip( 'upper-name', 100, 'top half', mix( C.ground, C.sun, 0.8 ) ),
		chip( 'lower-name', 520, 'bottom half', mix( C.ground, C.bounce, 0.8 ) ),
		group( 'unit', [
			rect( mid[ 0 ] + 34, mid[ 1 ] - 20, 250, 68, { fill: C.ground, rx: 10 } ),
			text( mid[ 0 ] + 54, mid[ 1 ] + 30, 'length 1', { size: 48, weight: 700 } ),
		] ),
	);

	const why = d.cue( 'So why store three' ), packs = d.cue( 'Octahedral encoding' ), project = d.cue( 'Project the direction' ), dividing = d.cue( 'by dividing' ), look = d.cue( 'Look down' ), diamond = d.cue( 'the top half' ), fold = d.cue( 'Fold the four' ), any = d.cue( 'Now any direction' ), decoding = d.cue( 'Decoding needs' ), precision = d.cue( 'and precision' );

	tl.set( '#g3', { scale: 1, x: 0, y: 0, svgOrigin: `${ CX } ${ CY }` }, 0 ); // the origin is set once
	tl.set( '#xyz, #uv, #divide, #upper-name, #lower-name, #unit, #outline, #sdots, #qdots, #decode', { opacity: 0 }, 0 );

	// the direction alone: three numbers, of length one
	tl.to( '#sq, #left, #right, #solid, #pdot, #encode', { opacity: 0, duration: 0.3 }, 0.4 );
	tl.to( '#g3', { scale: ZOOM, x: MOVE[ 0 ], y: MOVE[ 1 ], duration: 0.6, ease: 'power2.inOut' }, 0.5 );
	tl.to( '#xyz', { opacity: 1, duration: 0.3 }, 0.9 );
	tl.to( '#unit', { opacity: 1, duration: 0.3 }, d.cue( 'its length is always one' ) );
	tl.pulse( '#xyz', why, { amount: 1.05 } );
	tl.to( '#xyz', { opacity: 0, duration: 0.3 }, packs + 0.5 );
	tl.to( '#uv', { opacity: 1, duration: 0.3 }, packs + 0.8 );

	// onto the octahedron
	tl.to( '#unit', { opacity: 0, duration: 0.3 }, project - 0.3 );
	tl.to( '#solid', { opacity: 1, duration: 0.4 }, project );
	tl.to( '#uv', { opacity: 0, duration: 0.3 }, dividing - 0.3 );
	tl.to( '#divide, #pdot', { opacity: 1, duration: 0.3 }, dividing );

	// from above: a diamond in a square
	tl.to( '#divide, #arrow, #sphere', { opacity: 0, duration: 0.3 }, look - 0.2 );

	for ( const face of faces ) tl.to( '#' + face.id, { attr: { points: face.flat }, duration: 1, ease: 'power2.inOut' }, look );

	tl.to( '#pdot', { attr: { cx: flat[ 0 ], cy: flat[ 1 ] }, duration: 1, ease: 'power2.inOut' }, look );
	tl.to( '#upper-name', { opacity: 1, duration: 0.3 }, diamond );
	tl.to( '#outline', { opacity: 1, duration: 0.3 }, d.cue( 'inside a square' ) );

	// the bottom faces, out from under it
	tl.to( '#lower-name', { opacity: 1, duration: 0.3 }, fold );

	faces.filter( ( face ) => ! face.top ).forEach( ( face, i ) => tl.to( '#' + face.id, { attr: { points: face.folded }, duration: 0.9, ease: 'power2.inOut' }, fold + 0.3 + i * 0.35 ) );

	// both pictures again, and the direction moves
	tl.to( '#g3, #upper-name, #lower-name', { opacity: 0, duration: 0.3 }, any - 0.35 );
	tl.set( '#g3', { scale: 1, x: 0, y: 0 }, any );
	tl.set( '#outline', { opacity: 0 }, any );
	tl.set( '#arrow, #sphere', { opacity: 1 }, any );
	tl.set( '#pdot', { attr: { cx: on[ 0 ], cy: on[ 1 ] } }, any );

	for ( const face of faces ) tl.set( '#' + face.id, { attr: { points: face.solid } }, any );

	tl.to( '#g3, #sq, #left, #right, #encode', { opacity: 1, duration: 0.4 }, any + 0.05 );

	const start = any + 0.6, piece = ( decoding - 0.2 - start ) / ( 2 * STEPS );

	if ( piece <= 0 ) throw new Error( 'octahedral-normals: no time to move the direction.' );

	for ( let k = 1; k <= 2 * STEPS; k ++ ) {

		const n = slerp( n0, n1, ( k <= STEPS ? k : 2 * STEPS - k ) / STEPS ), uv = encode( n ), end = at( n ), p = at( lift( uv ) ), s = square( uv ), t = start + ( k - 1 ) * piece, go = { duration: piece, ease: 'none' };

		if ( view( n )[ 2 ] < 0.08 ) throw new Error( 'octahedral-normals: the direction goes behind the sphere.' );

		tl.to( '#arrow', { attr: { x2: + end[ 0 ].toFixed( 1 ), y2: + end[ 1 ].toFixed( 1 ) }, ...go }, t );
		tl.to( '#pdot', { attr: { cx: + p[ 0 ].toFixed( 1 ), cy: + p[ 1 ].toFixed( 1 ) }, ...go }, t );
		tl.to( '#sqdot', { attr: { cx: + s[ 0 ].toFixed( 1 ), cy: + s[ 1 ].toFixed( 1 ) }, ...go }, t );

		[ 'x', 'y', 'z' ].forEach( ( name, i ) => tl.set( '#v' + name, { textContent: number( n[ i ] ) }, t + piece ) );
		[ 'u', 'v' ].forEach( ( name, i ) => tl.set( '#v' + name, { textContent: number( uv[ i ] ) }, t + piece ) );

	}

	if ( encode( n1 ).every( ( c ) => Math.abs( c ) < 1 ) === false || n1[ 2 ] >= 0 ) throw new Error( 'octahedral-normals: the direction does not reach the bottom half.' );

	// back from the square
	tl.to( '#encode', { opacity: 0, duration: 0.2 }, decoding - 0.1 );
	tl.to( '#decode', { opacity: 1, duration: 0.2 }, decoding );
	tl.pulse( '#sqdot', decoding, { amount: 1.6 } );
	tl.pulse( '#left', decoding + 0.5, { amount: 1.06 } );

	// cells of the square, on the sphere
	tl.to( '#arrow, #pdot, #sqdot, #left, #right, #decode', { opacity: 0, duration: 0.3 }, precision - 0.2 );
	tl.to( '#solid', { opacity: 0.25, duration: 0.3 }, precision - 0.2 );
	tl.to( '#sdots, #qdots', { opacity: 1, duration: 0.4 }, precision );

	// back to the first picture
	tl.to( '#sdots, #qdots', { opacity: 0, duration: 0.3 }, d.end - 0.45 );
	tl.to( '#arrow, #pdot, #sqdot, #left, #right, #solid, #encode', { opacity: 1, duration: 0.4 }, d.end - 0.4 );

}
