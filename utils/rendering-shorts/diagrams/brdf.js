// A surface from the side, a ray of light that arrives, and the BRDF of the material for that ray as a polar plot:
// the distance from the point to the outline, in a direction, is the value of the BRDF for that direction out.
// Three materials are computed: chalk (Lambert), chrome (a GGX microfacet lobe that is nearly a mirror) and a plastic
// (Lambert plus a GGX lobe). The outline morphs between them. Each is scaled to its own largest value.

import { C, arrow, group, line, rect, text } from '../shared/draw.js';

const P = [ 520, 1060 ], INCIDENCE = 40, STEP = 0.5, NEAR = 5; // the point that is lit, the angle of the light, degrees per sample, what "the mirror direction" is, in degrees

const MATERIALS = {
	chalk: { albedo: 0.85, f0: 0, alpha: 1, radius: 400 },
	chrome: { albedo: 0, f0: 0.95, alpha: 0.03, radius: 560 },
	plastic: { albedo: 0.5, f0: 0.04, alpha: 0.15, radius: 540 },
};

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );
const I = [ - Math.sin( rad( INCIDENCE ) ), Math.cos( rad( INCIDENCE ) ) ]; // toward the light, y is up
const ANGLES = Array.from( { length: Math.round( 179 / STEP ) + 1 }, ( _, i ) => - 89.5 + i * STEP );

// The BRDF in the plane of incidence, for the direction out at `angle` from the normal: Lambert plus GGX, Smith and Schlick.
function brdf( { albedo, f0, alpha }, angle ) {

	const o = [ Math.sin( rad( angle ) ), Math.cos( rad( angle ) ) ], length = Math.hypot( I[ 0 ] + o[ 0 ], I[ 1 ] + o[ 1 ] );
	const h = [ ( I[ 0 ] + o[ 0 ] ) / length, ( I[ 1 ] + o[ 1 ] ) / length ], a2 = alpha * alpha;
	const D = a2 / ( Math.PI * ( h[ 1 ] * h[ 1 ] * ( a2 - 1 ) + 1 ) ** 2 );
	const g1 = ( cos ) => 2 * cos / ( cos + Math.sqrt( a2 + ( 1 - a2 ) * cos * cos ) );
	const F = f0 + ( 1 - f0 ) * ( 1 - ( I[ 0 ] * h[ 0 ] + I[ 1 ] * h[ 1 ] ) ) ** 5;

	return albedo / Math.PI + ( f0 === 0 ? 0 : D * g1( I[ 1 ] ) * g1( o[ 1 ] ) * F / ( 4 * I[ 1 ] * o[ 1 ] ) );

}

const at = ( angle, r ) => [ P[ 0 ] + Math.sin( rad( angle ) ) * r, P[ 1 ] - Math.cos( rad( angle ) ) * r ];
const points = ( list ) => list.map( ( p ) => f( p[ 0 ] ) + ',' + f( p[ 1 ] ) ).join( ' ' );

export default function ( d ) {

	const { tl } = d;

	const states = Object.fromEntries( Object.entries( MATERIALS ).map( ( [ name, material ] ) => {

		const values = ANGLES.map( ( angle ) => brdf( material, angle ) ), max = Math.max( ...values ), min = Math.min( ...values );
		const energy = values.map( ( v, i ) => v * Math.cos( rad( ANGLES[ i ] ) ) ), total = energy.reduce( ( a, b ) => a + b, 0 );
		const mirror = energy.filter( ( _, i ) => Math.abs( ANGLES[ i ] - INCIDENCE ) <= NEAR ).reduce( ( a, b ) => a + b, 0 ) / total;
		const radius = ( angle ) => material.radius * brdf( material, angle ) / max;

		return [ name, {
			min, max, mirror, radius, peak: ANGLES[ values.indexOf( max ) ],
			lobe: points( [ P, ...ANGLES.map( ( angle ) => at( angle, radius( angle ) ) ) ] ),
			spokes: points( [ - 80, - 60, - 20, 0, 20, 40, 60, 80 ].flatMap( ( angle ) => [ P, at( angle, radius( angle ) ) ] ) ),
		} ];

	} ) );

	// what the narration says of them
	if ( states.chalk.max - states.chalk.min > 1e-9 ) throw new Error( 'brdf: chalk does not spread the light evenly.' );
	if ( states.chrome.mirror < 0.9 || Math.abs( states.chrome.peak - INCIDENCE ) > 2 ) throw new Error( 'brdf: chrome does not send the light to the mirror direction.' );
	if ( states.plastic.mirror < 0.02 || states.plastic.mirror > 0.6 || states.plastic.min <= 0 ) throw new Error( 'brdf: the plastic is not between chalk and chrome.' );

	const from = at( - INCIDENCE, 560 ), hero = states.plastic;
	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 48, weight: 700, ...opts } );
	const sweep = Array.from( { length: 31 }, ( _, i ) => - 70 + i * 5 ).map( ( angle ) => at( angle, Math.max( 60, hero.radius( angle ) ) ) );

	d.add(
		`<defs><marker id="out-tip" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ C.bounce }" /></marker></defs>`,
		rect( 90, P[ 1 ], 900, 1200 - P[ 1 ], { fill: C.panel } ),
		line( 90, P[ 1 ], 990, P[ 1 ], { stroke: C.ink, sw: 8 } ),
		Object.keys( MATERIALS ).map( ( name ) => label( 540, P[ 1 ] + 94, name, { id: 'name-' + name, size: 60, anchor: 'middle', fill: C.sun } ) ),
		group( 'fan', [ - 75, - 50, - 25, 0, 25, 50, 75 ].map( ( angle ) => arrow( ...at( angle, 30 ), ...at( angle, 330 ), { stroke: C.dim, sw: 6, head: 26 } ) ) ),
		group( 'plot', [
			`<polygon id="lobe" points="${ hero.lobe }" fill="${ C.sun }" fill-opacity="0.22" stroke="${ C.sun }" stroke-width="7" stroke-linejoin="round" />`,
			`<polyline id="spokes" points="${ hero.spokes }" fill="none" stroke="${ C.sun }" stroke-width="4" opacity="0.7" />`,
		] ),
		group( 'in', [ arrow( ...from, ...at( - INCIDENCE, 14 ), { stroke: C.ink, sw: 9, head: 32 } ) ] ),
		label( from[ 0 ] - 10, from[ 1 ] - 24, 'in', { id: 'in-name' } ),
		`<line id="out" x1="${ P[ 0 ] }" y1="${ P[ 1 ] }" x2="${ f( sweep[ 0 ][ 0 ] ) }" y2="${ f( sweep[ 0 ][ 1 ] ) }" stroke="${ C.bounce }" stroke-width="9" stroke-linecap="round" marker-end="url(#out-tip)" />`,
		label( 990, 640, 'out', { id: 'out-name', fill: C.bounce, anchor: 'end' } ),
		group( 'words', [
			rect( 150, 480, 780, 450, { fill: C.panel, stroke: C.edge, sw: 4, rx: 18 } ),
			[ 'Bidirectional', 'Reflectance', 'Distribution', 'Function' ].map( ( word, i ) => text( 220, 590 + i * 100, [[ word[ 0 ], C.sun ], word.slice( 1 ) ], { size: 76, weight: 700, cls: 'word' } ) ),
		] ),
	);

	// one material is shown at a time, and the slab says which
	let shown = 'plastic';

	const morph = ( name, when ) => {

		tl.to( '#lobe', { attr: { points: states[ name ].lobe }, duration: 0.5, ease: 'power2.inOut' }, when );
		tl.to( '#spokes', { attr: { points: states[ name ].spokes }, duration: 0.5, ease: 'power2.inOut' }, when );
		tl.to( '#name-' + shown, { opacity: 0, duration: 0.2 }, when );
		tl.to( '#name-' + name, { opacity: 1, duration: 0.2 }, when + 0.2 );
		shown = name;

	};

	const arrives = d.cue( 'Light arrives' ), says = d.cue( 'The BRDF says' ), pair = d.cue( 'for every pair' ), chalk = d.cue( 'Chalk spreads' ), mouthful = d.cue( 'The name is a mouthful' ), written = d.cue( 'It is the material' );

	tl.set( '#name-chalk, #name-chrome, #fan, #in-name, #out, #out-name, #words, .word', { opacity: 0 }, 0 );

	// the hook: chalk, chrome, and the same light on both
	morph( 'chalk', d.cue( 'chalk look like chalk' ) + 0.2 );
	morph( 'chrome', d.cue( 'chrome like chrome' ) );
	tl.pulse( '#in', d.cue( 'Same light' ) );
	morph( 'plastic', d.cue( 'The difference' ) );

	// in from one direction, out in many
	tl.to( '#plot, #name-plastic', { opacity: 0, duration: 0.3 }, arrives - 0.2 );
	tl.to( '#in-name', { opacity: 1, duration: 0.3 }, arrives + 0.2 );
	tl.pulse( '#in', arrives + 0.2 );
	tl.to( '#fan', { opacity: 1, duration: 0.4 }, d.cue( 'and leaves in many' ) );

	// how much, for every direction out
	tl.to( '#fan', { opacity: 0, duration: 0.3 }, says );
	tl.to( '#plot, #name-plastic', { opacity: 1, duration: 0.4 }, says + 0.1 );
	tl.to( '#out, #out-name', { opacity: 1, duration: 0.3 }, pair );
	tl.to( '#out', { keyframes: sweep.slice( 1 ).map( ( p ) => ( { attr: { x2: + f( p[ 0 ] ), y2: + f( p[ 1 ] ) } } ) ), duration: chalk - pair - 0.6, ease: 'none' }, pair + 0.2 );
	tl.to( '#out, #out-name, #in-name', { opacity: 0, duration: 0.3 }, chalk - 0.3 );

	// the three materials
	morph( 'chalk', chalk );
	morph( 'chrome', d.cue( 'Chrome sends' ) );
	morph( 'plastic', d.cue( 'Everything else' ) );

	// the name
	tl.to( '#plot, #in', { opacity: 0.15, duration: 0.3 }, mouthful );
	tl.to( '#words', { opacity: 1, duration: 0.3 }, mouthful + 0.2 );
	[ d.cue( 'bidirectional' ), d.cue( 'reflectance' ), d.cue( 'distribution function' ), d.cue( 'distribution function', 0.6 ) ].forEach( ( when, i ) => tl.to( `.word:nth-of-type(${ i + 1 })`, { opacity: 1, duration: 0.25 }, when ) );

	// back to the first picture
	tl.to( '#words', { opacity: 0, duration: 0.3 }, written );
	tl.to( '#plot, #in', { opacity: 1, duration: 0.3 }, written );

}
