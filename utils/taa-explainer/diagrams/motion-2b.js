// The velocity buffer of the scene wiped over its frame. The camera rests in this shot, so only the turning objects have a velocity.

export default function ( d ) {

	d.strips( [ 'spin-on', 'spin-velocity' ], { labels: [ 'Rendered frame', 'Motion vectors' ], wipe: [ 0.77, 0.23 ] } );

}
