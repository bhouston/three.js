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

// Ray traced global illumination at 960 by 540, one ray per pixel: one frame of the raw rays, and their running mean.
const traced = ( build, view, tracks ) => ( { frames, query: { build, scene: 'rtssgi', view, frame: 540, res: 270 }, tracks: { ...BOX, ...tracks } } );

export const shots = {
	...pair( 'rtgi-raw', ( side ) => traced( `rtssgi-${ side }`, 'raw' ) ),
	...pair( 'rtgi-mean', ( side ) => traced( `rtssgi-${ side }`, 'running', { count } ) ),
	...pair( 'gtao', ( side ) => occlusion( `ao-${ side }`, 'gtao', KNOT ) ),
	...pair( 'ssgi', ( side ) => occlusion( `ao-${ side }`, 'ssgi', BOX ) ),
};
