// A checkerboard floor that recedes, drawn as two triangles, textured two ways. With the texture coordinates blended
// evenly on screen (affine), each triangle carries an affine image of the checker and the two do not meet along the
// diagonal; with u/w, v/w and 1/w blended and divided back, the cells are the true projection of the floor. Then the
// floor from the side: rays through equal steps of the screen land at unequal steps of the floor. Then one column of the
// screen as a plot: v/w and 1/w are straight lines, and their quotient is the curve the even blend misses.
// The cells, the rays and the curves are computed, and the claims are checked.

import { C, circle, group, line, path, polygon, text } from '../shared/draw.js';

const CELLS = 6, FAR = 3.5; // the checker, and the depth of the far edge (the near edge is at 1)
const LIGHT = '#ece6d6', DARK = '#27305a';

const f = ( v ) => v.toFixed( 1 );

// A floor on screen: its near edge at `bottom`, `half` wide each side of `cx`, its far edge at `top` and at depth `far`.
function floor( { cx, top, bottom, half, far = FAR } ) {

	const horizon = ( top * far - bottom ) / ( far - 1 );
	const project = ( u, v ) => { // the true projection of the point ( u, v ) of the floor, and its depth

		const w = 1 + v * ( far - 1 );
		return [ cx + half * ( 2 * u - 1 ) / w, horizon + ( bottom - horizon ) / w, w ];

	};

	const corners = [ project( 0, 0 ), project( 1, 0 ), project( 1, 1 ), project( 0, 1 ) ], uvs = [[ 0, 0 ], [ 1, 0 ], [ 1, 1 ], [ 0, 1 ]];
	const triangles = [[ 0, 1, 2 ], [ 0, 2, 3 ]];

	// the barycentric weights of a point of the screen in a triangle
	const weights = ( [ a, b, c ], [ x, y ] ) => {

		const [ A, B, D ] = [ a, b, c ].map( ( i ) => corners[ i ] ), area = ( B[ 0 ] - A[ 0 ] ) * ( D[ 1 ] - A[ 1 ] ) - ( D[ 0 ] - A[ 0 ] ) * ( B[ 1 ] - A[ 1 ] );
		const wb = ( ( x - A[ 0 ] ) * ( D[ 1 ] - A[ 1 ] ) - ( D[ 0 ] - A[ 0 ] ) * ( y - A[ 1 ] ) ) / area, wc = ( ( B[ 0 ] - A[ 0 ] ) * ( y - A[ 1 ] ) - ( x - A[ 0 ] ) * ( B[ 1 ] - A[ 1 ] ) ) / area;

		return [ 1 - wb - wc, wb, wc ];

	};

	// the texture coordinates a rasterizer gives a point of the screen in a triangle
	const sample = ( triangle, point, correct ) => {

		const k = weights( triangle, point ).map( ( weight, i ) => correct ? weight / corners[ triangle[ i ] ][ 2 ] : weight ), sum = k[ 0 ] + k[ 1 ] + k[ 2 ];

		return [ 0, 1 ].map( ( axis ) => k.reduce( ( total, weight, i ) => total + weight * uvs[ triangle[ i ] ][ axis ], 0 ) / sum );

	};

	// where a triangle that blends evenly on screen puts the point ( u, v ) of the texture: the inverse of `sample`, which is affine
	const affine = ( [ a, b, c ], u, v ) => {

		const [ ua, ub, uc ] = [ a, b, c ].map( ( i ) => uvs[ i ] ), det = ( ub[ 0 ] - ua[ 0 ] ) * ( uc[ 1 ] - ua[ 1 ] ) - ( uc[ 0 ] - ua[ 0 ] ) * ( ub[ 1 ] - ua[ 1 ] );
		const wb = ( ( u - ua[ 0 ] ) * ( uc[ 1 ] - ua[ 1 ] ) - ( uc[ 0 ] - ua[ 0 ] ) * ( v - ua[ 1 ] ) ) / det, wc = ( ( ub[ 0 ] - ua[ 0 ] ) * ( v - ua[ 1 ] ) - ( u - ua[ 0 ] ) * ( ub[ 1 ] - ua[ 1 ] ) ) / det;

		return [ 0, 1 ].map( ( axis ) => ( 1 - wb - wc ) * corners[ a ][ axis ] + wb * corners[ b ][ axis ] + wc * corners[ c ][ axis ] );

	};

	const cells = ( place ) => {

		const all = [];

		for ( let j = 0; j < CELLS; j ++ ) for ( let i = ( j + 1 ) % 2; i < CELLS; i += 2 ) all.push( polygon( [[ i, j ], [ i + 1, j ], [ i + 1, j + 1 ], [ i, j + 1 ]].map( ( [ u, v ] ) => place( u / CELLS, v / CELLS ) ), { fill: DARK } ) );

		return all;

	};

	const outline = polygon( corners, { fill: 'none', stroke: C.ink, sw: 5, 'stroke-linejoin': 'round' } );

	return {
		corners, triangles, project, sample, affine,
		// the two triangles, each with its own affine image of the checker, clipped to it
		bent: ( id ) => [
			polygon( corners, { fill: LIGHT } ),
			triangles.map( ( triangle, k ) => [
				`<defs><clipPath id="${ id }-clip${ k }"><polygon points="${ triangle.map( ( i ) => f( corners[ i ][ 0 ] ) + ',' + f( corners[ i ][ 1 ] ) ).join( ' ' ) }" /></clipPath></defs>`,
				group( null, cells( ( u, v ) => affine( triangle, u, v ) ), { 'clip-path': `url(#${ id }-clip${ k })` } ),
			] ),
			line( ...corners[ 0 ].slice( 0, 2 ), ...corners[ 2 ].slice( 0, 2 ), { stroke: C.warn, sw: 5, cls: 'diagonal' } ),
			outline,
		],
		straight: () => [ polygon( corners, { fill: LIGHT } ), cells( project ), outline ],
	};

}

export default function ( d ) {

	const { tl } = d;
	const left = floor( { cx: 300, top: 640, bottom: 1010, half: 205 } ), right = floor( { cx: 780, top: 640, bottom: 1010, half: 205 } );

	// the claims, on the floor of the first frame
	{

		const { corners, triangles, project, sample } = left;

		for ( const [ u, v ] of [[ 0.7, 0.3 ], [ 0.6, 0.5 ], [ 0.3, 0.8 ]] ) {

			const point = project( u, v ), triangle = triangles[ u >= v ? 0 : 1 ], good = sample( triangle, point, true ), even = sample( triangle, point, false );

			if ( Math.hypot( good[ 0 ] - u, good[ 1 ] - v ) > 1e-9 ) throw new Error( 'perspective-correct: dividing by depth, blending and dividing back should give the true texture coordinates.' );
			if ( Math.hypot( even[ 0 ] - u, even[ 1 ] - v ) < 0.05 ) throw new Error( 'perspective-correct: the even blend should differ from the true texture coordinates.' );

		}

		// along the diagonal, in even steps of the screen: v / w is linear, v is not
		const at = ( t ) => {

			const y = corners[ 0 ][ 1 ] + ( corners[ 2 ][ 1 ] - corners[ 0 ][ 1 ] ) * t, w = ( corners[ 0 ][ 1 ] - corners[ 2 ][ 1 ] ) * FAR / ( FAR - 1 ) / ( y - ( corners[ 2 ][ 1 ] * FAR - corners[ 0 ][ 1 ] ) / ( FAR - 1 ) );
			return { v: ( w - 1 ) / ( FAR - 1 ), w };

		};

		const [ a, m, b ] = [ 0, 0.5, 1 ].map( at );

		if ( Math.abs( m.v / m.w - ( a.v / a.w + b.v / b.w ) / 2 ) > 1e-9 || Math.abs( 1 / m.w - ( 1 / a.w + 1 / b.w ) / 2 ) > 1e-9 ) throw new Error( 'perspective-correct: v / w and 1 / w should be linear on screen.' );
		if ( Math.abs( m.v - ( a.v + b.v ) / 2 ) < 0.1 ) throw new Error( 'perspective-correct: v itself should not be linear on screen.' );

	}

	// 1. The two floors, side by side.
	d.add( group( 'pair', [
		group( 'bent', [ left.bent( 'left' ), text( 300, 1090, 'blended evenly', { size: 46, weight: 700, anchor: 'middle', fill: C.warn } ) ] ),
		group( 'true', [ right.straight(), text( 780, 1090, 'divided by depth', { size: 46, weight: 700, anchor: 'middle', fill: C.good } ) ] ),
	] ) );

	// 2. From the side: an eye, the screen, and the floor. Rays through equal steps of the screen.
	const EYE = [ 150, 640 ], SCREEN = 330, GROUND = 1100, STEPS = [ 360, 300, 240, 180, 120 ].map( ( drop ) => {

		const y = EYE[ 1 ] + drop, x = EYE[ 0 ] + ( GROUND - EYE[ 1 ] ) * ( SCREEN - EYE[ 0 ] ) / drop;
		return { y, x };

	} );

	const gaps = STEPS.slice( 1 ).map( ( s, i ) => s.x - STEPS[ i ].x ), NEAR = STEPS[ 0 ], MIDDLE = STEPS[ 3 ], END = STEPS[ 4 ];

	if ( gaps.some( ( gap, i ) => i > 0 && gap <= gaps[ i - 1 ] ) || gaps.at( - 1 ) < 3 * gaps[ 0 ] ) throw new Error( 'perspective-correct: equal steps on screen should be growing steps on the floor.' );
	if ( Math.abs( ( MIDDLE.x - NEAR.x ) - ( END.x - MIDDLE.x ) ) > 1e-6 || NEAR.y - MIDDLE.y < 2 * ( MIDDLE.y - END.y ) ) throw new Error( 'perspective-correct: the far half of the floor should take fewer pixels than the near half.' );
	if ( END.x > 990 ) throw new Error( 'perspective-correct: a ray leaves the frame.' );

	d.add( group( 'side', [
		line( 90, GROUND, 990, GROUND, { stroke: C.dim, sw: 6 } ),
		line( SCREEN, EYE[ 1 ] - 60, SCREEN, NEAR.y + 30, { stroke: C.ink, sw: 6 } ),
		text( SCREEN, EYE[ 1 ] - 84, 'screen', { size: 42, weight: 700, anchor: 'middle', fill: C.dim } ),
		group( 'halves', [
			line( NEAR.x, GROUND, MIDDLE.x, GROUND, { stroke: C.bounce, sw: 16 } ), line( SCREEN, NEAR.y, SCREEN, MIDDLE.y, { stroke: C.bounce, sw: 16 } ),
			line( MIDDLE.x, GROUND, END.x, GROUND, { stroke: C.sun, sw: 16 } ), line( SCREEN, MIDDLE.y, SCREEN, END.y, { stroke: C.sun, sw: 16 } ),
			text( ( NEAR.x + MIDDLE.x ) / 2, GROUND + 64, 'near half', { size: 42, weight: 700, anchor: 'middle', fill: C.bounce } ),
			text( ( MIDDLE.x + END.x ) / 2, GROUND + 64, 'far half', { size: 42, weight: 700, anchor: 'middle', fill: C.sun } ),
		] ),
		STEPS.map( ( s ) => group( null, [ line( ...EYE, s.x, GROUND, { stroke: C.dim, sw: 4 } ), circle( SCREEN, s.y, 12, { fill: C.ink, stroke: C.ground, sw: 4, cls: 'on-screen' } ), circle( s.x, GROUND, 12, { fill: C.ink, stroke: C.ground, sw: 4, cls: 'on-floor' } ) ], { cls: 'ray' } ) ),
		path( `M ${ EYE[ 0 ] - 34 } ${ EYE[ 1 ] } Q ${ EYE[ 0 ] } ${ EYE[ 1 ] - 34 } ${ EYE[ 0 ] + 34 } ${ EYE[ 1 ] } Q ${ EYE[ 0 ] } ${ EYE[ 1 ] + 34 } ${ EYE[ 0 ] - 34 } ${ EYE[ 1 ] } Z`, { fill: C.ground, stroke: C.ink, sw: 5 } ),
		circle( EYE[ 0 ] + 6, EYE[ 1 ] + 2, 10, { fill: C.ink } ),
	] ) );

	// 3. A floor that blends evenly, as its far edge moves: the checker slides along the diagonal.
	const WOBBLE = [ 2.4, 3.5, 5 ];

	d.add( group( 'wobble', WOBBLE.map( ( far, i ) => group( `wobble${ i }`, floor( { cx: 540, top: 640, bottom: 1120, half: 440, far } ).bent( 'wobble' + i ) ) ) ) );

	// 4. One column of the screen, from the near edge to the far edge.
	const PLOT = { x0: 190, x1: 930, y0: 1080, y1: 620 }, px = ( s ) => PLOT.x0 + s * ( PLOT.x1 - PLOT.x0 ), py = ( value ) => PLOT.y0 + value * ( PLOT.y1 - PLOT.y0 );
	const over = ( s ) => 1 + s * ( 1 / FAR - 1 ), scaled = ( s ) => s / FAR, back = ( s ) => scaled( s ) / over( s ); // 1 / w and v / w are blended evenly, and divided
	const curve = Array.from( { length: 61 }, ( _, i ) => `${ i === 0 ? 'M' : 'L' } ${ f( px( i / 60 ) ) } ${ f( py( back( i / 60 ) ) ) }` ).join( ' ' );
	const PIXELS = Array.from( { length: 9 }, ( _, i ) => i / 8 );

	d.add( group( 'plot', [
		path( `M ${ PLOT.x0 } ${ PLOT.y1 - 30 } V ${ PLOT.y0 } H ${ PLOT.x1 + 30 }`, { stroke: C.dim, sw: 5 } ),
		text( PLOT.x0, PLOT.y0 + 60, 'near', { size: 40, weight: 700, fill: C.dim, anchor: 'middle' } ),
		text( PLOT.x1, PLOT.y0 + 60, 'far', { size: 40, weight: 700, fill: C.dim, anchor: 'middle' } ),
		text( ( PLOT.x0 + PLOT.x1 ) / 2, PLOT.y0 + 60, 'on screen', { size: 40, weight: 700, fill: C.dim, anchor: 'middle' } ),
		group( 'even', [ line( px( 0 ), py( 0 ), px( 1 ), py( 1 ), { stroke: C.warn, sw: 6, dash: '16 14' } ), text( px( 0.42 ) - 24, py( 0.42 ) - 6, 'even blend', { size: 42, weight: 700, fill: C.warn, anchor: 'end' } ) ] ),
		group( 'scaled', [ line( px( 0 ), py( 0 ), px( 1 ), py( scaled( 1 ) ), { stroke: C.sun, sw: 8 } ), text( px( 0.78 ), py( scaled( 0.78 ) ) + 72, 'v ÷ depth', { size: 42, weight: 700, fill: C.sun, anchor: 'middle' } ) ], { cls: 'straight' } ),
		group( 'over', [ line( px( 0 ), py( 1 ), px( 1 ), py( over( 1 ) ), { stroke: C.bounce, sw: 8 } ), text( px( 0.2 ), py( over( 0.2 ) ) - 34, '1 ÷ depth', { size: 42, weight: 700, fill: C.bounce } ) ], { cls: 'straight' } ),
		group( 'back', [ path( curve, { stroke: C.good, sw: 8 } ), PIXELS.map( ( s ) => circle( px( s ), py( back( s ) ), 11, { fill: C.good, stroke: C.ground, sw: 4 } ) ), text( px( 1 ) + 55, py( 0.62 ), 'v', { size: 52, weight: 900, fill: C.good, anchor: 'end' } ) ] ),
	] ) );

	const bends = d.cue( 'Blend them evenly' ), under = d.cue( 'Under perspective' ), first = d.cue( 'The first PlayStation' ), fix = d.cue( 'The fix' ), every = d.cue( 'Every GPU' );
	const swap = ( from, to, at ) => {

		tl.to( from, { opacity: 0, duration: 0.3 }, at - 0.15 );
		tl.to( to, { opacity: 1, duration: 0.3 }, at );

	};

	tl.set( '#side, #wobble, #wobble0, #wobble2, #plot, #halves, .ray, #scaled, #over, #back', { opacity: 0 }, 0 );

	// the floor that bends
	tl.to( '#true', { opacity: 0.25, duration: 0.3 }, bends );
	tl.pulse( '#bent .diagonal', d.cue( 'the texture bends' ), { amount: 1.08 } );

	// from the side
	swap( '#pair', '#side', under );
	tl.to( '.ray', { opacity: 1, duration: 0.25, stagger: 0.12 }, under + 0.2 );
	tl.to( '#halves', { opacity: 1, duration: 0.3 }, d.cue( 'the far half' ) );
	tl.pulse( '.on-screen', d.cue( 'equal steps on screen' ), { amount: 1.5 } );
	tl.pulse( '.on-floor', d.cue( 'not equal steps' ), { amount: 1.5 } );

	// a floor that wobbles as it turns
	swap( '#side', '#wobble', first );

	let shown = 1;

	[ 2, 1, 0, 1, 2, 1 ].forEach( ( i, k ) => {

		const at = first + 0.5 + k * 0.4;

		tl.set( `#wobble${ shown }`, { opacity: 0 }, at );
		tl.set( `#wobble${ i }`, { opacity: 1 }, at );
		shown = i;

	} );

	// divide, blend, divide back
	swap( '#wobble', '#plot', fix );
	tl.to( '#scaled', { opacity: 1, duration: 0.3 }, d.cue( 'divide every value' ) );
	tl.to( '#over', { opacity: 1, duration: 0.3 }, d.cue( 'blend one over depth' ) );
	tl.to( '#back', { opacity: 1, duration: 0.3 }, d.cue( 'divide back' ) );
	tl.to( '#even, #back', { opacity: 0.3, duration: 0.3 }, d.cue( 'Those divided values' ) );
	tl.pulse( '.straight', d.cue( 'linear on screen' ), { amount: 1.05 } );

	// back to the first picture
	swap( '#plot', '#pair', every );
	tl.to( '#true', { opacity: 1, duration: 0.3 }, every );

}
