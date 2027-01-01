// A brick wall as three textures that repeat: its colour, its height (white is the top of a brick) and the normal map of that height.
// The colours are those of the theme. Everything is computed, so that the three agree.

const hex = ( colour ) => [ 1, 3, 5 ].map( ( i ) => parseInt( colour.slice( i, i + 2 ), 16 ) );
const mix = ( a, b, t ) => a.map( ( v, i ) => v + ( b[ i ] - v ) * t );
const smooth = ( a, b, x ) => {

	const t = Math.min( 1, Math.max( 0, ( x - a ) / ( b - a ) ) );
	return t * t * ( 3 - 2 * t );

};

export function bricks( THREE, theme, { size = 512, columns = 3, rows = 6, slope = 6, gap = 0.05, bevel = 0.15 } = {} ) {

	const sun = hex( theme.sun ), warn = hex( theme.warn ), ground = hex( theme.ground );
	const palette = [ sun, mix( sun, warn, 0.45 ), mix( sun, ground, 0.3 ), mix( sun, warn, 0.8 ), mix( sun, ground, 0.15 ) ], mortar = mix( hex( theme.dim ), ground, 0.45 );

	// the height of the wall at a texel, and the brick it is on
	const at = ( i, j ) => {

		const u = ( ( i % size ) + size ) % size / size, v = ( ( j % size ) + size ) % size / size;
		const row = Math.floor( v * rows ), x = u * columns + ( row % 2 ) * 0.5, column = Math.floor( x ) % columns;
		const fx = x - Math.floor( x ), fy = v * rows - row, id = row * columns + column;
		const edge = Math.min( Math.min( fx, 1 - fx ) * 2, Math.min( fy, 1 - fy ) ); // the distance to the mortar, in heights of a brick

		return { height: smooth( gap, gap + bevel, edge ) * ( 0.8 + 0.2 * ( ( id * 7 ) % 5 ) / 4 ), id };

	};

	const colour = new Uint8Array( size * size * 4 ), height = new Uint8Array( size * size * 4 ), normal = new Uint8Array( size * size * 4 );

	for ( let j = 0; j < size; j ++ ) for ( let i = 0; i < size; i ++ ) {

		const o = ( j * size + i ) * 4, here = at( i, j );
		const dx = ( at( i + 1, j ).height - at( i - 1, j ).height ) * slope, dy = ( at( i, j + 1 ).height - at( i, j - 1 ).height ) * slope, length = Math.hypot( dx, dy, 1 );

		colour.set( [ ...mix( mortar, palette[ ( here.id * 3 ) % palette.length ], smooth( 0.1, 0.5, here.height ) ), 255 ], o );
		height.set( [ here.height * 255, here.height * 255, here.height * 255, 255 ], o );
		normal.set( [ ( - dx / length * 0.5 + 0.5 ) * 255, ( - dy / length * 0.5 + 0.5 ) * 255, ( 1 / length * 0.5 + 0.5 ) * 255, 255 ], o );

	}

	const texture = ( data, colorSpace ) => {

		const map = new THREE.DataTexture( data, size, size, THREE.RGBAFormat );
		map.colorSpace = colorSpace;
		map.wrapS = map.wrapT = THREE.RepeatWrapping;
		map.magFilter = THREE.LinearFilter;
		map.minFilter = THREE.LinearMipmapLinearFilter;
		map.generateMipmaps = true;
		map.anisotropy = 8;
		map.needsUpdate = true;
		return map;

	};

	return { colour: texture( colour, THREE.SRGBColorSpace ), height: texture( height, THREE.NoColorSpace ), normal: texture( normal, THREE.NoColorSpace ) };

}
