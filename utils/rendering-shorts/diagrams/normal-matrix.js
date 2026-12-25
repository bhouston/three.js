// A circle with its normals, stretched sideways into an ellipse by a matrix M. Each normal is drawn twice: M times the
// normal, which is not perpendicular to the stretched surface, and the inverse transpose of M times the normal, which is.
// Between, one slope with its normal is stretched the same way. All of it is computed from M, and the claims are checked.

import { C, group, line, path, polygon, text } from '../shared/draw.js';

const CX = 540, CY = 800, R = 150, LENGTH = 105; // the circle and the length of a normal, in pixels
const STRETCH = 2, COUNT = 12;
const RAMP = { x: 110, y: 1080, size: 440, normal: 280 };

const f = ( v ) => v.toFixed( 1 );
const apply = ( m, [ x, y ] ) => [ m[ 0 ][ 0 ] * x + m[ 0 ][ 1 ] * y, m[ 1 ][ 0 ] * x + m[ 1 ][ 1 ] * y ];
const unit = ( [ x, y ] ) => [ x / Math.hypot( x, y ), y / Math.hypot( x, y ) ];
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ];
const stretch = ( s ) => [[ s, 0 ], [ 0, 1 ]];

function inverseTranspose( [[ a, b ], [ c, e ]] ) {

	const det = a * e - b * c;

	return [[ e / det, - c / det ], [ - b / det, a / det ]];

}

// A normal of the circle, stretched by s: where it starts and where it ends on the screen, by M or by its inverse transpose.
function normal( i, s, right ) {

	const angle = ( i + 0.5 ) / COUNT * Math.PI * 2, n = [ Math.cos( angle ), Math.sin( angle ) ], m = stretch( s );
	const [ x, y ] = apply( m, [ R * n[ 0 ], R * n[ 1 ] ] ), tangent = apply( m, [ - n[ 1 ], n[ 0 ] ] ), to = unit( apply( right ? inverseTranspose( m ) : m, n ) );

	return { x1: CX + x, y1: CY - y, x2: CX + x + LENGTH * to[ 0 ], y2: CY - y - LENGTH * to[ 1 ], off: dot( to, unit( tangent ) ) };

}

export default function ( d ) {

	const { tl } = d;

	// the claims
	for ( let i = 0; i < COUNT; i ++ ) {

		if ( Math.abs( normal( i, STRETCH, true ).off ) > 1e-12 ) throw new Error( 'normal-matrix: the inverse transpose does not keep a normal perpendicular.' );
		if ( Math.abs( normal( i, STRETCH, false ).off ) < 0.1 ) throw new Error( 'normal-matrix: the matrix itself keeps a normal perpendicular.' );

	}

	const turn = [[ Math.cos( 0.5 ), - Math.sin( 0.5 ) ], [ Math.sin( 0.5 ), Math.cos( 0.5 ) ]];

	if ( inverseTranspose( turn ).some( ( row, i ) => row.some( ( v, j ) => Math.abs( v - turn[ i ][ j ] ) > 1e-12 ) ) ) throw new Error( 'normal-matrix: the inverse transpose of a rotation is not the rotation.' );
	if ( inverseTranspose( stretch( STRETCH ) )[ 0 ][ 0 ] === STRETCH ) throw new Error( 'normal-matrix: the inverse transpose of an uneven scale is the scale.' );

	// the slope: it rises to the right, and its normal points up and to the left
	const M = stretch( STRETCH ), before = unit( [ - 1, 1 ] ), right = unit( apply( inverseTranspose( M ), before ) ), wrong = unit( apply( M, before ) ), along = unit( apply( M, [ 1, 1 ] ) );

	if ( along[ 1 ] / along[ 0 ] >= 1 ) throw new Error( 'normal-matrix: the stretched slope is not shallower.' );
	if ( Math.abs( dot( right, along ) ) > 1e-12 || right[ 1 ] <= before[ 1 ] ) throw new Error( 'normal-matrix: the normal of the stretched slope does not tilt up.' );
	if ( wrong[ 1 ] >= before[ 1 ] ) throw new Error( 'normal-matrix: the matrix does not tilt the normal the other way.' );

	const marker = ( id, fill, size = 4 ) => `<marker id="${ id }" markerWidth="${ size }" markerHeight="${ size }" refX="${ size - 1 }" refY="${ size / 2 }" orient="auto"><path d="M 0 0 L ${ size } ${ size / 2 } L 0 ${ size } Z" fill="${ fill }" /></marker>`;
	const vector = ( id, x1, y1, x2, y2, stroke, mark, sw = 6 ) => `<line${ id ? ` id="${ id }"` : '' } x1="${ f( x1 ) }" y1="${ f( y1 ) }" x2="${ f( x2 ) }" y2="${ f( y2 ) }" stroke="${ stroke }" stroke-width="${ sw }" stroke-linecap="round" marker-end="url(#${ mark })" />`;
	const normals = ( right ) => Array.from( { length: COUNT }, ( _, i ) => {

		const { x1, y1, x2, y2 } = normal( i, STRETCH, right );

		return vector( ( right ? 'g' : 'w' ) + i, x1, y1, x2, y2, right ? C.good : C.warn, right ? 'mg' : 'mw' );

	} );

	const legend = ( id, x, label, color, mark ) => group( id, [ vector( null, x, 1146, x + 64, 1146, color, mark ), text( x + 96, 1160, label, { size: 40, weight: 700, fill: color } ) ] );

	d.add(
		`<defs>${ marker( 'mw', C.warn ) }${ marker( 'mg', C.good ) }${ marker( 'mb', C.bounce ) }${ marker( 'md', C.dim ) }</defs>`,
		group( 'eggs', [
			`<ellipse id="egg" cx="${ CX }" cy="${ CY }" rx="${ R * STRETCH }" ry="${ R }" fill="${ C.panel }" stroke="${ C.sun }" stroke-width="7" />`,
			group( 'wrongs', normals( false ) ),
			group( 'rights', normals( true ) ),
		] ),
		legend( 'lw', 110, 'same matrix', C.warn, 'mw' ),
		legend( 'lg', 510, 'inverse transpose', C.good, 'mg' ),
	);

	// the slope, before it is stretched: a triangle, the normal at the middle of its long side
	const { x, y, size, normal: length } = RAMP, top = y - size, middle = ( s ) => [ x + s * size / 2, y - size / 2 ], from = ( s, [ nx, ny ], k = length ) => [ ...middle( s ), middle( s )[ 0 ] + k * nx, middle( s )[ 1 ] - k * ny ];
	const triangle = ( s ) => `M ${ x } ${ y } L ${ x + s * size } ${ top } L ${ x + s * size } ${ y } Z`;
	const corner = ( s, n, t ) => {

		const [ mx, my ] = middle( s ), k = 44;

		return path( `M ${ f( mx + k * n[ 0 ] ) } ${ f( my - k * n[ 1 ] ) } L ${ f( mx + k * ( n[ 0 ] + t[ 0 ] ) ) } ${ f( my - k * ( n[ 1 ] + t[ 1 ] ) ) } L ${ f( mx + k * t[ 0 ] ) } ${ f( my - k * t[ 1 ] ) }`, { stroke: C.ink, sw: 5 } );

	};

	const ghost = from( STRETCH, before ), slid = from( STRETCH, wrong ), tilted = from( STRETCH, right );

	d.add( group( 'ramp', [
		line( 90, y, 990, y, { stroke: C.faint, sw: 5 } ),
		path( triangle( 1 ), { id: 'slope', fill: C.panel, stroke: C.faint, sw: 5 } ),
		`<line id="face" x1="${ x }" y1="${ y }" x2="${ x + size }" y2="${ top }" stroke="${ C.sun }" stroke-width="9" stroke-linecap="round" />`,
		group( 'along', [ vector( null, ...from( 1, unit( [ 1, 1 ] ), 0 ).slice( 0, 2 ), ...from( 1, unit( [ 1, 1 ] ), 200 ).slice( 2 ), C.bounce, 'mb', 9 ) ] ),
		group( 'square0', corner( 1, before, unit( [ 1, 1 ] ) ) ),
		group( 'square1', corner( STRETCH, right, along ) ),
		group( 'was', [ line( ...ghost, { stroke: C.dim, sw: 5, dash: '10 12' } ) ] ),
		group( 'axis', [ vector( null, x, y, x, 470, C.dim, 'md', 5 ) ] ),
		vector( 'bad', ...slid, C.warn, 'mw', 9 ),
		vector( 'n', ...from( 1, before ), C.good, 'mg', 9 ),
		polygon( [ middle( 1 ) ].flatMap( ( [ mx, my ] ) => [[ mx - 12, my ], [ mx, my - 12 ], [ mx + 12, my ], [ mx, my + 12 ]] ), { id: 'foot', fill: C.ink } ),
	] ) );

	const show = ( id, at ) => tl.to( id, { opacity: 1, duration: 0.3 }, at ), hide = ( id, at ) => tl.to( id, { opacity: 0, duration: 0.3 }, at );

	// The circle and its normals, from one stretch to another.
	function morph( s0, s1, at, until, pieces = 3 ) {

		const duration = ( until - at ) / pieces;

		for ( let k = 1; k <= pieces; k ++ ) {

			const s = s0 + ( s1 - s0 ) * k / pieces, t = at + ( k - 1 ) * duration, go = { duration, ease: 'none' };

			tl.to( '#egg', { attr: { rx: R * s }, ...go }, t );

			for ( let i = 0; i < COUNT; i ++ ) for ( const right of [ false, true ] ) {

				const { x1, y1, x2, y2 } = normal( i, s, right );

				tl.to( ( right ? '#g' : '#w' ) + i, { attr: { x1, y1, x2, y2 }, ...go }, t );

			}

		}

	}

	const lean = d.cue( 'The normals lean' ), why = d.cue( 'Here is why' ), direction = d.cue( 'or a direction' ), perpendicular = d.cue( 'perpendicular to it' ), slope = d.cue( 'Stretch a slope' );
	const tilt = d.cue( 'so its normal' ), axis = d.cue( 'toward the axis' ), opposite = d.cue( 'the opposite' ), fix = d.cue( 'The fix' ), inverse = d.cue( 'inverse transpose' ), rotation = d.cue( 'For a pure' ), uneven = d.cue( 'For uneven' );

	tl.set( '#ramp, #along, #square0, #square1, #was, #axis, #bad', { opacity: 0 }, 0 );
	tl.set( '#eggs', { svgOrigin: `${ CX } ${ CY }` }, 0 );

	// a circle, stretched with its normals
	hide( '#rights, #lg', 0.3 );
	morph( STRETCH, 1, 0.35, 0.85 );
	morph( 1, STRETCH, 1.1, 2.5, 4 );
	tl.pulse( '#lw', lean, { amount: 1.1 } );

	// one slope: what a normal is
	hide( '#eggs, #lw', why - 0.2 );
	show( '#ramp', why + 0.1 );
	show( '#along', direction );
	hide( '#along', perpendicular - 0.3 );
	show( '#square0', perpendicular );
	hide( '#square0', slope - 0.1 );

	// stretched sideways: it is shallower, and its normal tilts up
	const go = { duration: 1.3, ease: 'power1.inOut' };

	tl.to( '#slope', { attr: { d: triangle( STRETCH ) }, ...go }, slope + 0.3 );
	tl.to( '#face', { attr: { x2: x + STRETCH * size }, ...go }, slope + 0.3 );
	tl.to( '#n', { attr: { x1: tilted[ 0 ], y1: tilted[ 1 ], x2: tilted[ 2 ], y2: tilted[ 3 ] }, ...go }, slope + 0.3 );
	tl.to( '#foot', { x: ( STRETCH - 1 ) * size / 2, ...go }, slope + 0.3 );
	show( '#was, #square1', tilt );
	show( '#axis', axis );
	show( '#bad, #lw', opposite );

	// the fix
	hide( '#ramp', fix - 0.2 );
	show( '#eggs', fix + 0.1 );
	show( '#rights, #lg', inverse );
	tl.to( '#wrongs', { opacity: 0.3, duration: 0.3 }, inverse );

	// a rotation: the normals turn with the surface
	hide( '#wrongs', rotation - 0.2 );
	tl.to( '#eggs', { rotation: - 30, duration: 1, ease: 'power1.inOut' }, rotation + 0.2 );
	tl.pulse( '#lw, #lg', d.cue( 'the same matrix. For uneven' ), { amount: 1.08 } );

	// back to the first picture
	tl.to( '#eggs', { rotation: 0, duration: 0.6, ease: 'power1.inOut' }, uneven );
	show( '#wrongs', uneven + 0.5 );

}
