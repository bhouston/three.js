// Level of detail: a statue (a lathed chess pawn) meshed three times, each with about a quarter of the triangles of the last
// (its profile is simplified by the method of Visvalingam and Whyatt, which removes the point that changes the area least),
// and drawn at the size it has at three distances. Far away the full mesh is rasterized into a few pixels and most of its
// triangles are smaller than one; at that size the full and the rough mesh give nearly the same pixels. Then the switch:
// a pop, a cross-fade, and clusters (bands of the mesh with their borders kept) that change one at a time.
// The meshes, their triangle counts, the lighting and the pixels are computed.

import { C, group, line, polygon, rect, text } from '../shared/draw.js';

const PITCH = 0.3; // the view, from a little above
const LIGHT = [ - 0.5, 0.6, 0.62 ]; // toward the light
const STONE = [ 178, 186, 200 ];
const LODS = [[ 24, 20 ], [ 12, 10 ], [ 6, 5 ]]; // segments around and rows along the profile
const TALL = 12, SUPER = 6; // the far statue is this many pixels tall; samples a pixel side
const TINTS = [[ 214, 96, 77 ], [ 226, 160, 60 ], [ 92, 164, 120 ], [ 78, 140, 200 ], [ 150, 110, 190 ]]; // the clusters

const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const unit = ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) );

// The profile of the pawn, as radius and height: a base, a stem, a collar and a round head.
function profile() {

	const points = [[ 0, 0 ], [ 0.21, 0 ], [ 0.21, 0.05 ], [ 0.165, 0.11 ], [ 0.12, 0.2 ], [ 0.085, 0.35 ], [ 0.07, 0.5 ], [ 0.068, 0.58 ], [ 0.13, 0.61 ], [ 0.13, 0.65 ]];

	for ( let t = - 64; t <= 90; t += 7 ) points.push( [ 0.16 * Math.cos( t * Math.PI / 180 ), 0.84 + 0.16 * Math.sin( t * Math.PI / 180 ) ] );

	points[ points.length - 1 ][ 0 ] = 0;

	return points;

}

// `count` + 1 points of the profile, evenly spaced along it.
function resample( count ) {

	const points = profile(), lengths = [ 0 ];

	for ( let i = 1; i < points.length; i ++ ) lengths.push( lengths[ i - 1 ] + Math.hypot( points[ i ][ 0 ] - points[ i - 1 ][ 0 ], points[ i ][ 1 ] - points[ i - 1 ][ 1 ] ) );

	return Array.from( { length: count + 1 }, ( _, k ) => {

		const s = lengths[ lengths.length - 1 ] * k / count, i = Math.min( points.length - 2, lengths.findLastIndex( ( length ) => length <= s ) ), t = ( s - lengths[ i ] ) / ( lengths[ i + 1 ] - lengths[ i ] );
		return [ points[ i ][ 0 ] + ( points[ i + 1 ][ 0 ] - points[ i ][ 0 ] ) * t, points[ i ][ 1 ] + ( points[ i + 1 ][ 1 ] - points[ i ][ 1 ] ) * t ];

	} );

}

// A profile with `count` + 1 of its points: the point whose removal changes the area least goes first (Visvalingam-Whyatt).
function simplify( rows, count ) {

	const kept = [ ...rows ], area = ( i ) => Math.abs( ( kept[ i ][ 0 ] - kept[ i - 1 ][ 0 ] ) * ( kept[ i + 1 ][ 1 ] - kept[ i - 1 ][ 1 ] ) - ( kept[ i ][ 1 ] - kept[ i - 1 ][ 1 ] ) * ( kept[ i + 1 ][ 0 ] - kept[ i - 1 ][ 0 ] ) );

	while ( kept.length > count + 1 ) {

		let least = 1;

		for ( let i = 2; i < kept.length - 1; i ++ ) if ( area( i ) < area( least ) ) least = i;

		kept.splice( least, 1 );

	}

	return kept;

}

// The triangles of a profile turned around its axis, in the view: each has its corners, its normal and its lighting.
function lathe( segments, rows ) {

	const light = unit( LIGHT ), triangles = [];
	const at = ( [ r, h ], j ) => {

		const a = 2 * Math.PI * j / segments, x = r * Math.cos( a ), z = r * Math.sin( a );
		return [ x, h * Math.cos( PITCH ) - z * Math.sin( PITCH ), h * Math.sin( PITCH ) + z * Math.cos( PITCH ) ];

	};

	for ( let i = 0; i + 1 < rows.length; i ++ ) for ( let j = 0; j < segments; j ++ ) {

		const quad = [ at( rows[ i ], j ), at( rows[ i ], j + 1 ), at( rows[ i + 1 ], j + 1 ), at( rows[ i + 1 ], j ) ];

		for ( const corners of [[ quad[ 0 ], quad[ 1 ], quad[ 2 ] ], [ quad[ 0 ], quad[ 2 ], quad[ 3 ] ]] ) {

			const [ a, b, c ] = corners, u = b.map( ( v, k ) => v - a[ k ] ), w = c.map( ( v, k ) => v - a[ k ] );
			const n = [ u[ 1 ] * w[ 2 ] - u[ 2 ] * w[ 1 ], u[ 2 ] * w[ 0 ] - u[ 0 ] * w[ 2 ], u[ 0 ] * w[ 1 ] - u[ 1 ] * w[ 0 ] ], area = Math.hypot( ...n );

			if ( area < 1e-12 ) continue; // at the axis a quad is one triangle

			const normal = n.map( ( v ) => - v / area ); // outward, for a profile that runs from the bottom to the top

			triangles.push( { corners, normal, depth: ( a[ 2 ] + b[ 2 ] + c[ 2 ] ) / 3, lit: Math.pow( 0.22 + 0.78 * Math.max( 0, dot( normal, light ) ), 1 / 2.2 ) } );

		}

	}

	return triangles;

}

export default function ( d ) {

	const { tl } = d;
	const profiles = LODS.map( ( [ , rows ] ) => simplify( resample( LODS[ 0 ][ 1 ] ), rows ) ), meshes = LODS.map( ( [ segments ], i ) => lathe( segments, profiles[ i ] ) ), counts = meshes.map( ( mesh ) => mesh.length );

	if ( counts.some( ( count, i ) => i > 0 && count >= counts[ i - 1 ] ) ) throw new Error( 'level-of-detail: a level has not fewer triangles than the last.' );

	// the statue fills a box: its lowest point is at the foot of the box and its height is that of the box
	const ys = meshes[ 0 ].flatMap( ( triangle ) => triangle.corners.map( ( p ) => p[ 1 ] ) ), low = Math.min( ...ys ), span = Math.max( ...ys ) - low;
	const placed = ( cx, foot, height ) => ( [ x, y ] ) => [ cx + x * height / span, foot - ( y - low ) * height / span ];
	const shown = ( mesh ) => mesh.filter( ( triangle ) => triangle.normal[ 2 ] > 0 ).sort( ( a, b ) => a.depth - b.depth ); // the far ones first
	const rgb = ( color, k = 1 ) => `rgb(${ color.map( ( c ) => Math.round( c * k ) ).join( ',' ) })`;

	const statue = ( mesh, cx, foot, height, { tint = STONE, fill = true } = {} ) => {

		const on = placed( cx, foot, height );
		return shown( mesh ).map( ( triangle ) => polygon( triangle.corners.map( on ), { fill: fill ? rgb( tint, triangle.lit ) : 'none', stroke: C.ink, 'stroke-opacity': fill ? 0.3 : 0.6, sw: 4, 'stroke-linejoin': 'round' } ) );

	};

	// A mesh rasterized into pixels: each is the average of its samples, over the ground.
	const ground = [ 1, 3, 5 ].map( ( i ) => parseInt( C.ground.slice( i, i + 2 ), 16 ) );
	const raster = ( mesh, columns, rows ) => {

		const on = placed( columns / 2, rows - 0.5, TALL ), triangles = shown( mesh ).reverse().map( ( triangle ) => ( { lit: triangle.lit, p: triangle.corners.map( on ) } ) );
		const inside = ( [ a, b, c ], x, y ) => {

			const e = ( p, q ) => ( q[ 0 ] - p[ 0 ] ) * ( y - p[ 1 ] ) - ( q[ 1 ] - p[ 1 ] ) * ( x - p[ 0 ] ), s = [ e( a, b ), e( b, c ), e( c, a ) ];
			return s.every( ( v ) => v >= 0 ) || s.every( ( v ) => v <= 0 );

		};

		return Array.from( { length: rows }, ( _, row ) => Array.from( { length: columns }, ( _, column ) => {

			const sum = [ 0, 0, 0 ];

			for ( let i = 0; i < SUPER; i ++ ) for ( let j = 0; j < SUPER; j ++ ) {

				const x = column + ( i + 0.5 ) / SUPER, y = row + ( j + 0.5 ) / SUPER, hit = triangles.find( ( triangle ) => inside( triangle.p, x, y ) ); // the nearest is first

				STONE.forEach( ( c, k ) => ( sum[ k ] += hit ? c * hit.lit : ground[ k ] ) );

			}

			return sum.map( ( v ) => v / SUPER / SUPER );

		} ) );

	};

	const pixels = ( image, x, y, size, cls ) => image.flatMap( ( row, j ) => row.map( ( color, i ) => rect( x + i * size, y + j * size, size, size, { fill: rgb( color ), stroke: C.edge, sw: 4, cls } ) ) );
	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 44, weight: 700, anchor: 'middle', ...opts } );

	// 1. the three levels, each at the size of its distance: twice as far is half as tall
	const ROW = [[ 240, 500 ], [ 570, 250 ], [ 840, 125 ]], FOOT = 1075;

	d.add( group( 'row', [
		meshes.map( ( mesh, i ) => group( 'at' + i, [ statue( mesh, ROW[ i ][ 0 ], FOOT, ROW[ i ][ 1 ] ), label( ROW[ i ][ 0 ], FOOT + 62, String( counts[ i ] ), { fill: C.sun } ) ] ) ),
		label( ROW[ 0 ][ 0 ], 1192, 'near', { fill: C.dim, size: 40 } ), label( ROW[ 2 ][ 0 ], 1192, 'far', { fill: C.dim, size: 40 } ),
		line( ROW[ 0 ][ 0 ] + 80, 1180, ROW[ 2 ][ 0 ] - 70, 1180, { stroke: C.faint, sw: 4, dash: '4 14' } ),
	] ) );

	// 2. the full mesh, far away: a few pixels, and most of its triangles are smaller than one
	const SIZE = 58, COLUMNS = 7, ROWS = 13, GRID = { x: 100, y: 1190 - ROWS * SIZE }, image = raster( meshes[ 0 ], COLUMNS, ROWS );
	const big = placed( GRID.x + COLUMNS * SIZE / 2, GRID.y + ( ROWS - 0.5 ) * SIZE, TALL * SIZE ), seen = shown( meshes[ 0 ] ).map( ( triangle ) => triangle.corners.map( big ) );
	const area = ( [ a, b, c ] ) => Math.abs( ( b[ 0 ] - a[ 0 ] ) * ( c[ 1 ] - a[ 1 ] ) - ( b[ 1 ] - a[ 1 ] ) * ( c[ 0 ] - a[ 0 ] ) ) / 2;

	if ( seen.filter( ( p ) => area( p ) < SIZE * SIZE ).length < seen.length * 0.9 ) throw new Error( 'level-of-detail: most triangles are not smaller than a pixel.' );

	// the pixel with the most triangles in it
	const inPixel = new Map();

	for ( const p of seen ) {

		const key = Math.floor( ( ( p[ 0 ][ 0 ] + p[ 1 ][ 0 ] + p[ 2 ][ 0 ] ) / 3 - GRID.x ) / SIZE ) + ',' + Math.floor( ( ( p[ 0 ][ 1 ] + p[ 1 ][ 1 ] + p[ 2 ][ 1 ] ) / 3 - GRID.y ) / SIZE );
		inPixel.set( key, ( inPixel.get( key ) ?? 0 ) + 1 );

	}

	const [ busiest, most ] = [ ...inPixel ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] )[ 0 ], [ column, row ] = busiest.split( ',' ).map( Number );

	if ( most < 4 ) throw new Error( 'level-of-detail: no pixel holds several triangles.' );

	const side = GRID.x + COLUMNS * SIZE + 40;

	d.add( group( 'far', [
		group( 'full', statue( meshes[ 0 ], GRID.x + COLUMNS * SIZE / 2, GRID.y + ( ROWS - 0.5 ) * SIZE, TALL * SIZE ) ),
		group( 'pixels', pixels( image, GRID.x, GRID.y, SIZE ) ),
		group( 'over', statue( meshes[ 0 ], GRID.x + COLUMNS * SIZE / 2, GRID.y + ( ROWS - 0.5 ) * SIZE, TALL * SIZE, { fill: false } ) ),
		group( 'tall', [ text( side, 560, 'far away:', { size: 44, fill: C.dim } ), text( side, 620, `${ TALL } pixels tall`, { size: 44, weight: 700 } ) ] ),
		group( 'one', [
			rect( GRID.x + column * SIZE, GRID.y + row * SIZE, SIZE, SIZE, { stroke: C.warn, sw: 9 } ),
			text( side, 800, '1 pixel', { size: 50, weight: 700, fill: C.warn } ), text( side, 862, `${ most } triangles`, { size: 50, weight: 700, fill: C.warn } ),
		] ),
	] ) );

	// 3. the levels, side by side at one size
	d.add( group( 'levels', [
		meshes.map( ( mesh, i ) => group( undefined, [ statue( mesh, 240 + i * 300, 1080, 590 ), label( 240 + i * 300, 1142, String( counts[ i ] ), { fill: C.sun, size: 50 } ) ], { cls: 'level' } ) ),
		label( 540, 1196, 'triangles', { fill: C.dim, size: 40 } ),
	] ) );

	// 4. far away, the full mesh and the rough one give nearly the same pixels
	const SMALL = 44, pair = [ meshes[ 0 ], meshes[ 2 ] ].map( ( mesh ) => raster( mesh, COLUMNS, ROWS ) );

	// how far the rough mesh is from the full one: its profile from the full profile, and its flat sides from the circle.
	// A level is good enough where that error is under a pixel on the screen
	const toSegment = ( p, a, b ) => {

		const t = Math.max( 0, Math.min( 1, ( ( p[ 0 ] - a[ 0 ] ) * ( b[ 0 ] - a[ 0 ] ) + ( p[ 1 ] - a[ 1 ] ) * ( b[ 1 ] - a[ 1 ] ) ) / ( ( b[ 0 ] - a[ 0 ] ) ** 2 + ( b[ 1 ] - a[ 1 ] ) ** 2 ) ) );
		return Math.hypot( p[ 0 ] - a[ 0 ] - t * ( b[ 0 ] - a[ 0 ] ), p[ 1 ] - a[ 1 ] - t * ( b[ 1 ] - a[ 1 ] ) );

	};

	const error = Math.max( ...profiles[ 0 ].map( ( p ) => Math.min( ...profiles[ 2 ].slice( 1 ).map( ( b, i ) => toSegment( p, profiles[ 2 ][ i ], b ) ) ) ) ) + Math.max( ...profiles[ 2 ].map( ( p ) => p[ 0 ] ) ) * ( 1 - Math.cos( Math.PI / LODS[ 2 ][ 0 ] ) );

	if ( error * TALL / span >= 1 ) throw new Error( `level-of-detail: far away, the rough mesh is ${ ( error * TALL / span ).toFixed( 2 ) } pixels from the full one.` );

	d.add( group( 'same', [
		pair.map( ( picture, i ) => [
			pixels( picture, 130 + i * 512, 480, SMALL ),
			label( 130 + i * 512 + COLUMNS * SMALL / 2, 1118, i === 0 ? 'full' : 'rough', { size: 48 } ),
			label( 130 + i * 512 + COLUMNS * SMALL / 2, 1178, String( counts[ i * 2 ] ), { fill: C.sun, size: 48 } ),
		] ),
		label( 540, 790, '≈', { size: 110 } ),
	] ) );

	// 5. the switch between two levels, up close
	d.add( group( 'switch', [
		group( 'finer', statue( meshes[ 1 ], 540, 1090, 640 ) ),
		group( 'rougher', statue( meshes[ 2 ], 540, 1090, 640 ) ),
		label( 850, 800, 'pop', { id: 'pop', fill: C.warn, size: 64 } ), label( 540, 1180, 'cross-fade', { id: 'fade', fill: C.good, size: 52 } ),
	] ) );

	// 6. clusters: bands of the full mesh, each also with every second row of its inside removed. Their borders are kept,
	// so a band can change without a crack. Seen from above, a band never hides one that is over it.
	const rows = resample( LODS[ 0 ][ 1 ] ), BAND = 4, bands = Array.from( { length: ( rows.length - 1 ) / BAND }, ( _, b ) => rows.slice( b * BAND, ( b + 1 ) * BAND + 1 ) );

	d.add( group( 'clusters', [
		bands.map( ( band, b ) => [
			group( 'coarse' + b, statue( lathe( LODS[ 0 ][ 0 ], band.filter( ( _, i ) => i % 2 === 0 ) ), 540, 1090, 640, { tint: TINTS[ b ] } ) ),
			group( 'fine' + b, statue( lathe( LODS[ 0 ][ 0 ], band ), 540, 1090, 640, { tint: TINTS[ b ] } ) ),
		] ),
		label( 540, 1180, 'clusters', { size: 52 } ),
	] ) );

	const far = Math.max( 2.3, d.cue( 'seen from far away' ) ), handful = d.cue( 'covers a handful' ), most2 = d.cue( 'Most of those' ), keeps = d.cue( 'Level of detail keeps' ), picks = d.cue( 'The renderer picks' );
	const near = d.cue( 'Near, the full' ), rough = d.cue( 'Far, a rough' ), same = d.cue( 'that looks the same' ), cost = d.cue( 'The cost is' ), swap = d.cue( 'swap too close' ), pop = d.cue( 'you see a pop' );
	const cross = d.cue( 'So renderers' ), clusters = d.cue( 'or split the mesh' ), few = d.cue( 'that change a few' );
	const fade = { duration: 0.35 };

	tl.set( '#far, #pixels, #over, #tall, #one, #levels, .level, #same, #switch, #rougher, #pop, #fade, #clusters', { opacity: 0 }, 0 );

	// far away: a few pixels
	tl.to( '#row', { opacity: 0, ...fade }, far - 0.3 );
	tl.to( '#far', { opacity: 1, ...fade }, far );
	tl.to( '#pixels, #tall', { opacity: 1, duration: 0.6 }, handful );
	tl.to( '#over, #one', { opacity: 1, ...fade }, most2 );

	// the levels
	tl.to( '#far', { opacity: 0, ...fade }, keeps - 0.3 );
	tl.set( '#levels', { opacity: 1 }, keeps );
	tl.to( '.level', { opacity: 1, duration: 0.4, stagger: Math.min( 1.2, ( picks - keeps - 1 ) / 2 ) }, keeps );

	// one for each size
	tl.to( '#levels', { opacity: 0, ...fade }, picks - 0.3 );
	tl.to( '#row', { opacity: 1, ...fade }, picks );
	tl.pulse( '#at0', near, { amount: 1.06 } );
	tl.pulse( '#at2', rough, { amount: 1.3 } );
	tl.to( '#row', { opacity: 0, ...fade }, same - 0.3 );
	tl.to( '#same', { opacity: 1, ...fade }, same );

	// the switch: a pop, and a cross-fade
	tl.to( '#same', { opacity: 0, ...fade }, cost - 0.3 );
	tl.to( '#switch', { opacity: 1, ...fade }, cost );

	const blink = ( pop - swap ) / 2;

	[ swap, swap + blink, pop ].forEach( ( at, i ) => {

		tl.set( '#rougher', { opacity: i % 2 === 0 ? 1 : 0 }, at );
		tl.set( '#finer', { opacity: i % 2 === 0 ? 0 : 1 }, at );

	} );

	tl.to( '#pop', { opacity: 1, duration: 0.15 }, pop );
	tl.set( '#rougher', { opacity: 0 }, cross - 0.1 );
	tl.set( '#finer', { opacity: 1 }, cross - 0.1 );
	tl.to( '#pop', { opacity: 0, ...fade }, cross - 0.1 );
	tl.to( '#fade', { opacity: 1, ...fade }, cross );
	tl.to( '#rougher', { opacity: 1, duration: Math.min( 1.6, clusters - cross - 0.5 ), ease: 'none' }, cross + 0.2 );


	// clusters, changing one at a time
	tl.to( '#switch', { opacity: 0, ...fade }, clusters - 0.3 );
	tl.to( '#clusters', { opacity: 1, ...fade }, clusters );
	[ 2, 4, 0, 3, 1 ].forEach( ( b, i ) => tl.set( '#fine' + b, { opacity: 0 }, few + i * Math.min( 0.5, ( d.end - few - 0.3 ) / 5 ) ) );

	// back to the first picture
	tl.to( '#clusters', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#row', { opacity: 1, duration: 0.4 }, d.end + 0.2 );

}
