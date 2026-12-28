import * as THREE from '../../src/Three.js';

const count = 1450, radius = 0.087;
const pegs = [[ 0, 1.55, 0, 0.84 ], [ - 1.6, 0.55, 0.4, 0.61 ], [ 1.5, 0.62, - 0.53, 0.53 ]];

// Sample the distance to the inside of a spherical bowl and three obstacles.
// The camera turns in place. Neither level needs to scroll during the pan.
function field( scale ) {

	const n = 96, data = new Float32Array( n ** 3 );
	for ( let i = 0; i < data.length; i ++ ) {

		const x = ( i % n - 48 ) * scale, y = ( Math.floor( i / n ) % n - 16 ) * scale, z = ( Math.floor( i / ( n * n ) ) - 48 ) * scale;
		let d = 6 - Math.hypot( x, y - 6, z );
		for ( const [ a, b, c, r ] of pegs ) d = Math.min( d, Math.hypot( x - a, y - b, z - c ) - r );
		data[ i ] = d;

	}

	return ( p, normal ) => {

		const x = p.x / scale + 48, y = p.y / scale + 16, z = p.z / scale + 48;
		const u = x % 1, v = y % 1, w = z % 1;
		const k = Math.floor( x ) + n * Math.floor( y ) + n * n * Math.floor( z );
		const a = data[ k ], b = data[ k + 1 ], c = data[ k + n ], d = data[ k + n + 1 ];
		const j = k + n * n;
		const e = data[ j ], f = data[ j + 1 ], g = data[ j + n ], h = data[ j + n + 1 ];
		const mix = THREE.MathUtils.lerp;
		const ab = mix( a, b, u ), cd = mix( c, d, u ), ef = mix( e, f, u ), gh = mix( g, h, u );
		const front = mix( ab, cd, v ), back = mix( ef, gh, v );
		normal.set( mix( mix( b - a, d - c, v ), mix( f - e, h - g, v ), w ), mix( cd - ab, gh - ef, w ), back - front ).normalize();
		return mix( front, back, w );

	};

}

export function setup( scene, camera, renderer ) {

	const fine = field( 0.052 ), coarse = field( 0.15 );
	const normal = new THREE.Vector3(), matrix = new THREE.Matrix4();
	const random = THREE.MathUtils.seededRandom;
	random( 72 );
	scene.background = new THREE.Color( 0x102138 );
	scene.fog = new THREE.FogExp2( scene.background, 0.038 );
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFShadowMap;
	const key = new THREE.DirectionalLight( 0xffeddb, 3.1 );
	key.position.set( - 4, 8, 4 );
	key.castShadow = true;
	key.shadow.mapSize.setScalar( 2048 );
	key.shadow.normalBias = 0.014;
	const rim = new THREE.DirectionalLight( 0x8bdcff, 2.7 );
	rim.position.set( 1, 3, - 4 );
	scene.add( key, rim, new THREE.HemisphereLight( 0xffffff, 0x5d82ae, 1.2 ) );

	function solid( geometry, color, x, y, z ) {

		const mesh = new THREE.Mesh( geometry, new THREE.MeshStandardMaterial( { color, roughness: 0.4, side: THREE.DoubleSide } ) );
		mesh.position.set( x, y, z );
		mesh.castShadow = mesh.receiveShadow = true;
		scene.add( mesh );
		return mesh;

	}

	const bowl = solid( new THREE.SphereGeometry( 6, 128, 64, 0, Math.PI * 2, Math.PI - 0.93, 0.93 ), 0x30506b, 0, 6, 0 );
	bowl.castShadow = false;
	solid( new THREE.TorusGeometry( 6 * Math.sin( 0.93 ), 0.04, 12, 160 ), 0x79e8fa, 0, 6 - 6 * Math.cos( 0.93 ), 0 ).rotation.x = Math.PI / 2;
	for ( const [ x, y, z, r ] of pegs ) solid( new THREE.SphereGeometry( r, 64, 32 ), 0x97c9d8, x, y, z );
	for ( let i = 0; i < 13; i ++ ) {

		solid( new THREE.TorusGeometry( 2.2, 0.085, 16, 80 ), i % 2 ? 0xf9a424 : 0x48cfca, 9 + i * 1.1, 2.5, 0 ).rotation.y = Math.PI / 2;

	}

	const beads = new THREE.InstancedMesh( new THREE.SphereGeometry( radius, 16, 12 ), new THREE.MeshStandardMaterial( { roughness: 0.26 } ), count );
	beads.castShadow = beads.receiveShadow = true;
	beads.frustumCulled = false;
	scene.add( beads );
	const positions = [], velocities = [];
	for ( let i = 0; i < count; i ++ ) {

		positions.push( new THREE.Vector3( random() - 0.5, 5.5, random() - 0.5 ) );
		velocities.push( new THREE.Vector3( random() - 0.5, - 1.2, random() - 0.5 ) );
		beads.setColorAt( i, new THREE.Color( [ 0xffb20c, 0xff5932, 0xffdb48, 0x18c8cc, 0xfdf0ce ][ i % 5 ] ) );

	}

	const head = new Int32Array( 64 ** 3 ), next = new Int32Array( count );
	const offsets = [];
	for ( let z = - 1; z <= 1; z ++ ) for ( let y = - 1; y <= 1; y ++ ) for ( let x = - 1; x <= 1; x ++ ) offsets.push( x + y * 64 + z * 4096 );
	const delta = new THREE.Vector3();
	let tick = 0;
	function step() {

		head.fill( - 1 );
		beads.count = Math.min( count, Math.floor( ++ tick * 1.12 ) );
		for ( let i = 0; i < beads.count; i ++ ) {

			const p = positions[ i ], v = velocities[ i ];
			v.y -= 9.81 / 120;
			p.addScaledVector( v, 1 / 120 );
			const sample = Math.max( Math.abs( p.x ), Math.abs( p.z ), p.y * 0.6 ) < 2.3 ? fine : coarse;
			const distance = sample( p, normal );
			if ( distance < radius ) {

				p.addScaledVector( normal, radius - distance );
				v.addScaledVector( normal, - 1.48 * Math.min( 0, v.dot( normal ) ) ).multiplyScalar( 0.975 );

			}

			// Uniform bins for bead-to-bead contacts.
			const bin = Math.floor( p.x * 5 + 32 ) + 64 * Math.floor( p.y * 5 + 8 ) + 4096 * Math.floor( p.z * 5 + 32 );
			for ( const offset of offsets ) {

				for ( let j = head[ bin + offset ]; j >= 0; j = next[ j ] ) {

					normal.subVectors( p, positions[ j ] );
					const d = normal.length();
					if ( d >= radius * 2 || d === 0 ) continue;
					normal.multiplyScalar( 1 / d );
					p.addScaledVector( normal, radius - d / 2 );
					positions[ j ].addScaledVector( normal, d / 2 - radius );
					const impulse = - 0.72 * Math.min( 0, delta.subVectors( v, velocities[ j ] ).dot( normal ) );
					v.addScaledVector( normal, impulse );
					velocities[ j ].addScaledVector( normal, - impulse );

				}

			}

			next[ i ] = head[ bin ];
			head[ bin ] = i;

		}

	}

	const ease = THREE.MathUtils.smootherstep;
	return p => {

		while ( tick < 120 * ( 0.85 + 16.9 * p ) ) step();
		for ( let i = 0; i < beads.count; i ++ ) beads.setMatrixAt( i, matrix.makeTranslation( positions[ i ] ) );
		beads.instanceMatrix.needsUpdate = true;
		const turn = ease( p, 0.45, 0.61 ) - ease( p, 0.74, 0.89 );
		const angle = 0.58 - 0.9 * ( p - Math.min( 0.44, Math.max( 0, p - 0.45 ) ) );
		camera.position.set( Math.sin( angle ) * 6.4, 5.1 + p * 2.8, Math.cos( angle ) * 6.4 );
		camera.lookAt( 19 * turn, 1.85 - 1.15 * p + 2.6 * turn, 0 );

	};

}
