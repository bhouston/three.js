// The two transfer functions of HDR video, side by side, light across and the signal up. On the left the PQ EOTF of
// SMPTE ST 2084, its light in nits on a log axis: a signal is a brightness. On the right the HLG OETF of BT.2100, its
// light as a fraction of what the display can do: below half signal it is a square root, close to the curve of
// ordinary video (the BT.709 OETF, which the diagram checks it against).

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

// SMPTE ST 2084: the signal, 0 to 1, to nits
const M1 = 2610 / 16384, M2 = 2523 / 4096 * 128, C1 = 3424 / 4096, C2 = 2413 / 4096 * 32, C3 = 2392 / 4096 * 32;
const pq = ( signal ) => 10000 * ( Math.max( signal ** ( 1 / M2 ) - C1, 0 ) / ( C2 - C3 * signal ** ( 1 / M2 ) ) ) ** ( 1 / M1 );
const pqInverse = ( nits ) => ( ( C1 + C2 * ( nits / 10000 ) ** M1 ) / ( 1 + C3 * ( nits / 10000 ) ** M1 ) ) ** M2;

// BT.2100: scene light, 0 to 1, to the HLG signal
const A = 0.17883277, B = 1 - 4 * A, K = 0.5 - A * Math.log( 4 * A );
const hlg = ( light ) => light <= 1 / 12 ? Math.sqrt( 3 * light ) : A * Math.log( 12 * light - B ) + K;

const bt709 = ( light ) => light < 0.018 ? 4.5 * light : 1.099 * light ** 0.45 - 0.099; // the curve of ordinary video

const Y0 = 1080, H = 420, W = 360, LOW = 0.1; // the plots: the bottom, the height, the width, and the least nits of the PQ axis
const py = ( signal ) => Y0 - signal * H;

export default function ( d ) {

	const { tl } = d, XP = 140, XH = 620;

	// what the narration says of the two curves
	if ( Math.abs( pq( 1 ) - 10000 ) > 1e-6 || Math.abs( pq( pqInverse( 100 ) ) - 100 ) > 1e-6 ) throw new Error( 'pq-vs-hlg: PQ does not reach ten thousand nits.' );
	if ( Math.abs( hlg( 1 / 12 ) - 0.5 ) > 1e-9 || Math.abs( hlg( 1 ) - 1 ) > 1e-6 || Math.abs( hlg( 1 / 12 + 1e-9 ) - 0.5 ) > 1e-6 ) throw new Error( 'pq-vs-hlg: the HLG curve does not meet at half signal.' );

	// the lower half of HLG, stretched to a whole signal, against BT.709
	const apart = Math.max( ...Array.from( { length: 101 }, ( _, i ) => Math.abs( 2 * hlg( i / 100 / 12 ) - bt709( i / 100 ) ) ) );
	if ( apart > 0.06 ) throw new Error( `pq-vs-hlg: the lower half of HLG is ${ apart.toFixed( 3 ) } of the signal away from ordinary video.` );

	const nx = ( nits ) => XP + ( Math.log10( nits ) - Math.log10( LOW ) ) / ( 4 - Math.log10( LOW ) ) * W, lx = ( light ) => XH + light * W;
	const plot = ( points ) => 'M ' + points.map( ( [ x, y ] ) => `${ x.toFixed( 1 ) } ${ y.toFixed( 1 ) }` ).join( ' L ' );
	const axes = ( x ) => [ path( `M ${ x } ${ Y0 - H - 20 } V ${ Y0 } H ${ x + W + 10 }`, { stroke: C.ink, sw: 5 } ), text( x + 16, Y0 - H + 16, 'signal', { size: 36, fill: C.dim } ) ];

	const s0 = pqInverse( LOW ), pqCurve = Array.from( { length: 81 }, ( _, i ) => s0 + ( 1 - s0 ) * i / 80 ).map( ( signal ) => [ nx( pq( signal ) ), py( signal ) ] );
	const hlgCurve = Array.from( { length: 121 }, ( _, i ) => ( i / 120 ) ** 2 ).map( ( light ) => [ lx( light ), py( hlg( light ) ) ] );
	const probe = pqInverse( 100 ), LIMIT = 1000; // a signal and its light, and the peak of a display

	d.add( group( 'pq', [
		text( XP, 610, 'PQ', { id: 'pq-title', size: 64, weight: 900, fill: C.sun } ),
		text( XP + 110, 610, 'absolute', { id: 'pq-kind', size: 42, weight: 700 } ),
		group( 'limit', [
			rect( nx( LIMIT ), Y0 - H, XP + W - nx( LIMIT ), H, { fill: C.warn, 'fill-opacity': 0.3 } ),
			line( nx( LIMIT ), Y0 - H - 10, nx( LIMIT ), Y0, { stroke: C.warn, sw: 7 } ),
			text( nx( LIMIT ) - 14, Y0 - 76, 'display', { size: 36, weight: 700, anchor: 'end', fill: C.warn } ),
			text( nx( LIMIT ) - 14, Y0 - 32, 'limit', { size: 36, weight: 700, anchor: 'end', fill: C.warn } ),
		] ),
		axes( XP ),
		path( plot( pqCurve ), { stroke: C.sun, sw: 9 } ),
		group( 'probe', [
			path( `M ${ XP } ${ py( probe ) } H ${ nx( 100 ) } V ${ Y0 }`, { stroke: C.ink, sw: 5, dash: '12 9' } ),
			circle( nx( 100 ), py( probe ), 13, { fill: C.sun, stroke: C.ground, sw: 5 } ),
			text( nx( 100 ) + 22, py( probe ) + 56, '100 nits', { size: 40, weight: 700 } ),
		] ),
		group( 'pq-top', [ circle( nx( 10000 ), py( 1 ), 13, { fill: C.sun, stroke: C.ground, sw: 5 } ) ] ),
		text( nx( 1 ), Y0 + 48, '1', { size: 36, anchor: 'middle', fill: C.dim } ),
		text( XP + W + 10, Y0 + 48, '10,000', { id: 'pq-max', size: 36, anchor: 'end', fill: C.dim } ),
		text( XP + W / 2, Y0 + 100, 'nits', { size: 40, weight: 700, anchor: 'middle' } ),
	] ) );

	d.add( group( 'hlg', [
		text( XH, 610, 'HLG', { id: 'hlg-title', size: 64, weight: 900, fill: C.bounce } ),
		text( XH + 150, 610, 'relative', { id: 'hlg-kind', size: 42, weight: 700 } ),
		group( 'band', [
			rect( XH, py( 0.5 ), W, H / 2, { fill: C.good, 'fill-opacity': 0.3 } ),
			line( XH, py( 0.5 ), XH + W, py( 0.5 ), { stroke: C.good, sw: 5, dash: '12 9' } ),
			text( XH + W - 10, py( 0.25 ) - 8, 'like ordinary', { size: 38, weight: 700, anchor: 'end', fill: C.good } ),
			text( XH + W - 10, py( 0.25 ) + 38, 'video', { size: 38, weight: 700, anchor: 'end', fill: C.good } ),
		] ),
		axes( XH ),
		path( plot( hlgCurve ), { stroke: C.bounce, sw: 9 } ),
		text( XH, Y0 + 48, '0', { size: 36, anchor: 'middle', fill: C.dim } ),
		text( XH + W + 10, Y0 + 48, '100%', { id: 'hlg-peak', size: 36, anchor: 'end', fill: C.dim } ),
		text( XH + W / 2, Y0 + 100, 'of the display', { id: 'hlg-of', size: 40, weight: 700, anchor: 'middle' } ),
	] ) );

	const first = d.cue( 'PQ, the curve' ), must = d.cue( 'The display must show' ), second = d.cue( 'HLG, from' ), precise = d.cue( 'PQ is precise' );

	tl.set( '#band', { opacity: 0 }, 0 );

	// PQ: a signal is a brightness
	tl.to( '#hlg', { opacity: 0.15, duration: 0.3 }, first );
	tl.pulse( '#pq-kind', d.cue( 'is absolute' ), { amount: 1.2 } );
	tl.show( '#probe', d.cue( 'each code value' ) );
	tl.pulse( '#pq-top, #pq-max', d.cue( 'up to ten thousand' ), { amount: 1.5 } );
	tl.hide( '#probe', must - 0.3 );
	tl.show( '#limit', must );

	// HLG: a signal is a share of the display
	tl.hide( '#limit', second - 0.3 );
	tl.to( '#pq', { opacity: 0.15, duration: 0.3 }, second );
	tl.to( '#hlg', { opacity: 1, duration: 0.3 }, second );
	tl.pulse( '#hlg-kind', d.cue( 'is relative' ), { amount: 1.2 } );
	tl.pulse( '#hlg-peak, #hlg-of', d.cue( 'the values scale' ), { amount: 1.2 } );
	tl.to( '#band', { opacity: 1, duration: 0.3 }, d.cue( 'the lower half' ) );

	// back to the first picture
	tl.to( '#band', { opacity: 0, duration: 0.3 }, precise - 0.3 );
	tl.to( '#pq', { opacity: 1, duration: 0.3 }, precise );
	tl.pulse( '#pq-title', precise, { amount: 1.2 } );
	tl.pulse( '#hlg-title', d.cue( 'HLG is forgiving' ), { amount: 1.2 } );

}
