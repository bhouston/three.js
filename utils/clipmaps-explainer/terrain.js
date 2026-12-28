import * as THREE from '../../src/Three.js';

// A valley cut through ridged noise. Snap neighbouring levels to the same
// origin and average odd boundary vertices to meet the next coarser edge.
const vertexShader = `
	varying vec3 world;
	varying vec2 cell;
	uniform float spacing;
	float hash( vec2 p ) {
		vec3 q = fract( p.xyx * vec3( .1031, .1030, .0973 ) );
		q += dot( q, q.yzx + 33.33 );
		return fract( ( q.x + q.y ) * q.z );
	}
	float noise( vec2 p ) {
		vec2 k = floor( p ), f = fract( p );
		f = f * f * ( 3. - 2. * f );
		return mix( mix( hash( k ), hash( k + vec2( 1, 0 ) ), f.x ),
			mix( hash( k + vec2( 0, 1 ) ), hash( k + 1. ), f.x ), f.y );
	}
	float heightAt( vec2 p ) {
		float river = abs( p.x + 32. * sin( .021 * p.y ) + 8. * sin( .042 * p.y ) );
		float ridge = min( 1., river / 330. );
		vec2 q = p * .0036 + 18.;
		float amp = 0.6;
		float h = 0.;
		for ( int i = 0; i < 7; ++ i ) {
			h += amp * ( 1. - abs( 2. * noise( q ) - 1. ) );
			amp *= .49;
			q = mat2( 1.66, 1.21, -1.21, 1.66 ) * q + 19.;
		}
		return ( h * h * 310. + 17. ) * ridge + h * 9. - 15. + 90. * smoothstep( 350., 760., -p.y ) * h;
	}
	void main() {
		cell = position.xz;
		vec2 p = cell * spacing + modelMatrix[3].xz;
		float h = heightAt( p );
		if ( abs( cell.x ) == 64. && mod( cell.y, 2. ) > .5 )
			h = .5 * ( heightAt( p + vec2( 0., spacing ) ) + heightAt( p - vec2( 0., spacing ) ) );
		if ( abs( cell.y ) == 64. && mod( cell.x, 2. ) > .5 )
			h = .5 * ( heightAt( p + vec2( spacing, 0. ) ) + heightAt( p - vec2( spacing, 0. ) ) );
		world = vec3( p.x, max( h, 0. ), p.y );
		gl_Position = projectionMatrix * viewMatrix * vec4( world, 1. );
	}
`;

const fragmentShader = `
	varying vec3 world;
	varying vec2 cell;
	uniform float wire;
	uniform vec3 tint;
	void main() {
		vec3 norm = normalize( cross( dFdx( world ), dFdy( world ) ) );
		vec3 eye = normalize( world - cameraPosition );
		vec3 sun = normalize( vec3( .46, .33, -.75 ) );
		float light = max( dot( norm, sun ), 0. );
		float dist = distance( world, cameraPosition );
		vec3 rock = mix( vec3( .08,.34,.29 ), vec3( .48,.31,.32 ), smoothstep( 18., 80., world.y + 30. * ( 1. - norm.y ) ) );
		rock = mix( rock, vec3( 1., .91, .84 ), smoothstep( 107., 122., world.y + 43. * norm.y ) );
		vec3 col = rock * ( vec3( .42,.46,.64 ) + vec3( 1.45,1.04,.69 ) * light );
		if ( world.y < .01 ) {
			float waves = .03 * sin( world.z * 4. + sin( world.x * 3. ) );
			col = mix( vec3( .03,.42,.51 ), vec3( 1.,.78,.49 ), pow( max( 0., dot( reflect( eye, vec3( 0.,1.,0. ) ), sun ) + waves ), 37. ) );
		}
		col = mix( col, vec3( .98,.65,.55 ), 1. - exp( -dist * .0021 ) );
		vec3 b = vec3( cell, cell.x + cell.y );
		vec3 edge = abs( fract( b + .5 ) - .5 ) / max( fwidth( b ), vec3( .0001 ) );
		float line = 1. - smoothstep( .35, 1.25, min( edge.x, min( edge.y, edge.z ) ) );
		col = mix( col, mix( col * .44, tint, line ), wire * ( 1. - smoothstep( 330., 940., dist ) ) );
		gl_FragColor = vec4( col, 1. );
	}
`;

export function setup( scene, camera ) {

	const wire = { value: 0 };
	const rings = [];
	for ( let level = 0; level < 6; level ++ ) {

		const geom = new THREE.PlaneGeometry( 128, 128, 128, 128 );
		geom.rotateX( - Math.PI / 2 );
		const indices = [];
		for ( let j = 0; j < 128; j ++ ) for ( let i = 0; i < 128; i ++ ) {

			if ( level > 0 && i >= 32 && i < 96 && j >= 32 && j < 96 ) continue;
			const a = j * 129 + i;
			indices.push( a, a + 129, a + 1, a + 1, a + 129, a + 130 );

		}

		geom.setIndex( indices );
		const tint = new THREE.Color( [ 0xffd94d, 0x5eeaff, 0xd392ff, 0x6eff95, 0xff825e, 0xffddab ][ level ] ).convertLinearToSRGB();
		const uniforms = { spacing: { value: 1.125 * 2 ** level }, tint: { value: tint }, wire };
		const ring = new THREE.Mesh( geom, new THREE.ShaderMaterial( { uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide } ) );
		ring.frustumCulled = false;
		rings.push( ring );
		scene.add( ring );

	}

	const sky = new THREE.Mesh( new THREE.SphereGeometry( 2300, 48, 32 ), new THREE.ShaderMaterial( {
		side: THREE.BackSide,
		vertexShader: `varying vec3 v;
			void main() {
				v = position;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. );
			}`,
		fragmentShader: `varying vec3 v;
			void main() {
				vec3 d = normalize( v );
				float r = distance( d, normalize( vec3( -.043, .24, -1. ) ) );
				vec3 col = mix( vec3( 1.,.69,.48 ), vec3( .12,.27,.52 ), smoothstep( .03,.58,d.y ) );
				col += vec3( .53,.28,.09 ) * exp( -r * 7. );
				gl_FragColor = vec4( mix( vec3( 1.,.985,.78 ), col, smoothstep( .046,.048,r ) ), 1. );
			}`
	} ) );
	scene.add( sky );

	return p => {

		const step = THREE.MathUtils.smootherstep;
		wire.value = step( p, 0.19, 0.34 ) - step( p, 0.77, 0.93 );
		const z = 165 - p * 290;
		const x = - 32 * Math.sin( z * 0.021 ) + 7;
		const y = 42 - 20 * Math.sin( p * Math.PI );
		camera.position.set( x, y, z );
		camera.lookAt( x - 6, y - 7 - 42 * Math.sin( Math.PI * p ) ** 4, z - 100 );
		if ( location.search === '?overhead' ) {

			camera.position.set( x, 175 + 54 * Math.cos( Math.PI * p ), z );
			camera.lookAt( x, 0, z - 14 );
			wire.value = 0.46 * step( p, 0, 0.28 );

		}

		sky.position.copy( camera.position );
		for ( const ring of rings ) ring.position.set( Math.round( x / 24 ) * 24, 0, Math.round( z / 24 ) * 24 );

	};

}
