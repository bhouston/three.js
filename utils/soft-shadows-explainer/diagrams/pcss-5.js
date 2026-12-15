// PCSS on a spot and a point light, and what sets the size of the light.

import { lights } from './_lights.js';

export default function ( d ) {

	lights( d, 'pcss', d.cue( 'A directional light takes an angle' ), d.cue( 'Spot and point lights' ) );

}
