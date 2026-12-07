// Independent cosine-weighted diffuse reference for the box room.
// Output is irradiance divided by pi before the primary surface's albedo.
export function traceReference( { boxes, camera, pointLights = [], lights = [] }, width, height, samples ) {

	const minX = boxes.map( b => b.min[ 0 ] ), minY = boxes.map( b => b.min[ 1 ] ), minZ = boxes.map( b => b.min[ 2 ] );
	const maxX = boxes.map( b => b.max[ 0 ] ), maxY = boxes.map( b => b.max[ 1 ] ), maxZ = boxes.map( b => b.max[ 2 ] );
	const emitters = boxes.map( ( box, id ) => ( { ...box, id } ) ).filter( b => b.emission ).map( box => {

		const [ sx, sy, sz ] = box.max.map( ( x, i )=> x - box.min[ i ] );
		return { ...box, sx, sy, sz, ax: sy * sz, ay: sx * sz, az: sx * sy };

	} );
	let hitId, hitT, nx, ny, nz;
	function intersect( x, y, z, dx, dy, dz ) {

		const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
		hitT = Infinity;
		hitId = - 1;
		for ( let i = 0; i < boxes.length; i ++ ) {

			const a = ( minX[ i ] - x ) * ix, b = ( maxX[ i ] - x ) * ix;
			const c = ( minY[ i ] - y ) * iy, d = ( maxY[ i ] - y ) * iy;
			const e = ( minZ[ i ] - z ) * iz, f = ( maxZ[ i ] - z ) * iz;
			const tx = Math.min( a, b ), ty = Math.min( c, d ), tz = Math.min( e, f );
			const near = Math.max( tx, ty, tz ), far = Math.min( Math.max( a, b ), Math.max( c, d ), Math.max( e, f ) );
			if ( near > 1e-6 && near <= far && near < hitT ) {

				hitId = i;
				hitT = near;
				nx = near === tx ? - Math.sign( dx ) : 0;
				ny = near === ty && nx === 0 ? - Math.sign( dy ) : 0;
				nz = nx === 0 && ny === 0 ? - Math.sign( dz ) : 0;

			}

		}

	}

	let seed = 2579;
	function random() {

		seed ^= seed << 13;
		seed ^= seed >>> 17;
		seed ^= seed << 5;
		return ( seed >>> 0 ) / 4294967296;

	}

	const normalize = ( v ) => {

		const length = Math.hypot( ...v );
		return v.map( x => x / length );

	};

	const punctualLights = [
		...pointLights,
		...lights.map( light => ( {
			...light,
			cutoff: light.range,
			direction: light.type === 'spot' ? normalize( light.target.map( ( value, i ) => value - light.position[ i ] ) ) : null,
			outerCos: Math.cos( light.outerAngle ),
			innerCos: Math.cos( light.innerAngle )
		} ) )
	];

	const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
	const forward = normalize( camera.target.map( ( x, i )=> x - camera.eye[ i ] ) );
	const right = normalize( cross( forward, [ 0, 1, 0 ] ) );
	const up = cross( right, forward );
	const tan = Math.tan( camera.fov * Math.PI / 360 );
	const rgb = [];
	const surfaces = [];
	for ( let py = 0; py < height; py ++ ) {

		for ( let px = 0; px < width; px ++ ) {

			const sx = ( ( px + 0.5 ) * 2 / width - 1 ) * tan * width / height;
			const sy = ( 1 - ( py + 0.5 ) * 2 / height ) * tan;
			const d = normalize( forward.map( ( w, i )=> w + right[ i ] * sx + up[ i ] * sy ) );
			intersect( ...camera.eye, ...d );
			surfaces.push( hitId );
			if ( hitId === - 1 ) {

				rgb.push( 0, 0, 0 );
				continue;

			}

			const X = camera.eye[ 0 ] + d[ 0 ] * hitT, Y = camera.eye[ 1 ] + d[ 1 ] * hitT, Z = camera.eye[ 2 ] + d[ 2 ] * hitT;
			const NX = nx, NY = ny, NZ = nz;
			let r = 0, g = 0, b = 0;
			for ( let j = 0; j < samples; j ++ ) {

				let x = X, y = Y, z = Z, nX = NX, nY = NY, nZ = NZ, wR = 1, wG = 1, wB = 1;
				for ( let bounce = 0; bounce < 8; bounce ++ ) {

					// Sample one area point on the visible faces of each emitter. The subsequent
					// BSDF ray only carries reflected transport so emission is counted once.
					for ( const light of emitters ) {

						const [ lx, ly, lz ] = light.min, [ hx, hy, hz ] = light.max;
						const sideX = x < lx ? - 1 : x > hx ? 1 : 0;
						const sideY = y < ly ? - 1 : y > hy ? 1 : 0;
						const sideZ = z < lz ? - 1 : z > hz ? 1 : 0;
						const areaX = sideX ? light.ax : 0, areaY = sideY ? light.ay : 0, areaZ = sideZ ? light.az : 0;
						const area = areaX + areaY + areaZ;
						const face = random() * area, u = random(), v = random();
						let px, py, pz, sX = 0, sY = 0, sZ = 0;
						if ( face < areaX ) {

							px = sideX < 0 ? lx : hx;
							py = ly + u * light.sy;
							pz = lz + v * light.sz;
							sX = sideX;

						} else if ( face < areaX + areaY ) {

							px = lx + u * light.sx;
							py = sideY < 0 ? ly : hy;
							pz = lz + v * light.sz;
							sY = sideY;

						} else {

							px = lx + u * light.sx;
							py = ly + v * light.sy;
							pz = sideZ < 0 ? lz : hz;
							sZ = sideZ;

						}

						const vx = px - x, vy = py - y, vz = pz - z, distance = Math.hypot( vx, vy, vz );
						const receiver = vx * nX + vy * nY + vz * nZ, emitter = - ( vx * sX + vy * sY + vz * sZ );
						if ( receiver <= 0 || emitter <= 0 ) continue;
						intersect( x + nX * 1e-5, y + nY * 1e-5, z + nZ * 1e-5, vx / distance, vy / distance, vz / distance );
						if ( hitId !== light.id && hitT < distance - 2e-5 ) continue;
						const weight = area * receiver * emitter / ( Math.PI * distance ** 4 );
						r += wR * light.emission[ 0 ] * weight;
						g += wG * light.emission[ 1 ] * weight;
						b += wB * light.emission[ 2 ] * weight;

					}


					if ( bounce > 0 ) {

						// A punctual source contributes only after a surface bounce.
						for ( const light of punctualLights ) {

							const vx = light.position[ 0 ] - x, vy = light.position[ 1 ] - y, vz = light.position[ 2 ] - z;
							const distance = Math.hypot( vx, vy, vz );
							const cosine = ( vx * nX + vy * nY + vz * nZ ) / distance;
							if ( cosine <= 0 || ( light.cutoff > 0 && distance >= light.cutoff ) ) continue;
							let spot = 1;
							if ( light.direction ) {

								const [ lx, ly, lz ] = light.direction;
								const angleCos = - ( vx * lx + vy * ly + vz * lz ) / distance;
								const blend = Math.min( 1, Math.max( 0, ( angleCos - light.outerCos ) / Math.max( light.innerCos - light.outerCos, 1e-6 ) ) );
								if ( blend === 0 ) continue;
								spot = blend * blend * ( 3 - 2 * blend );

							}

							intersect( x + nX * 1e-5, y + nY * 1e-5, z + nZ * 1e-5, vx / distance, vy / distance, vz / distance );
							if ( hitT < distance - 2e-5 ) continue;
							const cutoff = light.cutoff > 0 ? ( 1 - ( distance / light.cutoff ) ** 4 ) ** 2 : 1;
							const weight = light.intensity * cutoff * spot * cosine / ( Math.PI * Math.max( distance * distance, 0.01 ) );
							r += wR * light.color[ 0 ] * weight;
							g += wG * light.color[ 1 ] * weight;
							b += wB * light.color[ 2 ] * weight;

						}

					}

					const radial = random(), angle = 2 * Math.PI * random();
					const h = Math.sqrt( 1 - radial ), s = Math.sqrt( radial ) * Math.cos( angle ), t = Math.sqrt( radial ) * Math.sin( angle );
					// The six box normals permit an exact axis-aligned tangent frame.
					const dx = nX === 0 ? s : h * nX;
					const dy = nX !== 0 ? s : nY === 0 ? t * nZ : h * nY;
					const dz = nZ !== 0 ? h * nZ : nX !== 0 ? t * nX : - t * nY;
					x += nX * 1e-5;
					y += nY * 1e-5;
					z += nZ * 1e-5;
					intersect( x, y, z, dx, dy, dz );
					if ( hitId < 0 ) break;
					const a = boxes[ hitId ].albedo;
					wR *= a[ 0 ];
					wG *= a[ 1 ];
					wB *= a[ 2 ];
					if ( Math.max( wR, wG, wB ) < 0.003 ) break;
					x += dx * hitT;
					y += dy * hitT;
					z += dz * hitT;
					nX = nx;
					nY = ny;
					nZ = nz;

				}

			}

			rgb.push( r / samples, g / samples, b / samples );

		}

	}

	return { width, height, samples, surfaces, rgb };

}
