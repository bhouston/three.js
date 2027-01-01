// A small image of a room, path-traced with one sample per pixel: a back wall above, a chequered floor below, a light
// in the ceiling and a ball that shades the floor. A pixel's sample is one random direction that finds the light or
// does not, so the raw image is noise. It is then filtered three ways: averaged with the neighbours of a 5 by 5
// kernel whose normal, depth and material match (and with all of them, for comparison), blended with the result of
// the frame before, moved by the one pixel the camera panned, and with the lighting divided from the surface colour
// first. The samples, the filters and their errors against a reference are computed.

import { C, group, line, rect, text } from '../shared/draw.js';

const W = 12, H = 8, WALL_ROWS = 3, FRAMES = 12, BLEND = 0.2, REFERENCE = 3000;
const BIG = { x: 168, y: 600, cell: 66 }, SMALL = 33;
const LIGHT = { x: [ FRAMES - 1, FRAMES + 13 ], z: [ 0.5, 4.5 ], y: 3 }, BALL = { c: [ FRAMES + 6.5, 1.3, 2.5 ], r: 1.1 };
const KERNEL = [ 1, 4, 6, 4, 1 ], CENTRE = [ 5, 3 ];
const PAINT = { wall: [ 0.55, 0.62, 0.8 ], pale: [ 0.9, 0.66, 0.42 ], dark: [ 0.36, 0.2, 0.12 ] };

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

// What pixel ( i, j ) of a frame shows: the camera pans one pixel a frame. The rows of the wall are above those of the floor.
function surface( i, j, frame ) {

	const x = i + 0.5 + frame;

	if ( j < WALL_ROWS ) return { p: [ x, WALL_ROWS - j - 0.5, 5 ], wall: true, depth: 5, albedo: PAINT.wall };

	const z = H - j - 0.5;
	return { p: [ x, 0, z ], wall: false, depth: z, albedo: ( Math.floor( x / 2 ) + j ) % 2 === 0 ? PAINT.pale : PAINT.dark };

}

// One sample of the lighting of a surface: a direction drawn with the cosine, which is 1 when it finds the light and 0 when it does not.
function sample( { p, wall }, random ) {

	const u = random(), phi = 2 * Math.PI * random(), a = Math.sqrt( u ) * Math.cos( phi ), b = Math.sqrt( u ) * Math.sin( phi ), c = Math.sqrt( 1 - u );
	const dir = wall ? [ a, b, - c ] : [ a, c, b ];

	if ( dir[ 1 ] <= 0 ) return 0;

	// the ball is in the way
	const o = p.map( ( v, k ) => v - BALL.c[ k ] ), half = o[ 0 ] * dir[ 0 ] + o[ 1 ] * dir[ 1 ] + o[ 2 ] * dir[ 2 ];
	if ( half < 0 && half * half - ( o[ 0 ] ** 2 + o[ 1 ] ** 2 + o[ 2 ] ** 2 - BALL.r ** 2 ) > 0 ) return 0;

	const t = ( LIGHT.y - p[ 1 ] ) / dir[ 1 ], x = p[ 0 ] + t * dir[ 0 ], z = p[ 2 ] + t * dir[ 2 ];
	return x >= LIGHT.x[ 0 ] && x <= LIGHT.x[ 1 ] && z >= LIGHT.z[ 0 ] && z <= LIGHT.z[ 1 ] ? 1 : 0;

}

const grid = ( f ) => Array.from( { length: H }, ( _, j ) => Array.from( { length: W }, ( _, i ) => f( i, j ) ) );

// A frame: its surfaces, and one sample of the lighting of each, or the mean of `count`.
function shoot( frame, count, seed ) {

	const random = rng( seed ), surfaces = grid( ( i, j ) => surface( i, j, frame ) );

	return { surfaces, lighting: surfaces.map( ( row ) => row.map( ( s ) => {

		let sum = 0;
		for ( let k = 0; k < count; k ++ ) sum += sample( s, random );
		return [ sum / count ];

	} ) ) };

}

// Whether two pixels are of the same surface: the same normal and material, and no step in depth.
const alike = ( a, b ) => a.wall === b.wall && Math.abs( a.depth - b.depth ) < ( a.wall ? 0.1 : 2.5 );

// Averages every pixel with its neighbours of the kernel: all of them, or those of the same surface.
function blur( image, surfaces, aware ) {

	return grid( ( i, j ) => {

		const sum = image[ j ][ i ].map( () => 0 );
		let total = 0;

		for ( let dj = - 2; dj <= 2; dj ++ ) for ( let di = - 2; di <= 2; di ++ ) {

			const q = image[ j + dj ]?.[ i + di ];

			if ( q === undefined || ( aware && ! alike( surfaces[ j ][ i ], surfaces[ j + dj ][ i + di ] ) ) ) continue;

			const w = KERNEL[ di + 2 ] * KERNEL[ dj + 2 ];
			q.forEach( ( v, k ) => sum[ k ] += v * w );
			total += w;

		}

		return sum.map( ( v ) => v / total );

	} );

}

const times = ( image, surfaces ) => grid( ( i, j ) => surfaces[ j ][ i ].albedo.map( ( c ) => c * image[ j ][ i ][ 0 ] ) );
const rmse = ( a, b, rows ) => Math.sqrt( rows.reduce( ( sum, j ) => sum + a[ j ].reduce( ( e, pixel, i ) => e + pixel.reduce( ( s, v, k ) => s + ( v - b[ j ][ i ][ k ] ) ** 2 / pixel.length, 0 ), 0 ), 0 ) / rows.length / W );

// The frames, filtered. `split` filters the lighting and multiplies the surface colour back; without it the colour is filtered.
function denoise( split ) {

	let history = null, before = null, spatial, last;

	for ( let frame = 0; frame <= FRAMES; frame ++ ) {

		const { surfaces, lighting } = shoot( frame, 1, 1000 + frame );

		spatial = blur( split ? lighting : times( lighting, surfaces ), surfaces, true );
		before = history;

		// the frame before showed this surface one pixel to the right; the last column is new
		history = grid( ( i, j ) => history === null || i + 1 >= W ? spatial[ j ][ i ] : spatial[ j ][ i ].map( ( v, k ) => history[ j ][ i + 1 ][ k ] + ( v - history[ j ][ i + 1 ][ k ] ) * BLEND ) );
		last = { surfaces, lighting };

	}

	const paint = ( image ) => split ? times( image, last.surfaces ) : image;

	return { ...last, raw: times( last.lighting, last.surfaces ), spatial: paint( spatial ), temporal: paint( history ), before, light: history };

}

export default function ( d ) {

	const { tl } = d, all = Array.from( { length: H }, ( _, j ) => j ), edge = [ WALL_ROWS - 1, WALL_ROWS ];
	const mixed = denoise( false ), clean = denoise( true ), { surfaces, raw } = clean;
	const exact = shoot( FRAMES, REFERENCE, 5 ), truth = times( exact.lighting, surfaces ), plain = blur( raw, surfaces, false );

	// less noisy than the input, and sharper at the edge than a blur that ignores the surfaces
	const error = { raw: rmse( raw, truth, all ), spatial: rmse( clean.spatial, truth, all ), temporal: rmse( clean.temporal, truth, all ) };

	// the step in colour from the last row of the wall to the first of the floor
	const rise = ( image ) => image[ edge[ 0 ] ].reduce( ( sum, pixel, i ) => sum + pixel.reduce( ( s, v, k ) => s + Math.abs( v - image[ edge[ 1 ] ][ i ][ k ] ), 0 ), 0 ) / W;
	const rises = { truth: rise( truth ), aware: rise( clean.spatial ), plain: rise( plain ) };

	if ( error.spatial > 0.5 * error.raw || error.temporal > 0.75 * error.spatial ) throw new Error( `denoising: the filters do not remove the noise (${ JSON.stringify( error ) }).` );
	if ( rises.plain > 0.7 * rises.aware || rises.aware < 0.8 * rises.truth ) throw new Error( `denoising: the edge is no sharper than with a plain blur (${ JSON.stringify( rises ) }).` );

	// the texture: the step between the squares of the floor survives only when the lighting is filtered apart from the colour
	const step = ( image ) => {

		let sum = 0, count = 0;

		for ( let j = WALL_ROWS; j < H; j ++ ) for ( let i = 0; i + 1 < W; i ++ ) if ( surfaces[ j ][ i ].albedo !== surfaces[ j ][ i + 1 ].albedo ) {

			sum += Math.abs( image[ j ][ i ][ 0 ] - image[ j ][ i + 1 ][ 0 ] ); count ++;

		}

		return sum / count;

	};

	const steps = { truth: step( truth ), mixed: step( mixed.temporal ), clean: step( clean.temporal ) };

	if ( steps.clean < 2 * steps.mixed || steps.clean < 0.65 * steps.truth ) throw new Error( `denoising: dividing the colour out does not keep the texture (${ JSON.stringify( steps ) }).` );

	const level = 1.05 * Math.max( ...truth.flat( 2 ) ), bright = 1.05 * Math.max( ...exact.lighting.flat( 2 ) );
	const shade = ( v, top = level ) => `rgb(${ [ 0, 1, 2 ].map( ( k ) => Math.round( 255 * Math.min( 1, ( v[ k ] ?? v[ 0 ] ) / top ) ** ( 1 / 2.2 ) ) ).join( ',' ) })`;

	// An image as pixels. `keep` chooses the columns.
	const picture = ( id, image, { x = BIG.x, y = BIG.y, cell = BIG.cell, top, keep = () => true } = {} ) => group( id, [
		image.map( ( row, j ) => row.map( ( v, i ) => keep( i ) ? rect( x + i * cell, y + j * cell, cell + 0.5, cell + 0.5, { fill: shade( v, top ) } ) : '' ) ),
	] );

	const right = BIG.x + W * BIG.cell, bottom = BIG.y + H * BIG.cell, middle = BIG.x + W / 2 * BIG.cell;
	const cell = ( i, j ) => [ BIG.x + i * BIG.cell, BIG.y + j * BIG.cell ];
	const near = [];

	for ( let dj = - 2; dj <= 2; dj ++ ) for ( let di = - 2; di <= 2; di ++ ) if ( di !== 0 || dj !== 0 ) near.push( [ CENTRE[ 0 ] + di, CENTRE[ 1 ] + dj ] );

	const same = near.filter( ( [ i, j ] ) => alike( surfaces[ CENTRE[ 1 ] ][ CENTRE[ 0 ] ], surfaces[ j ][ i ] ) ), across = near.filter( ( q ) => ! same.includes( q ) );

	if ( across.length < 5 || same.length < 10 ) throw new Error( 'denoising: the kernel that is shown does not straddle the edge.' );

	const name = ( id, x, label, fill ) => text( x, 1184, label, { id, size: 44, weight: 700, anchor: 'middle', fill } );

	d.add(
		// the image, at every stage
		picture( 'raw', raw ),
		picture( 'spatial', mixed.spatial ),
		picture( 'temporal', mixed.temporal ),
		picture( 'final-left', clean.temporal, { keep: ( i ) => i < W / 2 } ),
		picture( 'final-right', clean.temporal, { keep: ( i ) => i >= W / 2 } ),
		rect( BIG.x, BIG.y, W * BIG.cell, H * BIG.cell, { id: 'frame', stroke: C.edge, sw: 4 } ),
		line( middle, BIG.y - 14, middle, bottom + 14, { id: 'divide', stroke: C.ink, sw: 6 } ),

		// the kernel of one pixel of the floor, by the wall
		group( 'kernel', [
			rect( ...cell( CENTRE[ 0 ] - 2, CENTRE[ 1 ] - 2 ), 5 * BIG.cell, 5 * BIG.cell, { stroke: C.ink, sw: 6 } ),
			rect( ...cell( ...CENTRE ), BIG.cell, BIG.cell, { stroke: C.sun, sw: 8 } ),
		] ),
		group( 'same', same.map( ( q ) => rect( cell( ...q )[ 0 ] + 8, cell( ...q )[ 1 ] + 8, BIG.cell - 16, BIG.cell - 16, { stroke: C.good, sw: 5, rx: 6 } ) ) ),
		group( 'across', across.map( ( q ) => {

			const [ x, y ] = cell( ...q ), m = 16, far = BIG.cell - 16;
			return [ line( x + m, y + m, x + far, y + far, { stroke: C.warn, sw: 8 } ), line( x + m, y + far, x + far, y + m, { stroke: C.warn, sw: 8 } ) ];

		} ) ),

		// the result of the frame before, which is moved one pixel to where its surfaces are now
		group( 'ghost', [
			picture( null, mixed.before ),
			rect( BIG.x, BIG.y, W * BIG.cell, H * BIG.cell, { stroke: C.bounce, sw: 8, dash: '22 14' } ),
		] ),

		// the lighting, the surface colour, and their product
		group( 'parts', [
			picture( 'noisy-light', clean.lighting, { x: 90, y: 600, cell: SMALL, top: bright } ),
			picture( 'clean-light', clean.light, { x: 90, y: 600, cell: SMALL, top: bright } ),
			rect( 90, 600, W * SMALL, H * SMALL, { stroke: C.sun, sw: 5 } ),
			picture( null, grid( ( i, j ) => surfaces[ j ][ i ].albedo ), { x: 594, y: 600, cell: SMALL, top: 1 } ),
			rect( 594, 600, W * SMALL, H * SMALL, { stroke: C.bounce, sw: 5 } ),
			text( 540, 765, '×', { size: 90, weight: 700, anchor: 'middle' } ),
			text( 90 + W * SMALL / 2, 918, 'lighting', { size: 44, weight: 700, anchor: 'middle', fill: C.sun } ),
			text( 594 + W * SMALL / 2, 918, 'colour', { size: 44, weight: 700, anchor: 'middle', fill: C.bounce } ),
		] ),
		group( 'product', [
			picture( null, clean.temporal, { x: 342, y: 936, cell: SMALL } ),
			rect( 342, 936, W * SMALL, H * SMALL, { stroke: C.good, sw: 5 } ),
			text( 280, 1098, '=', { size: 90, weight: 700, anchor: 'middle' } ),
		] ),

		name( 'name-noisy', ( BIG.x + middle ) / 2, 'noisy', C.warn ),
		name( 'name-clean', ( middle + right ) / 2, 'denoised', C.good ),
		name( 'name-same', 540, 'same surface only', C.good ),
		name( 'name-last', 540, '+ last frame', C.bounce ),
	);

	const mostly = d.cue( 'The raw image' ), neighbours = d.cue( 'Neighbouring pixels' ), averages = d.cue( 'so it averages' ), only = d.cue( 'but only where' ), sharp = d.cue( 'so edges stay' );
	const also = d.cue( 'It also reuses' ), moved = d.cue( 'moved to where' ), separate = d.cue( 'Separate the lighting' ), textures = d.cue( 'so textures' ), how = d.cue( 'That\'s how' ), becomes = d.cue( 'becomes a clean' );

	tl.set( '#spatial, #temporal, #final-left, #kernel, #same, #across, #ghost, #parts, #clean-light, #product, #name-same, #name-last', { opacity: 0 }, 0 );

	// all of it is noise
	tl.to( '#final-right, #divide, #name-clean', { opacity: 0, duration: 0.4 }, mostly );
	tl.to( '#name-noisy', { attr: { x: 540 }, duration: 0.4 }, mostly );

	// a pixel, its neighbours, and those of the other surface
	tl.to( '#kernel', { opacity: 1, duration: 0.3 }, neighbours );
	tl.to( '#same', { opacity: 1, duration: 0.3 }, averages );
	tl.to( '#across', { opacity: 1, duration: 0.3 }, only );
	tl.to( '#name-noisy', { opacity: 0, duration: 0.2 }, only - 0.2 );
	tl.to( '#name-same', { opacity: 1, duration: 0.3 }, only );
	tl.to( '#spatial', { opacity: 1, duration: 0.5 }, sharp );
	tl.to( '#kernel, #same, #across', { opacity: 0, duration: 0.3 }, also - 0.4 );

	// the frame before, moved
	tl.to( '#name-same', { opacity: 0, duration: 0.2 }, also - 0.2 );
	tl.to( '#name-last', { opacity: 1, duration: 0.3 }, also );
	tl.fromTo( '#ghost', { x: 130, y: - 60 }, { x: 14, y: - 14, opacity: 0.9, duration: 0.5, immediateRender: false }, also );
	tl.to( '#ghost', { x: - BIG.cell, y: 0, duration: 0.6 }, moved );
	tl.to( '#temporal', { opacity: 1, duration: 0.4 }, moved + 0.6 );
	tl.to( '#ghost', { opacity: 0, duration: 0.4 }, moved + 0.7 );

	// the lighting apart from the colour
	tl.to( '#raw, #spatial, #temporal, #frame, #name-last', { opacity: 0, duration: 0.3 }, separate - 0.3 );
	tl.to( '#parts', { opacity: 1, duration: 0.3 }, separate );
	tl.to( '#clean-light', { opacity: 1, duration: 0.5 }, textures - 0.6 );
	tl.to( '#product', { opacity: 1, duration: 0.3 }, textures );

	// one sample per pixel, and the frame it becomes
	tl.to( '#parts, #product', { opacity: 0, duration: 0.3 }, how - 0.3 );
	tl.set( '#name-noisy', { attr: { x: ( BIG.x + middle ) / 2 } }, how - 0.3 );
	tl.to( '#raw, #frame, #name-noisy', { opacity: 1, duration: 0.3 }, how );
	tl.to( '#final-left, #final-right', { opacity: 1, duration: 0.5 }, becomes );
	tl.to( '#name-noisy', { opacity: 0, duration: 0.2 }, becomes );
	tl.to( '#name-clean', { opacity: 1, duration: 0.3 }, becomes );

	// back to the first picture
	tl.to( '#final-left', { opacity: 0, duration: 0.4 }, d.end );
	tl.to( '#divide, #name-noisy', { opacity: 1, duration: 0.4 }, d.end );

}
