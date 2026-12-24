// The shots of page/scene.html, which runs examples/webgpu_lights_restir.html. A shot is the query of the page (the scene and
// its settings), the frames to record at 30 per second, and tracks: the state of a frame, each one value or keyframes
// { frame, value, ease }. See page/driver.js for both. `settle` overrides the state while the histories settle before the
// first frame. A shot with `pixels` renders at 960 by 540, one ray per shown pixel. Shots that are wiped against each other
// differ only in what is switched on.

const key = ( ...keys ) => keys.map( ( [ second, value, ease ] ) => ( { frame: Math.round( second * 30 ), value, ...( ease ? { ease } : {} ) } ) );
const run = ( seconds, from = 0, speed = 1 ) => key( [ 0, from ], [ seconds, from + seconds * speed, 'linear' ] );

// The sunlit room of the diagrams, raw: the bounced light before any denoiser. Reuse takes more neighbors from further away than
// the example does by default, as the papers do.
const REUSE = { neighbors: 5, neighborHistory: 20 };
const ONE = { temporal: false, spatial: false }, TIME = { spatial: false, cap: 20 }, BOTH = { radius: 30, cap: 20 };
const sun = ( tracks, { seconds = 10, ...shot } = {} ) => ( { frames: seconds * 30, pixels: true, query: { preset: 'sun', scale: 1, exposure: 2.6, ...REUSE }, ...shot, tracks: { output: 'Shaded', denoise: false, reflection: 0, ...tracks } } );

// from an empty history, a few frames per second
const slow = { temporal: true, perFrame: 0.1 }, empty = { settle: { ...ONE } };

// the sun turns, and stops
const turn = key( [ 0, 0 ], [ 1.5, 0 ], [ 3, 2.4 ], [ 10, 2.4 ] );

// The sunlit room, the box and the scenes of the example as they are shown to a user: denoised and upscaled.
const S0 = { position: [ - 0.6, 1.55, 3.7 ], target: [ 0.45, 1.35, - 1 ], fov: 58 };
const beauty = ( preset, seconds, tracks = {}, query = {} ) => ( { frames: seconds * 30, query: { preset, ...query }, tracks } );
const lit = ( tracks, seconds = 18 ) => beauty( 'sun', seconds, { time: run( seconds, 0, 0.35 ), camera: key( [ 0, S0 ], [ seconds, { ...S0, position: [ - 1.3, 1.6, 3.3 ] } ] ), reflection: 0, ...BOTH, ...tracks }, { exposure: 2.6, ...REUSE } );

const BOX = [ { position: [ 0.12, 1, 2.45 ], target: [ 0, 0.93, 0 ], fov: 45 }, { position: [ - 0.12, 1.05, 2.4 ], target: [ 0, 0.93, 0 ], fov: 45 } ];
const box = ( tracks ) => beauty( 'cornell', 20, { camera: key( [ 0, BOX[ 0 ] ], [ 20, BOX[ 1 ] ] ), reflection: 0, ...tracks } );

const HALL = [ { position: [ - 4.5, 1.5, 1.9 ], target: [ - 2.91, 1.42, 0.68 ], fov: 72 }, { position: [ - 4.0, 1.5, 1.7 ], target: [ - 2.5, 1.4, 0.3 ], fov: 72 } ];
const hall = ( tracks ) => beauty( 'lampRooms', 10, { camera: key( [ 0, HALL[ 0 ] ], [ 10, HALL[ 1 ] ] ), ...tracks } );

export const shots = {

	's-one': sun( ONE ),
	's-time': sun( TIME ),
	's-both': sun( BOTH ),
	's-mean': sun( { ...ONE, output: 'Mean', perFrame: key( [ 0, 1 ], [ 1.5, 1 ], [ 8, 16, 'in' ] ) }, { seconds: 8 } ),

	's-found-time': sun( { ...TIME, ...slow, view: 2, output: 'Diffuse' }, empty ),
	's-found-both': sun( { ...BOTH, ...slow, spatial: true, view: 2, output: 'Diffuse' }, empty ),

	's-cap': sun( { ...BOTH, time: turn } ),
	's-nocap': sun( { ...BOTH, cap: 1000, time: turn }, { warmup: 400 } ),

	's-pan': sun( { ...BOTH, camera: key( [ 0, { ...S0, target: [ - 3.4, 1.3, 0 ] } ], [ 1.5, { ...S0, target: [ - 3.4, 1.3, 0 ] } ], [ 2.1, S0 ], [ 6, S0 ] ), perFrame: 0.5 }, { seconds: 6 } ),

	's-direct': lit( { indirect: 0 } ),
	's-lit': lit( {} ),
	's-lit-one': lit( ONE ),

	'c-direct': box( { indirect: 0 } ),
	'c-lit': box( {} ),
	'c-bounce': box( { bounces: 0 } ),

	'l-lit': hall( {} ),
	'l-cache': hall( { view: 1, output: 'Diffuse', reflection: 0 } ),

	'tunnel': beauty( 'tunnel', 10, { time: run( 10 ), camera: key( [ 0, { position: [ 0, 1.65, 6.85 ], target: [ 0, 1.7, 0 ], fov: 55 } ], [ 10, { position: [ 1.1, 1.5, 5.6 ], target: [ 0, 1.7, 0 ], fov: 55 } ] ) } ),
	'lanterns': beauty( 'lanterns', 8, { time: run( 8 ), camera: key( [ 0, { position: [ 1.35, 1.85, 8.8 ], target: [ 0, 1.55, - 1.5 ], fov: 55 } ], [ 8, { position: [ 0.7, 1.8, 7 ], target: [ 0, 1.55, - 1.5 ], fov: 55 } ] ) } ),
	'room': beauty( 'room', 10, { time: run( 10 ), camera: key( [ 0, { position: [ 0, 2.6, 7.4 ], target: [ 0, 1.4, 0 ], fov: 55 } ], [ 10, { position: [ 1.8, 2.2, 6.4 ], target: [ 0, 1.4, 0 ], fov: 55 } ] ) } ),

};
