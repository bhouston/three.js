// The kitchen in motion: a walk through it in first person, an orbit that leaves it through a wall, and a prop
// that slides along a counter. All with the full pipeline.

const EYE = 1.6, RAD = Math.PI / 180;

// A camera track through waypoints [ second, x, z, yaw, pitch ] at eye height: a cubic through them, a keyframe
// every third frame. The yaw is in degrees: 0 looks north (-z), 90 west (-x), -90 east.
function walk( points, fov = 65 ) {

	const slope = ( i, k ) => {

		const a = points[ Math.max( i - 1, 0 ) ], b = points[ Math.min( i + 1, points.length - 1 ) ];
		return ( b[ k ] - a[ k ] ) / ( b[ 0 ] - a[ 0 ] );

	};

	const keys = [], end = points[ points.length - 1 ][ 0 ];

	for ( let frame = 0; frame <= end * 30; frame += 3 ) {

		const time = frame / 30, i = Math.max( 1, points.findIndex( ( point ) => point[ 0 ] >= time ) ) - 1;
		const a = points[ i ], b = points[ i + 1 ], span = b[ 0 ] - a[ 0 ], t = ( time - a[ 0 ] ) / span;
		const t2 = t * t, t3 = t2 * t;

		const [ x, z, yaw, pitch ] = [ 1, 2, 3, 4 ].map( ( k ) => ( 2 * t3 - 3 * t2 + 1 ) * a[ k ] + ( t3 - 2 * t2 + t ) * span * slope( i, k ) + ( - 2 * t3 + 3 * t2 ) * b[ k ] + ( t3 - t2 ) * span * slope( i + 1, k ) );
		const flat = Math.cos( pitch * RAD );

		keys.push( { frame, ease: 'linear', value: {
			position: [ x, EYE, z ],
			target: [ x - Math.sin( yaw * RAD ) * flat, EYE + Math.sin( pitch * RAD ), z - Math.cos( yaw * RAD ) * flat ],
			fov
		} } );

	}

	return keys;

}

// An orbit around `center` through keys [ frame, angle, radius ]: the angle is in degrees from east (+x) towards south (+z).
function orbit( center, height, points, fov = 60 ) {

	return points.map( ( [ frame, angle, radius ] ) => ( { frame, ease: 'linear', value: {
		position: [ center[ 0 ] + Math.cos( angle * RAD ) * radius, height, center[ 2 ] + Math.sin( angle * RAD ) * radius ],
		target: center,
		fov
	} } ) );

}

// when the orbit of k-orbit starts to back out of the room, when it is outside and when it is back, in seconds
export const ORBIT_OUT = 5.8, ORBIT_OUTSIDE = 6.8, ORBIT_BACK = 8.6;

// when the kettle of k-move leaves the sun, is in the shade, leaves it and is back in the sun, in seconds
export const MOVE_OUT = 1, MOVE_SHADE = 4.5, MOVE_BACK = 8.5, MOVE_SUN = 11.5;

// how far the kettle is moved in x from the counter it stands on, to the sunlit and to the shaded side of the table
const SUN = 3.0, SHADE = 3.6;

const smooth = ( t ) => t * t * ( 3 - 2 * t );

export const kitchenWalk = {

	// in from the hallway, along the south wall past the fridge, up the aisle between the range and the island to
	// the sink and its window, on to the dishwasher and the table, where the chairs stop it, and a look back
	'k-walk': { query: { scene: 'Kitchen' }, frames: 900, tracks: { camera: walk( [
		[ 0, 3.36, 1.0, 4, - 4 ],
		[ 2.5, 3.3, - 0.2, 30, - 8 ],
		[ 5, 2.5, - 0.33, 45, - 10 ],
		[ 7.5, 1.55, - 0.42, 28, - 12 ],
		[ 10, 1.3, - 1.0, 40, - 20 ],
		[ 12.5, 1.25, - 1.7, 55, - 16 ],
		[ 15, 1.25, - 2.35, 5, - 10 ],
		[ 17.5, 1.45, - 2.7, - 50, - 30 ],
		[ 20.5, 2.1, - 2.8, - 70, - 16 ],
		[ 23.5, 2.45, - 2.75, - 100, - 18 ],
		[ 27, 2.4, - 2.7, - 150, - 16 ],
		[ 30, 2.3, - 2.72, - 172, - 14 ]
	] ) } },

	// what an orbit viewer does: it circles the island, and zooming out carries it out through the south-east corner of the room and back
	'k-orbit': { query: { scene: 'Kitchen' }, frames: 300, tracks: { camera: orbit( [ 2.6, 1.0, - 2.0 ], 1.7, Array.from( { length: 101 }, ( v, i ) => {

		const time = i / 10, out = smooth( Math.min( 1, Math.max( 0, ( time - ORBIT_OUT ) / ( ORBIT_OUTSIDE - ORBIT_OUT ) ) ) ) - smooth( Math.min( 1, Math.max( 0, ( time - ORBIT_BACK + 0.8 ) / 0.8 ) ) );

		return [ i * 3, 150 - 14 * time, 1.75 + 1.6 * out ];

	} ) ) } },

	// the kettle, which has no light map, slides on the table from the sun into the shade and back
	'k-move': { query: { scene: 'Kitchen' }, frames: 420, tracks: {
		camera: { position: [ 3.0, 1.35, - 1.5 ], target: [ 3.6, 0.85, - 2.6 ], fov: 50 },
		move: [[ 0, SUN ], [ MOVE_OUT * 30, SUN ], [ MOVE_SHADE * 30, SHADE ], [ MOVE_BACK * 30, SHADE ], [ MOVE_SUN * 30, SUN ]].map( ( [ frame, x ] ) => ( { frame, value: { name: 'Prop_Kettle', offset: [ x, - 0.15, - 1.25 ] } } ) )
	} },

};
