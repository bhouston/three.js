// The painter's algorithm on a canvas: three shapes are sorted by distance and painted back to front, each over the last.
// Then where it fails: three bars that overlap in a cycle, which no order of painting gets right (all six are tried in
// code, three are shown), and two shapes that pass through each other, where which is in front changes along one shape.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const VIOLET = '#b58cff';
const CENTER = [ 540, 775 ], RADIUS = 120, BAR = { length: 500, width: 92 }; // the three bars of the cycle
const SLOTS = [ 300, 540, 780 ]; // the places of the row under the canvas

const f = ( v ) => v.toFixed( 1 );
const orders = ( items ) => items.length < 2 ? [ items ] : items.flatMap( ( item, i ) => orders( items.filter( ( _, j ) => j !== i ) ).map( ( rest ) => [ item, ...rest ] ) );

export default function ( d ) {

	const { tl } = d, colors = [ C.bounce, VIOLET, C.sun ], edge = { stroke: C.ground, sw: 6, 'stroke-linejoin': 'round' };

	// the scene, in no order: what each shape is and how far it is
	const scene = [
		{ distance: 5, color: VIOLET, draw: ( opts ) => rect( 380, 620, 390, 310, { rx: 18, ...opts } ) },
		{ distance: 2, color: C.sun, draw: ( opts ) => polygon( [[ 520, 1000 ], [ 900, 1000 ], [ 710, 680 ]], opts ) },
		{ distance: 9, color: C.bounce, draw: ( opts ) => circle( 390, 700, 200, opts ) },
	];

	const sorted = [ ...scene ].sort( ( a, b ) => b.distance - a.distance ), unsorted = sorted.map( ( shape ) => scene.indexOf( shape ) ); // the farthest is painted first

	if ( unsorted.every( ( slot, i ) => slot === i ) ) throw new Error( 'painters-algorithm: the scene is already sorted.' );

	d.add(
		rect( 90, 440, 900, 600, { fill: C.panel, stroke: C.edge, sw: 4, rx: 16 } ),
		sorted.map( ( shape, i ) => shape.draw( { id: 'shape' + i, cls: 'shape', fill: shape.color, ...edge } ) ),
		sorted.map( ( shape, i ) => group( 'chip' + i, [
			rect( SLOTS[ i ] - 100, 1070, 200, 96, { fill: shape.color, rx: 14 } ),
			text( SLOTS[ i ], 1138, shape.distance + ' m', { size: 52, weight: 900, anchor: 'middle', fill: C.ground } ),
		], { cls: 'chip' } ) ),
		group( 'ends', [ text( 92, 1132, 'far', { size: 40, weight: 700, fill: C.dim } ), text( 988, 1132, 'near', { size: 40, weight: 700, fill: C.dim, anchor: 'end' } ) ] ),
	);

	// three bars around a triangle: bar i is in front of bar i + 1 where they cross
	const bars = [ 0, 1, 2 ].map( ( i ) => {

		const a = ( 90 + 120 * i ) * Math.PI / 180, out = [ Math.cos( a ), Math.sin( a ) ], along = [ - out[ 1 ], out[ 0 ] ], c = [ CENTER[ 0 ] + RADIUS * out[ 0 ], CENTER[ 1 ] + RADIUS * out[ 1 ] ];
		const corner = ( s, t, grow = 0 ) => [ c[ 0 ] + along[ 0 ] * s * BAR.length / 2 + out[ 0 ] * t * ( BAR.width / 2 + grow ), c[ 1 ] + along[ 1 ] * s * BAR.length / 2 + out[ 1 ] * t * ( BAR.width / 2 + grow ) ];
		const outline = ( grow ) => [ corner( - 1, - 1, grow ), corner( 1, - 1, grow ), corner( 1, 1, grow ), corner( - 1, 1, grow ) ];

		return { c, out, along, points: outline( 0 ), cover: outline( 4 ) }; // `cover` takes in the outline of the bar

	} );

	const inside = ( bar, p ) => Math.abs( ( p[ 0 ] - bar.c[ 0 ] ) * bar.along[ 0 ] + ( p[ 1 ] - bar.c[ 1 ] ) * bar.along[ 1 ] ) < BAR.length / 2 && Math.abs( ( p[ 0 ] - bar.c[ 0 ] ) * bar.out[ 0 ] + ( p[ 1 ] - bar.c[ 1 ] ) * bar.out[ 1 ] ) < BAR.width / 2;

	// where bar i and bar i + 1 cross: the middle lines of both pass through it
	const crossings = bars.map( ( bar, i ) => {

		const next = bars[ ( i + 1 ) % 3 ], det = bar.along[ 0 ] * next.along[ 1 ] - bar.along[ 1 ] * next.along[ 0 ], s = ( ( next.c[ 0 ] - bar.c[ 0 ] ) * next.along[ 1 ] - ( next.c[ 1 ] - bar.c[ 1 ] ) * next.along[ 0 ] ) / det;
		const p = [ bar.c[ 0 ] + s * bar.along[ 0 ], bar.c[ 1 ] + s * bar.along[ 1 ] ];

		if ( ! inside( bar, p ) || ! inside( next, p ) || inside( bars[ ( i + 2 ) % 3 ], p ) ) throw new Error( 'painters-algorithm: the bars do not cross two at a time.' );

		return p;

	} );

	// a painting order gets crossing i wrong when it paints bar i before bar i + 1
	const wrong = ( order ) => [ 0, 1, 2 ].filter( ( i ) => order.indexOf( i ) < order.indexOf( ( i + 1 ) % 3 ) ), all = orders( [ 0, 1, 2 ] ), correct = all.filter( ( order ) => wrong( order ).length === 0 );

	if ( correct.length !== 0 ) throw new Error( 'painters-algorithm: an order paints the cycle correctly.' );

	const bar = ( i, opts = {} ) => polygon( bars[ i ].points, { fill: colors[ i ], ...edge, ...opts } ), tries = [[ 2, 1, 0 ], [ 0, 2, 1 ], [ 1, 0, 2 ]];

	d.add(
		`<defs><clipPath id="over"><polygon points="${ bars[ 0 ].cover.map( ( [ x, y ] ) => `${ f( x ) },${ f( y ) }` ).join( ' ' ) }" /></clipPath></defs>`,
		// the true picture: painted 2, 1, 0, and then bar 2 again where it crosses bar 0
		group( 'cycle', [ bar( 2 ), bar( 1 ), bar( 0 ), bar( 2, { 'clip-path': 'url(#over)' } ), crossings.map( ( p ) => circle( ...p, 70, { fill: 'none', stroke: C.good, sw: 8, cls: 'front' } ) ) ] ),
		tries.map( ( order, i ) => group( 'try' + i, [ order.map( ( k ) => bar( k ) ), wrong( order ).map( ( k ) => circle( ...crossings[ k ], 70, { fill: 'none', stroke: C.warn, sw: 10 } ) ) ], { cls: 'try' } ) ),
		text( 540, 1136, `${ correct.length } of ${ all.length } orders work`, { id: 'none', size: 56, weight: 900, anchor: 'middle', fill: C.warn } ),
	);

	// two shapes that pass through each other: a flat one, and one that tilts from near to far across it
	const flat = { x0: 485, x1: 595, y0: 500, y1: 980, distance: 5 }, tilted = { x0: 220, x1: 860, near: 2, far: 8, y: 740, tall: [ 90, 44 ] };
	const meet = tilted.x0 + ( flat.distance - tilted.near ) / ( tilted.far - tilted.near ) * ( tilted.x1 - tilted.x0 ); // where both are as far

	if ( ! ( meet > flat.x0 && meet < flat.x1 ) ) throw new Error( 'painters-algorithm: the two shapes do not pass through each other.' );

	const half = ( x ) => tilted.tall[ 0 ] + ( tilted.tall[ 1 ] - tilted.tall[ 0 ] ) * ( x - tilted.x0 ) / ( tilted.x1 - tilted.x0 ), upright = ( opts = {} ) => rect( flat.x0, flat.y0, flat.x1 - flat.x0, flat.y1 - flat.y0, { fill: colors[ 0 ], ...edge, ...opts } );

	d.add( `<defs><clipPath id="past"><rect x="${ f( meet ) }" y="0" width="1080" height="1920" /></clipPath></defs>`, group( 'through', [
		upright(),
		polygon( [[ tilted.x0, tilted.y - half( tilted.x0 ) ], [ tilted.x1, tilted.y - half( tilted.x1 ) ], [ tilted.x1, tilted.y + half( tilted.x1 ) ], [ tilted.x0, tilted.y + half( tilted.x0 ) ]], { fill: colors[ 2 ], ...edge } ),
		upright( { 'clip-path': 'url(#past)' } ), // past where they meet, the flat one is nearer
		line( meet, tilted.y - half( meet ), meet, tilted.y + half( meet ), { stroke: C.ink, sw: 8 } ),
		text( tilted.x0 + 10, tilted.y + 170, 'near', { size: 40, weight: 700, fill: C.dim } ),
		text( tilted.x1 - 10, tilted.y + 130, 'far', { size: 40, weight: 700, fill: C.dim, anchor: 'end' } ),
	] ) );

	const paint = d.cue( 'paint like a painter' ), sort = d.cue( 'Sort everything' ), until = d.cue( 'until it does not' ), three = d.cue( 'Three shapes' ), noOrder = d.cue( 'no order is correct' );
	const two = d.cue( 'Two shapes' ), slow = d.cue( 'And sorting every frame' ), why = d.cue( 'That is why' ), keep = d.cue( 'keep sorting' );
	const show = ( id, at, duration = 0.3 ) => tl.to( id, { opacity: 1, duration }, at ), hide = ( id, at ) => tl.to( id, { opacity: 0, duration: 0.3 }, at );
	const place = ( slots, at, duration = 0.4 ) => slots.forEach( ( slot, i ) => tl.to( '#chip' + i, { x: SLOTS[ slot ] - SLOTS[ i ], duration, ease: 'power2.inOut' }, at ) );

	tl.set( '#cycle, .try, .front, #none, #through', { opacity: 0 }, 0 );

	// an empty canvas, the shapes in no order, the sort, and the painting
	hide( '.shape, #ends', paint );
	place( unsorted, paint );
	place( [ 0, 1, 2 ], sort + 0.2, 0.7 );
	show( '#ends', sort + 0.9 );

	[ d.cue( 'the farthest first' ), d.cue( 'nearer things' ), d.cue( 'paint over it' ) ].forEach( ( at, i ) => {

		show( '#shape' + i, at, 0.25 );
		tl.pulse( '#chip' + i, at, { amount: 1.15, duration: 0.4 } );

	} );

	// the cycle, and three of the orders that fail
	hide( '.shape, .chip, #ends', until + 0.6 );
	show( '#cycle', three );
	tl.to( '.front', { opacity: 1, duration: 0.25, stagger: 0.35 }, d.cue( 'each one in front' ) );
	hide( '.front', noOrder - 0.6 );

	tries.forEach( ( order, i ) => {

		const at = noOrder - 0.4 + i * 0.55;

		show( '#try' + i, at, 0.15 );
		if ( i > 0 ) hide( '#try' + ( i - 1 ), at + 0.15 );

	} );

	hide( '#cycle', noOrder );
	show( '#none', noOrder );

	hide( `#try${ tries.length - 1 }, #none`, two - 0.3 );
	show( '#through', two );

	// sorted again every frame
	const shuffles = [[ 1, 2, 0 ], [ 2, 0, 1 ], [ 0, 2, 1 ], [ 1, 0, 2 ], [ 0, 1, 2 ]], pace = ( why - slow - 0.3 ) / shuffles.length;

	hide( '#through', slow - 0.3 );
	show( '.shape, .chip', slow );
	shuffles.forEach( ( slots, i ) => place( slots, slow + 0.2 + i * pace, pace * 0.8 ) );
	show( '#ends', why );

	// what is still sorted: the shapes that are seen through
	tl.to( '.shape', { opacity: 0.55, duration: 0.4 }, keep + 0.3 );
	tl.to( '.shape', { opacity: 1, duration: 0.4 }, d.end + 0.1 );

}
