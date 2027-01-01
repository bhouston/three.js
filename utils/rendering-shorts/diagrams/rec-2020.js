// The CIE 1931 xy chromaticity chart of display-p3.js with the triangles of sRGB, Display P3 and Rec. 2020. The share
// of the horseshoe that each covers is the area of its triangle over the area of the locus, in xy, and the wavelength
// named at each Rec. 2020 primary is the point of the locus nearest to it.

import { C, group, rect, text } from '../shared/draw.js';
import { HORSESHOE, LOCUS, P3, SRGB, area, at, chart, corner, gamut, visible } from './display-p3.js';

const REC2020 = [[ 0.708, 0.292 ], [ 0.170, 0.797 ], [ 0.131, 0.046 ]];

// the point of the spectral locus nearest to a chromaticity: how far it is, and its wavelength
function nearest( [ x, y ] ) {

	let best = { distance: Infinity, nm: 0 };

	for ( let i = 0; i + 1 < LOCUS.length; i ++ ) {

		const [ n0, x0, y0 ] = LOCUS[ i ], [ n1, x1, y1 ] = LOCUS[ i + 1 ], dx = x1 - x0, dy = y1 - y0;
		const t = Math.min( 1, Math.max( 0, ( ( x - x0 ) * dx + ( y - y0 ) * dy ) / ( dx * dx + dy * dy ) ) );
		const distance = Math.hypot( x - x0 - t * dx, y - y0 - t * dy );

		if ( distance < best.distance ) best = { distance, nm: n0 + t * ( n1 - n0 ) };

	}

	return best;

}

export default function ( d ) {

	const { tl } = d;

	// what the narration says of the three gamuts
	const share = ( primaries ) => area( primaries ) / area( HORSESHOE ), shares = [ SRGB, P3, REC2020 ].map( share ), lasers = REC2020.map( nearest );

	if ( ! [ ...SRGB, ...P3 ].every( visible ) ) throw new Error( 'rec-2020: a primary of sRGB or P3 is outside the horseshoe.' );
	if ( lasers.some( ( { distance } ) => distance > 0.003 ) ) throw new Error( 'rec-2020: a primary of Rec. 2020 is not on the edge of the horseshoe.' );
	if ( lasers.map( ( { nm } ) => Math.round( nm ) ).join() !== '630,532,467' ) throw new Error( `rec-2020: the primaries are at ${ lasers.map( ( { nm } ) => nm.toFixed( 1 ) ).join( ', ' ) } nm, not 630, 532 and 467.` );
	if ( Math.abs( shares[ 0 ] - 1 / 3 ) > 0.03 ) throw new Error( `rec-2020: sRGB covers ${ ( shares[ 0 ] * 100 ).toFixed( 1 ) }%, not about a third.` );
	if ( shares[ 1 ] < 0.42 || shares[ 1 ] >= 0.5 ) throw new Error( `rec-2020: Display P3 covers ${ ( shares[ 1 ] * 100 ).toFixed( 1 ) }%, not a bit less than half.` );

	// "almost two thirds": the triangle is 63.6% of the horseshoe in xy (the often quoted 75.8% is not an xy area)
	if ( shares[ 2 ] < 0.6 || shares[ 2 ] > 2 / 3 ) throw new Error( `rec-2020: Rec. 2020 covers ${ ( shares[ 2 ] * 100 ).toFixed( 1 ) }%.` );

	const row = ( i, name, fill ) => text( 990, 520 + i * 72, `${ name }  ${ Math.round( shares[ i ] * 100 ) }%`, { id: `row${ i }`, size: 48, weight: 700, anchor: 'end', fill } );
	const centre = at( [ 0, 1 ].map( ( k ) => ( REC2020[ 0 ][ k ] + REC2020[ 1 ][ k ] + REC2020[ 2 ][ k ] ) / 3 ) );
	const NM = [[ 24, 14, 'start' ], [ 28, - 10, 'start' ], [ 130, 34, 'start' ]]; // where the wavelength of each corner is written

	d.add(
		chart(),
		gamut( 'wide', REC2020, C.sun ), gamut( 'wide-dashed', REC2020, C.sun, { dash: '22 16' } ),
		gamut( 'p3', P3, C.bounce ), gamut( 'srgb', SRGB, C.ink ),
		group( 'corners', REC2020.map( ( xy ) => corner( xy, { cls: 'laser' } ) ) ),
		row( 0, 'sRGB', C.ink ), row( 1, 'P3', C.bounce ), row( 2, 'Rec. 2020', C.sun ),
		group( 'nm', REC2020.map( ( xy, i ) => text( at( xy )[ 0 ] + NM[ i ][ 0 ], at( xy )[ 1 ] + NM[ i ][ 1 ], `${ Math.round( lasers[ i ].nm ) } nm`, { size: 40, weight: 700, anchor: NM[ i ][ 2 ] } ) ) ),
		group( 'container', [
			rect( centre[ 0 ] - 130, centre[ 1 ] - 44, 260, 76, { fill: C.ground, rx: 12 } ),
			text( centre[ 0 ], centre[ 1 ] + 10, 'container', { size: 44, weight: 700, anchor: 'middle', fill: C.sun } ),
		] ),
	);

	const horseshoe = d.cue( 'Draw every colour' ), triangle = d.cue( 'A display is a triangle' ), edge = d.cue( 'right on the edge' ), reach = d.cue( 'Almost no screen' );

	// the horseshoe alone, then one triangle after the other
	tl.set( '#wide-dashed', { opacity: 0 }, 0 );
	tl.to( '#wide, #p3, #srgb, #corners, #row0, #row1, #row2', { opacity: 0, duration: 0.3 }, horseshoe - 0.3 );
	tl.pulse( '#horseshoe', d.cue( 'as a horseshoe' ), { amount: 1.04 } );
	tl.to( '#srgb', { opacity: 1, duration: 0.3 }, triangle );
	tl.to( '#row0', { opacity: 1, duration: 0.3 }, d.cue( 'sRGB covers' ) );
	tl.to( '#p3, #row1', { opacity: 1, duration: 0.3 }, d.cue( 'Display P3' ) );
	tl.to( '#wide, #corners', { opacity: 1, duration: 0.3 }, d.cue( 'Rec 2020' ) );
	tl.to( '#row2', { opacity: 1, duration: 0.3 }, d.cue( 'covers almost two thirds' ) );

	// its primaries are single wavelengths
	tl.pulse( '.laser', edge, { amount: 1.8 } );
	tl.show( '#nm', edge + 0.3 );
	tl.pulse( '.laser', d.cue( 'laser-like' ), { amount: 1.8 } );

	// more than a screen shows
	tl.hide( '#nm', reach - 0.3 );
	tl.to( '#wide', { opacity: 0, duration: 0.3 }, reach );
	tl.to( '#wide-dashed', { opacity: 1, duration: 0.3 }, reach );
	tl.show( '#container', d.cue( 'a container' ), { scale: 1.3 } );

	// back to the first picture
	tl.hide( '#container', d.end - 0.3 );
	tl.to( '#wide-dashed', { opacity: 0, duration: 0.3 }, d.end - 0.3 );
	tl.to( '#wide', { opacity: 1, duration: 0.3 }, d.end - 0.3 );

}
