// Bindless rendering. A small scene is simulated: objects, each with a material of two textures and a shader. Bound,
// a renderer plugs the textures of an object into numbered slots, and a draw call breaks whenever a slot changes: the
// draws are counted, object by object. Bindless, every texture sits once in a table, in an arbitrary order, each object
// carries the index of its textures in it, and a draw call breaks only when the shader changes. The picture is that
// table, with objects wired to their cells by index; at the end rays hit objects and follow their index. It throws if
// an index does not resolve to the textures of its object, or if the table does not save most of the draw calls.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const MATERIALS = 12, OBJECTS = 18, PER = 2, SLOTS = 4; // PER: the textures of a material
const SOLID = 8; // the materials of the first shader; the others use the second

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

export default function ( d ) {

	const { tl } = d, random = mulberry32( 11 );
	const shuffle = ( list ) => {

		for ( let i = list.length - 1; i > 0; i -- ) {

			const j = Math.floor( random() * ( i + 1 ) );
			[ list[ i ], list[ j ] ] = [ list[ j ], list[ i ] ];

		}

		return list;

	};

	// the scene: materials, each with its own textures and one of two shaders, and objects that use them
	const materials = Array.from( { length: MATERIALS }, ( _, m ) => ( { shader: m < SOLID ? 0 : 1, textures: Array.from( { length: PER }, ( _, s ) => m * PER + s ) } ) );
	const pick = ( from, to, count ) => [ ...Array.from( { length: to - from }, ( _, k ) => from + k ), ...Array.from( { length: count - ( to - from ) }, () => from + Math.floor( random() * ( to - from ) ) ) ];
	const objects = shuffle( [ ...pick( 0, SOLID, 12 ), ...pick( SOLID, MATERIALS, OBJECTS - 12 ) ].map( ( material ) => ( { material } ) ) );

	// bound: the textures of an object go into the slots, and a draw call ends when a slot or the shader changes.
	// The objects are sorted by shader and material, which is the best a renderer can do.
	const sorted = objects.slice().sort( ( a, b ) => a.material - b.material );
	const slots = Array( SLOTS ).fill( null );
	let shader = null, bound = 0;

	for ( const object of sorted ) {

		const material = materials[ object.material ];
		let changed = material.shader !== shader;

		material.textures.forEach( ( texture, s ) => {

			if ( slots[ s ] !== texture ) {

				slots[ s ] = texture;
				changed = true;

			}

		} );

		shader = material.shader;
		if ( changed ) bound ++;

		object.draw = bound - 1;

	}

	// bindless: every texture once in a table, in an arbitrary order, and an index per object. Only the shader ends a draw call.
	const table = shuffle( materials.map( ( _, m ) => m ) ).flatMap( ( m ) => materials[ m ].textures );
	let bindless = 0;

	shader = null;

	for ( const object of sorted ) {

		const material = materials[ object.material ];

		object.index = table.indexOf( material.textures[ 0 ] );

		if ( material.shader !== shader ) bindless ++;
		shader = material.shader;

	}

	if ( PER > SLOTS ) throw new Error( 'bindless: a material has more textures than there are slots.' );
	if ( new Set( table ).size !== MATERIALS * PER ) throw new Error( 'bindless: a texture is twice in the table.' );
	if ( objects.some( ( object ) => materials[ object.material ].textures.some( ( texture, s ) => table[ object.index + s ] !== texture ) ) ) throw new Error( 'bindless: an index does not resolve to the textures of its object.' );
	if ( bound !== MATERIALS ) throw new Error( 'bindless: the bound draw calls are not one per material.' );
	if ( bound < 5 * bindless ) throw new Error( `bindless: ${ bindless } draw calls are not far fewer than ${ bound }.` );

	// the textures: a colour pattern and a grey detail pattern per material
	const defs = materials.flatMap( ( material, m ) => {

		const hue = m * 360 / MATERIALS, dark = `hsl(${ hue },62%,42%)`, light = `hsl(${ hue },65%,80%)`;
		const marks = [
			`<rect width="14" height="28" fill="${ dark }" />`,
			`<rect width="14" height="14" fill="${ dark }" /><rect x="14" y="14" width="14" height="14" fill="${ dark }" />`,
			`<circle cx="14" cy="14" r="8" fill="${ dark }" />`,
			`<path d="M 0 2 H 28 M 0 16 H 28 M 7 2 V 16 M 21 16 V 30" stroke="${ dark }" stroke-width="4" fill="none" />`,
		][ m % 4 ];

		return [
			`<pattern id="bt${ material.textures[ 0 ] }" width="28" height="28" patternUnits="userSpaceOnUse"><rect width="28" height="28" fill="${ light }" />${ marks }</pattern>`,
			`<pattern id="bt${ material.textures[ 1 ] }" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(${ m % 2 === 0 ? 45 : - 45 })"><rect width="20" height="20" fill="hsl(${ hue },14%,30%)" /><rect width="${ 6 + m % 3 * 3 }" height="20" fill="hsl(${ hue },18%,66%)" /></pattern>`,
		];

	} );

	d.add( `<defs>${ defs.join( '' ) }</defs>` );

	const swatch = ( texture, x, y, w, h = w, opts = {} ) => rect( x, y, w, h, { fill: `url(#bt${ texture })`, stroke: C.ink, sw: 4, rx: 8, ...opts } );
	const shape = ( object, x, y, size, opts = {} ) => {

		const material = materials[ object.material ], look = { fill: `url(#bt${ material.textures[ 0 ] })`, stroke: C.ink, sw: 5, ...opts };

		return material.shader === 0 ? rect( x - size / 2, y - size / 2, size, size, { rx: 12, ...look } ) : circle( x, y, size / 2, look );

	};

	// the table: a numbered cell per texture, the textures of a material side by side, and a gutter beside each column of materials
	const COLS = 6, CW = 132, CH = 84, PW = PER * CW, PITCH = 300, TY = 860;
	const block = ( k ) => 90 + Math.floor( k % COLS / PER ) * PITCH, cell = ( k ) => [ block( k ) + k % PER * CW, TY + Math.floor( k / COLS ) * CH ];

	if ( COLS % PER !== 0 ) throw new Error( 'bindless: the textures of a material are split over two rows.' );

	d.add( group( 'table', table.map( ( texture, k ) => group( null, [
		text( cell( k )[ 0 ] + 50, cell( k )[ 1 ] + 55, k, { size: 36, weight: 700, mono: true, anchor: 'end', fill: C.dim } ),
		swatch( texture, cell( k )[ 0 ] + 56, cell( k )[ 1 ] + 8, 72, 68 ),
	], { cls: 'cell' } ) ) ) );

	// the objects shown: per column of the table, the first two of the scene with different materials. Each has its index,
	// and a wire that runs down the gutter to its cells; the deeper of the two takes the outer lane, so no wires cross.
	const distinct = objects.filter( ( object, i ) => objects.findIndex( ( other ) => other.material === object.material ) === i );
	const shown = Array.from( { length: COLS / PER }, ( _, j ) => distinct.filter( ( object ) => block( object.index ) === 90 + j * PITCH ).slice( 0, 2 ).sort( ( a, b ) => a.index - b.index ) ).flat();
	const OX = ( k ) => 165 + k * 150, OY = 640;

	d.add(
		group( 'row', shown.map( ( object, k ) => shape( object, OX( k ), OY, 100 ) ) ),
		shown.map( ( object, k ) => {

			const x = block( object.index ), y = cell( object.index )[ 1 ];

			return group( 'wire' + k, [
				path( `M ${ OX( k ) } 754 V ${ 847 - 15 * k } H ${ x + PW + 14 + k % 2 * 14 } V ${ y + CH / 2 } H ${ x + PW }`, { stroke: C.sun, sw: 6 } ),
				rect( x, y + 3, PW, CH - 6, { stroke: C.sun, sw: 7, rx: 10 } ),
				circle( x + PW, y + CH / 2, 10, { fill: C.sun } ),
			], { cls: 'wire' } );

		} ),
		group( 'plates', shown.map( ( object, k ) => [
			rect( OX( k ) - 48, 702, 96, 52, { fill: C.panel, stroke: C.sun, sw: 5, rx: 10 } ),
			text( OX( k ), 742, object.index, { size: 40, weight: 700, mono: true, anchor: 'middle' } ),
		] ) ),
	);

	// rays that hit three of the objects
	const EYE = [ 540, 436 ], HIT = [ 0, 5, 2 ];

	d.add( group( 'rays', [
		circle( ...EYE, 12, { fill: C.bounce } ),
		HIT.map( ( k, i ) => {

			const to = [ OX( k ), OY - 50 ];

			return [ line( ...EYE, ...to, { id: 'ray' + i, stroke: C.bounce, sw: 6, draw: true } ), circle( ...to, 11, { id: 'hit' + i, fill: C.bounce, stroke: C.ground, sw: 4 } ) ];

		} ),
	] ) );

	// binding: an object, its textures, and the numbered slots they are plugged into
	const SX = ( s ) => 150 + s * 210, SY = 950, SS = 150, HOME = [ 470, 650 ];
	const first = sorted.find( ( object ) => materials[ object.material ].shader === 0 ), second = sorted.find( ( object ) => materials[ object.material ].shader === 1 );
	const fitted = ( id, object ) => [
		group( id + 'obj', shape( object, 240, 725, 210 ) ),
		materials[ object.material ].textures.map( ( texture, s ) => group( id + s, swatch( texture, HOME[ 0 ] + s * 190, HOME[ 1 ], SS ) ) ),
	];

	d.add(
		group( 'slots', [
			rect( 90, 890, 900, 300, { fill: C.panel, stroke: C.edge, sw: 4, rx: 18 } ),
			Array.from( { length: SLOTS }, ( _, s ) => [
				rect( SX( s ) - 8, SY - 8, SS + 16, SS + 16, { fill: C.ground, stroke: C.ink, sw: 5, rx: 12 } ),
				text( SX( s ) + SS / 2, SY + SS + 66, s, { size: 48, weight: 700, mono: true, anchor: 'middle', cls: 'slotno' } ),
			] ),
		] ),
		group( 'binding', [
			text( HOME[ 0 ], HOME[ 1 ] - 24, 'textures', { id: 'lab-tex', size: 42, weight: 700, fill: C.dim } ),
			text( 990, 870, 'slots', { size: 42, weight: 700, anchor: 'end', fill: C.dim } ),
			fitted( 'a', first ), fitted( 'b', second ),
		] ),
		group( 'gone', [ line( 130, 930, 950, 1150, { stroke: C.warn, sw: 12 } ), line( 130, 1150, 950, 930, { stroke: C.warn, sw: 12 } ) ] ),
	);

	// the scene, in the order it is drawn, and its draw calls
	const GX = ( k ) => 165 + k % COLS * 150, GY = ( k ) => 700 + Math.floor( k / COLS ) * 170;
	const solids = sorted.filter( ( object ) => materials[ object.material ].shader === 0 ).length;
	const number = ( id, x, value, fill, anchor ) => text( x, 580, value, { id, size: 104, weight: 700, mono: true, fill, anchor } );

	if ( solids % COLS !== 0 ) throw new Error( 'bindless: the objects of a shader do not fill whole rows.' );

	d.add( group( 'scene', [
		text( 90, 472, 'draw calls', { size: 42, weight: 700, fill: C.dim } ),
		number( 'calls', 90, bound, C.warn, 'start' ), number( 'few', 90, bindless, C.good, 'start' ),
		text( 990, 472, 'materials', { size: 42, weight: 700, fill: C.dim, anchor: 'end' } ),
		number( 'mats', 990, MATERIALS, C.ink, 'end' ),
		sorted.map( ( object, k ) => shape( object, GX( k ), GY( k ), 112, { cls: 'dr' + object.draw } ) ),
		[[ 0, solids ], [ solids, OBJECTS ]].map( ( [ from, to ] ) => rect( 96, GY( from ) - 76, 888, ( to - from ) / COLS * 170 - 18, { stroke: C.good, sw: 7, rx: 22, cls: 'batch' } ) ),
	] ) );

	const on = ( selector, t, duration = 0.3 ) => tl.to( selector, { opacity: 1, duration }, t ), off = ( selector, t, duration = 0.3 ) => tl.to( selector, { opacity: 0, duration }, t );
	const T = '#table, #row, #plates, .wire';

	tl.set( '#rays, #slots, #binding, #gone, #scene, #few, .batch, #a0, #a1, #bobj, #b0, #b1', { opacity: 0 }, 0 );
	HIT.forEach( ( _, i ) => tl.set( '#hit' + i, { opacity: 0 }, 0 ) );

	// one object, and its textures plugged into the slots
	const plug = ( id, t ) => materials[ 0 ].textures.forEach( ( _, s ) => tl.to( '#' + id + s, { x: SX( s ) - HOME[ 0 ] - s * 190, y: SY - HOME[ 1 ], duration: 0.5, ease: 'power2.inOut' }, t + s * 0.25 ) );
	const unplug = ( id, t ) => materials[ 0 ].textures.forEach( ( _, s ) => tl.to( '#' + id + s, { x: 0, y: 0, opacity: 0, duration: 0.45, ease: 'power2.in' }, t + s * 0.2 ) );

	off( T, 0.8 );
	on( '#slots, #binding', 1.1 );
	on( '#a0, #a1', d.cue( 'binds its textures' ) );
	plug( 'a', d.cue( 'plugged into' ) );
	tl.pulse( '.slotno', d.cue( 'numbered slots' ), { amount: 1.3 } );

	// another material: unplug, and plug again
	const other = d.cue( 'A different material' ), again = d.cue( 'plugging again' );

	off( '#aobj', other );
	on( '#bobj', other + 0.1 );
	on( '#b0, #b1', other + 0.3 );
	unplug( 'a', d.cue( 'unplugging' ) );
	plug( 'b', again );

	// a draw call per material
	const share = d.cue( 'So objects' ), small = d.cue( 'small draws' ), step = ( small - share - 0.7 ) / bound;

	off( '#slots, #binding', share - 0.05 );
	sorted.forEach( ( object ) => tl.set( '.dr' + object.draw, { opacity: 0 }, 0 ) );
	tl.set( '#calls', { textContent: 0 }, share - 0.1 );
	on( '#scene', share + 0.25 );

	for ( let j = 0; j < bound; j ++ ) {

		on( '.dr' + j, share + 0.5 + j * step, 0.15 );
		tl.set( '#calls', { textContent: j + 1 }, share + 0.5 + j * step );

	}

	tl.pulse( '#calls', small, { amount: 1.2 } );

	// the slots go
	const bindlessAt = d.cue( 'Bindless rendering' ), removes = d.cue( 'removes the slots' ), every = d.cue( 'Every texture' );

	off( '#scene', bindlessAt - 0.3 );
	on( '#slots', bindlessAt );
	on( '#gone', removes, 0.2 );
	off( '#slots, #gone', every - 0.4 );

	// the table, the index of each object, and the lookup
	const looks = d.cue( 'The shader looks' );

	tl.set( '.cell', { opacity: 0 }, every - 0.2 );
	tl.set( '#table', { opacity: 1 }, every - 0.1 );
	tl.to( '.cell', { opacity: 1, duration: 0.2, stagger: 1.5 / table.length }, every );
	on( '#row', d.cue( 'each object' ) );
	on( '#plates', d.cue( 'carries an index' ) );
	tl.to( '.wire', { opacity: 1, duration: 0.3, stagger: 0.22 }, looks );

	// the whole scene in a few draw calls
	const whole = d.cue( 'Now the whole scene' ), few = d.cue( 'can be drawn' );

	off( T, whole - 0.3 );
	on( '#scene', whole );
	tl.to( '.batch', { opacity: 1, duration: 0.3, stagger: 0.3 }, d.cue( 'whole scene' ) );
	tl.set( '#calls', { opacity: 0 }, few );
	tl.set( '#few', { opacity: 1 }, few );
	tl.pulse( '#few', few, { amount: 1.25 } );

	// a ray hits an object, and its index finds its textures
	const ray = d.cue( 'ray, which' ), each = [ ray + 0.2, d.cue( 'hit anything' ), d.cue( 'can shade' ) ];

	off( '#scene', ray - 0.25 );
	on( '#table, #row, #plates, #rays', ray );
	tl.set( '.wire', { opacity: 0.001 }, ray - 0.1 );

	HIT.forEach( ( k, i ) => {

		tl.draw( '#ray' + i, each[ i ], { duration: 0.35 } );
		on( '#hit' + i, each[ i ] + 0.3, 0.1 );
		on( '#wire' + k, each[ i ] + 0.35, 0.25 );

	} );

	// back to the first picture
	off( '#rays', d.end, 0.4 );
	on( '.wire', d.end + 0.2, 0.4 );

}
