import { C, circle, group, line, polygon, range, text } from './_flat.js';

// An object near a pair of probes and the same object far from them.
const R = 90;

function half( distance ) {

	const px = distance === 220 ? 290 : 990, py = 440, step = 150, ox = px + distance, oy = py;
	const angle = ( y ) => Math.atan2( oy - y, ox - px ), width = ( y ) => Math.asin( R / Math.hypot( ox - px, oy - y ) );
	const reach = distance + 100;
	const hits = ( a, y ) => {

		const e = Math.atan2( Math.sin( a - angle( y ) ), Math.cos( a - angle( y ) ) ); return Math.abs( e ) < width( y );

	};

	const rays = ( count, y, cls ) => range( count, ( i ) => {

		const a = ( i + 0.5 ) / count * Math.PI * 2, hit = hits( a, y );
		const room = Math.min( hit ? Math.hypot( ox - px, oy - y ) - R * 0.8 : 230, reach );
		return line( px, y, px + Math.cos( a ) * room, y + Math.sin( a ) * room, { cls, stroke: hit ? C.good : C.faint, sw: hit ? 6 : 2.5 } );

	} );
	const wedge = ( y, fill, id ) => {

		const L = distance - 10, a = angle( y ), w = width( y ); return polygon( [[ px, y ], [ px + Math.cos( a - w ) * L, y + Math.sin( a - w ) * L ], [ px + Math.cos( a + w ) * L, y + Math.sin( a + w ) * L ]], { id, fill, 'fill-opacity': 0.4, stroke: fill, sw: 3 } );

	};

	return { px, py, step, ox, oy, rays, wedge };

}

export default function ( d ) {

	const near = half( 220 ), far = half( 700 );

	const object = ( { ox, oy }, id ) => circle( ox, oy, R, { id, fill: '#5c6470', stroke: C.ink, sw: 4 } );
	const probe = ( { px }, y, id, fill = C.ink ) => circle( px, y, 17, { id, fill, stroke: C.ground, sw: 4 } );

	d.add(
		group( 'credit', [ text( 960, 470, 'Radiance Cascades', { size: 84, weight: 900, anchor: 'middle' } ), text( 960, 550, 'Alexander Sannikov, 2023', { size: 40, anchor: 'middle', fill: C.dim } ) ] ),
		line( 720, 210, 720, 850, { id: 'split', stroke: C.edge, sw: 3 } ),
		group( 'near', [
			text( 400, 220, 'Close by', { size: 48, weight: 900, anchor: 'middle' } ),
			object( near ), group( 'near-rays', near.rays( 8, near.py ) ),
			group( 'near-views', [ near.wedge( near.py, C.sun ), near.wedge( near.py + near.step, C.bounce ) ] ),
			probe( near, near.py ), probe( near, near.py + near.step, 'near-second', C.bounce ),
		] ),
		group( 'far', [
			text( 1320, 220, 'Far away', { size: 48, weight: 900, anchor: 'middle' } ),
			object( far ), group( 'far-few', far.rays( 8, far.py ) ), group( 'far-many', far.rays( 48, far.py ) ),
			group( 'far-views', [ far.wedge( far.py, C.sun ), far.wedge( far.py + far.step, C.bounce ) ] ),
			probe( far, far.py ), probe( far, far.py + far.step, 'far-second', C.bounce ),
		] ),
		group( 'near-need', [ text( 400, 790, 'Few directions', { size: 36, weight: 700, anchor: 'middle' } ), text( 400, 842, 'Closely spaced probes', { size: 36, weight: 700, anchor: 'middle', fill: C.sun } ) ] ),
		group( 'far-need', [ text( 1320, 790, 'Many directions', { size: 36, weight: 700, anchor: 'middle', fill: C.sun } ), text( 1320, 842, 'Widely spaced probes', { size: 36, weight: 700, anchor: 'middle' } ) ] ),
	);

	const t = d.tl;
	t.show( '#credit', 0.2 );
	t.hide( '#credit', d.cue( 'When an object is close', - 0.4 ) );
	t.show( '#near, #split', d.cue( 'When an object is close' ) );
	t.show( '#near-rays', d.cue( 'A few directions are enough' ) );
	t.show( '#near-second', d.cue( 'But move the probe a little' ), { y: - near.step } );
	t.hide( '#near-rays', d.cue( 'But move the probe a little' ) );
	t.show( '#near-views', d.cue( 'the view changes' ) );
	t.show( '#far', d.cue( 'When the object is far' ) );
	t.show( '#far-few', d.cue( 'it looks small' ) );
	t.hide( '#far-few', d.cue( 'it takes many' ) );
	t.show( '#far-many', d.cue( 'it takes many' ) );
	t.show( '#far-second', d.cue( 'But move the probe, and' ), { y: - far.step } );
	t.hide( '#far-many', d.cue( 'But move the probe, and' ) );
	t.show( '#far-views', d.cue( 'almost nothing' ) );
	t.show( '#near-need', d.cue( 'nearby light needs' ) );
	t.show( '#far-need', d.cue( 'distant light needs' ) );

}
