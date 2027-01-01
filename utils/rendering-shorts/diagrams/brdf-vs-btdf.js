// A sheet of glass from the side. A ray arrives from the air above. Above the surface, the BRDF as a polar plot: a GGX
// microfacet reflection lobe about the mirror direction. Below it, the BTDF: the microfacet transmission lobe of
// Walter et al. 2007 about the direction of Snell's law, tight for clear glass and wide for frosted glass.
// Both lobes are computed in the plane of incidence, times the cosine of the angle out (the light sent that way),
// and each is scaled to its own largest value.

import { C, arrow, group, line, rect, text } from '../shared/draw.js';

const P = [ 540, 800 ], INCIDENCE = 45, IOR = 1.5, F0 = 0.04, STEP = 0.25;
const REFLECTION = { alpha: 0.2, radius: 300 }, CLEAR = { alpha: 0.03, radius: 350 }, FROSTED = { alpha: 0.5, radius: 320 };

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );
const I = [ - Math.sin( rad( INCIDENCE ) ), Math.cos( rad( INCIDENCE ) ) ]; // toward the light, y is up
const ANGLES = Array.from( { length: Math.round( 179 / STEP ) + 1 }, ( _, i ) => - 89.5 + i * STEP );
const SNELL = Math.asin( Math.sin( rad( INCIDENCE ) ) / IOR ) * 180 / Math.PI;

const ggx = ( cos, alpha ) => alpha * alpha / ( Math.PI * ( cos * cos * ( alpha * alpha - 1 ) + 1 ) ** 2 );
const g1 = ( cos, alpha ) => 2 * cos / ( cos + Math.sqrt( alpha * alpha + ( 1 - alpha * alpha ) * cos * cos ) );
const schlick = ( cos ) => F0 + ( 1 - F0 ) * ( 1 - cos ) ** 5;

// The BRDF for the direction out at `angle` from the normal, above the surface.
function reflection( alpha, angle ) {

	const o = [ Math.sin( rad( angle ) ), Math.cos( rad( angle ) ) ], length = Math.hypot( I[ 0 ] + o[ 0 ], I[ 1 ] + o[ 1 ] );
	const h = [ ( I[ 0 ] + o[ 0 ] ) / length, ( I[ 1 ] + o[ 1 ] ) / length ];

	return ggx( h[ 1 ], alpha ) * g1( I[ 1 ], alpha ) * g1( o[ 1 ], alpha ) * schlick( I[ 0 ] * h[ 0 ] + I[ 1 ] * h[ 1 ] ) / ( 4 * I[ 1 ] * o[ 1 ] );

}

// The BTDF for the direction out at `angle` from the normal that points down, below the surface.
function transmission( alpha, angle ) {

	const o = [ Math.sin( rad( angle ) ), - Math.cos( rad( angle ) ) ];
	let h = [ - ( I[ 0 ] + IOR * o[ 0 ] ), - ( I[ 1 ] + IOR * o[ 1 ] ) ];
	const length = Math.hypot( ...h );

	h = [ h[ 0 ] / length, h[ 1 ] / length ];

	const ih = I[ 0 ] * h[ 0 ] + I[ 1 ] * h[ 1 ], oh = o[ 0 ] * h[ 0 ] + o[ 1 ] * h[ 1 ];

	if ( h[ 1 ] <= 0 || ih <= 0 || oh >= 0 ) return 0; // the facet that would refract this way faces away

	return ih * - oh / ( I[ 1 ] * - o[ 1 ] ) * IOR * IOR * ( 1 - schlick( ih ) ) * g1( I[ 1 ], alpha ) * g1( - o[ 1 ], alpha ) * ggx( h[ 1 ], alpha ) / ( ih + IOR * oh ) ** 2;

}

export default function ( d ) {

	const { tl } = d;

	// a lobe: its outline, the angle of its peak and its width at half of the peak
	const lobe = ( fn, { alpha, radius }, down ) => {

		const values = ANGLES.map( ( angle ) => fn( alpha, angle ) * Math.cos( rad( angle ) ) ), max = Math.max( ...values );
		const at = ( angle, r ) => [ P[ 0 ] + Math.sin( rad( angle ) ) * r, P[ 1 ] + ( down ? 1 : - 1 ) * Math.cos( rad( angle ) ) * r ];

		return {
			peak: ANGLES[ values.indexOf( max ) ], width: values.filter( ( v ) => v > max / 2 ).length * STEP,
			points: [ P, ...ANGLES.map( ( angle, i ) => at( angle, radius * values[ i ] / max ) ) ].map( ( p ) => f( p[ 0 ] ) + ',' + f( p[ 1 ] ) ).join( ' ' ),
			tip: at( down ? SNELL : INCIDENCE, radius + 40 ),
		};

	};

	const up = lobe( reflection, REFLECTION, false ), clear = lobe( transmission, CLEAR, true ), frosted = lobe( transmission, FROSTED, true );

	// what the narration says of them
	if ( Math.abs( clear.peak - SNELL ) > 1.5 || clear.width > 6 ) throw new Error( 'brdf-vs-btdf: clear glass does not keep the light in the direction of Snell\'s law.' );
	if ( frosted.width < 4 * clear.width ) throw new Error( 'brdf-vs-btdf: frosted glass does not scatter the light.' );
	if ( Math.abs( up.peak - INCIDENCE ) > 12 ) throw new Error( 'brdf-vs-btdf: the reflection lobe is not about the mirror direction.' );

	const from = [ P[ 0 ] + I[ 0 ] * 400, P[ 1 ] - I[ 1 ] * 400 ];
	const shape = ( id, points, color ) => `<polygon id="${ id }" points="${ points }" fill="${ color }" fill-opacity="0.25" stroke="${ color }" stroke-width="7" stroke-linejoin="round" />`;
	const name = ( x, y, content, opts = {} ) => text( x, y, content, { size: 76, weight: 900, ...opts } );
	const note = ( x, y, content, opts = {} ) => text( x, y, content, { size: 46, weight: 700, ...opts } );

	d.add(
		rect( 90, 440, 900, P[ 1 ] - 440, { id: 'above', fill: C.sun, opacity: 0.14 } ),
		rect( 90, P[ 1 ], 900, 1200 - P[ 1 ], { fill: C.bounce, opacity: 0.12 } ),
		rect( 90, P[ 1 ], 900, 1200 - P[ 1 ], { id: 'beneath', fill: C.bounce, opacity: 0.2 } ),
		group( 'through', [ shape( 'btdf-lobe', frosted.points, C.bounce ), arrow( ...P, ...frosted.tip, { stroke: C.bounce, sw: 7, head: 28, dash: '16 12' } ) ] ),
		group( 'back', [ shape( 'brdf-lobe', up.points, C.sun ), arrow( ...P, ...up.tip, { stroke: C.sun, sw: 7, head: 28, dash: '16 12' } ) ] ),
		line( 90, P[ 1 ], 990, P[ 1 ], { stroke: C.ink, sw: 8 } ),
		arrow( ...from, P[ 0 ] + I[ 0 ] * 14, P[ 1 ] - I[ 1 ] * 14, { stroke: C.ink, sw: 9, head: 32 } ),
		name( 990, 520, 'BRDF', { id: 'brdf', fill: C.sun, anchor: 'end' } ),
		note( 990, 578, 'reflection', { id: 'reflection', fill: C.sun, anchor: 'end' } ),
		name( 990, 1090, 'BTDF', { id: 'btdf', fill: C.bounce, anchor: 'end' } ),
		note( 100, 1010, 'transmittance', { id: 'transmittance', fill: C.bounce } ),
		note( 100, 1170, 'clear glass', { id: 'clear', fill: C.ink } ),
		note( 100, 1170, 'frosted glass', { id: 'frosted', fill: C.ink } ),
		group( 'bsdf', [ rect( 100, 730, 300, 140, { fill: C.ground, stroke: C.ink, sw: 6, rx: 16 } ), name( 250, 830, 'BSDF', { size: 92, anchor: 'middle' } ) ] ),
	);

	const covers = d.cue( 'It covers reflection' ), side = d.cue( 'on the same side' ), glass = d.cue( 'But glass' ), second = d.cue( 'for the other side' ), btdf = d.cue( 'the BTDF' );
	const tight = d.cue( 'Clear glass' ), scatters = d.cue( 'Frosted glass' ), together = d.cue( 'Put the two together' ), bsdf = d.cue( 'you get the BSDF' );

	tl.set( '#above, #beneath, #reflection, #transmittance, #clear, #frosted, #bsdf', { opacity: 0 }, 0 );

	// half of it: reflection, on the side the light came from
	tl.to( '#through, #btdf', { opacity: 0, duration: 0.4 }, 0.9 );
	tl.to( '#reflection', { opacity: 1, duration: 0.3 }, covers );
	tl.pulse( '#back', covers, { amount: 1.05 } );
	tl.to( '#above', { opacity: 0.14, duration: 0.3 }, side );
	tl.to( '#above', { opacity: 0, duration: 0.3 }, glass - 0.2 );

	// the other half: the light that goes through
	tl.set( '#btdf-lobe', { attr: { points: clear.points } }, glass - 0.1 );
	tl.to( '#through', { opacity: 1, duration: 0.4 }, glass + 0.2 );
	tl.to( '#beneath', { opacity: 0.2, duration: 0.3 }, second );
	tl.to( '#beneath', { opacity: 0, duration: 0.3 }, tight - 0.2 );
	tl.to( '#btdf', { opacity: 1, duration: 0.3 }, btdf );
	tl.to( '#transmittance', { opacity: 1, duration: 0.3 }, d.cue( 'transmittance' ) - 0.2 );

	// clear and frosted
	tl.to( '#clear', { opacity: 1, duration: 0.3 }, tight );
	tl.to( '#btdf-lobe', { attr: { points: frosted.points }, duration: 0.7, ease: 'power2.inOut' }, scatters );
	tl.to( '#clear', { opacity: 0, duration: 0.2 }, scatters );
	tl.to( '#frosted', { opacity: 1, duration: 0.2 }, scatters + 0.2 );

	// both, and the name of both
	tl.to( '#reflection, #transmittance, #frosted', { opacity: 0, duration: 0.3 }, together );
	tl.pulse( '#back, #through', together + 0.2, { amount: 1.05 } );
	tl.to( '#bsdf', { opacity: 1, duration: 0.3 }, bsdf );

	// back to the first picture
	tl.to( '#bsdf', { opacity: 0, duration: 0.3 }, d.end - 0.1 );

}
