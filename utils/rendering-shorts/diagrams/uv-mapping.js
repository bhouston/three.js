// A cube in an oblique projection beside the image it is textured with: its six faces unwrapped into a cross, three by
// three texels each. A point rides on the model and on the image at once, a vertex shows its U and V, and a point inside
// a triangle shows them blended. The cuts of the unwrap are marked on both. Then a sphere and its latitude-longitude
// unwrap, where equal circles of the sphere are stretched toward the poles. Every position is computed from the mapping.

import { C, AREA, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const N = 3; // texels across a face
const S = 264, K = 0.4, MX = 96, MY = 1012; // the cube: a side in pixels, how far a unit of depth goes, and where its corner ( 0, 0, 0 ) is drawn
const LX = 500, LW = 490, LH = LW * 3 / 4, LY = 830 - LH / 2; // the image

// The faces: where each sits in the cross (column, row from the top), its hue, and the point of the cube at ( a, b ) of the face.
const FACES = {
	front: { cell: [ 1, 1 ], hue: 215, at: ( a, b ) => [ a, b, 0 ] },
	top: { cell: [ 1, 0 ], hue: 172, at: ( a, b ) => [ a, 1, b ] },
	right: { cell: [ 2, 1 ], hue: 285, at: ( a, b ) => [ 1, b, a ] },
	left: { cell: [ 0, 1 ], hue: 150, at: ( a, b ) => [ 0, b, 1 - a ] },
	back: { cell: [ 3, 1 ], hue: 250, at: ( a, b ) => [ 1 - a, b, 1 ] },
	bottom: { cell: [ 1, 2 ], hue: 195, at: ( a, b ) => [ a, 0, 1 - b ] },
};

const uv = ( face, a, b ) => [ ( face.cell[ 0 ] + a ) / 4, ( 2 - face.cell[ 1 ] + b ) / 3 ]; // V is up
const model = ( [ x, y, z ] ) => [ MX + S * ( x + K * z ), MY - S * ( y + K * z ) ];
const image = ( [ u, v ] ) => [ LX + u * LW, LY + ( 1 - v ) * LH ];
const colour = ( face, i, j ) => `hsl(${ face.hue }, 55%, ${ ( i + j ) % 2 ? 46 : 62 }%)`;

// the sphere and its latitude-longitude image
const R = 160, SX = 540, SY = 602, TILT = 25 * Math.PI / 180, RHO = 13 * Math.PI / 180;
const EW = 840, EH = EW / 2, EX = 540 - EW / 2, EY = 780;

const onSphere = ( lat, lon ) => [ Math.cos( lat ) * Math.sin( lon ), Math.sin( lat ), Math.cos( lat ) * Math.cos( lon ) ];
const tilted = ( [ x, y, z ] ) => [ x, y * Math.cos( TILT ) - z * Math.sin( TILT ), y * Math.sin( TILT ) + z * Math.cos( TILT ) ];
const map = ( lat, lon ) => [ EX + ( lon / ( 2 * Math.PI ) + 0.5 ) * EW, EY + ( 0.5 - lat / Math.PI ) * EH ];

export default function ( d ) {

	const { tl } = d, deg = Math.PI / 180;

	// a seam joins two edges of the image to one edge of the model: the two must be the same edge of the cube
	const same = ( p, q ) => p.every( ( v, i ) => Math.abs( v - q[ i ] ) < 1e-9 );

	if ( ! same( FACES.front.at( 0.3, 1 ), FACES.top.at( 0.3, 0 ) ) || ! same( FACES.front.at( 1, 0.3 ), FACES.right.at( 0, 0.3 ) ) || ! same( uv( FACES.front, 0.3, 1 ), uv( FACES.top, 0.3, 0 ) ) || ! same( uv( FACES.front, 1, 0.3 ), uv( FACES.right, 0, 0.3 ) ) ) throw new Error( 'uv-mapping: the folds of the cross do not join on the cube.' );
	if ( ! same( FACES.top.at( 1, 0.3 ), FACES.right.at( 0.3, 1 ) ) || same( uv( FACES.top, 1, 0.3 ), uv( FACES.right, 0.3, 1 ) ) ) throw new Error( 'uv-mapping: the edge between the top and the right is not a seam.' );

	// the cube: the three faces that are seen
	const texel = ( face, i, j, to ) => polygon( [[ i, j ], [ i + 1, j ], [ i + 1, j + 1 ], [ i, j + 1 ]].map( ( [ a, b ] ) => to( face, a / N, b / N ) ), { fill: colour( face, i, j ), stroke: C.ground, sw: 4, 'stroke-linejoin': 'round' } );
	const texels = ( face, to ) => Array.from( { length: N * N }, ( _, k ) => texel( face, k % N, Math.floor( k / N ), to ) );
	const onModel = ( face, a, b ) => model( face.at( a, b ) ), onImage = ( face, a, b ) => image( uv( face, a, b ) );

	d.add(
		group( 'cube', [
			[ FACES.front, FACES.top, FACES.right ].map( ( face ) => texels( face, onModel ) ),
			text( MX + S * ( 1 + K ) / 2, 1090, 'MODEL', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
		] ),
		group( 'flat', [
			rect( LX, LY, LW, LH, { fill: C.panel, stroke: C.edge, sw: 4 } ),
			Object.values( FACES ).map( ( face ) => texels( face, onImage ) ),
			arrow( LX + 14, LY + LH - 14, LX + 108, LY + LH - 14, { stroke: C.sun, sw: 7, head: 22 } ),
			arrow( LX + 14, LY + LH - 14, LX + 14, LY + LH - 108, { stroke: C.bounce, sw: 7, head: 22 } ),
			text( LX + 80, LY + LH - 34, 'U', { size: 40, weight: 700, fill: C.sun } ),
			text( LX + 32, LY + LH - 80, 'V', { size: 40, weight: 700, fill: C.bounce } ),
			text( LX + LW / 2, 1090, 'IMAGE', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
		] ),
	);

	// the seams: the edges of the cube that the unwrap cuts, and the outline of the cross they become
	const cuts = [[[ 1, 1, 0 ], [ 1, 1, 1 ]], [[ 0, 1, 0 ], [ 0, 1, 1 ]], [[ 0, 1, 1 ], [ 1, 1, 1 ]], [[ 1, 0, 0 ], [ 1, 0, 1 ]]];
	const outline = [[ 1, 0 ], [ 2, 0 ], [ 2, 1 ], [ 4, 1 ], [ 4, 2 ], [ 2, 2 ], [ 2, 3 ], [ 1, 3 ], [ 1, 2 ], [ 0, 2 ], [ 0, 1 ], [ 1, 1 ]];

	d.add( group( 'seams', [
		cuts.map( ( [ p, q ] ) => line( ...model( p ), ...model( q ), { stroke: C.warn, sw: 9 } ) ),
		polygon( outline.map( ( [ col, row ] ) => image( [ col / 4, 1 - row / 3 ] ) ), { fill: 'none', stroke: C.warn, sw: 9, 'stroke-linejoin': 'round' } ),
	] ) );

	// a triangle of the front face, on both
	const TRI = [[ 0, 0 ], [ 1, 0 ], [ 1, 1 ]];

	d.add( group( 'tri', [ onModel, onImage ].map( ( to ) => [
		polygon( TRI.map( ( [ a, b ] ) => to( FACES.front, a, b ) ), { fill: C.ink, 'fill-opacity': 0.22, stroke: C.ink, sw: 6, 'stroke-linejoin': 'round' } ),
		TRI.map( ( [ a, b ] ) => circle( ...to( FACES.front, a, b ), 10, { fill: C.ink } ) ),
	] ) ) );

	// the point, on the model and on the image, and its coordinates
	const HOME = [ FACES.front, 0.3, 0.25 ], home = [ onModel( ...HOME ), onImage( ...HOME ) ], two = ( v ) => v.toFixed( 2 );

	d.add(
		circle( ...home[ 0 ], 17, { id: 'pm', fill: C.sun, stroke: C.ground, sw: 6 } ),
		circle( ...home[ 1 ], 17, { id: 'pi', fill: C.sun, stroke: C.ground, sw: 6 } ),
		group( 'readout', [
			rect( 240, 452, 600, 108, { fill: C.panel, stroke: C.edge, sw: 4, rx: 16 } ),
			text( 290, 526, 'U', { size: 56, weight: 700, fill: C.sun } ),
			text( 350, 526, '0.00', { id: 'un', size: 56, weight: 700, mono: true } ),
			text( 590, 526, 'V', { size: 56, weight: 700, fill: C.bounce } ),
			text( 650, 526, '0.00', { id: 'vn', size: 56, weight: 700, mono: true } ),
		] ),
	);

	// The point goes to ( a, b ) of a face, in a straight line: the mapping of a flat face is affine, so the two points stay in step.
	let last = uv( ...HOME );

	const go = ( at, duration, face, a, b, counted = false ) => {

		const m = onModel( face, a, b ), i = onImage( face, a, b ), to = uv( face, a, b );

		tl.to( '#pm', { x: m[ 0 ] - home[ 0 ][ 0 ], y: m[ 1 ] - home[ 0 ][ 1 ], duration, ease: 'none' }, at );
		tl.to( '#pi', { x: i[ 0 ] - home[ 1 ][ 0 ], y: i[ 1 ] - home[ 1 ][ 1 ], duration, ease: 'none' }, at );

		if ( counted ) {

			tl.count( '#un', at, + two( last[ 0 ] ), + two( to[ 0 ] ), { duration, step: 0.01, ease: 'none' } );
			tl.count( '#vn', at, + two( last[ 1 ] ), + two( to[ 1 ] ), { duration, step: 0.01, ease: 'none' } );

		}

		last = to;

	};

	// the sphere: equal circles on it, and what they become on the image
	const visible = ( points ) => points.map( tilted ).filter( ( p ) => p[ 2 ] > 0 ).map( ( [ x, y ] ) => [ SX + R * x, SY - R * y ] );
	const stroke = ( points, opts ) => points.length > 1 ? path( 'M ' + points.map( ( [ x, y ] ) => `${ x.toFixed( 1 ) } ${ y.toFixed( 1 ) }` ).join( ' L ' ), opts ) : '';
	const steps = Array.from( { length: 73 }, ( _, i ) => i * 5 - 180 ), grid = { stroke: C.ink, sw: 4, opacity: 0.3 };
	const LATS = [ 0, 30, 60 ];

	const rings = LATS.map( ( lat ) => {

		const c = onSphere( lat * deg, 0 ), east = [ 1, 0, 0 ], north = [ 0, Math.cos( lat * deg ), - Math.sin( lat * deg ) ];

		return Array.from( { length: 48 }, ( _, i ) => {

			const t = i / 48 * 2 * Math.PI;
			return c.map( ( v, k ) => Math.cos( RHO ) * v + Math.sin( RHO ) * ( Math.cos( t ) * east[ k ] + Math.sin( t ) * north[ k ] ) );

		} );

	} );

	const flat = rings.map( ( ring ) => ring.map( ( [ x, y, z ] ) => map( Math.asin( y ), Math.atan2( x, z ) ) ) );
	const wide = flat.map( ( ring ) => ( Math.max( ...ring.map( ( p ) => p[ 0 ] ) ) - Math.min( ...ring.map( ( p ) => p[ 0 ] ) ) ) / ( Math.max( ...ring.map( ( p ) => p[ 1 ] ) ) - Math.min( ...ring.map( ( p ) => p[ 1 ] ) ) ) );

	if ( Math.abs( wide[ 0 ] - 1 ) > 0.02 || wide[ 2 ] < 1.8 ) throw new Error( 'uv-mapping: the circle near the pole is not stretched on the image.' );

	const BALL = 'hsl(215, 50%, 36%)', top = flat[ 2 ], tx = Math.max( ...top.map( ( p ) => p[ 0 ] ) );

	d.add( group( 'globe', [
		circle( SX, SY, R, { fill: BALL, stroke: C.ink, sw: 5 } ),
		[ - 60, - 30, 0, 30, 60 ].map( ( lat ) => stroke( visible( steps.map( ( lon ) => onSphere( lat * deg, lon * deg ) ) ), grid ) ),
		[ - 60, - 30, 0, 30, 60 ].map( ( lon ) => stroke( visible( steps.filter( ( v ) => Math.abs( v ) <= 90 ).map( ( lat ) => onSphere( lat * deg, lon * deg ) ) ), grid ) ),
		rings.map( ( ring ) => polygon( visible( ring ), { fill: C.sun, stroke: C.ground, sw: 4 } ) ),
		rect( EX, EY, EW, EH, { fill: BALL, stroke: C.ink, sw: 5 } ),
		[ - 60, - 30, 0, 30, 60 ].map( ( lat ) => line( EX, map( lat * deg, 0 )[ 1 ], EX + EW, map( lat * deg, 0 )[ 1 ], grid ) ),
		[ - 120, - 60, 0, 60, 120 ].map( ( lon ) => line( map( 0, lon * deg )[ 0 ], EY, map( 0, lon * deg )[ 0 ], EY + EH, grid ) ),
		flat.map( ( ring ) => polygon( ring, { fill: C.sun, stroke: C.ground, sw: 4 } ) ),
		group( 'stretch', [
			rect( tx + 24, map( 60 * deg, 0 )[ 1 ] - 36, 250, 72, { fill: C.ground, rx: 12 } ),
			text( tx + 149, map( 60 * deg, 0 )[ 1 ] + 15, 'stretched', { size: 42, weight: 700, anchor: 'middle', fill: C.warn } ),
		] ),
	] ) );

	const note = ( id, label, fill ) => text( AREA.cx, 1176, label, { id, size: 50, weight: 700, anchor: 'middle', fill } );

	d.add( note( 'cut', 'cut along seams', C.warn ), note( 'more', 'more seams', C.warn ), note( 'even', 'even texels', C.good ) );

	const vertex = d.cue( 'Every vertex' ), inside = d.cue( 'Inside each triangle' ), unwrap = d.cue( 'Making those coordinates' ), curved = d.cue( 'No curved surface' ), seams = d.cue( 'or there are more seams' ), good = d.cue( 'A good unwrap' );

	tl.set( '#tri, #readout, #globe, #stretch, #cut, #more, #even', { opacity: 0 }, 0 );

	// the point crosses a fold, from the front to the top: one line on the model, one line on the image
	go( 0.3, 0.6, FACES.front, 0.55, 1 );
	go( 0.9, 0.6, FACES.top, 0.75, 0.7 );

	// a vertex and its two numbers
	const A = [ 1, 1 ];

	tl.to( '#seams', { opacity: 0, duration: 0.3 }, vertex - 0.3 );
	go( vertex - 0.1, 0.5, FACES.front, ...A );
	tl.set( '#un', { textContent: two( uv( FACES.front, ...A )[ 0 ] ) }, vertex );
	tl.set( '#vn', { textContent: two( uv( FACES.front, ...A )[ 1 ] ) }, vertex );
	tl.to( '#readout', { opacity: 1, duration: 0.3 }, d.cue( 'two extra numbers' ) );
	tl.pulse( '#pm, #pi', d.cue( 'its position on the image' ), { amount: 1.5 } );

	// inside a triangle the two numbers are blended
	tl.to( '#tri', { opacity: 1, duration: 0.3 }, inside );

	const stops = [[ 0.8, 0.35 ], [ 0.45, 0.15 ], [ 0.9, 0.65 ], [ 0.6, 0.3 ]], each = ( unwrap - 0.4 - inside - 0.5 ) / stops.length;

	stops.forEach( ( [ a, b ], k ) => go( inside + 0.5 + k * each, each * 0.8, FACES.front, a, b, true ) );

	// unwrapping: the cuts
	tl.to( '#tri, #readout, #pm, #pi', { opacity: 0, duration: 0.3 }, unwrap - 0.3 );
	tl.to( '#seams, #cut', { opacity: 1, duration: 0.4 }, d.cue( 'cut the model' ) );

	// a sphere does not flatten: its unwrap stretches
	tl.to( '#cube, #flat, #seams, #cut', { opacity: 0, duration: 0.3 }, curved - 0.3 );
	tl.to( '#globe', { opacity: 1, duration: 0.4 }, curved );
	tl.to( '#stretch', { opacity: 1, duration: 0.3 }, d.cue( 'the image stretches' ) );

	// or it is cut more, as the cube is
	tl.to( '#globe', { opacity: 0, duration: 0.3 }, seams - 0.3 );
	tl.to( '#cube, #flat, #seams, #more', { opacity: 1, duration: 0.4 }, seams );
	tl.to( '#more', { opacity: 0, duration: 0.3 }, good - 0.3 );
	tl.to( '#even', { opacity: 1, duration: 0.3 }, d.cue( 'keeps the texels' ) );

	// back to the first picture
	go( d.end - 0.1, 0.1, ...HOME );
	tl.to( '#even', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#pm, #pi', { opacity: 1, duration: 0.3 }, d.end + 0.1 );

}
