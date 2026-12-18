// The shots of page/scene.html. A shot is the query of the page (scene, mode, res), the frames to record at
// 30 per second, and tracks: the state of a frame, each one value or keyframes { frame, value, ease }.
// Shots that are wiped against each other differ only in their mode.

// The second at which the aliasing scene comes to rest, and for how long: a wipe between off and on belongs here.
export const ALIAS_HOLD = 12, ALIAS_HOLD_LENGTH = 3.5;

const hold = ALIAS_HOLD * 30, resume = hold + ALIAS_HOLD_LENGTH * 30;

// The camera drifts around the scene while the objects turn, rests, and carries on.
const alias = {
	frames: 840,
	tracks: {
		camera: [
			{ frame: 0, value: { position: [ - 2.2, 2.1, 7.2 ], target: [ 0, 1.2, 0 ], fov: 45 } },
			{ frame: hold, value: { position: [ 0.6, 2.3, 7.4 ], target: [ 0, 1.2, 0 ], fov: 45 }, ease: 'out' },
			{ frame: resume, value: { position: [ 0.6, 2.3, 7.4 ], target: [ 0, 1.2, 0 ], fov: 45 } },
			{ frame: 839, value: { position: [ 3.0, 2.0, 6.8 ], target: [ 0, 1.2, 0 ], fov: 45 }, ease: 'in' },
		],
		spin: [ { frame: 0, value: 0 }, { frame: hold, value: 1.6, ease: 'out' }, { frame: resume, value: 1.6 }, { frame: 839, value: 3.2, ease: 'in' } ]
	}
};

// The camera rests and only the objects turn, so the ground, the fence and the plinths have no velocity.
const spin = {
	frames: 240,
	tracks: {
		camera: { position: [ 0.6, 2.3, 7.4 ], target: [ 0, 1.2, 0 ], fov: 45 },
		spin: [ { frame: 0, value: 0 }, { frame: 239, value: 1.6, ease: 'linear' } ]
	}
};

// Close on the roofs and wires of Littlest Tokyo: the camera moves in while the trains run, then rests.
const tokyo = {
	frames: 420,
	tracks: {
		camera: [
			{ frame: 0, value: { position: [ 4.5, 2.6, 9.5 ], target: [ - 0.2, 0.5, 0 ], fov: 14 } },
			{ frame: 240, value: { position: [ 2.5, 2.2, 10.2 ], target: [ - 0.4, 0.6, 0 ], fov: 12 } },
		],
		time: [ { frame: 0, value: 0 }, { frame: 240, value: 8, ease: 'out' } ]
	}
};

// The storefronts of Littlest Tokyo, at rest: only the texture detail differs between the two.
const store = {
	frames: 240,
	tracks: {
		camera: { position: [ - 0.6, 0.1, 12 ], target: [ - 0.6, 0.1, 0 ], fov: 15 },
		time: [ { frame: 0, value: 0 }, { frame: 239, value: 8, ease: 'linear' } ]
	}
};

// A camera carried along with a car at a steady speed: the car rests on the screen while the road goes by.
const follow = {
	frames: 240,
	tracks: {
		camera: { position: [ 2.5, 1.8, 5 ], target: [ 0, 0.6, 0 ], fov: 45 },
		travel: [ { frame: 0, value: 0 }, { frame: 239, value: 160, ease: 'linear' } ]
	}
};

const variants = ( name, shot, queries ) => Object.fromEntries( Object.entries( queries ).map( ( [ key, query ] ) => [ `${ name }-${ key }`, { ...shot, query } ] ) );

export const shots = {
	...variants( 'alias', alias, { off: { scene: 'traa', mode: 'off', res: 270 }, on: { scene: 'traa', mode: 'traa', res: 270 }, msaa: { scene: 'traa', mode: 'msaa', res: 270 }, fxaa: { scene: 'traa', mode: 'fxaa', res: 270 }, velocity: { scene: 'traa', mode: 'velocity', res: 270 }, taau: { scene: 'traa', mode: 'taau', res: 540 } } ),
	...variants( 'spin', spin, { on: { scene: 'traa', mode: 'traa', res: 270 }, velocity: { scene: 'traa', mode: 'velocity', res: 270 } } ),
	...variants( 'tokyo', tokyo, { native: { scene: 'taau', mode: 'native', res: 540 }, bilinear: { scene: 'taau', mode: 'bilinear', res: 540 }, taau: { scene: 'taau', mode: 'taau', res: 540, bias: 'auto' } } ),
	...variants( 'store', store, { plain: { scene: 'taau', mode: 'taau', res: 540 }, bias: { scene: 'taau', mode: 'taau', res: 540, bias: 'auto' } } ),
	...variants( 'follow', follow, { plain: { scene: 'follow', wheels: 'covers', mode: 'traa', res: 270 }, fixed: { scene: 'follow', wheels: 'covers', mode: 'traa', res: 270, depth: 'motion' } } ),
};
