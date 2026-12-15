// The shots of page/scene.html. A shot is the query of the page (light, mode, mapSize), the frames to record at
// 30 per second, and tracks: the state of a frame, each one value or keyframes { frame, value, ease }.
// Shots that are wiped against each other differ only in their query.

const overview = { position: [ 6, 8.4, 13.5 ], target: [ 1.5, 2, 0.4 ], fov: 45 };

// The sphere rises and the knot turns.
const main = {
	frames: 240,
	tracks: {
		camera: [ { frame: 0, value: overview }, { frame: 239, value: { position: [ 4.4, 7.2, 12.4 ], target: [ 1.1, 1.8, 0.6 ], fov: 45 } } ],
		sphereY: [ { frame: 0, value: 0.65 }, { frame: 120, value: 3 }, { frame: 239, value: 0.65 } ],
		knotRotation: [ { frame: 0, value: 0 }, { frame: 239, value: 4, ease: 'linear' } ]
	}
};

// Close on the edge of the shadow of the sphere, where the texels of the shadow map show.
const edge = { position: [ 0.9, 1.0, 5.6 ], target: [ - 0.05, 0, 4.1 ], fov: 30 };

const zoom = {
	frames: 210,
	tracks: { camera: [ { frame: 0, value: overview }, { frame: 40, value: overview }, { frame: 170, value: edge } ] }
};

const close = {
	frames: 180,
	tracks: { camera: [ { frame: 0, value: edge }, { frame: 179, value: { position: [ 0.5, 1.0, 5.75 ], target: [ - 0.1, 0, 4.1 ], fov: 30 } } ] }
};

// The foot of a pier, where its shadow starts.
const pier = {
	frames: 360,
	tracks: {
		camera: [ { frame: 0, value: { position: [ - 5.4, 3.0, 4.6 ], target: [ - 2.0, 0.6, - 0.2 ], fov: 40 } }, { frame: 359, value: { position: [ - 4.6, 1.7, 2.6 ], target: [ - 2.4, 0.3, - 0.5 ], fov: 40 } } ],
		pcfRadius: 10
	}
};

// The knot turns over its own shadow: occluders at several depths.
const knot = {
	frames: 210,
	tracks: {
		camera: { position: [ 5.4, 4.2, 7.8 ], target: [ 2.2, 0.8, 3.0 ], fov: 36 },
		knotRotation: [ { frame: 0, value: 0 }, { frame: 209, value: 3, ease: 'linear' } ]
	}
};

// A spot or point light whose radius grows.
const sized = {
	frames: 180,
	tracks: {
		camera: { position: [ 5.2, 8.2, 12.6 ], target: [ 0.8, 2.4, 0.2 ], fov: 36 },
		radius: [ { frame: 0, value: 0.08 }, { frame: 150, value: 0.7 } ],
		knotRotation: [ { frame: 0, value: 0 }, { frame: 179, value: 2, ease: 'linear' } ]
	}
};

// One ray per pixel: first without TRAA, then from the frame it is turned on.
const noiseTracks = { camera: { position: [ 1.6, 3.0, 8.2 ], target: [ - 0.7, 0.3, 4.0 ], fov: 30 }, sphereY: 2.2 };

const variants = ( name, shot, queries ) => Object.fromEntries( Object.entries( queries ).map( ( [ key, query ] ) => [ `${ name }-${ key }`, { ...shot, query } ] ) );

export const shots = {
	...variants( 'main', main, { pcf: { mode: 'PCF' }, pcss: { mode: 'PCSS' }, rtss: { mode: 'RTSS' } } ),
	'zoom-basic': { ...zoom, query: { mode: 'Basic', mapSize: 512 } },
	...variants( 'close', close, { basic: { mode: 'Basic', mapSize: 512 }, pcf: { mode: 'PCF', mapSize: 512 } } ),
	...variants( 'pier', pier, { basic: { mode: 'Basic' }, pcf: { mode: 'PCF' }, pcss: { mode: 'PCSS' }, rtss: { mode: 'RTSS' } } ),
	...variants( 'knot', knot, { pcss: { mode: 'PCSS' }, rtss: { mode: 'RTSS' } } ),
	...variants( 'spot', sized, { pcss: { mode: 'PCSS', light: 'Spot' }, rtss: { mode: 'RTSS', light: 'Spot' } } ),
	...variants( 'point', sized, { pcss: { mode: 'PCSS', light: 'Point' }, rtss: { mode: 'RTSS', light: 'Point' } } ),
	'noise-off': { query: { mode: 'RTSS' }, frames: 450, tracks: { ...noiseTracks, traa: false } },
	'noise-on': { query: { mode: 'RTSS' }, frames: 240, tracks: { ...noiseTracks, traa: [ { frame: 0, value: false }, { frame: 1, value: true } ] } },
};
