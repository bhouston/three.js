// PCSS against RTSS where the shadows of the knot overlap.

export default function ( d ) {

	d.strips( [ 'knot-pcss', 'knot-rtss' ], { labels: [ 'PCSS', 'RTSS' ], wipe: [ 0.7, 0.3 ] } );

}
