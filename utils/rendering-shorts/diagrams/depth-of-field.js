// A thin lens from the side: the two rays of a point through the edges of the aperture meet on the sensor when the point
// is at the focus distance, and cross it apart (a disc, the circle of confusion) when it is nearer or farther. The disc
// is drawn face on below, and grows with the aperture. Then an image of pixels: sharp as rendered, its depth buffer, the
// disc of a few pixels, and every pixel spread over its disc. The image distances and the discs come from the thin lens
// equation, 1 / f = 1 / s + 1 / v, and the spread image is computed from the sharp one and its depths.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const AXIS = 720, LENS = 660, SENSOR = 940, HALF = 170; // the optical axis, the lens, the sensor, and half the height of the lens
const FOCUS = 380, NEAR = 230, FAR = 570; // distances in front of the lens
const V0 = SENSOR - LENS, F = 1 / ( 1 / FOCUS + 1 / V0 ); // the lens is focused at FOCUS
const NARROW = 220, WIDE = 320; // the diameter of the aperture

const W = 30, H = 18, PX = 30, LEFT = 90, TOP = 630; // the image
const WALL = 1400, BLUR = 3; // the depth of the background, and the radius of its disc in pixels

const behind = ( s ) => 1 / ( 1 / F - 1 / s ); // where a point at s is in focus, behind the lens
const spread = ( s, a ) => a / 2 * ( 1 - V0 / behind( s ) ); // where its top ray meets the sensor, above the axis
const coc = ( s, a ) => Math.abs( spread( s, a ) ) * 2; // the diameter of the circle of confusion

const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( 255 * Math.min( 1, Math.max( 0, v ) ) ** ( 1 / 2.2 ) ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d;

	if ( coc( FOCUS, WIDE ) > 1e-9 ) throw new Error( 'depth-of-field: a point at the focus distance is not a point on the sensor.' );

	for ( let s = NEAR; s < FAR; s += 10 ) {

		const a = coc( s, NARROW ), b = coc( s + 10, NARROW );

		if ( s + 10 <= FOCUS ? b >= a : s >= FOCUS ? b <= a : false ) throw new Error( 'depth-of-field: the disc does not grow away from the focus distance.' );
		if ( s !== FOCUS && coc( s, WIDE ) <= a ) throw new Error( 'depth-of-field: a wider aperture does not make the disc bigger.' );

	}

	// the lens, from the side

	const f = ( v ) => + v.toFixed( 1 );
	const pose = ( s, a ) => {

		const h = spread( s, a ), x = LENS - s, gap = HALF + 14 - a / 2;

		return {
			obj: { cx: f( x ) },
			inT: { x1: f( x ), y1: AXIS, x2: LENS, y2: f( AXIS - a / 2 ) }, inB: { x1: f( x ), y1: AXIS, x2: LENS, y2: f( AXIS + a / 2 ) },
			outT: { x1: LENS, y1: f( AXIS - a / 2 ), x2: SENSOR, y2: f( AXIS - h ) }, outB: { x1: LENS, y1: f( AXIS + a / 2 ), x2: SENSOR, y2: f( AXIS + h ) },
			spot: { y1: f( AXIS - h ), y2: f( AXIS + h ) },
			disc: { r: f( Math.max( 7, Math.abs( h ) ) ) },
			stopT: { height: f( gap ) }, stopB: { y: f( AXIS + a / 2 ), height: f( gap ) },
		};

	};

	const first = pose( NEAR, NARROW ), at = ( o ) => Object.entries( o ).map( ( [ k, v ] ) => `${ k }="${ v }"` ).join( ' ' );
	const ray = ( id ) => `<line id="${ id }" ${ at( first[ id ] ) } stroke="${ C.sun }" stroke-width="7" stroke-linecap="round" />`;

	d.add( group( 'lens', [
		line( 90, AXIS, SENSOR, AXIS, { stroke: C.faint, sw: 4, dash: '6 14' } ),
		line( LENS - FOCUS, AXIS - HALF, LENS - FOCUS, AXIS + HALF, { stroke: C.dim, sw: 4, dash: '16 12' } ),
		text( LENS - FOCUS, AXIS - HALF - 28, 'in focus', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
		text( LENS, AXIS - HALF - 28, 'lens', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
		text( 990, AXIS - HALF - 28, 'sensor', { size: 40, weight: 700, anchor: 'end', fill: C.dim } ),
		path( `M ${ LENS } ${ AXIS - HALF } Q ${ LENS + 52 } ${ AXIS } ${ LENS } ${ AXIS + HALF } Q ${ LENS - 52 } ${ AXIS } ${ LENS } ${ AXIS - HALF } Z`, { fill: C.bounce, 'fill-opacity': 0.25, stroke: C.bounce, sw: 5 } ),
		ray( 'inT' ), ray( 'inB' ), ray( 'outT' ), ray( 'outB' ),
		`<rect id="stopT" x="${ LENS - 10 }" y="${ AXIS - HALF - 14 }" width="20" ${ at( first.stopT ) } fill="${ C.ink }" />`,
		`<rect id="stopB" x="${ LENS - 10 }" width="20" ${ at( first.stopB ) } fill="${ C.ink }" />`,
		line( SENSOR, AXIS - HALF, SENSOR, AXIS + HALF, { stroke: C.ink, sw: 8 } ),
		`<line id="spot" x1="${ SENSOR }" x2="${ SENSOR }" ${ at( first.spot ) } stroke="${ C.warn }" stroke-width="16" stroke-linecap="round" />`,
		`<circle id="obj" cy="${ AXIS }" r="16" ${ at( first.obj ) } fill="${ C.ink }" stroke="${ C.sun }" stroke-width="6" />`,
		rect( 90, 925, 900, 275, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		text( 126, 1000, 'on the sensor', { size: 40, weight: 700, fill: C.dim } ),
		`<circle id="disc" cx="800" cy="1062" ${ at( first.disc ) } fill="${ C.warn }" />`,
	] ), text( 126, 1090, 'circle of confusion', { id: 'name', size: 46, weight: 700, fill: C.warn } ) );

	// moves the point and the aperture, in pieces: the rays are not linear in the distance
	const go = ( [ s0, a0 ], [ s1, a1 ], t, duration, pieces = 8 ) => {

		for ( let j = 1; j <= pieces; j ++ ) {

			const k = j / pieces, to = pose( s0 + ( s1 - s0 ) * k, a0 + ( a1 - a0 ) * k );

			for ( const [ id, attr ] of Object.entries( to ) ) tl.to( '#' + id, { attr, duration: duration / pieces, ease: 'none' }, t + ( j - 1 ) * duration / pieces );

		}

	};

	// the image: a wall of small lights far away, a subject at the focus distance, a post near the lens

	const COLOURS = [[ 34, 16, 3 ], [ 3, 22, 34 ], [ 34, 3, 20 ], [ 20, 34, 4 ]];
	const subject = ( i, j ) => Math.hypot( i - 18, j - 9.5 ) < 4.6 || ( j >= 14 && Math.abs( i - 18 ) < 6.5 ), post = ( i ) => i >= 2 && i <= 4;
	const lights = [[ 9, 2 ], [ 9, 10 ], [ 20, 1 ], [ 28, 4 ], [ 26, 12 ]].map( ( [ i, j ], k ) => ( { i, j, colour: COLOURS[ k % COLOURS.length ] } ) );

	// a light is clear of the subject, the post and the other lights by more than its disc
	for ( const { i, j } of lights ) {

		if ( [ - 4, 0, 4 ].some( ( o ) => subject( i + o, j ) || subject( i, j + o ) || post( i + o ) ) || lights.some( ( l ) => ( l.i !== i || l.j !== j ) && Math.hypot( l.i - i, l.j - j ) < 8 ) ) throw new Error( 'depth-of-field: a light is too near something else.' );

	}

	const scene = Array.from( { length: W * H }, ( _, k ) => {

		const i = k % W, j = Math.floor( k / W ), light = lights.find( ( l ) => l.i === i && l.j === j );

		if ( post( i ) ) return { depth: NEAR, colour: j % 2 === 0 ? [ 0.1, 0.75, 0.3 ] : [ 0.01, 0.12, 0.05 ] };
		if ( subject( i, j ) ) return { depth: FOCUS, colour: ( i + j ) % 2 === 0 ? [ 1, 0.12, 0.45 ] : [ 1, 0.8, 0.2 ] };
		return { depth: WALL, colour: light ? light.colour : [ 0.012, 0.01, 0.04 + 0.03 * j / H ] };

	} );

	// the radius of the disc of a pixel, in pixels, from its depth
	const radius = ( depth ) => coc( depth, WIDE ) / coc( WALL, WIDE ) * BLUR;

	// every pixel is spread evenly over its disc, onto the pixels that are not in front of it
	const sum = scene.map( () => [ 0, 0, 0, 0 ] );

	scene.forEach( ( { depth, colour }, k ) => {

		const i = k % W, j = Math.floor( k / W ), r = radius( depth ), reach = Math.ceil( r ), into = [];

		for ( let v = - reach; v <= reach; v ++ ) for ( let u = - reach; u <= reach; u ++ ) if ( u * u + v * v <= r * r + 0.3 ) into.push( [ i + u, j + v ] );

		for ( const [ x, y ] of into ) {

			if ( x < 0 || x >= W || y < 0 || y >= H || depth > scene[ x + y * W ].depth ) continue;

			const to = sum[ x + y * W ];

			colour.forEach( ( c, n ) => to[ n ] += c / into.length );
			to[ 3 ] += 1 / into.length;

		}

	} );

	const spreadImage = sum.map( ( [ r, g, b, w ] ) => [ r / w, g / w, b / w ] );

	// a light is one bright pixel when sharp, and a disc of them when spread
	for ( const light of lights ) {

		const bright = spreadImage.filter( ( c, k ) => Math.hypot( k % W - light.i, Math.floor( k / W ) - light.j ) <= BLUR + 0.3 && Math.max( ...c ) > 0.5 ).length;

		if ( bright < 15 ) throw new Error( 'depth-of-field: a light does not become a disc.' );

	}

	scene.forEach( ( { depth, colour }, k ) => {

		if ( depth === FOCUS && spreadImage[ k ].some( ( c, n ) => Math.abs( c - colour[ n ] ) > 0.3 ) && Math.hypot( k % W - 18, Math.floor( k / W ) - 9.5 ) < 3 ) throw new Error( 'depth-of-field: the subject in focus is not sharp.' );

	} );

	const cells = ( fill ) => scene.map( ( pixel, k ) => rect( LEFT + ( k % W ) * PX, TOP + Math.floor( k / W ) * PX, PX + 0.5, PX + 0.5, { fill: fill( pixel, k ) } ) );
	const grey = ( depth ) => css( Array( 3 ).fill( depth === NEAR ? 0.85 : depth === FOCUS ? 0.3 : 0.03 ) );
	const centre = ( i, j ) => [ LEFT + ( i + 0.5 ) * PX, TOP + ( j + 0.5 ) * PX ];
	const ring = ( i, j ) => circle( ...centre( i, j ), Math.max( 10, radius( scene[ i + j * W ].depth ) * PX ), { fill: 'none', stroke: C.sun, sw: 7, cls: 'ring' } );
	const title = ( id, label ) => text( LEFT, TOP - 30, label, { id, size: 46, weight: 700 } );

	d.add( group( 'image', [
		group( 'sharp', cells( ( pixel ) => css( pixel.colour ) ) ),
		group( 'depth', cells( ( pixel ) => grey( pixel.depth ) ) ),
		group( 'soft', cells( ( _, k ) => css( spreadImage[ k ] ) ) ),
		rect( LEFT, TOP, W * PX, H * PX, { stroke: C.edge, sw: 4 } ),
		ring( lights[ 1 ].i, lights[ 1 ].j ), ring( 18, 9 ), ring( 3, 12 ),
		title( 't-sharp', 'rendered: all sharp' ), title( 't-depth', 'depth buffer' ), title( 't-ring', 'disc per pixel' ), title( 't-soft', 'spread over its disc' ), title( 't-bokeh', 'bokeh' ),
	] ) );

	const on = ( selector, t, duration = 0.3 ) => tl.to( selector, { opacity: 1, duration }, t ), off = ( selector, t ) => tl.to( selector, { opacity: 0, duration: 0.3 }, t );

	tl.set( '#name, #image, #depth, #soft, .ring, #t-depth, #t-ring, #t-soft, #t-bokeh', { opacity: 0 }, 0 );

	// the point: in focus, nearer, farther
	const inFocus = d.cue( 'focus at one distance' ), nearer = d.cue( 'A point nearer' ), farther = d.cue( 'or farther' ), grows = d.cue( 'The farther from' ), wider = d.cue( 'a wider aperture' );

	go( [ NEAR, NARROW ], [ FOCUS, NARROW ], inFocus, 0.8 );
	go( [ FOCUS, NARROW ], [ NEAR, NARROW ], nearer, Math.min( 0.7, farther - nearer - 0.1 ) );
	go( [ NEAR, NARROW ], [ FAR, NARROW ], farther, 0.8 );
	on( '#name', d.cue( 'the circle of confusion' ) );
	go( [ FAR, NARROW ], [ FOCUS, NARROW ], grows, 0.9 );
	go( [ FOCUS, NARROW ], [ NEAR, NARROW ], grows + 1, Math.min( 1.4, wider - grows - 1.1 ) );
	go( [ NEAR, NARROW ], [ NEAR, WIDE ], wider + 0.3, 1.2 );

	// the image
	const rendered = d.cue( 'A rendered image' ), buffer = d.cue( 'From the depth buffer' ), size = d.cue( 'compute each pixel' ), over = d.cue( 'then spread the pixel' ), bokeh = d.cue( 'Bright points' );

	off( '#lens, #name', rendered - 0.3 );
	on( '#image', rendered );
	on( '#depth, #t-depth', buffer, 0.4 );
	off( '#t-sharp', buffer );
	on( '.ring, #t-ring', size );
	off( '#t-depth', size );
	on( '#soft, #t-soft', over, 0.6 );
	off( '.ring, #t-ring', over );
	on( '#t-bokeh', bokeh );
	off( '#t-soft', bokeh );

	// back to the first picture
	go( [ NEAR, WIDE ], [ NEAR, NARROW ], d.end - 0.6, 0.1, 1 );
	off( '#image', d.end - 0.3 );
	on( '#lens', d.end );

}
