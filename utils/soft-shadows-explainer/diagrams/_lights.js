// A spot and a point light side by side, and what sets the size of each kind of light. Shared by pcss-5 and rtss-7.

import { C, group, rect, tag, text } from '../shared/draw.js';

export function lights( d, filter, cueAngle, cueRadius ) {

	const { tl } = d, w = 852, h = 479, y = 170;

	d.video( `spot-${ filter }`, { rect: [ 96, y, w, h ] } );
	d.video( `point-${ filter }`, { rect: [ 972, y, w, h ] } );

	// the frame is dark around the two clips
	d.add( rect( 0, 0, 1920, y, { fill: C.ground } ), rect( 0, y + h, 1920, 1080 - y - h, { fill: C.ground } ), rect( 0, y, 96, h, { fill: C.ground } ), rect( 948, y, 24, h, { fill: C.ground } ), rect( 1824, y, 96, h, { fill: C.ground } ) );
	d.add( tag( 120, y + 24, 'Spot light' ), tag( 996, y + 24, 'Point light' ) );

	const note = ( id, y, kind, setting, unit ) => group( id, [
		text( 96, y, kind, { size: 40, weight: 700 } ),
		text( 700, y, [[ setting, C.sun ]], { size: 40, weight: 700, mono: true } ),
		text( 900, y, [[ unit, C.dim ]], { size: 30 } ),
	] );

	d.add( note( 'angle', 750, 'Directional light', 'angle', 'the angular radius of the light' ), note( 'radius', 820, 'Spot and point lights', 'radius', 'the radius of the light, in world units' ) );

	tl.show( '#angle', cueAngle, { x: - 24 } );
	tl.show( '#radius', cueRadius, { x: - 24 } );

}
