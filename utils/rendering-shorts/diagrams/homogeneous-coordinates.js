// Homogeneous coordinates, drawn one dimension down: a flat shape of ( x, y ) is lifted to the plane w = 1 of a space
// ( x, y, w ), in an oblique projection. A three by three matrix of that space keeps its origin, on the floor w = 0, and
// yet its third column shears the space, which slides the plane w = 1 along itself: a translation. Every corner drawn is
// the matrix times ( x, y, w ). A direction is a point of the floor, which the shear does not move. Last, from the side:
// bars of one width at w = 1, 2 and 3 are divided by w, which carries them along lines through the origin to w = 1.

import { C, circle, group, line, path, polygon, text } from '../shared/draw.js';

const OX = 307, OY = 1150, U = 290, SKEW = 0.3, RISE = 0.55, H = 400; // the oblique projection
const PLANE = { x0: - 0.5, x1: 1.7, y0: - 0.25, y1: 1.45 };
const SHAPE = [[ 0, 0 ], [ 0.55, 0 ], [ 0.55, 0.22 ], [ 0.22, 0.22 ], [ 0.22, 0.7 ], [ 0, 0.7 ]];
const DIR = [ 0.9, 0, 0 ]; // a direction: w is zero

const FLAT = { deg: 0, s: 1, tx: 0, ty: 0, h: 0 }, LIFTED = { ...FLAT, h: 1 }, MOVED = { ...LIFTED, tx: 0.65, ty: 0.25 };
const HERO = { ...MOVED, deg: 20, s: 0.85 }, TURNED = { ...HERO, deg: 60 }, AWAY = { ...TURNED, tx: 1.15, ty: 0.7 };

const SIDE = { x: 540, y: 1150, w: 185, half: 270 }; // the side view: the origin, a unit of w and half a bar, in pixels

const f = ( v ) => v.toFixed( 1 );

// The matrix of a turn by `deg`, a scale by `s` and a move by ( tx, ty ), as rows: the move is its third column.
function matrix( { deg, s, tx, ty } ) {

	const c = s * Math.cos( deg * Math.PI / 180 ), n = s * Math.sin( deg * Math.PI / 180 );

	return [[ c, - n, tx ], [ n, c, ty ], [ 0, 0, 1 ]];

}

const apply = ( m, p ) => m.map( ( row ) => row[ 0 ] * p[ 0 ] + row[ 1 ] * p[ 1 ] + row[ 2 ] * p[ 2 ] );
const multiply = ( a, b ) => a.map( ( row ) => [ 0, 1, 2 ].map( ( j ) => row[ 0 ] * b[ 0 ][ j ] + row[ 1 ] * b[ 1 ][ j ] + row[ 2 ] * b[ 2 ][ j ] ) );
const P = ( [ x, y, w ] ) => [ OX + U * ( x + SKEW * y ), OY - U * RISE * y - H * w ];
const join = ( points ) => 'M ' + points.map( ( [ x, y ] ) => `${ f( x ) } ${ f( y ) }` ).join( ' L ' ) + ' Z';
const corners = ( m, h ) => SHAPE.map( ( [ x, y ] ) => apply( m, [ x, y, h ] ) );
const mix = ( a, b, k ) => Object.fromEntries( Object.keys( a ).map( ( key ) => [ key, a[ key ] + ( b[ key ] - a[ key ] ) * k ] ) );

export default function ( d ) {

	const { tl } = d, M = matrix( HERO ), M2 = multiply( M, M ), M3 = multiply( M2, M );

	// the claims
	for ( const state of [ FLAT, { ...FLAT, deg: 30 }, { ...FLAT, deg: 30, s: 1.3 }, HERO, AWAY ] ) if ( apply( matrix( state ), [ 0, 0, 0 ] ).some( ( v ) => v !== 0 ) ) throw new Error( 'homogeneous-coordinates: the origin does not stay put.' );

	const moved = apply( matrix( MOVED ), [ 0.3, 0.4, 1 ] );

	if ( Math.abs( moved[ 0 ] - 0.3 - MOVED.tx ) > 1e-12 || Math.abs( moved[ 1 ] - 0.4 - MOVED.ty ) > 1e-12 || moved[ 2 ] !== 1 ) throw new Error( 'homogeneous-coordinates: with w = 1, the third column is not a translation.' );

	for ( const [ x, y ] of SHAPE ) if ( apply( M2, [ x, y, 1 ] ).some( ( v, i ) => Math.abs( v - apply( M, apply( M, [ x, y, 1 ] ) )[ i ] ) > 1e-12 ) ) throw new Error( 'homogeneous-coordinates: the chain is not one matrix.' );

	const turned = apply( matrix( TURNED ), DIR ), away = apply( matrix( AWAY ), DIR ), before = apply( M, DIR );

	if ( turned.some( ( v, i ) => v !== away[ i ] ) || turned[ 2 ] !== 0 || Math.abs( turned[ 0 ] - before[ 0 ] ) < 0.1 ) throw new Error( 'homogeneous-coordinates: a direction is not turned without being moved.' );

	for ( const [ m, h ] of [[ matrix( { ...FLAT, deg: 30, s: 1.3 } ), 0 ], [ M, 1 ], [ M2, 1 ], [ M3, 1 ], [ matrix( AWAY ), 1 ]] ) for ( const [ x, y ] of corners( m, h ) ) {

		if ( x < PLANE.x0 || x > PLANE.x1 || y < PLANE.y0 || y > PLANE.y1 ) throw new Error( 'homogeneous-coordinates: the shape leaves its plane.' );

	}

	// the side view: ( x, w ) divided by w
	const bars = [ 1, 2, 3 ].map( ( w ) => ( { w, half: SIDE.half / w } ) );

	if ( bars.some( ( bar, i ) => i > 0 && bar.half >= bars[ i - 1 ].half ) ) throw new Error( 'homogeneous-coordinates: dividing by w does not shrink what is far.' );

	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 44, weight: 700, mono: true, ...opts } );
	const marker = ( id, fill ) => `<marker id="${ id }" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ fill }" /></marker>`;
	const quad = ( w ) => [[ PLANE.x0, PLANE.y0 ], [ PLANE.x1, PLANE.y0 ], [ PLANE.x1, PLANE.y1 ], [ PLANE.x0, PLANE.y1 ]].map( ( [ x, y ] ) => P( [ x, y, w ] ) );
	const outline = ( state ) => join( corners( matrix( state ), state.h ).map( P ) );
	const O = P( [ 0, 0, 0 ] ), top = P( [ 0, 0, 1 ] ), tip = P( apply( M, [ 0, 0, 1 ] ) ), arrow = P( before );

	d.add(
		`<defs>${ marker( 'mg', C.good ) }</defs>`,
		text( 540, 472, 'drawn one dimension down', { id: 'note', size: 38, anchor: 'middle', fill: C.dim } ),
		group( 'main', [
			polygon( quad( 0 ), { fill: C.panel, stroke: C.edge, sw: 5, 'stroke-linejoin': 'round' } ),
			label( ...P( [ 1.6, 1.2, 0 ] ), 'w = 0', { id: 'w0', anchor: 'end', fill: C.dim } ),
			group( 'axis', [
				line( ...O, ...top, { stroke: C.dim, sw: 5, dash: '12 12' } ),
				`<line id="lean" x1="${ f( O[ 0 ] ) }" y1="${ f( O[ 1 ] ) }" x2="${ f( tip[ 0 ] ) }" y2="${ f( tip[ 1 ] ) }" stroke="${ C.sun }" stroke-width="7" stroke-linecap="round" />`,
			] ),
			group( 'dir', [
				`<line id="d1" x1="${ f( O[ 0 ] ) }" y1="${ f( O[ 1 ] ) }" x2="${ f( arrow[ 0 ] ) }" y2="${ f( arrow[ 1 ] ) }" stroke="${ C.good }" stroke-width="9" stroke-linecap="round" marker-end="url(#mg)" />`,
				label( O[ 0 ] + 290, O[ 1 ] - 6, 'direction', { fill: C.good, mono: false } ),
			] ),
			group( 'lift', [
				polygon( quad( 1 ), { fill: C.panel, 'fill-opacity': 0.72, stroke: C.edge, sw: 5, 'stroke-linejoin': 'round' } ),
				label( ...P( [ - 0.42, 1.2, 1 ] ), 'w = 1', { fill: C.ink } ),
				path( outline( LIFTED ), { id: 'ghost', stroke: C.dim, sw: 4, dash: '10 10' } ),
			] ),
			[ M2, M3 ].map( ( m, i ) => path( join( corners( m, 1 ).map( P ) ), { id: 'kid' + i, fill: C.sun, 'fill-opacity': 0.18, stroke: C.sun, sw: 5 } ) ),
			path( outline( HERO ), { id: 'shape', fill: C.sun, 'fill-opacity': 0.4, stroke: C.sun, sw: 6 } ),
			circle( ...O, 13, { id: 'origin', fill: C.ink } ),
			label( O[ 0 ] - 22, O[ 1 ] + 14, 'origin', { id: 'lorigin', anchor: 'end', mono: false } ),
		] ),
	);

	const { x, y, w, half } = SIDE, level = ( k ) => y - k * w, colors = [ C.ink, C.sun, C.bounce ];

	d.add( group( 'side', [
		bars.map( ( bar ) => [ line( 90, level( bar.w ), 990, level( bar.w ), { stroke: C.edge, sw: 4 } ), label( 96, level( bar.w ) - 18, 'w = ' + bar.w, { size: 40, fill: C.dim } ) ] ),
		[ - 1, 1 ].map( ( side ) => bars.slice( 1 ).map( ( bar, i ) => line( x, y, x + side * half, level( bar.w ), { stroke: colors[ i + 1 ], sw: 4, dash: '10 10' } ) ) ),
		bars.map( ( bar, i ) => `<line id="bar${ i }" x1="${ x - half }" y1="${ level( bar.w ) }" x2="${ x + half }" y2="${ level( bar.w ) }" stroke="${ colors[ i ] }" stroke-width="16" />` ),
		circle( x, y, 13, { fill: C.ink } ),
		label( 850, 1120, 'x ÷ w', { id: 'divide', size: 54, anchor: 'middle', fill: C.good } ),
	] ) );

	// From one state to another, through the states between: a turn is not a straight path on the screen.
	function morph( from, to, at, until, pieces = 5 ) {

		const duration = ( until - at ) / pieces;

		for ( let k = 1; k <= pieces; k ++ ) {

			const state = mix( from, to, k / pieces ), m = matrix( state ), t = at + ( k - 1 ) * duration, go = { duration, ease: 'none' };
			const [ ax, ay ] = P( apply( m, [ 0, 0, 1 ] ) ), [ dx, dy ] = P( apply( m, DIR ) );

			tl.to( '#shape', { attr: { d: outline( state ) }, ...go }, t );
			tl.to( '#lean', { attr: { x2: ax, y2: ay }, ...go }, t );
			tl.to( '#d1', { attr: { x2: dx, y2: dy }, ...go }, t );

		}

	}

	const show = ( id, at ) => tl.to( id, { opacity: 1, duration: 0.3 }, at ), hide = ( id, at ) => tl.to( id, { opacity: 0, duration: 0.3 }, at );
	const three = d.cue( 'Because a three' ), rotate = d.cue( 'rotate and scale' ), scale = d.cue( 'scale, but' ), origin = d.cue( 'the origin always' ), add = d.cue( 'Add a fourth' );
	const translation = d.cue( 'translation becomes' ), every = d.cue( 'Now every' ), chain = d.cue( 'a whole chain' ), zero = d.cue( 'Set w to zero' ), rotates = d.cue( 'it rotates' );
	const longer = d.cue( 'but translation no longer' ), perspective = d.cue( 'And perspective' ), divide = d.cue( 'divide by it' );

	tl.set( '#kid0, #kid1, #dir, #lorigin, #side, #divide', { opacity: 0 }, 0 );

	// flat: a matrix turns and scales about the origin, and that is all
	hide( '#lift, #axis, #w0', three - 0.3 );
	morph( HERO, FLAT, three - 0.3, three + 0.5 );
	morph( FLAT, { ...FLAT, deg: 30 }, rotate, rotate + 0.6 );
	morph( { ...FLAT, deg: 30 }, { ...FLAT, deg: 30, s: 1.3 }, scale, scale + 0.4, 2 );
	show( '#lorigin', origin );
	tl.pulse( '#origin', origin + 0.2, { amount: 1.8 } );
	morph( { ...FLAT, deg: 30, s: 1.3 }, FLAT, origin + 0.6, add - 0.1 );
	hide( '#lorigin', add );

	// lifted to w = 1, where the third column moves it
	show( '#lift, #axis, #w0', add + 0.2 );
	morph( FLAT, LIFTED, d.cue( 'w, set' ), d.cue( 'one, and' ) + 0.2, 1 );
	morph( LIFTED, MOVED, translation, translation + 1.3, 1 );
	tl.pulse( '#origin', translation + 1.3, { amount: 1.6 } );

	// every transform, and a chain of them
	morph( MOVED, HERO, every + 0.2, every + 1.2 );
	show( '#kid0', chain + 0.2 );
	show( '#kid1', chain + 0.7 );

	// a direction: on the floor, where the shear moves nothing
	hide( '#kid0, #kid1', zero - 0.2 );
	show( '#dir', zero + 0.2 );
	tl.pulse( '#w0', zero + 0.4, { amount: 1.25 } );
	morph( HERO, TURNED, rotates, rotates + 0.6 );
	morph( TURNED, AWAY, longer + 0.1, longer + 1.3, 1 );

	// from the side: divided by w
	hide( '#main', perspective - 0.3 );
	show( '#side', perspective );
	morph( AWAY, HERO, perspective + 0.3, perspective + 0.5, 1 );
	tl.set( '#dir', { opacity: 0 }, perspective + 0.3 );
	show( '#divide', divide );
	bars.forEach( ( bar, i ) => tl.to( '#bar' + i, { attr: { x1: x - bar.half, x2: x + bar.half, y1: level( 1 ), y2: level( 1 ) }, duration: 1.2, ease: 'power2.inOut' }, divide + 0.2 ) );

	// back to the first picture
	hide( '#side', d.end - 0.5 );
	show( '#main', d.end - 0.2 );

}
