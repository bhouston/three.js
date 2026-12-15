// The kitchen, layer by layer: one slow camera move, and a shot of it for each state of the pipeline, to wipe and cut between.

export const FRAMES = 420;

const track = ( frames ) => [
	{ frame: 0, value: { position: [ 3.6, 1.6, - 0.25 ], target: [ 2.0, 1.3, - 2.6 ], fov: 70 } },
	{ frame: frames - 1, value: { position: [ 3.2, 1.55, - 0.85 ], target: [ 0.9, 1.15, - 2.3 ], fov: 70 }, ease: 'linear' }
];

const shot = ( tracks, frames = FRAMES ) => ( { query: { scene: 'Kitchen' }, frames, tracks: { camera: track( frames ), ...tracks } } );

export const kitchen = {
	'k-direct': shot( { output: 'direct', reflections: 0 } ),
	'k-direct-slow': shot( { output: 'direct', reflections: 0 }, 840 ), // the same move at half the speed, for two segments in a row
	'k-direct-bare': shot( { output: 'direct', details: false, reflections: 0 } ),
	'k-map-bare': shot( { details: false, reflections: 0 } ),
	'k-uv': shot( { output: 'uv', overlay: 'islands' } ),
	'k-irradiance': shot( { output: 'lightMap', overlay: 'lightMap' } ),
	'k-noprobes': shot( { probes: 0, reflections: 0 } ),
	'k-probes': shot( { reflections: 0 } ),
	'k-grid': shot( { reflections: 0, grid: true } ),
	'k-boxes': shot( { boxes: true }, 510 ), // as long as its segment
	'k-full': shot( {} ),
	'k-full-slow': shot( {}, 840 ), // the same move at half the speed, under a long segment
};
