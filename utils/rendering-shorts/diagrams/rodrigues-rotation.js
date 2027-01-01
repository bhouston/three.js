// A vector turned about an axis, in an orthographic view from a little above (Rodrigues 1840). The vector is split into
// the part along the axis and the part across it; the across part and the cross product of the axis with the vector span
// the circle that the tip rides on. The turned vector is the along part plus a cosine of the across part and a sine of
// the sideways part. It is computed by that formula and checked against the rotation matrix of the same axis and angle.

import { C, circle, group, path, rect, text, textWidth } from '../shared/draw.js';

const O = [ 520, 1050 ], U = 370; // where the vector starts, and a unit in pixels
const ELEVATION = 30; // of the camera, in degrees
const K = [ 0.1, 1, 0 ]; // the axis, before it is made of length one
const ALONG = 1, RADIUS = 0.9, START = 215; // the vector: how far along the axis, how far across, and where around it
const THETA = 130, PIECE = 10; // the turn of the first picture, and the turn of one straight piece of a tween

const rad = ( deg ) => deg * Math.PI / 180;
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const add = ( a, b, k = 1 ) => a.map( ( c, i ) => c + k * b[ i ] );
const scale = ( a, k ) => a.map( ( c ) => c * k );
const unit = ( v ) => scale( v, 1 / Math.hypot( ...v ) );
const f = ( v ) => v.toFixed( 1 );

// the camera: orthographic, looking down by ELEVATION
const UP = [ 0, Math.cos( rad( ELEVATION ) ), - Math.sin( rad( ELEVATION ) ) ];
const screen = ( p ) => [ O[ 0 ] + U * p[ 0 ], O[ 1 ] - U * dot( p, UP ) ];

// Rodrigues' rotation formula: v turned by `deg` about the unit axis k.
function rodrigues( v, k, deg ) {

	const c = Math.cos( rad( deg ) ), s = Math.sin( rad( deg ) );
	return add( add( scale( v, c ), cross( k, v ), s ), k, dot( k, v ) * ( 1 - c ) );

}

// The rotation matrix of an axis and an angle, as its rows.
function matrix( [ x, y, z ], deg ) {

	const c = Math.cos( rad( deg ) ), s = Math.sin( rad( deg ) ), t = 1 - c;

	return [
		[ t * x * x + c, t * x * y - s * z, t * x * z + s * y ],
		[ t * x * y + s * z, t * y * y + c, t * y * z - s * x ],
		[ t * x * z - s * y, t * y * z + s * x, t * z * z + c ],
	];

}

export default function ( d ) {

	const { tl } = d, k = unit( K );

	// the vector and its parts
	const out = unit( add( [ Math.cos( rad( START ) ), 0, - Math.sin( rad( START ) ) ], k, - dot( [ Math.cos( rad( START ) ), 0, - Math.sin( rad( START ) ) ], k ) ) );
	const v = add( scale( k, ALONG ), out, RADIUS ), along = scale( k, dot( v, k ) ), across = add( v, along, - 1 ), sideways = cross( k, v );
	const turned = ( deg ) => add( add( along, across, Math.cos( rad( deg ) ) ), sideways, Math.sin( rad( deg ) ) );

	if ( Math.abs( dot( across, k ) ) > 1e-12 || Math.abs( dot( sideways, k ) ) > 1e-12 || Math.abs( dot( sideways, across ) ) > 1e-12 ) throw new Error( 'rodrigues-rotation: the across and sideways parts are not at right angles to the axis and to each other.' );
	if ( Math.abs( Math.hypot( ...sideways ) - Math.hypot( ...across ) ) > 1e-12 ) throw new Error( 'rodrigues-rotation: the sideways part is not as long as the across part.' );

	for ( let deg = 0; deg <= 360; deg += 5 ) {

		const r = rodrigues( v, k, deg ), m = matrix( k, deg ), byMatrix = m.map( ( row ) => dot( row, v ) ), mixed = turned( deg );

		if ( Math.hypot( ...add( r, byMatrix, - 1 ) ) > 1e-12 ) throw new Error( 'rodrigues-rotation: the formula disagrees with the rotation matrix.' );
		if ( Math.hypot( ...add( r, mixed, - 1 ) ) > 1e-12 ) throw new Error( 'rodrigues-rotation: the along part plus the mix is not the formula.' );
		if ( Math.abs( dot( r, k ) - dot( v, k ) ) > 1e-12 ) throw new Error( 'rodrigues-rotation: the part along the axis moved.' );
		if ( Math.abs( Math.atan2( dot( add( r, along, - 1 ), sideways ), dot( add( r, along, - 1 ), across ) ) - rad( deg > 180 ? deg - 360 : deg ) ) > 1e-9 ) throw new Error( 'rodrigues-rotation: the across part did not turn by the angle.' );

		// a rotation matrix: its rows are of length one and at right angles, and it leaves the axis alone
		for ( let i = 0; i < 3; i ++ ) for ( let j = 0; j < 3; j ++ ) if ( Math.abs( dot( m[ i ], m[ j ] ) - ( i === j ? 1 : 0 ) ) > 1e-12 ) throw new Error( 'rodrigues-rotation: the matrix is not a rotation.' );
		if ( Math.hypot( ...add( m.map( ( row ) => dot( row, k ) ), k, - 1 ) ) > 1e-12 ) throw new Error( 'rodrigues-rotation: the matrix moves its axis.' );

	}

	// on the screen
	const center = screen( along ), tip0 = screen( v ), tipAt = ( deg ) => screen( turned( deg ) ), cosEnd = ( deg ) => screen( add( along, across, Math.cos( rad( deg ) ) ) );
	const sideTip = screen( add( along, sideways ) ), top = screen( scale( k, 1.85 ) ), foot = screen( scale( k, - 0.12 ) );
	const through = ( points ) => 'M ' + points.map( ( p ) => p.map( f ).join( ' ' ) ).join( ' L ' );
	const sweep = ( from, to ) => Array.from( { length: Math.round( ( to - from ) / 5 ) + 1 }, ( _, i ) => tipAt( from + i * 5 ) );

	const marker = ( id, fill ) => `<marker id="m${ id }" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ fill }" /></marker>`;
	const vector = ( id, [ x1, y1 ], [ x2, y2 ], stroke, sw = 9 ) => `<line id="${ id }" x1="${ f( x1 ) }" y1="${ f( y1 ) }" x2="${ f( x2 ) }" y2="${ f( y2 ) }" stroke="${ stroke }" stroke-width="${ sw }" stroke-linecap="round" marker-end="url(#m${ id })" />`;
	const bare = ( id, [ x1, y1 ], [ x2, y2 ], stroke ) => `<line id="${ id }" x1="${ f( x1 ) }" y1="${ f( y1 ) }" x2="${ f( x2 ) }" y2="${ f( y2 ) }" stroke="${ stroke }" stroke-width="8" stroke-linecap="round" stroke-dasharray="2 16" />`;
	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 46, weight: 700, ...opts } );
	const corner = [[ 0.2, 0 ], [ 0.2, 0.2 ], [ 0, 0.2 ]].map( ( [ a, b ] ) => screen( add( add( along, across, a ), sideways, b ) ) ); // the right angle mark

	d.add(
		`<defs>${ [[ 'axis', C.dim ], [ 'v', C.sun ], [ 'vr', C.sun ], [ 'along', C.bounce ], [ 'across', C.good ], [ 'ar', C.good ], [ 'side', C.warn ]].map( ( [ id, fill ] ) => marker( id, fill ) ).join( '' ) }</defs>`,
		path( through( sweep( 0, 360 ) ), { stroke: C.faint, sw: 5 } ),
		path( through( sweep( 0, 360 ) ), { id: 'ring', stroke: C.good, sw: 6, opacity: 0.7, draw: true } ),
		vector( 'axis', foot, top, C.dim, 6 ),
		label( top[ 0 ] + 30, top[ 1 ] + 40, 'axis', { fill: C.dim } ),
		path( through( sweep( 0, THETA ) ), { id: 'arc', stroke: C.sun, sw: 9, dash: '4 18' } ),
		group( 'gside', [
			path( through( corner ), { stroke: C.ink, sw: 5 } ),
			vector( 'side', center, sideTip, C.warn ),
		] ),
		group( 'gacross', [ vector( 'across', center, tip0, C.good ) ] ),
		group( 'galong', [ vector( 'along', O, center, C.bounce ) ] ),
		group( 'legs', [ bare( 'lc', center, cosEnd( THETA ), C.good ), bare( 'ls', cosEnd( THETA ), tipAt( THETA ), C.warn ) ] ),
		group( 'gar', [ vector( 'ar', center, tipAt( THETA ), C.good ) ] ),
		group( 'gv', [ vector( 'v', O, tip0, C.sun ), label( tip0[ 0 ] - 44, tip0[ 1 ] - 26, 'v', { fill: C.sun, anchor: 'middle', mono: true } ) ] ),
		group( 'gvr', [ vector( 'vr', O, tipAt( THETA ), C.sun ) ] ),
		label( tipAt( THETA )[ 0 ] + 40, tipAt( THETA )[ 1 ] - 30, 'v′', { id: 'lvr', fill: C.sun, anchor: 'middle', mono: true } ),
		circle( ...O, 12, { fill: C.ink } ),
		label( ( O[ 0 ] + center[ 0 ] ) / 2 + 26, ( O[ 1 ] + center[ 1 ] ) / 2 + 70, 'along', { id: 'lalong', fill: C.bounce } ),
		label( ( center[ 0 ] + tip0[ 0 ] ) / 2 + 24, ( center[ 1 ] + tip0[ 1 ] ) / 2 - 32, 'across', { id: 'lacross', fill: C.good, anchor: 'middle' } ),
		label( sideTip[ 0 ] + 34, sideTip[ 1 ] + 20, 'sideways', { id: 'lside', fill: C.warn } ),
	);

	// under the picture: the three terms of the formula, and then the matrix
	const terms = [[ 'cos·across', C.good ], [ 'sin·sideways', C.warn ], [ 'along', C.bounce ]], m = matrix( k, THETA );
	const widths = terms.map( ( [ name ] ) => textWidth( name, 36, true ) + 44 ), lefts = widths.map( ( _, i ) => 540 - ( widths[ 0 ] + widths[ 1 ] + widths[ 2 ] + 120 ) / 2 + widths.slice( 0, i ).reduce( ( sum, w ) => sum + w + 60, 0 ) );

	d.add(
		terms.map( ( [ name, fill ], i ) => group( 'term' + i, [
			i > 0 ? text( lefts[ i ] - 30, 1168, '+', { size: 54, weight: 700, anchor: 'middle' } ) : '',
			rect( lefts[ i ], 1106, widths[ i ], 90, { fill: C.panel, stroke: fill, sw: 5, rx: 12 } ),
			text( lefts[ i ] + widths[ i ] / 2, 1164, name, { size: 36, weight: 700, anchor: 'middle', fill, mono: true } ),
		], { cls: 'term' } ) ),
		group( 'matrix', [
			m.map( ( row, i ) => row.map( ( value, j ) => rect( 226 + j * 36, 1094 + i * 36, 30, 30, { fill: C.ink, opacity: 0.25 + 0.75 * Math.abs( value ), rx: 4 } ) ) ),
			text( 362, 1166, [ '× v = ', [ 'same v′', C.sun ]], { size: 58, weight: 700, mono: true } ),
		] ),
	);

	// the turned vector, its across part and the two legs of the mix go round the axis
	function spin( from, to, at, until ) {

		const count = Math.abs( to - from ) / PIECE, duration = ( until - at ) / count;

		for ( let i = 1; i <= count; i ++ ) {

			const deg = from + ( to - from ) * i / count, [ x2, y2 ] = tipAt( deg ), [ x1, y1 ] = cosEnd( deg ), t = at + ( i - 1 ) * duration, go = { duration, ease: 'none' };

			tl.to( '#vr, #ar', { attr: { x2, y2 }, ...go }, t );
			tl.to( '#lc', { attr: { x2: x1, y2: y1 }, ...go }, t );
			tl.to( '#ls', { attr: { x1, y1, x2, y2 }, ...go }, t );

		}

	}

	const split = d.cue( 'Split the vector' ), circleAt = d.cue( 'The part across it turns' ), crossed = d.cue( 'the cross product' ), mix = d.cue( 'Mix the across' ), back = d.cue( 'add back' ), written = d.cue( 'Write it out' );
	const fade = { duration: 0.3 };

	tl.set( '#galong, #gacross, #gside, #gar, #legs, #lalong, #lacross, #lside, .term, #matrix', { opacity: 0 }, 0 );
	tl.set( '#gv', { opacity: 0.45 }, 0 );

	// the vector goes on round the axis, back to where it started
	tl.to( '#arc, #lvr', { opacity: 0, ...fade }, 0.5 );
	spin( THETA, 360, 0.7, split - 0.3 );
	tl.to( '#gv', { opacity: 1, ...fade }, split - 0.3 );
	tl.to( '#gvr', { opacity: 0, duration: 0.1 }, split - 0.1 );
	tl.set( '#vr, #ar', { attr: { x2: tip0[ 0 ], y2: tip0[ 1 ] } }, split );

	// its two parts
	tl.to( '#galong, #lalong', { opacity: 1, ...fade }, d.cue( 'the part along the axis' ) );
	tl.to( '#gacross, #lacross', { opacity: 1, ...fade }, d.cue( 'the part across it' ) );
	tl.pulse( '#lalong', d.cue( 'doesn\'t move' ), { amount: 1.25 } );

	// the across part goes round a circle, and the cross product is a quarter of the way round it
	tl.to( '#gar', { opacity: 1, ...fade }, circleAt );
	tl.draw( '#ring', circleAt + 0.4, { duration: crossed - circleAt - 0.6, ease: 'none' } );
	spin( 0, 360, circleAt + 0.4, crossed - 0.2 );
	tl.set( '#vr, #ar', { attr: { x2: tip0[ 0 ], y2: tip0[ 1 ] } }, crossed - 0.15 );
	tl.to( '#gside', { opacity: 1, ...fade }, crossed );
	tl.to( '#lside', { opacity: 1, ...fade }, d.cue( 'which way is sideways' ) );

	// the mix
	tl.to( '#lalong, #lacross, #lside', { opacity: 0, ...fade }, mix - 0.3 );
	tl.to( '#legs', { opacity: 1, ...fade }, mix );
	tl.to( '#term0', { opacity: 1, ...fade }, d.cue( 'the across part and' ) );
	tl.to( '#term1', { opacity: 1, ...fade }, d.cue( 'the sideways part' ) );
	spin( 0, THETA, mix + 0.4, back - 0.3 );
	tl.to( '#arc', { opacity: 1, ...fade }, back - 0.3 );

	// and the along part
	tl.to( '#term2', { opacity: 1, ...fade }, back );
	tl.pulse( '#galong', back + 0.3, { amount: 1.06 } );
	tl.to( '#gvr, #lvr', { opacity: 1, ...fade }, d.cue( 'you\'re done' ) - 0.3 );
	tl.pulse( '.term', d.cue( 'Rodrigues\'' ), { amount: 1.06 } );

	// the same, as a matrix
	tl.to( '.term', { opacity: 0, ...fade }, written - 0.3 );
	tl.to( '#matrix', { opacity: 1, ...fade }, written );

	// back to the first picture
	tl.to( '#galong, #gacross, #gside, #gar, #legs, #ring, #matrix', { opacity: 0, duration: 0.4 }, d.end - 0.5 );
	tl.to( '#gv', { opacity: 0.45, duration: 0.4 }, d.end - 0.5 );

}
