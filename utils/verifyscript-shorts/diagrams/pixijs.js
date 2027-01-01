// The PixiJS case study: https://verifyscript.org/docs/case-studies/pixijs

import { C, circle, group, line, path, rect } from '../shared/draw.js';
import { head, mono, plate, sans, stamp, story } from '../shared/scenes.js';

// src/assets/resolver/Resolver.ts
const getUrlExtension = ( url ) => url.split( '.' ).pop().split( '?' ).shift().split( '#' ).shift();

// src/maths/matrix/Matrix.ts: append, which writes into the matrix that it reads. The values are in the order in which it writes them.
function append( into, m ) {

	const { a, b, c, d } = into;
	into.a = m.a * a + m.b * c; into.b = m.a * b + m.b * d;
	into.c = m.c * a + m.d * c; into.d = m.c * b + m.d * d;
	into.tx = m.tx * a + m.ty * c + into.tx; into.ty = m.tx * b + m.ty * d + into.ty;
	return [ into.a, into.b, into.c, into.d, into.tx, into.ty ];

}

export default function ( d ) {

	const { tl } = d, { show, pop, shake, cover, hook, grid, why, end } = story( d ), url = 'bunny.webp?v=1.2';

	if ( getUrlExtension( url ) !== '2' || getUrlExtension( 'bunny.webp?v=12' ) !== 'webp' ) throw new Error( 'The format is right.' );

	cover( { bugs: 5, project: 'PixiJS' } );
	hook( {
		title: 'WHAT FILE TYPE IS IT?',
		source: [ '/**', ' * @requires', ' *   url === "bunny.webp?v=1.2"', ' * @ensures result === "webp"', ' */', 'function getUrlExtension(url) {', '  return url.split(".").pop()', '    .split("?").shift()', '    .split("#").shift();', '}' ],
		rule: [ 3, 3 ],
		output: [ 'url = "bunny.webp?v=1.2"', [ ' → "2"', C.fn ]],
	} );

	// The address, split at its dots
	const version = d.cue( 'The version number' ), thinks = d.cue( 'so PixiJS thinks' ), pieces = url.split( '.' );

	show( 'dots', version, { ground: C.ink, title: 'SPLIT AT EVERY DOT', label: 'getUrlExtension' },
		pieces.map( ( piece, k ) => group( `piece${ k }`, [ plate( [ 215, 585, 920 ][ k ], 620, piece, { w: [ 250, 430, 180 ][ k ], h: 140, size: 70, fill: k === 2 ? C.red : '#2b2421' } ) ] ) ),
		group( 'dot0', [ circle( 355, 672, 15, { fill: C.yellow } ) ] ), group( 'dot1', [ circle( 815, 672, 15, { fill: C.yellow } ) ] ),
		group( 'type', [ rect( 340, 800, 400, 460, { fill: C.paper, rx: 20 } ), path( 'M 640 800 L 740 900 L 640 900 Z', { fill: C.comment, stroke: C.comment } ), head( 540, 1180, `.${ getUrlExtension( url ) }`, 300, C.red ) ] ),
	);
	tl.to( '#piece0', { x: - 18, duration: 0.3 }, version + 0.6 ); tl.to( '#piece2', { x: 22, duration: 0.3 }, version + 0.6 ); tl.pulse( '#dot0, #dot1', version + 0.6, { amount: 2 } );
	pop( '#type', thinks ); shake( '#dots', thinks + 0.2 );

	grid( { contracts: 105, functions: 2763 } );
	why( { proof: '5 found in this project', got: 'Bugs like these' } );

	// Two files, webp preferred
	const change = d.cue( 'That can also' ), picks = d.cue( 'it picks the' ), asked = d.cue( 'when you asked' );
	const file = ( id, x, name, type, fill ) => group( id, [ rect( x - 200, 560, 400, 480, { fill, rx: 20 } ), head( x, 835, type, 155, C.ink ), mono( x, 980, name, 40, C.ink, { weight: 700 } ) ] );

	show( 'files', change, { ground: C.yellow, title: 'THE WRONG FILE', label: 'Resolver.resolve' },
		file( 'webp', 290, 'b.webp?v=1.2', 'WEBP', C.paper ), file( 'png', 790, 'b.png', 'PNG', C.paper ),
		group( 'want', [ plate( 290, 1130, 'you: webp', { w: 400, h: 110, size: 54 } ) ] ),
		group( 'take', [ rect( 575, 545, 430, 510, { stroke: C.red, sw: 18, rx: 28 } ), plate( 790, 1130, 'loaded', { w: 400, h: 110, size: 54, fill: C.red } ) ] ),
	);
	pop( '#take', picks ); tl.to( '#webp', { opacity: 0.45, duration: 0.3 }, picks ); pop( '#want', asked );

	// 1 2 3 4 5 6 times itself
	const start = () => ( { a: 1, b: 2, c: 3, d: 4, tx: 5, ty: 6 } ), same = start(), right = append( start(), start() ), wrong = append( same, same );

	if ( right.join() !== '7,10,15,22,28,40' || wrong.join() !== '7,22,15,46,28,86' ) throw new Error( `The products are ${ right } and ${ wrong }.` );

	const multiply = d.cue( 'Multiply a matrix' ), writes = d.cue( 'and it overwrites' ), half = d.cue( 'Half of the' );
	const cell = ( k ) => [ 220 + Math.floor( k / 2 ) * 320, 640 + ( k % 2 ) * 250 ];

	show( 'matrix', multiply, { ground: C.midnight, title: 'MATRIX × ITSELF', label: 'Matrix.append' },
		[ 1, 2, 3, 4, 5, 6 ].map( ( value, k ) => {

			const [ x, y ] = cell( k ); return [
				rect( x - 145, y - 110, 290, 220, { fill: '#1b283d', rx: 12 } ),
				group( `old${ k }`, [ head( x, y + 55, value, 170, '#9ecbff' ) ] ), group( `new${ k }`, [ head( x, y + 55, wrong[ k ], 170, C.paper ) ] ),
				wrong[ k ] === right[ k ] ? '' : group( `bad${ k }`, [ rect( x - 145, y - 110, 290, 220, { fill: C.red, rx: 12 } ), head( x, y + 30, wrong[ k ], 150, C.paper ), sans( x, y + 88, `not ${ right[ k ] }`, 44, C.yellow ) ], { cls: 'bad' } ),
			];

		} ),
		stamp( 'half', 540, 1160, 'HALF OF IT IS WRONG', { size: 130 } ),
	);
	wrong.forEach( ( _, k ) => {

		tl.to( `#old${ k }`, { opacity: 0, duration: 0.15 }, writes + k * 0.25 ); tl.show( `#new${ k }`, writes + k * 0.25, { duration: 0.2, y: - 30 } );

	} );
	pop( '.bad', half ); pop( '#half', half + 0.3 );

	// contains() of math-extras compares edges only, and 1 + EPSILON / 2 is 1
	if ( 1 + Number.EPSILON / 2 !== 1 ) throw new Error( 'The edges differ.' );

	const extras = d.cue( 'And with the math' ), contains = d.cue( 'can contain' ), neat = d.cue( 'That\'s a neat' );

	show( 'empty', extras, { ground: C.paper, title: 'FULL OF NOTHING', label: 'Rectangle.containsRect' },
		line( 540, 500, 540, 980, { stroke: C.ink, sw: 14 } ), mono( 540, 1060, 'outer width: 0', 54, C.ink, { weight: 700 } ), group( 'thin', [ mono( 540, 1120, `inner width: ${ ( Number.EPSILON / 2 ).toExponential( 1 ) }`, 54, C.red, { weight: 700 } ) ] ),
		group( 'inner', [ rect( 700, 640, 220, 200, { fill: C.red, rx: 8 } ), head( 810, 780, 'HI', 130, C.paper ) ] ),
		group( 'yes', [ plate( 540, 1225, [ 'containsRect: ', [ 'true', C.yellow ]], { w: 880, h: 130, size: 62 } ) ] ),
		stamp( 'neat', 540, 760, 'NEAT TRICK', { size: 200 } ),
	);
	tl.to( '#inner', { x: - 270, scaleX: 0.03, transformOrigin: '50% 50%', duration: 0.6, ease: 'power2.in' }, contains ); tl.show( '#thin', contains + 0.5 ); pop( '#yes', contains + 0.7 ); pop( '#neat', neat );

	end();

}
