// What one frame of lighting costs: three texture lookups and the direct light, the only part computed live.

import { C, group, rect, text } from '../shared/draw.js';
import { cubeIcon, dotsIcon, sunIcon, textureIcon } from './_parts.js';

const TOP = 300, STEP = 148, H = 112, BAR = 640, RIGHT = 1824;

export default function ( d ) {

	const rows = [
		[ 'Light map', textureIcon, 'The light map' ],
		[ 'Light probes', dotsIcon, 'the light probes' ],
		[ 'Reflection probes', cubeIcon, 'the reflection probes' ],
		[ 'Direct light', sunIcon, 'The only lighting' ],
	];

	d.add( text( 96, 232, 'Lighting, one frame', { size: 52, weight: 900 } ) );

	rows.forEach( ( [ title, icon, phrase ], i ) => {

		const y = TOP + i * STEP, live = i === 3, color = live ? C.sun : C.good, w = live ? RIGHT - BAR : 84;

		d.add(
			rect( BAR, y, RIGHT - BAR, H, { stroke: C.edge, sw: 2, rx: 12 } ),
			group( `name${ i }`, [ icon( 146, y + H / 2, 72, color ), text( 216, y + H / 2 + 15, title, { size: 44, weight: 700 } ) ], { opacity: 0.35 } ),
			rect( BAR, y, w, H, { id: `bar${ i }`, fill: color, 'fill-opacity': 0.3, stroke: color, sw: 3, rx: 12 } ),
			text( live ? BAR + 40 : BAR + w + 32, y + H / 2 + 13, live ? 'computed live' : 'texture lookup', { id: `note${ i }`, cls: live ? undefined : 'lookup', size: 36, weight: 700, fill: color } ),
		);

		d.tl.to( `#name${ i }`, { opacity: 1, duration: 0.3 }, d.cue( phrase ) );
		d.tl.fromTo( `#bar${ i }`, { opacity: 0, scaleX: 0, transformOrigin: '0% 50%' }, { opacity: 1, scaleX: 1, duration: live ? 1 : 0.4, ease: 'power2.out' }, d.cue( phrase ) );

	} );

	d.tl.show( '.lookup', d.cue( 'texture lookups' ), { stagger: 0.12 } ).show( '#note3', d.cue( 'The only lighting', 0.6 ) );

}
