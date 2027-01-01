// A soap bubble in chunky pixels: a film of water that is thin at the top and thick at the bottom, each pixel the
// colour its thickness and its view angle reflect. Then the film in cross-section: a ray reflects off the top and,
// bent by Snell's law, off the bottom, and the two leave side by side. Their two waves and the sum, in step and out
// of step. Last, the reflected colour as a map of the thickness against the view angle. The reflectance is that of two
// surfaces interfering (Airy's formula), at several wavelengths for each of red, green and blue, and it is checked.
// A real render of a ball under a thin film (scenes/iridescence.js) opens and closes the short, and its film grows
// thicker when iridescence is named.

import { C, AREA, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const IOR = 1.33, R0 = ( ( IOR - 1 ) / ( IOR + 1 ) ) ** 2; // water, and what one surface of it reflects straight on
const BANDS = [[ 600, 630, 660 ], [ 520, 545, 570 ], [ 440, 460, 480 ]]; // the wavelengths of red, green and blue, in nanometres
const BALL = { x: 540, y: 790, r: 340, n: 20 }, THIN = 120, THICK = 760; // the bubble, and the thickness of its film at the top and the bottom
const TOP = 800, BOTTOM = 1000, P = [ 330, TOP ], INCIDENCE = 35, RAY = 380;
const MAP = { x: 180, y: 600, cell: 30, cols: 27, rows: 14, thickness: 810, angle: 84 };
const WAVE = { x0: 300, x1: 970, cycles: 3, amp: 50, rows: [ 560, 760, 1010 ] };

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );

// The share of one wavelength that a film reflects: the reflections of its two surfaces, added as waves. The top one
// is turned over, so a film much thinner than the wavelength reflects nothing.
function reflectance( wavelength, thickness, sin ) {

	const cos = Math.sqrt( 1 - ( sin / IOR ) ** 2 ), s = Math.sin( 2 * Math.PI * IOR * thickness * cos / wavelength ) ** 2;
	return 4 * R0 * s / ( ( 1 - R0 ) ** 2 + 4 * R0 * s );

}

// the colour a film reflects, each of red, green and blue over the most a film can reflect
const PEAK = 4 * R0 / ( 1 + R0 ) ** 2;
const colour = ( thickness, sin ) => BANDS.map( ( band ) => band.reduce( ( sum, wavelength ) => sum + reflectance( wavelength, thickness, sin ), 0 ) / band.length / PEAK );
const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( 255 * Math.min( 1, v ) ** 0.8 ) ).join( ',' ) })`;
const apart = ( a, b ) => Math.hypot( a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ], a[ 2 ] - b[ 2 ] );

// the film of the bubble at a point of it: it has drained to the bottom, and it is seen more from the side toward the rim
const film = ( u, v ) => colour( THIN + ( THICK - THIN ) * ( v + 1 ) / 2 + 40 * Math.sin( 3 * u + 2 * v ), Math.hypot( u, v ) );

function pixels() {

	const { x, y, r, n } = BALL, size = 2 * r / n, out = [];

	for ( let j = 0; j < n; j ++ ) for ( let i = 0; i < n; i ++ ) {

		const sum = [ 0, 0, 0 ];
		let count = 0;

		for ( let a = 0; a < 4; a ++ ) for ( let b = 0; b < 4; b ++ ) {

			const u = ( i + ( a + 0.5 ) / 4 ) / n * 2 - 1, v = ( j + ( b + 0.5 ) / 4 ) / n * 2 - 1;
			if ( u * u + v * v >= 1 ) continue;
			film( u, v ).forEach( ( c, k ) => sum[ k ] += c );
			count ++;

		}

		if ( count > 0 ) out.push( rect( x - r + i * size - 0.4, y - r + j * size - 0.4, size + 0.8, size + 0.8, { fill: css( sum.map( ( c ) => c / count ) ) } ) );

	}

	return out;

}

const wave = ( y, amp, phase, opts ) => path( Array.from( { length: 121 }, ( _, i ) => `${ i === 0 ? 'M' : 'L' } ${ f( WAVE.x0 + ( WAVE.x1 - WAVE.x0 ) * i / 120 ) } ${ f( y - amp * Math.sin( 2 * Math.PI * WAVE.cycles * i / 120 + phase ) ) }` ).join( ' ' ), { sw: 8, ...opts } );

export default function ( d ) {

	const { tl } = d;

	// what the narration says of the colours
	if ( Math.max( ...colour( 5, 0 ) ) > 0.02 ) throw new Error( 'iridescence: a film far thinner than a wavelength should reflect nothing.' );
	if ( apart( colour( 250, 0 ), colour( 400, 0 ) ) < 0.4 ) throw new Error( 'iridescence: the colour does not shift with the thickness.' );
	if ( apart( colour( 400, 0 ), colour( 400, Math.sin( rad( 70 ) ) ) ) < 0.4 ) throw new Error( 'iridescence: the colour does not shift with the angle.' );
	if ( BANDS.flat().some( ( wavelength ) => THIN > wavelength || THICK > 2 * wavelength ) ) throw new Error( 'iridescence: the film is not about as thin as a wavelength.' );

	const { x, y, r } = BALL;

	d.add(
		`<defs><clipPath id="round"><circle cx="${ x }" cy="${ y }" r="${ r }" /></clipPath></defs>`,
		group( 'bubble', [ group( null, pixels(), { 'clip-path': 'url(#round)' } ), circle( x, y, r, { fill: 'none', stroke: C.ink, sw: 6 } ) ] ),
	);

	// the film from the side: the ray, its reflection off the top, and its reflection off the bottom
	const inside = Math.asin( Math.sin( rad( INCIDENCE ) ) / IOR ), step = ( BOTTOM - TOP ) * Math.tan( inside ), dir = [ Math.sin( rad( INCIDENCE ) ), Math.cos( rad( INCIDENCE ) ) ];
	const Q = [ P[ 0 ] + step, BOTTOM ], E = [ P[ 0 ] + 2 * step, TOP ], up = ( from ) => [ from[ 0 ] + dir[ 0 ] * RAY, from[ 1 ] - dir[ 1 ] * RAY ];

	if ( up( E )[ 0 ] > AREA.right ) throw new Error( 'iridescence: a ray leaves the frame.' );

	const wx = 840;

	d.add( group( 'section', [
		rect( AREA.x, TOP, AREA.w, BOTTOM - TOP, { fill: C.bounce, 'fill-opacity': 0.22 } ),
		line( AREA.x, TOP, AREA.right, TOP, { stroke: C.ink, sw: 6 } ),
		line( AREA.x, BOTTOM, AREA.right, BOTTOM, { stroke: C.ink, sw: 6 } ),
		text( AREA.x, BOTTOM + 70, 'soap film', { size: 48, weight: 700 } ),
		group( 'thin', [
			path( Array.from( { length: 41 }, ( _, i ) => `${ i === 0 ? 'M' : 'L' } ${ f( wx + 46 * Math.sin( 2 * Math.PI * i / 40 ) ) } ${ f( TOP + ( BOTTOM - TOP ) * i / 40 ) }` ).join( ' ' ), { stroke: C.warn, sw: 8 } ),
			text( wx, BOTTOM + 70, 'one wave', { size: 48, weight: 700, anchor: 'middle', fill: C.warn } ),
		] ),
		group( 'in', [ arrow( P[ 0 ] - dir[ 0 ] * RAY, P[ 1 ] - dir[ 1 ] * RAY, P[ 0 ] - dir[ 0 ] * 8, P[ 1 ] - dir[ 1 ] * 8, { stroke: C.ink, sw: 8, head: 28 } ) ] ),
		group( 'off-top', [ arrow( ...P, ...up( P ), { stroke: C.sun, sw: 8, head: 28 } ), text( up( P )[ 0 ] - 20, up( P )[ 1 ] - 16, 'top', { size: 48, weight: 700, anchor: 'middle', fill: C.sun } ) ] ),
		group( 'off-bottom', [
			path( `M ${ P.join( ' ' ) } L ${ Q.map( f ).join( ' ' ) } L ${ E.map( f ).join( ' ' ) }`, { stroke: C.bounce, sw: 8 } ),
			arrow( ...E, ...up( E ), { stroke: C.bounce, sw: 8, head: 28 } ),
			text( up( E )[ 0 ] + 10, up( E )[ 1 ] - 16, 'bottom', { size: 48, weight: 700, anchor: 'middle', fill: C.bounce } ),
		] ),
	] ) );

	// the two waves and their sum, in step and out of step
	const [ ya, yb, ys ] = WAVE.rows, sum = ( phase ) => 2 * WAVE.amp * Math.abs( Math.cos( phase / 2 ) ), label = ( ly, word, fill ) => text( AREA.x, ly + 16, word, { size: 44, weight: 700, fill } );

	if ( sum( 0 ) !== 2 * WAVE.amp || sum( Math.PI ) > 1e-9 ) throw new Error( 'iridescence: the waves do not add and cancel.' );

	d.add( group( 'waves', [
		label( ya, 'top', C.sun ), label( yb, 'bottom', C.bounce ), label( ys, 'sum', C.ink ),
		wave( ya, WAVE.amp, 0, { stroke: C.sun } ),
		group( 'in-step', [ wave( yb, WAVE.amp, 0, { stroke: C.bounce } ), wave( ys, sum( 0 ), 0, { stroke: C.good, sw: 10 } ), text( AREA.right, 1186, 'stronger', { size: 56, weight: 700, anchor: 'end', fill: C.good } ) ] ),
		group( 'out-of-step', [ wave( yb, WAVE.amp, Math.PI, { stroke: C.bounce } ), wave( ys, sum( Math.PI ), 0, { stroke: C.warn, sw: 10 } ), text( AREA.right, 1186, 'cancels', { size: 56, weight: 700, anchor: 'end', fill: C.warn } ) ] ),
	] ) );

	// the colour against the thickness and the view angle
	const cells = [], mw = MAP.cols * MAP.cell, mh = MAP.rows * MAP.cell;

	for ( let j = 0; j < MAP.rows; j ++ ) for ( let i = 0; i < MAP.cols; i ++ ) cells.push( rect( MAP.x + i * MAP.cell - 0.4, MAP.y + j * MAP.cell - 0.4, MAP.cell + 0.8, MAP.cell + 0.8, { fill: css( colour( ( i + 0.5 ) / MAP.cols * MAP.thickness, Math.sin( rad( ( j + 0.5 ) / MAP.rows * MAP.angle ) ) ) ) } ) );

	const ring = [ MAP.x + 3.5 * MAP.cell, MAP.y + 1.5 * MAP.cell ];

	d.add( group( 'map', [ group( 'map-body', [
		cells,
		rect( MAP.x, MAP.y, mw, mh, { stroke: C.ink, sw: 5 } ),
		group( null, [ arrow( MAP.x, MAP.y + mh + 44, MAP.x + mw, MAP.y + mh + 44, { stroke: C.ink, sw: 6, head: 26 } ) ] ),
		text( MAP.x + mw / 2, MAP.y + mh + 108, 'thicker film', { size: 48, weight: 700, anchor: 'middle' } ),
		group( null, [ arrow( MAP.x - 40, MAP.y, MAP.x - 40, MAP.y + mh, { stroke: C.ink, sw: 6, head: 26 } ) ] ),
		text( MAP.x - 62, MAP.y + mh / 2, 'steeper view', { size: 48, weight: 700, anchor: 'middle', transform: `rotate(-90 ${ MAP.x - 62 } ${ MAP.y + mh / 2 })` } ),
		group( 'ring', [ circle( ...ring, 26, { fill: 'none', stroke: '#000', sw: 12 } ), circle( ...ring, 26, { fill: 'none', stroke: '#fff', sw: 6 } ) ] ),
	] ),
	text( AREA.cx, MAP.y - 50, 'thin-film interference', { id: 'name', size: 56, weight: 700, anchor: 'middle', fill: C.sun } ),
	] ) );

	const thin = d.cue( 'The film is about' ), some = d.cue( 'Some light reflects' ), lineUp = d.cue( 'Where their waves line up' ), out = d.cue( 'Where they are out of step' );
	const which = d.cue( 'Which colours survive' ), named = d.cue( 'That is thin-film' ), same = d.cue( 'Oil on water' );

	tl.set( '#bubble, #section, #in, #off-top, #off-bottom, #waves, #out-of-step, #map, #name', { opacity: 0 }, 0 );

	// the render of the film, then the film, as thin as a wave is long
	d.video( 'iridescence', { at: 0, duration: thin - 0.05, rect: [ 140, 440, 800, 680 ] } );
	tl.to( '#section', { opacity: 1, duration: 0.3 }, thin );

	// the two reflections
	tl.to( '#thin', { opacity: 0, duration: 0.3 }, some - 0.3 );
	tl.to( '#in', { opacity: 1, duration: 0.3 }, some );
	tl.to( '#off-top', { opacity: 1, duration: 0.3 }, d.cue( 'off its top surface' ) );
	tl.to( '#off-bottom', { opacity: 1, duration: 0.3 }, d.cue( 'and some off its bottom' ) );

	// their waves
	tl.to( '#section', { opacity: 0, duration: 0.3 }, lineUp - 0.3 );
	tl.to( '#waves', { opacity: 1, duration: 0.3 }, lineUp );
	tl.to( '#in-step', { opacity: 0, duration: 0.3 }, out - 0.15 );
	tl.to( '#out-of-step', { opacity: 1, duration: 0.3 }, out );

	// the map: along the thickness, then along the angle
	tl.to( '#waves', { opacity: 0, duration: 0.3 }, which - 0.3 );
	tl.to( '#map', { opacity: 1, duration: 0.3 }, which );
	tl.to( '#ring', { x: 20 * MAP.cell, duration: d.cue( 'and the angle' ) - d.cue( 'the thickness of the film' ), ease: 'sine.inOut' }, d.cue( 'the thickness of the film' ) );
	tl.to( '#ring', { y: 11 * MAP.cell, duration: 1.4, ease: 'sine.inOut' }, d.cue( 'and the angle' ) );
	tl.to( '#ring', { x: 3 * MAP.cell, duration: Math.max( 0.5, named - d.cue( 'so the colours shift' ) - 0.2 ), ease: 'sine.inOut' }, d.cue( 'so the colours shift' ) );
	tl.to( '#name', { opacity: 1, duration: 0.3 }, named );

	// the render under the name: its film grows thicker
	d.video( 'iridescence-sweep', { at: named, duration: same - named, rect: [ 190, 580, 700, 600 ] } );
	tl.to( '#map-body', { opacity: 0, duration: 0.25 }, named );

	// back to the first picture
	tl.to( '#map', { opacity: 0, duration: 0.3 }, same - 0.3 );
	d.video( 'iridescence-loop', { at: same, duration: d.duration - same, rect: [ 140, 440, 800, 680 ] } );

}
