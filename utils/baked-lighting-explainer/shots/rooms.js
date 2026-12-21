// The bathroom and the living room at night. The variants of a room share one camera track, so they can be wiped.

export const ROOM_FRAMES = 360;

const bathCamera = [
	{ frame: 0, value: { position: [ 1.2, 1.6, 0.0 ], target: [ 0.3, 1.25, - 1.6 ], fov: 70 } },
	{ frame: 360, value: { position: [ 1.12, 1.6, - 0.6 ], target: [ 0.5, 1.23, - 2.6 ], fov: 70 } }
];

const livingCamera = [
	{ frame: 0, value: { position: [ 3.9, 1.6, - 1.0 ], target: [ 2.1, 1.6, - 6.5 ], fov: 65 } },
	{ frame: 360, value: { position: [ 3.6, 1.6, - 2.8 ], target: [ 0.0, 1.5, - 4.6 ], fov: 65 } }
];

// the TV alone lights the room, which is exposed for longer than by day. Its picture is dark, so
// it shows dimmer and lights the room more strongly than the example has it: the screen and the room both read
const night = { scene: 'Living Room', tv: true, sunScale: 0, sky: 0.001, pendant: false, recessed: false, exposure: 2.25, tvGain: 0.6, tvLight: 24 };

export const rooms = {
	'b-on': { query: { scene: 'Bathroom' }, frames: ROOM_FRAMES, tracks: { camera: bathCamera } },
	'b-off': { query: { scene: 'Bathroom', sconces: false, recessed: false }, frames: ROOM_FRAMES, tracks: { camera: bathCamera } },
	'b-norefl': { query: { scene: 'Bathroom' }, frames: ROOM_FRAMES, tracks: { camera: bathCamera, reflections: 0 } },
	'l-night': { query: night, frames: ROOM_FRAMES, tracks: { camera: livingCamera } },
	'l-night-norefl': { query: night, frames: ROOM_FRAMES, tracks: { camera: livingCamera, reflections: 0 } }
};
