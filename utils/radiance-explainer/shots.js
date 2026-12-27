// The captured clips: each is the query of page/scene.html, a number of frames at 30 per second, and tracks,
// one value or keyframes { frame, value, ease }. Two shots that are wiped against each other differ in one track only.

const line = ( frames, from, to, ease = 'linear' ) => [ { frame: 0, value: from }, { frame: frames, value: to, ease } ];

const room = ( frames, tracks ) => ( { query: { build: 'sweep' }, frames, warmup: 8, tracks } );
const sponza = ( frames, tracks ) => ( { query: { build: 'cascades' }, frames, warmup: 90, substeps: 4, tracks } );

const ROOM = { phase: line( 420, 0.02, 0.12 ), sun: line( 420, 0.02, 0.3 ) };
const WALK = { position: line( 420, [ - 8.8, 2.2, 0.3 ], [ - 5.5, 2.4, 0.3 ] ), target: line( 420, [ 4, 3, - 0.6 ], [ 6, 3.2, - 0.8 ] ), hour: line( 420, 10.9, 11.7 ), exposure: 2.4 };
const STILL = { position: [ - 8.5, 2.2, 0.3 ], target: [ 4, 3, - 0.6 ] };

export const shots = {

	// the opening: direct light alone against all of the light
	'room-direct': room( 420, { ...ROOM, bounce1: 0, bounce2: 0 } ),
	'room-gi': room( 420, ROOM ),
	'sponza-direct': sponza( 420, { ...WALK, indirect: 0 } ),
	'sponza-gi': sponza( 420, WALK ),

	// the bounces of the room alone
	'room-bounce': room( 420, { phase: line( 420, 0.02, 0.1 ), sun: line( 420, 0.02, 0.45 ), direct: 0 } ),

	// the cells of the probes on the surfaces, one cascade after the other
	'sponza-cells-0': sponza( 30, { ...STILL, hour: 10.5, cells: 0 } ),
	'sponza-cells-1': sponza( 30, { ...STILL, hour: 10.5, cells: 1 } ),
	'sponza-cells-2': sponza( 30, { ...STILL, hour: 10.5, cells: 2 } ),
	'sponza-cells-3': sponza( 30, { ...STILL, hour: 10.5, cells: 3 } ),

	// the sun moves over a still camera
	'sponza-sun': sponza( 600, { ...STILL, hour: line( 600, 10.4, 12.6 ), exposure: 2.4 } ),

};
