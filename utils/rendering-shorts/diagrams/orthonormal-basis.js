// A sheet seen from the side, with a frame riding on it: the tangent T along the surface, the normal N out of it and the
// bitangent B toward the viewer, drawn foreshortened. T and N are computed from the curve wherever the frame is. Then one
// vector is measured in the frame, as three dot products, and built back from them. The frame is checked to be orthonormal.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const L = 280; // a unit, in pixels
const DEPTH = [ - 0.5, 0.42 ]; // where a unit toward the viewer goes on the screen
const HOME = 470, FAR = 640, PIECE = 20; // the frame rides from x = HOME to FAR and back, tweened in straight pieces
const V = [ 0.8, 0.36, 0.48 ]; // the vector, in the frame: along T, B and N

const height = ( x ) => 850 - 90 * Math.cos( ( x - 540 ) * Math.PI / 560 ); // the curve, on the screen
const slope = ( x ) => 90 * Math.PI / 560 * Math.sin( ( x - 540 ) * Math.PI / 560 );

const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const screen = ( [ x, y, z ] ) => [ x + z * DEPTH[ 0 ], - y + z * DEPTH[ 1 ] ]; // y is up in the world and down on the screen
const f = ( v ) => v.toFixed( 1 );

// The frame at x: where it sits and its axes, in the world.
function frame( x ) {

	const s = - slope( x ), length = Math.hypot( 1, s ), T = [ 1 / length, s / length, 0 ], N = [ - s / length, 1 / length, 0 ], B = cross( T, N );

	for ( const [ a, b ] of [[ T, N ], [ T, B ], [ N, B ]] ) if ( Math.abs( dot( a, b ) ) > 1e-12 ) throw new Error( 'orthonormal-basis: two axes are not perpendicular.' );
	for ( const a of [ T, N, B ] ) if ( Math.abs( dot( a, a ) - 1 ) > 1e-12 ) throw new Error( 'orthonormal-basis: an axis is not of length one.' );

	return { o: [ x, height( x ) ], T, B, N };

}

export default function ( d ) {

	const { tl } = d, home = frame( HOME ), [ ox, oy ] = home.o, axes = { T: C.warn, B: C.good, N: C.bounce };
	const at = ( v, k = 1 ) => {

		const [ x, y ] = screen( v ); return [ ox + L * k * x, oy + L * k * y ];

	}; // a vector of the world, drawn from the frame at home

	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 48, weight: 700, mono: true, anchor: 'middle', ...opts } );
	const named = ( v, far = 46 ) => {

		const [ x, y ] = screen( v ), length = Math.hypot( x, y ); return [ ox + ( L + far / length ) * x, oy + ( L + far / length ) * y + 16 ];

	}; // where the letter of an axis goes

	const marker = ( id, fill ) => `<marker id="${ id }" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ fill }" /></marker>`;
	const vector = ( id, tip, stroke, opts = '' ) => `<line id="${ id }" x1="${ ox }" y1="${ f( oy ) }" x2="${ f( tip[ 0 ] ) }" y2="${ f( tip[ 1 ] ) }" stroke="${ stroke }" stroke-width="9" stroke-linecap="round" marker-end="url(#m${ id })" ${ opts }/>`;

	// the vector in the world, and back in the frame
	const world = [ 0, 1, 2 ].map( ( i ) => V[ 0 ] * home.T[ i ] + V[ 1 ] * home.B[ i ] + V[ 2 ] * home.N[ i ] ), parts = { T: dot( world, home.T ), B: dot( world, home.B ), N: dot( world, home.N ) };

	if ( Math.abs( dot( world, world ) - 1 ) > 1e-9 || [ parts.T, parts.B, parts.N ].some( ( part, i ) => Math.abs( part - V[ i ] ) > 1e-12 ) ) throw new Error( 'orthonormal-basis: three dot products do not give the vector in the frame.' );

	// the sheet: the curve, swept away from and toward the viewer
	const xs = Array.from( { length: 27 }, ( _, i ) => 290 + i * 25 ), edge = ( k ) => xs.map( ( x ) => [ x + L * k * DEPTH[ 0 ], height( x ) + L * k * DEPTH[ 1 ] ] );
	const back = edge( - 0.35 ), front = edge( 1.35 ), middle = edge( 0 );

	d.add(
		`<defs>${ marker( 'mT', axes.T ) }${ marker( 'mB', axes.B ) }${ marker( 'mN', axes.N ) }${ marker( 'mv', C.sun ) }</defs>`,
		polygon( [ ...back, ...front.reverse() ], { fill: C.panel, stroke: C.faint, sw: 5, 'stroke-linejoin': 'round' } ),
		path( 'M ' + middle.map( ( [ x, y ] ) => `${ f( x ) } ${ f( y ) }` ).join( ' L ' ), { stroke: C.dim, sw: 5, dash: '4 16' } ),
	);

	// the marks of a parked frame: a right angle between each pair of axes, and the length of each
	const corner = ( a, b ) => path( 'M ' + [ at( a, 0.2 ), at( [ 0, 1, 2 ].map( ( i ) => a[ i ] + b[ i ] ), 0.2 ), at( b, 0.2 ) ].map( ( [ x, y ] ) => `${ f( x ) } ${ f( y ) }` ).join( ' L ' ), { stroke: C.ink, sw: 5 } );
	const one = ( a, dx, dy ) => {

		const [ x, y ] = at( a, 0.58 ); return label( x + dx, y + dy, '1', { size: 44, fill: C.ink } );

	};

	const tip = at( world ), legs = [ at( home.T, V[ 0 ] ) ];

	legs.push( [ legs[ 0 ][ 0 ] + L * V[ 1 ] * DEPTH[ 0 ], legs[ 0 ][ 1 ] + L * V[ 1 ] * DEPTH[ 1 ] ] );

	if ( Math.hypot( legs[ 1 ][ 0 ] + L * V[ 2 ] * screen( home.N )[ 0 ] - tip[ 0 ], legs[ 1 ][ 1 ] + L * V[ 2 ] * screen( home.N )[ 1 ] - tip[ 1 ] ) > 1e-9 ) throw new Error( 'orthonormal-basis: the three parts do not add up to the vector.' );

	d.add(
		group( 'marks', [ corner( home.T, home.N ), corner( home.T, home.B ), corner( home.N, home.B ) ] ),
		group( 'frame', [
			vector( 'T', at( home.T ), axes.T ), vector( 'N', at( home.N ), axes.N ), vector( 'B', at( home.B ), axes.B ),
			label( ...named( home.T ), 'T', { id: 'lT', fill: axes.T } ), label( ...named( home.N ), 'N', { id: 'lN', fill: axes.N } ), label( ...named( home.B ), 'B', { id: 'lB', fill: axes.B } ),
			circle( ox, oy, 13, { fill: C.ink } ),
		] ),
		group( 'ones', [ one( home.T, 6, 52 ), one( home.N, - 36, 14 ), one( home.B, - 30, - 6 ) ] ),
		group( 'legs', [
			line( ox, oy, ...legs[ 0 ], { stroke: axes.T, sw: 10, cls: 'leg', draw: true } ),
			line( ...legs[ 0 ], ...legs[ 1 ], { stroke: axes.B, sw: 10, cls: 'leg', draw: true } ),
			line( ...legs[ 1 ], ...tip, { stroke: axes.N, sw: 10, cls: 'leg', draw: true } ),
		] ),
		group( 'v', [ vector( 'v', tip, C.sun ), label( tip[ 0 ] + 44, tip[ 1 ] + 4, 'v', { fill: C.sun } ) ] ),
	);

	// under the sheet: the names of the axes, and then the vector in the frame, one dot product an axis
	const columns = [[ 'T', 'tangent' ], [ 'B', 'bitangent' ], [ 'N', 'normal' ]];

	d.add( columns.map( ( [ key, name ], i ) => {

		const x = 100 + i * 310, value = parts[ key ];

		return [
			label( x + 130, 1140, name, { id: 'name' + key, fill: axes[ key ], size: 50 } ),
			group( 'bar' + key, [
				label( x + 130, 1092, `v·${ key }`, { fill: axes[ key ] } ),
				rect( x, 1112, 260, 30, { fill: C.panel, stroke: C.faint, sw: 4 } ),
				rect( x, 1112, 260 * value, 30, { fill: axes[ key ] } ),
				label( x + 130, 1194, value.toFixed( 2 ), { fill: C.ink } ),
			], { cls: 'bar' } ),
		];

	} ) );

	const little = d.cue( 'To a little' ), sits = d.cue( 'that sits on' ), three = d.cue( 'Three axes' ), length = d.cue( 'Each has length' ), perpendicular = d.cue( 'each is perpendicular' );
	const because = d.cue( 'Because they are' ), moving = d.cue( 'moving a vector' ), back2 = d.cue( 'moving it back' );

	tl.set( '#v, #marks, #ones, #nameT, #nameB, #nameN, .bar', { opacity: 0 }, 0 );

	// a direction, and nothing yet to measure it against
	tl.to( '#v', { opacity: 1, duration: 0.3 }, d.cue( 'stores directions' ) );
	tl.to( '#frame', { opacity: 0.2, duration: 0.3 }, d.cue( 'stores directions' ) );
	tl.pulse( '#v', d.cue( 'relative to what' ) );
	tl.to( '#frame', { opacity: 1, duration: 0.3 }, little );
	tl.to( '#v', { opacity: 0, duration: 0.3 }, little + 0.6 );

	// the frame rides along the surface and back
	const stops = [];

	for ( let x = HOME; x <= FAR; x += PIECE ) stops.push( x );

	const ride = [ ...stops, ...stops.slice( 0, - 1 ).reverse() ].slice( 1 ), duration = ( three - 0.1 - sits ) / ride.length;

	ride.forEach( ( x, i ) => {

		const here = frame( x ), t = sits + i * duration, go = { duration, ease: 'none' }, tipOf = ( a ) => at( a ), [ lx, ly ] = named( here.T ), [ nx, ny ] = named( here.N );

		tl.to( '#frame', { x: here.o[ 0 ] - ox, y: here.o[ 1 ] - oy, ...go }, t );
		tl.to( '#T', { attr: { x2: tipOf( here.T )[ 0 ], y2: tipOf( here.T )[ 1 ] }, ...go }, t );
		tl.to( '#N', { attr: { x2: tipOf( here.N )[ 0 ], y2: tipOf( here.N )[ 1 ] }, ...go }, t );
		tl.to( '#lT', { attr: { x: lx, y: ly }, ...go }, t );
		tl.to( '#lN', { attr: { x: nx, y: ny }, ...go }, t );

	} );

	tl.pulse( '#lT, #lB, #lN', three, { amount: 1.4 } );
	tl.to( '#ones', { opacity: 1, duration: 0.3 }, length );
	tl.to( '#marks', { opacity: 1, duration: 0.3 }, perpendicular );

	for ( const [ key, name ] of columns ) tl.to( '#name' + key, { opacity: 1, duration: 0.3 }, d.cue( 'the ' + name ) );

	// the vector, in the frame and back
	tl.to( '#nameT, #nameB, #nameN, #ones, #marks', { opacity: 0, duration: 0.3 }, moving - 0.4 );
	tl.pulse( '#ones, #marks', because + 0.3, { amount: 1.06 } );
	tl.to( '#v', { opacity: 1, duration: 0.3 }, moving );
	tl.to( '.bar', { opacity: 1, duration: 0.3, stagger: 0.25 }, d.cue( 'three dot products' ) - 0.3 );
	tl.draw( '.leg', back2, { duration: 0.4, stagger: 0.4 } );

	// back to the first picture
	tl.to( '#v, #legs, .bar', { opacity: 0, duration: 0.4 }, d.end - 0.5 );

}
