// Catmull-Clark subdivision of a cube, computed: each round splits every face into four and moves every point to the
// weighted average of the rules of Catmull and Clark, and the cube that was the start stays around it as the cage.
// The smooth surface is the fourth round with its points pushed to their limit positions. Then a corner of the cage is
// pulled, and the edges of its top are marked as creases (the sharp rules of DeRose, Kass and Truong).

import { AREA, C, group, polygon, text } from '../shared/draw.js';

const YAW = 0.56, PITCH = 0.42, HALF = 225, CX = 540, CY = 785; // the view
const LIGHT = [ - 0.5, 0.7, 0.55 ]; // toward the light
const DARK = [ 20, 58, 104 ], BRIGHT = [ 222, 238, 255 ]; // the surface, unlit and lit
const PULL = 0.4; // how far a corner of the cage is pulled, in halves of the cube

const add = ( a, b ) => a.map( ( v, i ) => v + b[ i ] ), scale = ( a, k ) => a.map( ( v ) => v * k ), sub = ( a, b ) => a.map( ( v, i ) => v - b[ i ] );
const mean = ( list ) => scale( list.reduce( add ), 1 / list.length );
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const unit = ( a ) => scale( a, 1 / Math.hypot( ...a ) );
const key = ( a, b ) => a < b ? a + ',' + b : b + ',' + a;

// The cube: eight points, six faces wound to face outward.
function cube() {

	const points = [];

	for ( const z of [ - 1, 1 ] ) for ( const y of [ - 1, 1 ] ) for ( const x of [ - 1, 1 ] ) points.push( [ x, y, z ] );

	return { points, faces: [[ 0, 2, 3, 1 ], [ 4, 5, 7, 6 ], [ 0, 1, 5, 4 ], [ 2, 6, 7, 3 ], [ 0, 4, 6, 2 ], [ 1, 3, 7, 5 ]], creases: new Set() };

}

// One round of Catmull-Clark. `split` is where the points are once each face is split in four and before any is moved.
function subdivide( { points, faces, creases } ) {

	const centers = faces.map( ( ids ) => mean( ids.map( ( id ) => points[ id ] ) ) ), edges = new Map(), around = points.map( () => ( { faces: [], edges: [] } ) );

	faces.forEach( ( ids, face ) => ids.forEach( ( a, i ) => {

		const b = ids[ ( i + 1 ) % ids.length ], k = key( a, b );

		if ( ! edges.has( k ) ) {

			edges.set( k, { a, b, faces: [], sharp: creases.has( k ) } );
			around[ a ].edges.push( k ); around[ b ].edges.push( k );

		}

		edges.get( k ).faces.push( face );
		around[ a ].faces.push( face );

	} ) );

	const next = [], split = [], sharp = new Set();

	// a point of the mesh: the average of the faces and of the edges around it, and itself
	points.forEach( ( p, id ) => {

		const mine = around[ id ].edges.map( ( k ) => edges.get( k ) ), hard = mine.filter( ( edge ) => edge.sharp ), n = mine.length;
		const other = ( edge ) => points[ edge.a === id ? edge.b : edge.a ];
		let moved;

		if ( hard.length > 2 ) moved = p; // a corner
		else if ( hard.length === 2 ) moved = scale( add( scale( p, 6 ), add( other( hard[ 0 ] ), other( hard[ 1 ] ) ) ), 1 / 8 ); // on a crease
		else moved = scale( add( add( mean( around[ id ].faces.map( ( face ) => centers[ face ] ) ), scale( mean( mine.map( ( edge ) => mean( [ p, other( edge ) ] ) ) ), 2 ) ), scale( p, n - 3 ) ), 1 / n );

		next.push( moved ); split.push( p );

	} );

	// a point for each edge: the average of its ends and of the centers of its two faces
	for ( const edge of edges.values() ) {

		const middle = mean( [ points[ edge.a ], points[ edge.b ] ] );

		edge.point = next.length;
		next.push( edge.sharp ? middle : mean( [ points[ edge.a ], points[ edge.b ], ...edge.faces.map( ( face ) => centers[ face ] ) ] ) ); split.push( middle );

		if ( edge.sharp ) {

			sharp.add( key( edge.a, edge.point ) ); sharp.add( key( edge.b, edge.point ) );

		}

	}

	// a point for each face: its center. And four faces for each face
	const quads = [];

	faces.forEach( ( ids, face ) => {

		const center = next.length;

		next.push( centers[ face ] ); split.push( centers[ face ] );
		ids.forEach( ( id, i ) => quads.push( [ id, edges.get( key( id, ids[ ( i + 1 ) % ids.length ] ) ).point, center, edges.get( key( id, ids[ ( i + ids.length - 1 ) % ids.length ] ) ).point ] ) );

	} );

	return { points: next, split, faces: quads, creases: sharp };

}

// Where each point of a mesh of quads ends up after every further round: the limit position.
function limit( { points, faces } ) {

	const sums = points.map( () => ( { n: 0, edge: [ 0, 0, 0 ], face: [ 0, 0, 0 ] } ) );

	// each face gives a point the two neighbours along its edges (each of which two faces give) and the one across
	for ( const ids of faces ) ids.forEach( ( id, i ) => {

		const s = sums[ id ];

		s.n ++; s.edge = add( s.edge, add( points[ ids[ ( i + 1 ) % 4 ] ], points[ ids[ ( i + 3 ) % 4 ] ] ) ); s.face = add( s.face, points[ ids[ ( i + 2 ) % 4 ] ] );

	} );

	return points.map( ( p, id ) => {

		const { n, edge, face } = sums[ id ];
		return scale( add( add( scale( p, n * n ), scale( edge, 2 ) ), face ), 1 / ( n * ( n + 5 ) ) );

	} );

}

const levels = ( mesh, count ) => Array.from( { length: count }, () => ( mesh = subdivide( mesh ) ) );

export default function ( d ) {

	const { tl } = d;

	const turn = ( [ x, y, z ] ) => {

		const x1 = x * Math.cos( YAW ) + z * Math.sin( YAW ), z1 = - x * Math.sin( YAW ) + z * Math.cos( YAW );
		return [ x1, y * Math.cos( PITCH ) - z1 * Math.sin( PITCH ), y * Math.sin( PITCH ) + z1 * Math.cos( PITCH ) ];

	};

	const on = ( p ) => {

		const [ x, y ] = turn( p ); return [ CX + HALF * x, CY - HALF * y ];

	};

	const normal = ( corners ) => {

		const [ a, b, c, e ] = corners.map( turn ), u = sub( c, a ), v = sub( e, b );
		return unit( [ u[ 1 ] * v[ 2 ] - u[ 2 ] * v[ 1 ], u[ 2 ] * v[ 0 ] - u[ 0 ] * v[ 2 ], u[ 0 ] * v[ 1 ] - u[ 1 ] * v[ 0 ] ] );

	};

	const light = unit( LIGHT ), tone = ( n ) => {

		const s = 0.12 + 0.88 * Math.max( 0, dot( n, light ) );
		return `rgb(${ DARK.map( ( c, i ) => Math.round( c + ( BRIGHT[ i ] - c ) * s ) ).join( ',' ) })`;

	};

	const flat = ( list ) => list.map( ( [ x, y ] ) => `${ x.toFixed( 1 ) },${ y.toFixed( 1 ) }` ).join( ' ' );

	// The faces of a mesh that face the viewer, the farthest-facing first. With `from`, also where they start a move:
	// a face that turns away during the move fades, and one that turns to the viewer appears.
	const draw = ( id, mesh, { from, wire = true } = {} ) => {

		const moves = [];
		const shown = mesh.faces.map( ( ids ) => {

			const to = ids.map( ( i ) => mesh.points[ i ] ), start = from ? ids.map( ( i ) => from[ i ] ) : to, n = normal( to ), n0 = normal( start );
			return { to, start, n, n0 };

		} ).filter( ( face ) => face.n[ 2 ] > 0 || face.n0[ 2 ] > 0 ).sort( ( a, b ) => a.n[ 2 ] - b.n[ 2 ] );

		const svg = shown.map( ( face, i ) => {

			const fill = tone( face.n0 );

			if ( from ) moves.push( [ `#${ id }-${ i }`, { attr: { points: flat( face.to.map( on ) ) }, fill: tone( face.n ), opacity: face.n[ 2 ] > 0 ? 1 : 0 } ] );

			return polygon( face.start.map( on ), { id: from ? `${ id }-${ i }` : undefined, opacity: face.n0[ 2 ] > 0 ? undefined : 0, fill, stroke: wire ? C.ground : fill, sw: wire ? 4 : 1.5, 'stroke-linejoin': 'round' } );

		} );

		return { svg: group( id, svg ), moves };

	};

	// the rounds of the cube
	const cage = cube(), rounds = levels( cage, 4 );

	rounds.forEach( ( mesh, i ) => {

		if ( mesh.faces.length !== 4 * ( i === 0 ? cage : rounds[ i - 1 ] ).faces.length ) throw new Error( 'subdivision-surfaces: a round has not four times the faces.' );

	} );

	// the limit position of a point is the same from any round, and each round is closer to it
	const limits = rounds.map( limit ), gaps = rounds.map( ( mesh, i ) => Math.max( ...mesh.points.map( ( p, id ) => Math.hypot( ...sub( p, limits[ i ][ id ] ) ) ) ) );

	for ( let i = 1; i < rounds.length; i ++ ) {

		if ( rounds[ i - 1 ].points.some( ( _, id ) => Math.hypot( ...sub( limits[ i ][ id ], limits[ i - 1 ][ id ] ) ) > 1e-9 ) ) throw new Error( 'subdivision-surfaces: the limit position of a point changes with the round.' );
		if ( gaps[ i ] >= gaps[ i - 1 ] * 0.5 ) throw new Error( 'subdivision-surfaces: the rounds do not close in on the limit surface.' );

	}

	// the cage with a corner pulled, and the cage with the edges of its top marked as creases
	const PULLED = 7, pulled = { ...cage, points: cage.points.map( ( p, id ) => id === PULLED ? scale( p, 1 + PULL ) : p ) }, edited = levels( pulled, 4 )[ 3 ];
	const top = [ 2, 6, 7, 3 ], creased = levels( { ...cage, creases: new Set( top.map( ( a, i ) => key( a, top[ ( i + 1 ) % 4 ] ) ) ) }, 4 )[ 3 ];

	// the rim of the creased top stays a sharp edge: the faces on its two sides do not turn into each other
	const rim = [ ...creased.creases ].map( ( k ) => k.split( ',' ).map( Number ) );
	const beside = ( [ a, b ] ) => creased.faces.filter( ( ids ) => ids.includes( a ) && ids.includes( b ) ).map( ( ids ) => normal( ids.map( ( i ) => creased.points[ i ] ) ) );

	if ( rim.some( ( edge ) => dot( ...beside( edge ) ) > 0.8 ) ) throw new Error( 'subdivision-surfaces: the crease is not sharp.' );

	for ( const p of [ ...cage.points, pulled.points[ PULLED ] ] ) {

		const [ x, y ] = on( p );
		if ( x < AREA.x || x > AREA.right || y < AREA.y || y > 1130 ) throw new Error( 'subdivision-surfaces: the cage leaves the frame.' );

	}

	// the cage: its edges behind the surface, under it, and the others over it
	const visible = cage.faces.filter( ( ids ) => normal( ids.map( ( i ) => cage.points[ i ] ) )[ 2 ] > 0 ), struts = { back: [], front: [], moves: [], marks: [] };
	const seen = new Set();

	for ( const ids of cage.faces ) ids.forEach( ( a, i ) => {

		const b = ids[ ( i + 1 ) % 4 ], k = key( a, b );

		if ( seen.has( k ) ) return;
		seen.add( k );

		const front = visible.some( ( face ) => face.includes( a ) && face.includes( b ) ), [ x1, y1 ] = on( cage.points[ a ] ), [ x2, y2 ] = on( cage.points[ b ] ), id = 'strut' + seen.size;

		( front ? struts.front : struts.back ).push( `<line id="${ id }" x1="${ x1.toFixed( 1 ) }" y1="${ y1.toFixed( 1 ) }" x2="${ x2.toFixed( 1 ) }" y2="${ y2.toFixed( 1 ) }" stroke="${ front ? C.sun : C.faint }" stroke-width="${ front ? 7 : 5 }" stroke-linecap="round"${ front ? '' : ' stroke-dasharray="6 16"' } />` );

		if ( top.includes( a ) && top.includes( b ) ) struts.marks.push( `<line x1="${ x1.toFixed( 1 ) }" y1="${ y1.toFixed( 1 ) }" x2="${ x2.toFixed( 1 ) }" y2="${ y2.toFixed( 1 ) }" stroke="${ C.warn }" stroke-width="12" stroke-linecap="round" />` );

		// an edge that ends at the corner that is pulled moves with it
		if ( a === PULLED || b === PULLED ) {

			const [ x, y ] = on( pulled.points[ PULLED ] ), [ hx, hy ] = on( cage.points[ PULLED ] ), end = a === PULLED ? 1 : 2;
			struts.moves.push( [ '#' + id, { [ 'x' + end ]: x, [ 'y' + end ]: y }, { [ 'x' + end ]: hx, [ 'y' + end ]: hy } ] );

		}

	} );

	const smooth = draw( 'smooth', { ...rounds[ 3 ], points: limits[ 3 ] }, { wire: false } );
	const steps = [ draw( 'round0', cage ), ...rounds.slice( 0, 3 ).map( ( mesh, i ) => draw( 'round' + ( i + 1 ), mesh, { from: mesh.split } ) ) ];
	const label = ( id, content, fill = C.ink ) => text( CX, 1185, content, { id, size: 50, weight: 700, anchor: 'middle', fill } );
	const pieces = [ cage, ...rounds.slice( 0, 3 ) ].map( ( mesh, i ) => ( i > 0 ? '→ ' : '' ) + mesh.faces.length + ' ' ).concat( 'faces' ); // set in the code font, whose letters are 0.6 of their size wide

	d.add(
		group( 'back', struts.back ),
		smooth.svg, steps.map( ( step ) => step.svg ),
		draw( 'edited', { ...edited, points: limit( edited ) }, { wire: false } ).svg,
		draw( 'creased', creased, { wire: false } ).svg,
		group( 'front', struts.front ), group( 'marks', struts.marks ),
		pieces.map( ( piece, i ) => text( 540 + ( pieces.slice( 0, i ).join( '' ).length - pieces.join( '' ).length / 2 ) * 30, 1185, piece, { size: 50, weight: 700, mono: true, cls: 'count', fill: i === pieces.length - 1 ? C.dim : C.ink } ) ),
		label( 'say-limit', 'limit surface', C.bounce ), label( 'say-name', 'Catmull–Clark', C.sun ), label( 'say-cage', 'edit the cage', C.sun ), label( 'say-crease', 'crease', C.warn ),
	);

	const start = d.cue( 'Subdivide it' ), split = d.cue( 'Split every face' ), move = d.cue( 'then move each point' ), again = d.cue( 'Do it again' ), andAgain = d.cue( 'and again' );
	const times = d.cue( 'Each round' ), closes = d.cue( 'closes in' ), name = d.cue( 'This is Catmull' ), artists = d.cue( 'Artists edit' ), follows = d.cue( 'and the smooth surface' ), crease = d.cue( 'Mark an edge' );
	const fade = { duration: 0.35 };

	tl.set( '#round0, #round1, #round2, #round3, #edited, #creased, #marks, .count, #say-limit, #say-name, #say-cage, #say-crease', { opacity: 0 }, 0 );

	// the cube, each face split in four, and the points moved
	tl.to( '#round0', { opacity: 1, ...fade }, start );
	tl.set( '#smooth', { opacity: 0 }, start + 0.4 );
	tl.set( '#round1', { opacity: 1 }, split );
	tl.set( '#round0', { opacity: 0 }, split + 0.05 );

	const moveAll = ( step, at, duration ) => step.moves.forEach( ( [ selector, vars ] ) => tl.to( selector, { ...vars, duration, ease: 'power2.inOut' }, at ) );

	moveAll( steps[ 1 ], move, Math.min( 1.4, again - move - 0.3 ) );

	// again, and again: split, then move
	[[ 2, again, andAgain ], [ 3, andAgain, times ]].forEach( ( [ i, at, until ] ) => {

		const span = Math.min( 0.9, until - at - 0.1 );

		tl.set( `#round${ i }`, { opacity: 1 }, at );
		tl.set( `#round${ i - 1 }`, { opacity: 0 }, at + 0.05 );
		moveAll( steps[ i ], at + span * 0.35, span * 0.65 );

	} );

	tl.to( '.count', { opacity: 1, duration: 0.25, stagger: 0.22 }, times );

	// the limit surface
	tl.to( '.count', { opacity: 0, ...fade }, closes - 0.3 );
	tl.to( '#smooth', { opacity: 1, duration: 0.7 }, closes );
	tl.to( '#say-limit', { opacity: 1, ...fade }, d.cue( 'smooth limit surface' ) );
	tl.set( '#round3', { opacity: 0 }, closes + 0.75 );
	tl.to( '#say-limit', { opacity: 0, ...fade }, name - 0.3 );
	tl.to( '#say-name', { opacity: 1, ...fade }, name );

	// a corner of the cage is pulled and the surface follows; then it is let go
	tl.to( '#say-name', { opacity: 0, ...fade }, artists - 0.3 );
	tl.to( '#say-cage', { opacity: 1, ...fade }, artists );
	struts.moves.forEach( ( [ selector, out ] ) => tl.to( selector, { attr: out, duration: 0.8, ease: 'power2.inOut' }, artists + 0.3 ) );
	tl.to( '#edited', { opacity: 1, duration: 0.8, ease: 'power2.inOut' }, Math.max( artists + 0.5, follows - 0.2 ) );
	tl.to( '#say-cage', { opacity: 0, ...fade }, crease - 0.6 );
	struts.moves.forEach( ( [ selector, , home ] ) => tl.to( selector, { attr: home, duration: 0.5, ease: 'power2.inOut' }, crease - 0.6 ) );
	tl.to( '#edited', { opacity: 0, duration: 0.5, ease: 'power2.inOut' }, crease - 0.6 );

	// creases
	tl.to( '#marks, #say-crease', { opacity: 1, ...fade }, crease );
	tl.to( '#creased', { opacity: 1, duration: 0.7 }, d.cue( 'and it stays sharp' ) - 0.3 );

	// back to the first picture
	tl.to( '#creased, #marks, #say-crease', { opacity: 0, duration: 0.4 }, d.end );

}
