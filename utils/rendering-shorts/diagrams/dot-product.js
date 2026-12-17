// The dot product of a surface normal n and a direction to the light l, both of length one, on a unit circle:
// l swings, and the part of it along n is a bar on n whose length is the number. The components, the products,
// the cosine and every position are computed from the angle, and the values the narration names are checked.

import { C, arrow, circle, group, line, rect, text } from '../shared/draw.js';

const O = [ 540, 790 ], R = 280, N = [ 0, 1 ]; // the point on the surface, a unit in pixels, the normal (y is up here)
const START = 60, SAME = 0, RIGHT = 90, AWAY = 120; // the angles between n and l, in degrees
const STEP = 5; // a swing is tweened in straight pieces this many degrees long

const rad = ( deg ) => deg * Math.PI / 180;
const dir = ( deg ) => [ Math.sin( rad( deg ) ), Math.cos( rad( deg ) ) ];
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ];
const two = ( v ) => String( + v.toFixed( 2 ) );

// Everything that moves, at one angle.
function pose( deg ) {

	const [ x, y ] = dir( deg ), value = dot( N, [ x, y ] );

	return {
		value,
		tip: [ O[ 0 ] + R * x, O[ 1 ] - R * y ],
		foot: [ O[ 0 ], O[ 1 ] - R * value ], // the end of the part of l along n
		lamp: [ O[ 0 ] + R * 1.22 * x, O[ 1 ] - R * 1.22 * y ],
		label: [ O[ 0 ] + R * 0.45 * x + 46 * y, O[ 1 ] - R * 0.45 * y + 46 * x + 16 ],
	};

}

export default function ( d ) {

	const { tl } = d, start = pose( START ), L = dir( START );

	for ( const deg of [ START, SAME, RIGHT, AWAY ] ) if ( Math.abs( pose( deg ).value - Math.cos( rad( deg ) ) ) > 1e-12 ) throw new Error( 'dot-product: the dot product is not the cosine of the angle.' );
	if ( Math.abs( pose( SAME ).value - 1 ) > 1e-12 || Math.abs( pose( RIGHT ).value ) > 1e-12 || pose( AWAY ).value >= 0 ) throw new Error( 'dot-product: one, zero and negative do not hold.' );

	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 46, weight: 700, mono: true, ...opts } );

	d.add(
		`<defs><marker id="tip" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ C.ink }" /></marker></defs>`,
		rect( 190, O[ 1 ], 700, 44, { fill: C.panel } ),
		circle( ...O, R, { fill: 'none', stroke: C.faint, sw: 5 } ),
		line( 190, O[ 1 ], 890, O[ 1 ], { stroke: C.dim, sw: 8 } ),
		`<circle id="arc" cx="${ O[ 0 ] }" cy="${ O[ 1 ] }" r="84" fill="none" stroke="${ C.dim }" stroke-width="6" pathLength="360" stroke-dasharray="${ START } 360" transform="rotate( -90 ${ O[ 0 ] } ${ O[ 1 ] } )" />`,
		line( ...start.tip, ...start.foot, { id: 'drop', stroke: C.dim, sw: 4, dash: '14 12' } ),
		line( ...O, ...start.foot, { id: 'bar', stroke: C.sun, sw: 26, 'stroke-linecap': 'butt' } ),
		group( 'n', [ arrow( ...O, O[ 0 ], O[ 1 ] - R, { stroke: C.bounce, sw: 8, head: 30 } ), label( O[ 0 ] - 30, O[ 1 ] - R + 60, 'n', { fill: C.bounce, anchor: 'end' } ) ] ),
		`<line id="l" x1="${ O[ 0 ] }" y1="${ O[ 1 ] }" x2="${ start.tip[ 0 ].toFixed( 1 ) }" y2="${ start.tip[ 1 ].toFixed( 1 ) }" stroke="${ C.ink }" stroke-width="8" stroke-linecap="round" marker-end="url(#tip)" />`,
		label( ...start.label, 'l', { id: 'll', anchor: 'middle' } ),
		circle( ...start.lamp, 26, { id: 'lamp', fill: C.sun, stroke: C.ground, sw: 5 } ),
		circle( ...O, 12, { fill: C.ink } ),
	);

	// the components of the pair of the first picture, and their products
	d.add(
		label( O[ 0 ] - 30, O[ 1 ] - R + 120, `(${ two( N[ 0 ] ) }, ${ two( N[ 1 ] ) })`, { id: 'nc', fill: C.bounce, anchor: 'end', size: 40 } ),
		label( 985, 778, `(${ two( L[ 0 ] ) }, ${ two( L[ 1 ] ) })`, { id: 'lc', anchor: 'end', size: 40 } ),
		label( 540, 1120, [[ two( N[ 0 ] ), C.bounce ], '×' + two( L[ 0 ] ) + ' + ', [ two( N[ 1 ] ), C.bounce ], '×' + two( L[ 1 ] ) ], { id: 'sum', anchor: 'middle' } ),
		group( 'cos', [ label( 545, 1120, 'cos', { anchor: 'end', fill: C.dim } ), label( 655, 1120, START, { id: 'deg', anchor: 'end', fill: C.dim } ), label( 660, 1120, '°', { fill: C.dim } ) ] ),
		group( 'value', [ label( 575, 1196, 'n · l =', { anchor: 'end', size: 72 } ), label( 605, 1196, two( start.value ), { id: 'val', size: 72, fill: C.sun } ) ] ),
	);

	// l swings from one angle to another, in straight pieces
	function swing( from, to, at, until ) {

		const pieces = Math.ceil( Math.abs( to - from ) / STEP ), duration = ( until - at ) / pieces;

		for ( let i = 0; i < pieces; i ++ ) {

			const a0 = from + ( to - from ) * i / pieces, a1 = from + ( to - from ) * ( i + 1 ) / pieces, p0 = pose( a0 ), p = pose( a1 ), t = at + i * duration, go = { duration, ease: 'none' };

			tl.to( '#l', { attr: { x2: p.tip[ 0 ], y2: p.tip[ 1 ] }, ...go }, t );
			tl.to( '#drop', { attr: { d: `M ${ p.tip[ 0 ].toFixed( 1 ) } ${ p.tip[ 1 ].toFixed( 1 ) } L ${ p.foot[ 0 ] } ${ p.foot[ 1 ].toFixed( 1 ) }` }, ...go }, t );
			tl.to( '#bar', { attr: { d: `M ${ O[ 0 ] } ${ O[ 1 ] } L ${ p.foot[ 0 ] } ${ p.foot[ 1 ].toFixed( 1 ) }` }, ...go }, t );
			tl.to( '#ll', { attr: { x: p.label[ 0 ], y: p.label[ 1 ] }, ...go }, t );
			tl.to( '#lamp', { attr: { cx: p.lamp[ 0 ], cy: p.lamp[ 1 ] }, ...go }, t );
			tl.to( '#arc', { attr: { 'stroke-dasharray': `${ a1.toFixed( 2 ) } 360` }, ...go }, t );
			tl.count( '#val', t, + p0.value.toFixed( 2 ), + p.value.toFixed( 2 ), { duration, step: 0.01, ease: 'none' } );
			tl.count( '#deg', t, Math.round( a0 ), Math.round( a1 ), { duration, ease: 'none' } );

			// below the surface the number is negative
			if ( p0.value * p.value <= 0 && p0.value !== p.value ) {

				const fill = p.value < 0 ? C.warn : C.sun;

				tl.to( '#bar', { stroke: fill, duration: 0.1 }, t );
				tl.to( '#val', { fill, duration: 0.1 }, t );

			}

		}

	}

	const multiply = d.cue( 'Multiply them' ), cosine = d.cue( 'The result is' ), test = d.cue( 'That is the test' );

	tl.set( '#nc, #lc, #sum, #cos, #arc', { opacity: 0 }, 0 );

	tl.pulse( '#n, #l', d.cue( 'Take two directions' ) + 0.2, { amount: 1.08 } );
	tl.to( '#nc, #lc', { opacity: 1, duration: 0.3 }, multiply );
	tl.to( '#sum', { opacity: 1, duration: 0.3 }, d.cue( 'component by component' ) );
	tl.pulse( '#value', d.cue( 'and add' ) + 0.1 );

	tl.to( '#nc, #lc, #sum', { opacity: 0, duration: 0.3 }, cosine - 0.1 );
	tl.to( '#cos, #arc', { opacity: 1, duration: 0.3 }, d.cue( 'cosine of the angle' ) );

	swing( START, SAME, d.cue( 'Pointing the same way' ), d.cue( 'it is one' ) + 0.2 );
	swing( SAME, RIGHT, d.cue( 'At a right angle' ) - 0.1, d.cue( 'zero.' ) + 0.1 );
	swing( RIGHT, AWAY, d.cue( 'Facing away' ) - 0.1, d.cue( 'negative.' ) + 0.1 );
	swing( AWAY, START, test + 0.3, d.cue( 'ever written' ) );

	// back to the first picture
	tl.to( '#cos, #arc', { opacity: 0, duration: 0.3 }, d.end - 0.5 );
	tl.pulse( '#value', d.cue( 'how aligned' ) );

}
