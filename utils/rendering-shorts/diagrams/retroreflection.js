// A corner of two mirrors at a right angle, from the side: parallel rays come in, bounce off one mirror and then the
// other, and leave exactly the way they came, for two directions of the light. And a surface with a lamp over it:
// a mirror sends the ray away at the opposite angle, a matte surface spreads it by Lambert's cosine, and a road sign
// sends it back to the lamp, wherever the lamp is, where the eye is too. The bounces in the corner are traced, and it
// is checked that every ray leaves against the direction it came in.

import { C, AREA, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const APEX = [ 540, 1150 ], ARM = 400, FROM = 480; // the corner: where its mirrors meet, how far each reaches sideways and up, where the rays start
const SETS = [ { angle: 18, offsets: [ 50, 120, 190 ] }, { angle: - 14, offsets: [ - 50, - 120, - 190 ] } ]; // the rays: their angle from the vertical, and how far each is from the line to the apex
const P = [ 540, 1060 ], REACH = 520, LAMP = - 40, STOPS = [ - 50, 26, LAMP ]; // the surface, how far the lamp is, and the angles it is at
const GAP = 11; // half the distance between the ray that goes and the ray that comes back

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => + v.toFixed( 1 );
const MIRRORS = [[ APEX, [ APEX[ 0 ] - ARM, APEX[ 1 ] - ARM ]], [ APEX, [ APEX[ 0 ] + ARM, APEX[ 1 ] - ARM ]]];

// Traces a ray through the corner: the points where it bounces, and the direction it leaves in.
function trace( origin, dir ) {

	const points = [ origin ];
	let o = origin, v = dir, last = - 1;

	for ( let bounce = 0; bounce < 4; bounce ++ ) {

		let best = null;

		MIRRORS.forEach( ( [ a, b ], index ) => {

			if ( index === last ) return;

			const e = [ b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] ], det = e[ 0 ] * v[ 1 ] - e[ 1 ] * v[ 0 ];
			if ( Math.abs( det ) < 1e-12 ) return;

			// o + t v = a + s e
			const w = [ o[ 0 ] - a[ 0 ], o[ 1 ] - a[ 1 ] ], t = ( e[ 1 ] * w[ 0 ] - e[ 0 ] * w[ 1 ] ) / det, s = ( v[ 1 ] * w[ 0 ] - v[ 0 ] * w[ 1 ] ) / det;
			if ( t > 1e-9 && s >= 0 && s <= 1 && ( best === null || t < best.t ) ) best = { t, index, e };

		} );

		if ( best === null ) break;

		const length = Math.hypot( ...best.e ), n = [ - best.e[ 1 ] / length, best.e[ 0 ] / length ], k = 2 * ( v[ 0 ] * n[ 0 ] + v[ 1 ] * n[ 1 ] );

		o = [ o[ 0 ] + v[ 0 ] * best.t, o[ 1 ] + v[ 1 ] * best.t ];
		v = [ v[ 0 ] - k * n[ 0 ], v[ 1 ] - k * n[ 1 ] ];
		last = best.index;
		points.push( o );

	}

	const t = ( FROM - o[ 1 ] ) / v[ 1 ];
	points.push( [ o[ 0 ] + v[ 0 ] * t, FROM ] );

	return { points, out: v };

}

const on = ( deg, reach ) => [ P[ 0 ] + Math.sin( rad( deg ) ) * reach, P[ 1 ] - Math.cos( rad( deg ) ) * reach ];

// the ray from the lamp at an angle to the surface, and the one that comes back beside it
function pair( deg ) {

	const side = [ Math.cos( rad( deg ) ) * GAP, Math.sin( rad( deg ) ) * GAP ], foot = GAP / Math.cos( rad( deg ) ), lamp = on( deg, REACH - 44 ), near = on( deg, 14 );

	return {
		go: { x1: f( lamp[ 0 ] + side[ 0 ] ), y1: f( lamp[ 1 ] + side[ 1 ] ), x2: f( near[ 0 ] + side[ 0 ] ), y2: f( near[ 1 ] + side[ 1 ] ) },
		back: { x1: f( P[ 0 ] - foot ), y1: P[ 1 ], x2: f( lamp[ 0 ] - side[ 0 ] ), y2: f( lamp[ 1 ] - side[ 1 ] ) },
	};

}

const CLIP = [ 90, 500, 900, 600 ]; // where the three.js renders are shown

export default function ( d ) {

	const { tl } = d;
	const parts = [];

	// the rays of the corner
	const sets = SETS.map( ( { angle, offsets }, index ) => {

		const dir = [ Math.sin( rad( angle ) ), Math.cos( rad( angle ) ) ], across = [ dir[ 1 ], - dir[ 0 ] ];

		const rays = offsets.map( ( offset ) => {

			const t = ( APEX[ 1 ] + across[ 1 ] * offset - FROM ) / dir[ 1 ], origin = [ APEX[ 0 ] + across[ 0 ] * offset - dir[ 0 ] * t, FROM ], { points, out } = trace( origin, dir );

			// what the narration says of them
			if ( points.length !== 4 ) throw new Error( 'retroreflection: a ray does not bounce off both mirrors.' );
			if ( Math.hypot( out[ 0 ] + dir[ 0 ], out[ 1 ] + dir[ 1 ] ) > 1e-9 ) throw new Error( 'retroreflection: a ray does not leave the way it entered.' );
			if ( points.some( ( p ) => p[ 0 ] < AREA.x || p[ 0 ] > AREA.right ) ) throw new Error( 'retroreflection: a ray leaves the frame.' );

			return points;

		} );

		const head = ( p, v, fill ) => polygon( [[ p[ 0 ] + v[ 0 ] * 20, p[ 1 ] + v[ 1 ] * 20 ], [ p[ 0 ] - v[ 0 ] * 16 - v[ 1 ] * 16, p[ 1 ] - v[ 1 ] * 16 + v[ 0 ] * 16 ], [ p[ 0 ] - v[ 0 ] * 16 + v[ 1 ] * 16, p[ 1 ] - v[ 1 ] * 16 - v[ 0 ] * 16 ]], { fill } );
		const part = ( p ) => p[ 0 ] + dir[ 0 ] * 150, part2 = ( p ) => p[ 1 ] + dir[ 1 ] * 150;

		return group( `set${ index }`, [
			group( null, rays.map( ( [ a, b ] ) => [ line( ...a, ...b, { stroke: C.ink, sw: 7 } ), head( [ part( a ), part2( a ) ], dir, C.ink ) ] ), { cls: 'enter' } ),
			group( null, rays.map( ( [ , b, c ] ) => line( ...b, ...c, { stroke: C.sun, sw: 7 } ) ), { cls: 'across' } ),
			group( null, rays.map( ( [ , , c, e ] ) => [ line( ...c, e[ 0 ] + dir[ 0 ] * 18, e[ 1 ] + dir[ 1 ] * 18, { stroke: C.sun, sw: 7 } ), head( [ e[ 0 ] + dir[ 0 ] * 20, e[ 1 ] + dir[ 1 ] * 20 ], [ - dir[ 0 ], - dir[ 1 ] ], C.sun ) ] ), { cls: 'leave' } ),
		] );

	} );

	parts.push( group( 'corner', [
		polygon( [ MIRRORS[ 0 ][ 1 ], APEX, MIRRORS[ 1 ][ 1 ], [ AREA.right, MIRRORS[ 1 ][ 1 ][ 1 ] ], [ AREA.right, AREA.bottom ], [ AREA.x, AREA.bottom ], [ AREA.x, MIRRORS[ 0 ][ 1 ][ 1 ] ]], { fill: C.panel } ),
		path( `M ${ MIRRORS[ 0 ][ 1 ].join( ' ' ) } L ${ APEX.join( ' ' ) } L ${ MIRRORS[ 1 ][ 1 ].join( ' ' ) }`, { stroke: C.bounce, sw: 10 } ),
		path( `M ${ APEX[ 0 ] - 34 } ${ APEX[ 1 ] - 34 } L ${ APEX[ 0 ] } ${ APEX[ 1 ] - 68 } L ${ APEX[ 0 ] + 34 } ${ APEX[ 1 ] - 34 }`, { stroke: C.bounce, sw: 5 } ),
		sets,
	] ) );

	// the surface and the lamp
	const lamp = on( LAMP, REACH ), mirror = on( - LAMP, 460 ), first = pair( LAMP ), eye = on( LAMP, REACH + 95 );

	const fan = Array.from( { length: 7 }, ( _, i ) => - 75 + i * 25 ).map( ( deg ) => arrow( ...on( deg, 24 ), ...on( deg, 24 + 300 * Math.cos( rad( deg ) ) ), { stroke: C.dim, sw: 6, head: 22 } ) );

	parts.push( group( 'flat', [
		`<defs>
			<marker id="tip-go" markerWidth="4" markerHeight="4" refX="3.4" refY="2" orient="auto"><path d="M 0 0 L 4 2 L 0 4 Z" fill="${ C.ink }" /></marker>
			<marker id="tip-back" markerWidth="4" markerHeight="4" refX="3.4" refY="2" orient="auto"><path d="M 0 0 L 4 2 L 0 4 Z" fill="${ C.sun }" /></marker>
		</defs>`,
		rect( AREA.x, P[ 1 ], AREA.w, AREA.bottom - P[ 1 ], { fill: C.panel } ),
		line( AREA.x, P[ 1 ], AREA.right, P[ 1 ], { stroke: C.ink, sw: 8 } ),
		group( 'matte', [ fan, text( P[ 0 ] - 24, P[ 1 ] - 330, 'matte', { size: 48, weight: 700, anchor: 'end', fill: C.dim } ) ] ),
		group( 'mirror', [ arrow( ...on( - LAMP, 14 ), ...mirror, { stroke: C.bounce, sw: 8, head: 28 } ), text( mirror[ 0 ] + 10, mirror[ 1 ] - 30, 'mirror', { size: 48, weight: 700, anchor: 'middle', fill: C.bounce } ) ] ),
		`<line id="go" x1="${ first.go.x1 }" y1="${ first.go.y1 }" x2="${ first.go.x2 }" y2="${ first.go.y2 }" stroke="${ C.ink }" stroke-width="7" stroke-linecap="round" marker-end="url(#tip-go)" />`,
		`<line id="back" x1="${ first.back.x1 }" y1="${ first.back.y1 }" x2="${ first.back.x2 }" y2="${ first.back.y2 }" stroke="${ C.sun }" stroke-width="9" stroke-linecap="round" marker-end="url(#tip-back)" />`,
		group( 'eye', [
			path( `M ${ f( eye[ 0 ] - 44 ) } ${ f( eye[ 1 ] ) } Q ${ f( eye[ 0 ] ) } ${ f( eye[ 1 ] - 42 ) } ${ f( eye[ 0 ] + 44 ) } ${ f( eye[ 1 ] ) } Q ${ f( eye[ 0 ] ) } ${ f( eye[ 1 ] + 42 ) } ${ f( eye[ 0 ] - 44 ) } ${ f( eye[ 1 ] ) } Z`, { fill: C.ground, stroke: C.ink, sw: 6 } ),
			circle( ...eye, 15, { fill: C.ink } ),
		] ),
		group( 'lamp', [
			...Array.from( { length: 8 }, ( _, i ) => line( lamp[ 0 ] + Math.cos( i * Math.PI / 4 ) * 34, lamp[ 1 ] + Math.sin( i * Math.PI / 4 ) * 34, lamp[ 0 ] + Math.cos( i * Math.PI / 4 ) * 48, lamp[ 1 ] + Math.sin( i * Math.PI / 4 ) * 48, { stroke: C.ink, sw: 6 } ) ),
			circle( ...lamp, 25, { fill: C.ink } ),
		] ),
		text( AREA.cx, 1158, 'retroreflection', { id: 'name', size: 64, weight: 700, anchor: 'middle', fill: C.sun } ),
	] ) );

	if ( eye[ 0 ] - 44 < AREA.x || STOPS.some( ( deg ) => on( deg, REACH )[ 0 ] - 48 < AREA.x || on( deg, REACH )[ 0 ] + 48 > AREA.right ) ) throw new Error( 'retroreflection: the lamp or the eye leaves the frame.' );

	const mirrorAt = d.cue( 'A mirror sends' ), matte = d.cue( 'A matte surface' ), neither = d.cue( 'A road sign does neither' ), back = d.cue( 'it sends light straight back' ), whatever = d.cue( 'whatever the angle' );
	const covered = d.cue( 'It is covered' ), inside = d.cue( 'inside each one' ), eyes = d.cue( 'Your eyes sit' ), named = d.cue( 'That is retroreflection' );

	tl.set( '#flat, #set1, #mirror, #matte, #back, #eye, #name', { opacity: 0 }, 0 );

	// a mirror, a matte surface, a road sign
	tl.to( '#corner', { opacity: 0, duration: 0.3 }, mirrorAt - 0.3 );
	tl.to( '#flat', { opacity: 1, duration: 0.3 }, mirrorAt );
	tl.to( '#mirror', { opacity: 1, duration: 0.3 }, d.cue( 'sends light away' ) );
	tl.to( '#mirror', { opacity: 0.3, duration: 0.3 }, matte );
	tl.to( '#matte', { opacity: 1, duration: 0.3 }, d.cue( 'spreads it everywhere' ) );
	tl.to( '#matte', { opacity: 0.3, duration: 0.3 }, neither );
	tl.to( '#back', { opacity: 1, duration: 0.3 }, back );

	// wherever the lamp is
	tl.to( '#mirror, #matte', { opacity: 0, duration: 0.3 }, Math.min( whatever, back + 1 ) - 0.3 );

	const start = Math.min( whatever, back + 1 ), each = ( covered - 0.4 - start ) / STOPS.length;

	STOPS.forEach( ( deg, i ) => {

		const at = start + i * each, to = on( deg, REACH ), lines = pair( deg ), vars = { duration: each, ease: 'sine.inOut' };

		tl.to( '#lamp', { x: f( to[ 0 ] - lamp[ 0 ] ), y: f( to[ 1 ] - lamp[ 1 ] ), ...vars }, at );
		tl.to( '#go', { attr: lines.go, ...vars }, at );
		tl.to( '#back', { attr: lines.back, ...vars }, at );

	} );

	// the corner, and the bounces in it
	tl.to( '#flat', { opacity: 0, duration: 0.3 }, covered - 0.3 );
	tl.set( '#set0 .enter, #set0 .across, #set0 .leave', { opacity: 0 }, covered - 0.05 );
	tl.to( '#corner', { opacity: 1, duration: 0.3 }, covered );
	tl.to( '#set0 .enter', { opacity: 1, duration: 0.3 }, inside );
	tl.to( '#set0 .across', { opacity: 1, duration: 0.3 }, d.cue( 'bounces around' ) );
	tl.to( '#set0 .leave', { opacity: 1, duration: 0.3 }, d.cue( 'and leaves exactly' ) );

	// from another direction
	tl.to( '#set0', { opacity: 0, duration: 0.3 }, d.cue( 'the way it entered' ) + 0.2 );
	tl.to( '#set1', { opacity: 1, duration: 0.3 }, d.cue( 'the way it entered' ) + 0.3 );

	// the eye, beside the lamp
	tl.to( '#corner', { opacity: 0, duration: 0.3 }, eyes - 0.3 );
	tl.set( '#mirror, #matte', { opacity: 0.3 }, eyes - 0.05 );
	tl.to( '#flat', { opacity: 1, duration: 0.3 }, eyes );
	tl.to( '#eye', { opacity: 1, duration: 0.3 }, eyes + 0.2 );
	tl.to( '#name', { opacity: 1, duration: 0.3 }, named );

	// back to the first picture
	tl.set( '#set0', { opacity: 1 }, d.end - 0.25 );
	tl.set( '#set1', { opacity: 0 }, d.end - 0.25 );
	tl.to( '#flat', { opacity: 0, duration: 0.3 }, d.end - 0.2 );
	tl.to( '#corner', { opacity: 1, duration: 0.3 }, d.end + 0.1 );

	// The three.js renders. A clip is drawn over the diagram, which is hidden while it shows; `labels` are shown under it.
	d.add( group( 'dia', parts ) );

	const render = ( name, at, until, labels = [] ) => {

		const ids = labels.map( ( label, i ) => `${ name }-l${ i }` );

		d.add( labels.map( ( [ x, y, word, fill ], i ) => text( x, y, word, { id: ids[ i ], size: 44, weight: 700, anchor: 'middle', fill: fill ?? C.ink } ) ) );
		d.video( name, { at, duration: until - at, rect: CLIP } );

		if ( at === 0 ) tl.set( '#dia', { opacity: 0 }, 0 );
		else tl.to( '#dia', { opacity: 0, duration: 0.25 }, at );

		if ( at > 0 && ids.length > 0 ) tl.fromTo( '#' + ids.join( ', #' ), { opacity: 0 }, { opacity: 1, duration: 0.25 }, at );

		if ( until < d.duration ) tl.to( '#dia', { opacity: 1, duration: 0.25 }, until - 0.25 );
		if ( until < d.duration && ids.length > 0 ) tl.to( '#' + ids.join( ', #' ), { opacity: 0, duration: 0.25 }, until - 0.25 );

	};

	const signs = [[ 340, 1160, 'matte paint' ], [ 740, 1160, 'road sign', C.sun ]];

	render( 'retroreflection', 0, d.cue( 'A mirror' ), signs );
	render( 'retroreflection-sweep', d.cue( 'Your eyes sit' ), d.cue( 'That is retroreflection' ), [ ...signs, [ 540, 470, 'the light moves aside' ]] );
	render( 'retroreflection-end', d.end - 0.3, d.duration, signs );

}
