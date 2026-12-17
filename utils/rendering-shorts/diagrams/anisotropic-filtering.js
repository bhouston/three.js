// A striped road receding to the horizon, rendered twice in chunky pixels: with trilinear filtering, whose one mip level
// per pixel fits the long side of the footprint, and with anisotropic filtering, which averages several trilinear reads
// spread along the long axis, each of a sharper level. Between the two, one pixel of the road and its footprint on the
// texture: a long thin strip, the square mip texel that covers it, and the samples along it. All of it is computed.

import { C, AREA, group, polygon, rect, text } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( encode( Math.min( 1, Math.max( 0, v ) ) ) * 255 ) ).join( ',' ) })`;
const luma = ( c ) => 0.2126 * c[ 0 ] + 0.7152 * c[ 1 ] + 0.0722 * c[ 2 ];

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const SIZE = 32, PERIOD = 8; // texels of the texture, and of one line and one gap
const COLS = 30, ROWS = 8, CELL = 30; // the pixels of a road
const NEAR = 3.5, FOCAL = 30, SCALE = 5; // rows from the horizon to the top row, the focal length in pixels, texels per pixel one row from the horizon
const MOST = 16; // the most samples of one pixel
const PICK = [ 15, 0 ]; // the pixel that is followed
const SHIFT = PERIOD / 2 - SCALE * ( PICK[ 0 ] + 0.5 - COLS / 2 ) / ( PICK[ 1 ] + 0.5 + NEAR ); // puts it on the middle of a line
const TOPS = [ 640, 960 ], CROP = { w: 30, h: 10, y: 900 }; // where the roads are drawn, and the piece of the texture

export default function ( d ) {

	const { tl } = d, random = mulberry32( 11 );

	// the texture, in light: lines that run along the road, on asphalt with a grain
	const base = Array.from( { length: SIZE }, () => Array.from( { length: SIZE }, ( _, s ) => {

		const grain = random();
		return s % PERIOD >= 2 && s % PERIOD < 6 ? [ 0.86 + 0.1 * grain, 0.86 + 0.1 * grain, 0.8 + 0.1 * grain ] : [ 0.02 + 0.04 * grain, 0.025 + 0.04 * grain, 0.04 + 0.04 * grain ];

	} ) );

	const levels = [ base ];

	while ( levels.at( - 1 ).length > 1 ) {

		const last = levels.at( - 1 ), n = last.length / 2;
		levels.push( Array.from( { length: n }, ( _, j ) => Array.from( { length: n }, ( _, i ) => [ 0, 1, 2 ].map( ( k ) => ( last[ 2 * j ][ 2 * i ][ k ] + last[ 2 * j ][ 2 * i + 1 ][ k ] + last[ 2 * j + 1 ][ 2 * i ][ k ] + last[ 2 * j + 1 ][ 2 * i + 1 ][ k ] ) / 4 ) ) ) );

	}

	const texel = ( k, s, t ) => {

		const n = levels[ k ].length; return levels[ k ][ ( ( t % n ) + n ) % n ][ ( ( s % n ) + n ) % n ];

	};

	// a bilinear read of one level at ( s, t ), in texels of the base level, and a trilinear read at a level of detail
	const bilinear = ( k, s, t ) => {

		const x = s / 2 ** k - 0.5, y = t / 2 ** k - 0.5, i = Math.floor( x ), j = Math.floor( y ), fx = x - i, fy = y - j;
		return [ 0, 1, 2 ].map( ( c ) => ( texel( k, i, j )[ c ] * ( 1 - fx ) + texel( k, i + 1, j )[ c ] * fx ) * ( 1 - fy ) + ( texel( k, i, j + 1 )[ c ] * ( 1 - fx ) + texel( k, i + 1, j + 1 )[ c ] * fx ) * fy );

	};

	const trilinear = ( s, t, lod ) => {

		const clamped = Math.min( levels.length - 1, Math.max( 0, lod ) ), k = Math.min( levels.length - 2, Math.floor( clamped ) ), a = bilinear( k, s, t ), b = bilinear( k + 1, s, t );
		return a.map( ( v, c ) => v + ( b[ c ] - v ) * ( clamped - k ) );

	};

	// where a point of the screen lands on the road: s across it, t along it
	const land = ( x, y ) => [ SCALE * ( x - COLS / 2 ) / ( y + NEAR ) + SHIFT, SCALE * FOCAL / ( y + NEAR ) ];

	// the footprint of a pixel: what a step of one pixel across and down the screen is on the texture
	const footprint = ( col, row ) => {

		const sx = col + 0.5 - COLS / 2, sy = row + 0.5 + NEAR, [ s, t ] = land( col + 0.5, row + 0.5 );
		const across = [ SCALE / sy, 0 ], down = [ - SCALE * sx / sy ** 2, - SCALE * FOCAL / sy ** 2 ];
		const [ minor, major ] = Math.hypot( ...across ) < Math.hypot( ...down ) ? [ across, down ] : [ down, across ];

		return { s, t, major, long: Math.hypot( ...major ), short: Math.hypot( ...minor ) };

	};

	// trilinear: one read, at the level of the long side
	const isotropic = ( { s, t, long } ) => trilinear( s, t, Math.log2( long ) );

	// anisotropic: reads spread along the long axis, each at a level sharper by their number
	const samples = ( { s, t, major, long, short } ) => {

		const count = Math.min( MOST, Math.ceil( long / short ) );
		return { count, lod: Math.log2( long / count ), at: Array.from( { length: count }, ( _, i ) => [ s + major[ 0 ] * ( ( i + 0.5 ) / count - 0.5 ), t + major[ 1 ] * ( ( i + 0.5 ) / count - 0.5 ) ] ) };

	};

	const anisotropic = ( foot ) => {

		const { count, lod, at } = samples( foot ), sum = [ 0, 0, 0 ];

		for ( const [ s, t ] of at ) trilinear( s, t, lod ).forEach( ( v, c ) => sum[ c ] += v / count );

		return sum;

	};

	const render = ( filter ) => Array.from( { length: ROWS }, ( _, row ) => Array.from( { length: COLS }, ( _, col ) => filter( footprint( col, row ) ) ) );
	const blurred = render( isotropic ), crisp = render( anisotropic );

	// the lines are lost in the farthest row of the trilinear road and kept in every row of the anisotropic one, and both keep them up close
	const contrast = ( row ) => Math.max( ...row.map( luma ) ) - Math.min( ...row.map( luma ) );

	if ( contrast( blurred[ 0 ] ) > 0.1 || contrast( blurred[ ROWS - 1 ] ) < 0.5 || Math.min( ...crisp.map( contrast ) ) < 0.5 ) throw new Error( 'anisotropic-filtering: the far lines are not blurred by trilinear and kept by anisotropic.' );

	const foot = footprint( ...PICK ), taken = samples( foot ), one = isotropic( foot ), many = anisotropic( foot );

	if ( foot.long / foot.short < 4 || taken.count < 4 || taken.lod > Math.log2( foot.long ) - 2 ) throw new Error( 'anisotropic-filtering: the footprint is not a long thin strip.' );
	if ( luma( many ) < 0.7 || Math.abs( luma( one ) - 0.45 ) > 0.15 ) throw new Error( 'anisotropic-filtering: the pixel is not on a line, or the mip level does not blur it.' );

	const road = ( image, top, id, name, word, fill ) => group( id, [
		rect( AREA.x - 5, top - 5, COLS * CELL + 10, ROWS * CELL + 10, { fill: C.edge, stroke: C.ink, sw: 4, rx: 4 } ),
		image.map( ( row, j ) => row.map( ( c, i ) => rect( AREA.x + i * CELL, top + j * CELL, CELL + 0.5, CELL + 0.5, { fill: css( c ) } ) ) ),
		text( AREA.x, top - 22, name, { size: 46, weight: 700, head: true } ),
		text( AREA.right, top - 22, word, { size: 46, weight: 700, anchor: 'end', fill } ),
	] );

	d.add( road( blurred, TOPS[ 0 ], 'iso', 'TRILINEAR', 'blur', C.warn ), road( crisp, TOPS[ 1 ], 'aniso', 'ANISOTROPIC', 'crisp', C.good ) );

	// the piece of the texture under the pixel: t runs to the right, s down
	const s0 = Math.round( foot.s - CROP.h / 2 ), t0 = Math.round( foot.t - CROP.w / 2 );
	const on = ( [ s, t ] ) => [ AREA.x + ( t - t0 ) * CELL, CROP.y + ( s - s0 ) * CELL ];
	const [ col, row ] = PICK, corners = [[ col, row ], [ col + 1, row ], [ col + 1, row + 1 ], [ col, row + 1 ]].map( ( [ x, y ] ) => on( land( x, y ) ) );
	const square = ( [ s, t ], side, opts ) => rect( ...on( [ s - side / 2, t - side / 2 ] ), side * CELL, side * CELL, opts );
	const swatch = ( id, c ) => rect( AREA.right - 116, 450, 116, 116, { id, fill: css( c ), stroke: C.ink, sw: 5 } );
	const title = ( id, label, fill ) => text( AREA.x, 526, label, { id, size: 50, weight: 700, head: true, fill } );

	d.add(
		rect( AREA.x + col * CELL - 7, TOPS[ 0 ] + row * CELL - 7, CELL + 14, CELL + 14, { id: 'ring', stroke: C.sun, sw: 7 } ),
		group( 'crop', [
			rect( AREA.x - 5, CROP.y - 5, CROP.w * CELL + 10, CROP.h * CELL + 10, { fill: C.edge, stroke: C.ink, sw: 4, rx: 4 } ),
			Array.from( { length: CROP.w * CROP.h }, ( _, q ) => rect( AREA.x + q % CROP.w * CELL, CROP.y + Math.floor( q / CROP.w ) * CELL, CELL + 0.5, CELL + 0.5, { fill: css( texel( 0, s0 + Math.floor( q / CROP.w ), t0 + q % CROP.w ) ) } ) ),
		] ),
		square( [ foot.s, foot.t ], foot.long, { id: 'mip', fill: C.warn, 'fill-opacity': 0.3, stroke: C.warn, sw: 8 } ),
		polygon( corners, { id: 'strip', fill: C.sun, 'fill-opacity': 0.35, stroke: C.sun, sw: 7, 'stroke-linejoin': 'round' } ),
		group( 'taps', taken.at.map( ( p ) => square( p, 2 ** taken.lod, { cls: 'tap', fill: C.good, 'fill-opacity': 0.35, stroke: C.good, sw: 6 } ) ) ),
		title( 'covers', 'ONE PIXEL COVERS', C.sun ), title( 'level', 'ONE MIP TEXEL', C.warn ), title( 'along', 'SAMPLES ALONG IT', C.good ),
		swatch( 'gets1', one ), swatch( 'gets2', many ),
	);

	const why = d.cue( 'Here is why' ), strip = d.cue( 'one pixel covers' ), mip = d.cue( 'A mipmap can only' ), fix = d.cue( 'Anisotropic filtering fixes' ), crispAt = d.cue( 'The road markings' );

	tl.set( '#ring, #crop, #mip, #strip, #covers, #level, #along, #gets1, #gets2, .tap', { opacity: 0 }, 0 );

	// one pixel of the blurred road, and what it covers on the texture
	tl.to( '#aniso', { opacity: 0, duration: 0.3 }, why );
	tl.to( '#ring', { opacity: 1, duration: 0.3 }, d.cue( 'On a steep surface' ) );
	tl.to( '#crop, #strip, #covers', { opacity: 1, duration: 0.3 }, strip );

	// a mip texel is square: the one as long as the strip is far too wide
	tl.to( '#covers', { opacity: 0, duration: 0.3 }, mip - 0.3 );
	tl.to( '#level', { opacity: 1, duration: 0.3 }, mip );
	tl.to( '#mip', { opacity: 1, duration: 0.4 }, d.cue( 'Pick the level' ) );
	tl.to( '#gets1', { opacity: 1, duration: 0.3 }, d.cue( 'the short side is blurred' ) );

	// several sharper samples along the strip
	tl.to( '#level, #mip, #gets1', { opacity: 0, duration: 0.3 }, fix - 0.3 );
	tl.to( '#along', { opacity: 1, duration: 0.3 }, d.cue( 'take several samples' ) );
	tl.to( '.tap', { opacity: 1, duration: 0.2, stagger: 0.12 }, d.cue( 'take several samples' ) );
	tl.to( '#gets2', { opacity: 1, duration: 0.3 }, d.cue( 'and average them' ) );

	// back to the first picture: the two roads
	tl.to( '#ring, #crop, #strip, #along, #gets2, .tap', { opacity: 0, duration: 0.3 }, crispAt - 0.3 );
	tl.to( '#aniso', { opacity: 1, duration: 0.4 }, crispAt );

}
