// The shots of page/scene.html. A shot is the query of the page (build, scene, view, frame, res), the frames to record at
// 30 per second, and tracks: the state of a frame, each one value or keyframes { frame, value, ease }.
// Every shot is the raw output of an effect with the camera and the scene still, a part of the frame 270 pixels high
// and half of the video frame wide. Shots that are wiped against each other differ only in their build.

// A clip lasts CLIP seconds: longer than any segment that shows it.
export const CLIP = 20;

// A running mean takes RATE frames of its effect per second and starts again every RESTART seconds, so the viewer
// watches it converge. diagrams/time-3.js fits its wipe to RESTART.
export const RESTART = 8.5, RATE = 10;

const frames = CLIP * 30, period = RESTART * 30;

// Stochastic reflections at 1920 by 1080, around the reflection of the red sphere in the floor, where the streaks are strongest.
// `raw` is one frame, a new one every frame of the clip. `mean` is 16 new frames averaged.
const reflection = ( build, view ) => ( { frames, query: { build, scene: 'ssr', view, frame: 1080, res: 270 }, tracks: { crop: [ 680, 540 ] } } );

// The number of frames in the running mean: one more every 30 / RATE frames of the clip, and from one again every `period`.
const count = Array.from( { length: Math.ceil( frames / period ) }, ( _, i ) => [
	{ frame: i * period, value: 1 },
	{ frame: ( i + 1 ) * period - 1, value: 1 + ( period - 1 ) * RATE / 30, ease: 'linear' },
] ).flat();

// Ambient occlusion and global illumination at 960 by 540: the running mean of their raw output.
const occlusion = ( build, scene, tracks ) => ( { frames, query: { build, scene, view: 'running', frame: 540, res: 270 }, tracks: { ...tracks, count } } );

// Close on the torus knot, where the occlusion is deepest, and the tall box of the Cornell box from where the example looks.
const KNOT = { camera: { position: [ 0.6, 1.3, 2.3 ], target: [ 0, 0.6, 0 ], fov: 45 } }, BOX = { crop: [ 250, 180 ] };

const pair = ( name, shot ) => ( { [ `${ name }-before` ]: shot( 'before' ), [ `${ name }-after` ]: shot( 'after' ) } );

export const shots = {
	...pair( 'ssr-raw', ( side ) => reflection( `ssr-${ side }`, 'raw' ) ),
	...pair( 'ssr-mean', ( side ) => reflection( `ssr-${ side }`, 'mean' ) ),
	...pair( 'gtao', ( side ) => occlusion( `ao-${ side }`, 'gtao', KNOT ) ),
	...pair( 'ssgi', ( side ) => occlusion( `ao-${ side }`, 'ssgi', BOX ) ),
};
