// Four pixels across a depth edge becoming one: the block, and the same two columns from the side with the depth and
// the normal of each surface. The average depth lies on no surface and the average normal is the normal of neither;
// one real pixel keeps its depth, normal and colour. Then an image and its half-resolution copy, where a checkerboard
// of blocks keeps the nearest pixel or the farthest one. The image, its depths and normals, the averages and the picks
// are computed.

import { C, AREA, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const N = 8, HALF = N / 2, EDGE = 5, SLOPE = 0.45; // pixels of the image, the first column of the background, and how the surfaces tilt
const FG = [ 232, 137, 74 ], BG = [ 74, 127, 214 ];

// The image: a near surface on the left and a far one on the right, tilted opposite ways. Depths are in pixels.
function pixel( i ) {

	const x = i + 0.5, near = i < EDGE, tilt = near ? SLOPE : - SLOPE, length = Math.hypot( tilt, 1 );

	return { near, depth: near ? 4 + SLOPE * ( x - 4.5 ) : 5.2 - SLOPE * ( x - 5.5 ), normal: [ tilt / length, 0, - 1 / length ], color: near ? FG : BG };

}

const decode = ( v ) => v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4, encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const css = ( rgb ) => `rgb(${ rgb.map( Math.round ).join( ',' ) })`;
const mean = ( values ) => values.reduce( ( sum, v ) => sum + v, 0 ) / values.length;

export default function ( d ) {

	const { tl } = d, image = Array.from( { length: N * N }, ( _, k ) => pixel( k % N ) );
	const block = ( I, J ) => [ 0, 1, 2, 3 ].map( ( k ) => image[ ( 2 * J + ( k >> 1 ) ) * N + 2 * I + ( k & 1 ) ] );

	// the block that is shown, and its averages
	const BI = ( EDGE - 1 ) / 2, BJ = 1, four = block( BI, BJ ), front = four.filter( ( p ) => p.near ), back = four.filter( ( p ) => ! p.near );

	if ( front.length !== 2 || back.length !== 2 ) throw new Error( 'depth-aware-downsampling: the block is not across the edge.' );

	const depth = mean( four.map( ( p ) => p.depth ) ), sum = [ 0, 1, 2 ].map( ( k ) => mean( four.map( ( p ) => p.normal[ k ] ) ) ), normal = sum.map( ( v ) => v / Math.hypot( ...sum ) );
	const color = [ 0, 1, 2 ].map( ( k ) => encode( mean( four.map( ( p ) => decode( p.color[ k ] / 255 ) ) ) ) * 255 );
	const off = four.map( ( p ) => Math.acos( p.normal.reduce( ( dot, v, k ) => dot + v * normal[ k ], 0 ) ) * 180 / Math.PI );

	if ( ! ( depth > Math.max( ...front.map( ( p ) => p.depth ) ) && depth < Math.min( ...back.map( ( p ) => p.depth ) ) ) ) throw new Error( 'depth-aware-downsampling: the average depth is not between the two surfaces.' );
	if ( Math.min( ...off ) < 15 ) throw new Error( 'depth-aware-downsampling: the average normal is the normal of a surface.' );

	// half resolution: the nearest pixel of a block where I + J is even, and the farthest where it is odd
	const pick = ( I, J ) => block( I, J ).reduce( ( best, p ) => ( ( I + J ) % 2 === 0 ? p.depth < best.depth : p.depth > best.depth ) ? p : best );
	const half = Array.from( { length: HALF * HALF }, ( _, k ) => pick( k % HALF, Math.floor( k / HALF ) ) );
	const along = Array.from( { length: HALF }, ( _, J ) => half[ J * HALF + BI ].near );

	if ( along.some( ( near, J ) => J > 0 && near === along[ J - 1 ] ) ) throw new Error( 'depth-aware-downsampling: the picks do not keep both sides along the edge.' );

	const kept = pick( BI, BJ + 1 ); // the block below is one that keeps the nearest

	console.log( `depth-aware-downsampling: depths ${ four.map( ( p ) => p.depth.toFixed( 2 ) ) }, average ${ depth.toFixed( 2 ) }; the average normal is ${ Math.min( ...off ).toFixed( 0 ) } degrees from both.` );

	// the four pixels, and the one they become
	const B = { x: 100, y: 610, cell: 130 }, ONE = { x: 100, y: 990, size: 130 };
	const mark = ( x, y, good ) => [[ C.ground, 20 ], [ good ? C.good : C.warn, 11 ]].map( ( [ stroke, sw ] ) => path( good ? `M ${ x - 26 } ${ y } l 18 20 l 36 -42` : `M ${ x - 24 } ${ y - 24 } l 48 48 m 0 -48 l -48 48`, { stroke, sw } ) );

	d.add( group( 'stage', [
		four.map( ( p, k ) => rect( B.x + ( k & 1 ) * B.cell + 3, B.y + ( k >> 1 ) * B.cell + 3, B.cell - 6, B.cell - 6, { fill: css( p.color ), rx: 8 } ) ),
		rect( B.x - 5, B.y - 5, 2 * B.cell + 10, 2 * B.cell + 10, { id: 'frame', stroke: C.ink, sw: 5, rx: 12 } ),
		group( 'to', [ arrow( ONE.x + ONE.size / 2, B.y + 2 * B.cell + 20, ONE.x + ONE.size / 2, ONE.y - 20, { stroke: C.ink, sw: 7, head: 24 } ) ] ),
		rect( ONE.x, ONE.y, ONE.size, ONE.size, { fill: C.panel, stroke: C.ink, sw: 5, rx: 8 } ),
		group( 'avg', [
			rect( ONE.x, ONE.y, ONE.size, ONE.size, { fill: css( color ), stroke: C.warn, sw: 7, rx: 8 } ),
			mark( ONE.x + ONE.size / 2, ONE.y + ONE.size / 2, false ),
			text( ONE.x, ONE.y + ONE.size + 54, 'average', { size: 40, weight: 700, fill: C.warn } ),
		] ),
		group( 'real', [
			rect( ONE.x, ONE.y, ONE.size, ONE.size, { fill: css( kept.color ), stroke: C.good, sw: 7, rx: 8 } ),
			mark( ONE.x + ONE.size / 2, ONE.y + ONE.size / 2, true ),
			text( ONE.x, ONE.y + ONE.size + 54, 'real pixel', { size: 40, weight: 700, fill: C.good } ),
			rect( B.x + 3, B.y + 3, B.cell - 6, B.cell - 6, { stroke: C.good, sw: 9, rx: 8 } ),
		] ),
	] ) );

	// the two columns from the side: across is across the image, down is depth
	const P = { x: 470, w: 230, y: 780 }, px = ( x ) => P.x + ( x - ( EDGE - 1 ) ) * P.w, py = ( z ) => P.y + ( z - 4 ) * P.w;
	const at = ( p, x ) => [ px( x ), py( p.depth + ( x - ( p.near ? EDGE - 0.5 : EDGE + 0.5 ) ) * ( p.near ? SLOPE : - SLOPE ) ) ];
	const surface = ( p, x ) => line( ...at( p, x ), ...at( p, x + 1 ), { stroke: css( p.color ), sw: 14 } );
	const points = [ at( front[ 0 ], EDGE - 0.5 ), at( back[ 0 ], EDGE + 0.5 ) ], middle = [ px( EDGE ), py( depth ) ], LEN = 115;
	const up = ( from, n, opts ) => arrow( from[ 0 ], from[ 1 ], from[ 0 ] + n[ 0 ] * LEN, from[ 1 ] + n[ 2 ] * LEN, { sw: 7, head: 24, ...opts } );
	const plate = ( id, label ) => group( id, [ 'phantom', label ].map( ( word, k ) => text( P.x + P.w / 2, middle[ 1 ] + 62 + k * 46, word, { size: 40, weight: 700, anchor: 'middle', fill: C.warn } ) ) );

	d.add( group( 'side', [
		[ 0, 1, 2 ].map( ( k ) => line( P.x + k * P.w, 660, P.x + k * P.w, 1130, { stroke: C.faint, sw: 4, dash: '6 14' } ) ),
		rect( P.x + 8, 612, P.w - 16, 36, { fill: css( FG ), rx: 6 } ), rect( P.x + P.w + 8, 612, P.w - 16, 36, { fill: css( BG ), rx: 6 } ),
		surface( front[ 0 ], EDGE - 1 ), surface( back[ 0 ], EDGE ),
		arrow( P.x - 26, 700, P.x - 26, 1120, { stroke: C.dim, sw: 5, head: 20 } ),
		text( P.x - 44, 1180, 'depth', { size: 36, fill: C.dim } ),
		group( 'normals', [ up( points[ 0 ], front[ 0 ].normal, { stroke: C.ink } ), up( points[ 1 ], back[ 0 ].normal, { stroke: C.ink } ) ] ),
		group( 'phantom', [ line( px( EDGE - 1 ) + 10, middle[ 1 ], px( EDGE + 1 ) - 10, middle[ 1 ], { stroke: C.warn, sw: 8, dash: '18 14' } ), circle( ...middle, 13, { fill: C.warn, stroke: C.ground, sw: 4 } ) ] ),
		plate( 'no-surface', 'surface' ), plate( 'no-normal', 'normal' ),
		group( 'mean-normal', [ up( middle, normal, { stroke: C.warn } ) ] ),
		group( 'keeps', [ up( points[ 0 ], front[ 0 ].normal, { stroke: C.good } ), circle( ...points[ 0 ], 17, { fill: C.good, stroke: C.ground, sw: 5 } ) ] ),
	] ) );

	// what the real pixel keeps
	d.add( [ 'depth', 'normal', 'colour' ].map( ( word, k ) => text( ONE.x + ONE.size + 26, ONE.y + 36 + k * 46, word, { size: 38, weight: 700, fill: C.good, cls: 'word' } ) ) );

	// the image, and its half
	const G = { y: 640, size: 432, x: [ AREA.x, AREA.right - 432 ] }, c = G.size / N, h = G.size / HALF, CI = G.x[ 1 ] + BI * h;
	const dark = '#0d0f12';

	d.add( group( 'grids', [
		rect( G.x[ 0 ] - 6, G.y - 6, G.size + 12, G.size + 12, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ), rect( G.x[ 1 ] - 6, G.y - 6, G.size + 12, G.size + 12, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ),
		image.map( ( p, k ) => rect( G.x[ 0 ] + ( k % N ) * c + ( k % 2 === 0 ? 4.5 : 1.5 ), G.y + Math.floor( k / N ) * c + ( Math.floor( k / N ) % 2 === 0 ? 4.5 : 1.5 ), c - 6, c - 6, { fill: css( p.color ) } ) ),
		text( G.x[ 0 ] + G.size / 2, G.y - 30, 'full', { size: 40, weight: 700, anchor: 'middle' } ), text( G.x[ 1 ] + G.size / 2, G.y - 30, 'half', { size: 40, weight: 700, anchor: 'middle' } ),
		half.map( ( p, k ) => {

			const I = k % HALF, J = Math.floor( k / HALF ), nearest = ( I + J ) % 2 === 0;

			return group( null, [
				rect( G.x[ 1 ] + I * h + 3, G.y + J * h + 3, h - 6, h - 6, { fill: css( p.color ) } ),
				text( G.x[ 1 ] + ( I + 0.5 ) * h, G.y + ( J + 0.5 ) * h + 12, nearest ? 'near' : 'far', { size: 38, weight: 700, anchor: 'middle', fill: dark } ),
			], { cls: nearest ? 'nearest' : 'farthest' } );

		} ),
		group( 'both', [
			rect( CI - 4, G.y - 4, h + 8, G.size + 8, { stroke: C.good, sw: 9, rx: 8 } ),
			rect( G.x[ 0 ] + ( EDGE - 1 ) * c - 2, G.y - 4, 2 * c + 5, G.size + 8, { stroke: C.good, sw: 9, rx: 8 } ),
			text( AREA.cx, G.y + G.size + 78, 'both sides kept', { size: 46, weight: 700, anchor: 'middle', fill: C.good } ),
		] ),
	] ) );

	const become = d.cue( 'so four pixels' ), average = d.cue( 'The obvious move' ), normals = d.cue( 'Average the normals' ), instead = d.cue( 'So instead, pick one' ), trick = d.cue( 'A common trick' ), home = d.duration - 0.6;
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );

	tl.set( '#avg, #no-normal, #mean-normal, .word, #grids, .nearest, .farthest, #both', { opacity: 0 }, 0 );

	// four become one
	fade( '#real, #phantom, #no-surface, #keeps', 0, 0.9 );
	tl.pulse( '#frame', become, { amount: 1.06 } );
	tl.pulse( '#to', d.cue( 'have to become one' ), { amount: 1.2 } );

	// the average: a depth and a normal that nothing has
	fade( '#avg', 1, average + 0.4 );
	fade( '#phantom', 1, d.cue( 'and you invent' ) ); fade( '#no-surface', 1, d.cue( 'a surface floating' ) );
	fade( '#no-surface, #phantom', 0, normals - 0.2 ); tl.pulse( '#normals', normals, { amount: 1.1 } );
	fade( '#mean-normal, #no-normal', 1, d.cue( 'and you get a direction' ) );

	// one real pixel
	fade( '#avg, #mean-normal, #no-normal', 0, instead - 0.2 ); fade( '#real', 1, instead + 0.3 );
	fade( '#keeps', 1, d.cue( 'and keep its depth' ) );
	tl.to( '.word', { opacity: 1, duration: 0.25, stagger: 0.45 }, d.cue( 'depth, normal and colour' ) );

	// nearest and farthest, in a checkerboard
	fade( '#stage, #side, .word', 0, trick - 0.3 ); fade( '#grids', 1, trick );
	fade( '.nearest', 1, d.cue( 'the nearest in half' ) ); fade( '.farthest', 1, d.cue( 'the farthest in the rest' ) );
	fade( '#both', 1, d.cue( 'so both sides' ) );

	// back to the first picture
	fade( '#grids', 0, home ); fade( '#stage, #side, #phantom, #no-surface', 1, home + 0.2 );

}
