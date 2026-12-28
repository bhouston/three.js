import { C, HUES, circle, full, group, label, line, range, reveal, text } from './_flat.js';
import { POSTS, pictures } from '../shared/flat.js';

const X = 480, LENGTH = 1200, NAMES = [ 'Traced', 'Joined', 'Joined', 'Joined' ];

export default function ( d ) {

	const t = d.tl, cues = [ d.cue( 'Only the shortest' ), d.cue( 'Join two of them' ), d.cue( 'Join two of those' ), d.cue( 'and so on' ) ];
	const first = d.cue( 'So here are plain' ), better = d.cue( 'This is the holographic' ), right = d.cue( 'And this is the right' );

	cues.forEach( ( at, n ) => {

		const count = 8 >> n, step = LENGTH / count, y = 260 + n * 150;
		d.add( group( `level${ n }`, [
			text( 400, y + 12, NAMES[ n ], { size: 36, weight: 700, anchor: 'end', fill: HUES[ n ] } ),
			range( count, ( i ) => [ line( X + i * step + 8, y, X + ( i + 1 ) * step - 8, y, { stroke: HUES[ n ], sw: 14 } ), circle( X + i * step + 8, y, 13, { fill: HUES[ n ] } ) ] ),
		] ) );
		t.show( `#level${ n }`, at );
		t.hide( `#level${ n }`, first - 0.3, { duration: 0.3 } );

	} );

	d.add( group( 'plain', full( 'plain-image', pictures.postsCascades(), { scene: POSTS } ) ), label( 'Radiance cascades', 'tag-plain' ) );
	t.show( '#plain, #tag-plain', first );
	reveal( d, 'better', full( 'better-image', pictures.postsHolographic(), { scene: POSTS } ), better, 1.4 );
	d.add( label( 'Holographic radiance cascades', 'tag-better', { fill: C.good } ) );
	reveal( d, 'right', full( 'right-image', pictures.postsReference(), { scene: POSTS } ), right, 1.4 );
	d.add( label( 'The right answer', 'tag-right' ) );

	const back = d.cue( 'The edges come out' );
	reveal( d, 'again', full( 'again-image', pictures.postsHolographic(), { scene: POSTS } ), back, 1.4 );
	d.add( label( 'Holographic radiance cascades', 'tag-again', { fill: C.good } ) );

	t.hide( '#tag-plain', better, { duration: 0.15 } );
	t.show( '#tag-better', better + 0.5 );
	t.hide( '#tag-better', right, { duration: 0.15 } );
	t.show( '#tag-right', right + 0.5 );
	t.hide( '#tag-right', back, { duration: 0.15 } );
	t.show( '#tag-again', back + 0.5 );

}
