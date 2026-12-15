// The shots of page/scene.html. A shot is the query of the page (build, scene, res), the frames to record at
// 30 per second, and tracks: the state of a frame, each one value or keyframes { frame, value, ease }.
// Every shot is TAAU at half resolution, half of the frame wide. Shots that are wiped against each other differ only in their build.

// A clip lasts CLIP seconds: longer than any segment that shows it. A pan goes there and back once in PAN seconds,
// so it repeats without a cut.
export const CLIP = 36, PAN = 6;

const frames = CLIP * 30;

// The camera goes from `a` to `b` and back, again and again, and comes to rest for a moment at each end.
function pan( a, b ) {

	const keys = [ { frame: 0, value: a } ];

	for ( let i = 1; i <= CLIP / ( PAN / 2 ); i ++ ) keys.push( { frame: Math.min( i * PAN / 2 * 30, frames - 1 ), value: i % 2 ? b : a } );

	return keys;

}

const view = ( position, target, fov ) => ( { position, target, fov } );

// Littlest Tokyo, close on the storefronts: lettering, awnings, wires and railings.
const STORE = view( [ - 0.75, 0.25, 12 ], [ - 0.75, 0.25, 0 ], 12 );

const tokyoStill = { frames, tracks: { camera: STORE, time: 2 } };

const tokyoPan = {
	frames,
	tracks: {
		camera: pan( view( [ - 2.4, 0.5, 11.8 ], [ - 0.95, 0.25, 0 ], 12 ), view( [ 1.4, 0.5, 11.9 ], [ - 0.45, 0.25, 0 ], 12 ) ),
		time: [ { frame: 0, value: 0 }, { frame: frames - 1, value: CLIP, ease: 'linear' } ]
	}
};

// The challenge scene at rest: the text, wires and bars around a rendered pixel thick, and the checker to the horizon.
const challengeStill = { frames, tracks: { camera: view( [ - 1.3, 2, 6.5 ], [ - 1.3, 2, 0 ], 30 ), time: 0 } };

const variants = ( name, shot, scene, builds ) => Object.fromEntries( builds.map( ( build ) => [ `${ name }-${ build }`, { ...shot, query: { build, scene, res: 360 } } ] ) );

export const shots = {
	...variants( 'still', tokyoStill, 'tokyo', [ 'dev', 'pr35986', 'pr35987', 'all' ] ),
	...variants( 'pan', tokyoPan, 'tokyo', [ 'dev', 'pr35986', 'pr35987', 'pr35989-before', 'pr35989', 'all' ] ),
	...variants( 'bars', challengeStill, 'challenge', [ 'pr35989-before', 'pr35989', 'dev', 'all' ] ),
};
