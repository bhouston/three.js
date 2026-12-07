// The CPU reference and each demo consume the same box definitions.
export function roomModule( room ) {

	return `
		const room = ${ JSON.stringify( room ) };

		function frameLightingRoom( camera, controls, pose = room.camera ) {

			camera.position.set( ...pose.eye );
			camera.fov = pose.fov;
			camera.updateProjectionMatrix();
			controls.lookAt( ...pose.target );

		}

		function createLightingRoom() {

			const group = new THREE.Group();
			group.userData.camera = room.camera;

			for ( const box of room.boxes ) {

				const size = box.max.map( ( value, i ) => value - box.min[ i ] );
				const material = new THREE.MeshStandardMaterial( {
					color: new THREE.Color().setRGB( ...box.albedo ),
					emissive: new THREE.Color().setRGB( ... ( box.emission ?? [ 0, 0, 0 ] ) ),
					roughness: 1
				} );
				const mesh = new THREE.Mesh( new THREE.BoxGeometry( ...size ), material );
				mesh.name = box.name;
				mesh.position.set( ...box.max.map( ( value, i ) => ( value + box.min[ i ] ) / 2 ) );
				group.add( mesh );

			}

			for ( const source of room.pointLights ?? [] ) {

				const light = new THREE.PointLight( new THREE.Color().setRGB( ...source.color ), source.intensity, source.cutoff );
				light.name = source.name;
				light.position.set( ...source.position );
				group.add( light );

			}

			for ( const source of room.lights ?? [] ) {

				const color = new THREE.Color().setRGB( ...source.color );
				const light = source.type === 'spot' ?
					new THREE.SpotLight( color, source.intensity, source.range, source.outerAngle, 1 - source.innerAngle / source.outerAngle ) :
					new THREE.PointLight( color, source.intensity, source.range );
				light.name = source.name;
				light.position.set( ...source.position );
				if ( light.isSpotLight ) {

					light.target.position.set( ...source.target );
					group.add( light.target );

				}

				group.add( light );

			}

			return group;

		}
	`;

}

export function replaceSource( source, replacements ) {

	for ( const [ marker, replacement ] of replacements ) {

		if ( ! source.includes( marker ) ) throw new Error( 'Example entry point changed: ' + marker );
		source = source.replace( marker, replacement );

	}

	return source;

}

export function scoreReference( pixels, { width, height, rgb, surfaces }, boxes, mask ) {

	if ( pixels.length !== rgb.length || pixels.some( value => ! Number.isFinite( value ) ) ) throw new Error( 'Invalid linear readback.' );
	const results = {};
	for ( const region of [ 'Interior', 'Edges', ...boxes.map( box => box.name ) ] ) {

		let error = 0, signal = 0, measured = 0, count = 0;
		for ( let i = width; i < width * ( height - 1 ); i ++ ) {

			if ( i % width === 0 || i % width === width - 1 || ( mask && ! mask[ i ] ) ) continue;
			const surface = surfaces[ i ];
			if ( surface < 0 || boxes[ surface ].emission ) continue;
			const edge = [ i - 1, i + 1, i - width, i + width ].some( j => surfaces[ j ] !== surface );
			if ( region === 'Edges' ? ! edge : edge || ( region !== 'Interior' && boxes[ surface ].name !== region ) ) continue;
			for ( let c = 0; c < 3; c ++ ) {

				const index = i * 3 + c;
				error += Math.abs( pixels[ index ] - rgb[ index ] );
				signal += rgb[ index ];
				measured += pixels[ index ];

			}

			count ++;

		}

		if ( count > 0 ) results[ region ] = {
			pixels: count,
			meanAbsoluteError: error / ( count * 3 ),
			meanIrradiance: measured / ( count * 3 ),
			referenceMeanIrradiance: signal / ( count * 3 ),
			normalizedMAE: signal > 0 ? error / signal : null,
			irradianceRatio: signal > 0 ? measured / signal : null
		};

	}

	return results;

}

export const sceneSelection = 'const preset = selectGIScene();';

// Rotation around a fixed eye makes the previous view's frustum an exact
// classification of which rays enter the new view.
export function revealMask( camera, previous, width, height ) {

	const forward = pose => normalize( pose.target.map( ( value, i ) => value - pose.eye[ i ] ) );
	const normalize = vector => {

		const length = Math.hypot( ...vector );
		return vector.map( value => value / length );

	};

	const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
	const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
	const axes = pose => {

		const z = forward( pose );
		const x = normalize( cross( z, [ 0, 1, 0 ] ) );
		return { x, y: cross( x, z ), z };

	};

	const current = axes( camera ), prior = axes( previous );
	const tan = Math.tan( camera.fov * Math.PI / 360 ), priorTan = Math.tan( previous.fov * Math.PI / 360 );
	const aspect = width / height;
	const mask = new Uint8Array( width * height );

	for ( let y = 0; y < height; y ++ ) {

		for ( let x = 0; x < width; x ++ ) {

			const dx = ( 2 * ( x + 0.5 ) / width - 1 ) * tan * aspect;
			const dy = ( 1 - 2 * ( y + 0.5 ) / height ) * tan;
			const ray = current.z.map( ( value, i ) => value + current.x[ i ] * dx + current.y[ i ] * dy );
			const depth = dot( ray, prior.z );
			mask[ y * width + x ] = depth <= 0 || Math.abs( dot( ray, prior.x ) ) > depth * priorTan * aspect ||
				Math.abs( dot( ray, prior.y ) ) > depth * priorTan;

		}

	}

	return mask;

}
