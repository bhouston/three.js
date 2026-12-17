// A four by four matrix as a grid of sixteen cells in three regions (the three by three that rotates and scales, the
// fourth column that translates, the fourth row), and beside it a flat shape that the matrix of the grid really moves:
// every corner is a point ( x, y, 0, 1 ) multiplied by it. The chain is the matrix multiplied by itself. For the fourth row,
// square frames at five depths are multiplied by a matrix whose last row copies depth into w, and then divided by w.

import { AREA, C, circle, group, line, path, rect, text } from '../shared/draw.js';

const GRID = { x: 90, y: 610, w: 116, h: 90 };
const S0 = [ 640, 1110 ], U = 100; // the origin of the scene, and a unit in pixels
const SHAPE = [[ 0, 0 ], [ 0.4, 0 ], [ 0.4, 0.9 ], [ 1, 0.9 ], [ 1, 1.4 ], [ 0, 1.4 ]];
const HERO = { deg: 25, s: 0.8, tx: 2, ty: 1.8 }, FIXED = { ...HERO, tx: 0, ty: 0 }, IDENTITY = { deg: 0, s: 1, tx: 0, ty: 0 };
const TUNNEL = { cx: 785, cy: 840, half: 200, depths: [ 1, 2, 3, 4, 5 ] };

const f = ( v ) => v.toFixed( 1 );
const two = ( v ) => + v.toFixed( 2 ) + 0; // no minus zero

// The matrix of a turn about z by `deg`, a scale by `s` and a move by ( tx, ty ), as rows.
function matrix( { deg, s, tx, ty } ) {

	const c = s * Math.cos( deg * Math.PI / 180 ), n = s * Math.sin( deg * Math.PI / 180 );

	return [[ c, - n, 0, tx ], [ n, c, 0, ty ], [ 0, 0, s, 0 ], [ 0, 0, 0, 1 ]];

}

const apply = ( m, p ) => m.map( ( row ) => row[ 0 ] * p[ 0 ] + row[ 1 ] * p[ 1 ] + row[ 2 ] * p[ 2 ] + row[ 3 ] * p[ 3 ] );
const multiply = ( a, b ) => a.map( ( row ) => [ 0, 1, 2, 3 ].map( ( j ) => row[ 0 ] * b[ 0 ][ j ] + row[ 1 ] * b[ 1 ][ j ] + row[ 2 ] * b[ 2 ][ j ] + row[ 3 ] * b[ 3 ][ j ] ) );
const screen = ( [ x, y ] ) => [ S0[ 0 ] + U * x, S0[ 1 ] - U * y ];
const outline = ( m ) => 'M ' + SHAPE.map( ( [ x, y ] ) => screen( apply( m, [ x, y, 0, 1 ] ) ) ).map( ( [ x, y ] ) => `${ f( x ) } ${ f( y ) }` ).join( ' L ' ) + ' Z';
const mix = ( a, b, k ) => ( { deg: a.deg + ( b.deg - a.deg ) * k, s: a.s + ( b.s - a.s ) * k, tx: a.tx + ( b.tx - a.tx ) * k, ty: a.ty + ( b.ty - a.ty ) * k } );

export default function ( d ) {

	const { tl } = d, M = matrix( HERO ), M2 = multiply( M, M ), M3 = multiply( M2, M ), moved = screen( apply( M, [ 0, 0, 0, 1 ] ) );

	// the claims
	if ( apply( matrix( FIXED ), [ 0, 0, 0, 1 ] ).some( ( v, i ) => v !== [ 0, 0, 0, 1 ][ i ] ) ) throw new Error( 'matrix-4x4: without the fourth column the origin does not stay.' );
	if ( apply( M, [ 0, 0, 0, 1 ] )[ 0 ] !== HERO.tx || apply( M, [ 0, 0, 0, 1 ] )[ 1 ] !== HERO.ty ) throw new Error( 'matrix-4x4: the fourth column does not move the origin.' );

	const up = [ 0, 2, 0, 0 ], turned = apply( M, up ), unmoved = apply( matrix( FIXED ), up );

	if ( turned.some( ( v, i ) => v !== unmoved[ i ] ) || turned[ 3 ] !== 0 || turned[ 0 ] === up[ 0 ] ) throw new Error( 'matrix-4x4: a direction, with a zero, is not rotated without being moved.' );

	for ( const [ x, y ] of SHAPE ) {

		const once = apply( M, [ x, y, 0, 1 ] ), twice = apply( M, once ), chained = apply( M2, [ x, y, 0, 1 ] );

		if ( chained.some( ( v, i ) => Math.abs( v - twice[ i ] ) > 1e-12 ) ) throw new Error( 'matrix-4x4: the chain is not one matrix.' );

		for ( const m of [ M, M2, M3 ] ) {

			const [ px, py ] = screen( apply( m, [ x, y, 0, 1 ] ) );

			if ( px < 570 || px > AREA.right || py < AREA.y || py > AREA.bottom ) throw new Error( 'matrix-4x4: the chain leaves the picture.' );

		}

	}

	// the frames: a corner ( 1, 1, depth, 1 ) through a matrix whose last row is ( 0, 0, 1, 0 ), and then divided by w
	const P = [[ 1, 0, 0, 0 ], [ 0, 1, 0, 0 ], [ 0, 0, 1, 0 ], [ 0, 0, 1, 0 ]];
	const frames = TUNNEL.depths.map( ( depth ) => {

		const [ x, , , w ] = apply( P, [ 1, 1, depth, 1 ] );

		if ( w !== depth ) throw new Error( 'matrix-4x4: the last row does not copy depth into the fourth coordinate.' );

		return { before: x * TUNNEL.half, after: x / w * TUNNEL.half };

	} );

	if ( frames.some( ( frame, i ) => i > 0 && ( frame.before !== frames[ 0 ].before || frame.after >= frames[ i - 1 ].after ) ) ) throw new Error( 'matrix-4x4: dividing does not shrink what is far.' );

	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 46, weight: 700, mono: true, anchor: 'middle', ...opts } );
	const marker = ( id, fill ) => `<marker id="${ id }" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ fill }" /></marker>`;
	const region = ( i, j ) => i === 3 ? 'row' : j === 3 ? 'tra' : 'rot', colors = { rot: C.bounce, tra: C.sun, row: C.good };
	const plate = ( id, j, i, columns, rows ) => rect( GRID.x + j * GRID.w + 3, GRID.y + i * GRID.h + 3, columns * GRID.w - 6, rows * GRID.h - 6, { id, stroke: colors[ id ], sw: 6, rx: 12 } );

	// the grid, a group a region
	const cells = { rot: [], tra: [], row: [] };

	M.forEach( ( row, i ) => row.forEach( ( value, j ) => cells[ region( i, j ) ].push(
		rect( GRID.x + j * GRID.w + 7, GRID.y + i * GRID.h + 9, GRID.w - 14, GRID.h - 18, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ),
		label( GRID.x + ( j + 0.5 ) * GRID.w, GRID.y + ( i + 0.5 ) * GRID.h + 13, two( value ), { id: `c${ i }${ j }`, size: 34, fill: colors[ region( i, j ) ] } ),
	) ) );

	d.add(
		`<defs>${ marker( 'ms', C.sun ) }${ marker( 'mg', C.good ) }</defs>`,
		group( 'grid', [
			group( 'grot', [ cells.rot, plate( 'rot', 0, 0, 3, 3 ) ] ),
			group( 'gtra', [ cells.tra, plate( 'tra', 3, 0, 1, 3 ) ] ),
			group( 'grow', [ cells.row, plate( 'row', 0, 3, 4, 1 ) ] ),
		] ),
		group( 'point', [ text( 322, 1060, 'point', { size: 42, weight: 700, anchor: 'middle', fill: C.dim } ), label( 322, 1124, [ '(x, y, z, ', [ '1', C.sun ], ')' ] ) ] ),
		group( 'dir', [ text( 322, 1060, 'direction', { size: 42, weight: 700, anchor: 'middle', fill: C.dim } ), label( 322, 1124, [ '(x, y, z, ', [ '0', C.good ], ')' ] ) ] ),
	);

	// the shape: where it starts, where the matrix puts it, and the same matrix applied again and again
	const start = screen( up ), end = screen( turned );

	d.add( group( 'scene', [
		path( outline( matrix( IDENTITY ) ), { stroke: C.dim, sw: 4, dash: '12 12' } ),
		[ M2, M3 ].map( ( m, i ) => path( outline( m ), { id: 'kid' + i, fill: C.bounce, 'fill-opacity': 0.2, stroke: C.bounce, sw: 5 } ) ),
		path( outline( M ), { id: 'shape', fill: C.bounce, 'fill-opacity': 0.4, stroke: C.bounce, sw: 6 } ),
		`<line id="move" x1="${ S0[ 0 ] }" y1="${ S0[ 1 ] }" x2="${ f( moved[ 0 ] ) }" y2="${ f( moved[ 1 ] ) }" stroke="${ C.sun }" stroke-width="8" stroke-linecap="round" marker-end="url(#ms)" />`,
		line( ...S0, ...start, { id: 'd0', stroke: C.ink, sw: 8 } ),
		`<line id="d1" x1="${ S0[ 0 ] }" y1="${ S0[ 1 ] }" x2="${ f( end[ 0 ] ) }" y2="${ f( end[ 1 ] ) }" stroke="${ C.good }" stroke-width="9" stroke-linecap="round" marker-end="url(#mg)" />`,
		circle( ...S0, 13, { id: 'origin', fill: C.ink } ),
		text( S0[ 0 ] + 30, S0[ 1 ] + 62, 'origin', { id: 'lorigin', size: 40, weight: 700 } ),
	] ) );

	const { cx, cy, half } = TUNNEL;

	d.add( group( 'tunnel', [
		[[ - 1, - 1 ], [ 1, - 1 ], [ 1, 1 ], [ - 1, 1 ]].map( ( [ sx, sy ], i ) => `<line id="rail${ i }" x1="${ cx + sx * half }" y1="${ cy + sy * half }" x2="${ cx + sx * half }" y2="${ cy + sy * half }" stroke="${ C.dim }" stroke-width="4" />` ),
		frames.map( ( frame, i ) => rect( cx - frame.before, cy - frame.before, frame.before * 2, frame.before * 2, { id: 'frame' + i, stroke: C.ink, sw: 6 } ) ),
		label( cx, cy + half + 90, 'w = depth', { id: 'copy', fill: C.good } ),
		label( cx, cy + half + 90, 'x ÷ w, y ÷ w', { id: 'divide', fill: C.good } ),
	] ) );

	// From one matrix to another, through the matrices between: a turn is not a straight path on the screen.
	function morph( from, to, at, until, pieces = 6 ) {

		const duration = ( until - at ) / pieces, go = { duration, ease: 'none' };

		for ( let k = 0; k < pieces; k ++ ) {

			const m0 = matrix( mix( from, to, k / pieces ) ), m = matrix( mix( from, to, ( k + 1 ) / pieces ) ), t = at + k * duration, [ x2, y2 ] = screen( apply( m, [ 0, 0, 0, 1 ] ) );

			tl.to( '#shape', { attr: { d: outline( m ) }, ...go }, t );
			tl.to( '#move', { attr: { x2, y2 }, ...go }, t );

			for ( const [ i, j ] of [[ 0, 0 ], [ 0, 1 ], [ 1, 0 ], [ 1, 1 ], [ 2, 2 ], [ 0, 3 ], [ 1, 3 ]] ) if ( two( m0[ i ][ j ] ) !== two( m[ i ][ j ] ) ) tl.count( `#c${ i }${ j }`, t, two( m0[ i ][ j ] ), two( m[ i ][ j ] ), { duration, step: 0.01, ease: 'none' } );

		}

		// an arrow of no length is not drawn
		if ( to.tx === 0 && to.ty === 0 ) tl.to( '#move', { opacity: 0, duration: duration }, until - duration );
		if ( from.tx === 0 && from.ty === 0 && ( to.tx !== 0 || to.ty !== 0 ) ) tl.to( '#move', { opacity: 1, duration: duration }, at );

	}

	const rotate = d.cue( 'rotate and scale' ), scale = d.cue( 'scale, but' ), cannot = d.cue( 'but it cannot' ), origin = d.cue( 'the origin always' ), fourth = d.cue( 'adds a fourth' );
	const column = d.cue( 'a fourth column' ), one = d.cue( 'one matrix multiply' ), chain = d.cue( 'Chain them' ), extra = d.cue( 'The extra row' ), copy = d.cue( 'copy depth' );
	const divide = d.cue( 'Divide by it' ), directions = d.cue( 'Directions set' );

	tl.set( '#point, #dir, #kid0, #kid1, #d0, #d1, #lorigin, #tunnel, #copy, #divide', { opacity: 0 }, 0 );

	// three by three: it turns and scales about the origin, and that is all
	tl.to( '#gtra, #grow', { opacity: 0.15, duration: 0.3 }, 0.5 );
	morph( HERO, FIXED, 0.5, 1.1, 2 );
	morph( FIXED, { ...FIXED, deg: - 15 }, rotate, rotate + 0.6 );
	morph( { ...FIXED, deg: - 15 }, { ...FIXED, deg: - 15, s: 1.2 }, scale, scale + 0.45, 2 );
	morph( { ...FIXED, deg: - 15, s: 1.2 }, FIXED, cannot + 0.1, cannot + 0.8 );
	tl.to( '#lorigin', { opacity: 1, duration: 0.3 }, origin );
	tl.pulse( '#origin', origin + 0.2, { amount: 1.8 } );
	tl.to( '#lorigin', { opacity: 0, duration: 0.3 }, fourth - 0.3 );

	// the fourth coordinate, and the column it makes room for
	tl.to( '#gtra, #grow', { opacity: 1, duration: 0.3 }, fourth );
	tl.to( '#point', { opacity: 1, duration: 0.3 }, d.cue( 'set to one' ) - 0.2 );
	tl.pulse( '#tra', column, { amount: 1.08 } );
	morph( FIXED, HERO, d.cue( 'can hold' ), d.cue( 'can hold' ) + 1, 2 );
	morph( HERO, IDENTITY, one - 0.1, one + 0.6 );
	morph( IDENTITY, HERO, d.cue( 'rotates, scales' ), d.cue( 'single step' ) + 0.4, 10 );

	// the same matrix, again and again
	tl.to( '#kid0', { opacity: 1, duration: 0.3 }, chain + 0.2 );
	tl.to( '#kid1', { opacity: 1, duration: 0.3 }, d.cue( 'a whole hierarchy' ) );
	tl.pulse( '#grid', d.cue( 'collapses' ) + 0.3, { amount: 1.05 } );

	// the fourth row: depth into w, and a division
	tl.to( '#scene, #point', { opacity: 0, duration: 0.3 }, extra - 0.2 );
	morph( HERO, IDENTITY, extra - 0.2, extra + 0.3, 3 );
	tl.to( '#grot, #gtra', { opacity: 0.25, duration: 0.3 }, extra );
	tl.to( '#tunnel', { opacity: 1, duration: 0.3 }, extra + 0.2 );
	tl.pulse( '#row', extra + 0.2, { amount: 1.05 } );
	tl.count( '#c32', copy, 0, 1, { duration: 0.3 } );
	tl.count( '#c33', copy, 1, 0, { duration: 0.3 } );
	tl.to( '#copy', { opacity: 1, duration: 0.3 }, copy + 0.2 );
	tl.to( '#copy', { opacity: 0, duration: 0.2 }, divide );
	tl.to( '#divide', { opacity: 1, duration: 0.3 }, divide + 0.2 );

	frames.forEach( ( frame, i ) => tl.to( '#frame' + i, { attr: { x: cx - frame.after, y: cy - frame.after, width: frame.after * 2, height: frame.after * 2 }, duration: 1.2, ease: 'power2.inOut' }, divide + 0.2 ) );
	[[ - 1, - 1 ], [ 1, - 1 ], [ 1, 1 ], [ - 1, 1 ]].forEach( ( [ sx, sy ], i ) => tl.to( '#rail' + i, { attr: { x2: cx + sx * frames.at( - 1 ).after, y2: cy + sy * frames.at( - 1 ).after }, duration: 1.2, ease: 'power2.inOut' }, divide + 0.2 ) );

	// a direction: the same matrix, and a zero
	tl.to( '#tunnel', { opacity: 0, duration: 0.3 }, directions - 0.3 );
	tl.set( '#kid0, #kid1', { opacity: 0 }, directions - 0.3 );
	tl.count( '#c32', directions - 0.3, 1, 0, { duration: 0.3 } );
	tl.count( '#c33', directions - 0.3, 0, 1, { duration: 0.3 } );
	morph( IDENTITY, HERO, directions - 0.3, directions + 0.2, 3 );
	tl.to( '#grot, #gtra, #scene', { opacity: 1, duration: 0.3 }, directions );
	tl.to( '#dir', { opacity: 1, duration: 0.3 }, d.cue( 'set it to zero' ) );
	tl.to( '#d0', { opacity: 1, duration: 0.3 }, d.cue( 'set it to zero' ) );
	tl.to( '#d1', { opacity: 1, duration: 0.3 }, d.cue( 'they rotate' ) );

	// back to the first picture
	tl.to( '#dir, #d0, #d1', { opacity: 0, duration: 0.3 }, d.end - 0.4 );

}
