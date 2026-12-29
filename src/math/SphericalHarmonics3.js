import { Vector3 } from './Vector3.js';

/**
 * Represents a third-order spherical harmonics (SH). Light probes use this class
 * to encode lighting information.
 *
 * - Primary reference: {@link https://graphics.stanford.edu/papers/envmap/envmap.pdf}
 * - Secondary reference: {@link https://www.ppsloan.org/publications/StupidSH36.pdf}
 */
class SphericalHarmonics3 {

	/**
	 * Constructs a new spherical harmonics.
	 */
	constructor() {

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isSphericalHarmonics3 = true;

		/**
		 * An array holding the (9) SH coefficients.
		 *
		 * @type {Array<Vector3>}
		 */
		this.coefficients = [];

		for ( let i = 0; i < 9; i ++ ) {

			this.coefficients.push( new Vector3() );

		}

	}

	/**
	 * Sets the given SH coefficients to this instance by copying
	 * the values.
	 *
	 * @param {Array<Vector3>} coefficients - The SH coefficients.
	 * @return {SphericalHarmonics3} A reference to this spherical harmonics.
	 */
	set( coefficients ) {

		for ( let i = 0; i < 9; i ++ ) {

			this.coefficients[ i ].copy( coefficients[ i ] );

		}

		return this;

	}

	/**
	 * Sets all SH coefficients to `0`.
	 *
	 * @return {SphericalHarmonics3} A reference to this spherical harmonics.
	 * @requires this.coefficients.length === 9
	 * @ensures result === this
	 * @ensures Object.is( this.coefficients[ 0 ].x, 0 )
	 * @ensures Object.is( this.coefficients[ 0 ].y, 0 )
	 * @ensures Object.is( this.coefficients[ 0 ].z, 0 )
	 * @ensures Object.is( this.coefficients[ 1 ].x, 0 )
	 * @ensures Object.is( this.coefficients[ 1 ].y, 0 )
	 * @ensures Object.is( this.coefficients[ 1 ].z, 0 )
	 * @ensures Object.is( this.coefficients[ 2 ].x, 0 )
	 * @ensures Object.is( this.coefficients[ 2 ].y, 0 )
	 * @ensures Object.is( this.coefficients[ 2 ].z, 0 )
	 * @ensures Object.is( this.coefficients[ 3 ].x, 0 )
	 * @ensures Object.is( this.coefficients[ 3 ].y, 0 )
	 * @ensures Object.is( this.coefficients[ 3 ].z, 0 )
	 * @ensures Object.is( this.coefficients[ 4 ].x, 0 )
	 * @ensures Object.is( this.coefficients[ 4 ].y, 0 )
	 * @ensures Object.is( this.coefficients[ 4 ].z, 0 )
	 * @ensures Object.is( this.coefficients[ 5 ].x, 0 )
	 * @ensures Object.is( this.coefficients[ 5 ].y, 0 )
	 * @ensures Object.is( this.coefficients[ 5 ].z, 0 )
	 * @ensures Object.is( this.coefficients[ 6 ].x, 0 )
	 * @ensures Object.is( this.coefficients[ 6 ].y, 0 )
	 * @ensures Object.is( this.coefficients[ 6 ].z, 0 )
	 * @ensures Object.is( this.coefficients[ 7 ].x, 0 )
	 * @ensures Object.is( this.coefficients[ 7 ].y, 0 )
	 * @ensures Object.is( this.coefficients[ 7 ].z, 0 )
	 * @ensures Object.is( this.coefficients[ 8 ].x, 0 )
	 * @ensures Object.is( this.coefficients[ 8 ].y, 0 )
	 * @ensures Object.is( this.coefficients[ 8 ].z, 0 )
	 */
	zero() {

		for ( let i = 0; i < 9; i ++ ) {

			this.coefficients[ i ].set( 0, 0, 0 );

		}

		return this;

	}

	/**
	 * Returns the radiance in the direction of the given normal.
	 *
	 * @param {Vector3} normal - The normal vector (assumed to be unit length)
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @return {Vector3} The radiance.
	 * @requires this.coefficients.length === 9
	 * @ensures result === target
	 * @ensures Object.is( target.x, old( this.coefficients[ 0 ].x ) * ( 0.282095 ) + old( this.coefficients[ 1 ].x ) * ( 0.488603 * old( normal.y ) ) + old( this.coefficients[ 2 ].x ) * ( 0.488603 * old( normal.z ) ) + old( this.coefficients[ 3 ].x ) * ( 0.488603 * old( normal.x ) ) + old( this.coefficients[ 4 ].x ) * ( 1.092548 * ( old( normal.x ) * old( normal.y ) ) ) + old( this.coefficients[ 5 ].x ) * ( 1.092548 * ( old( normal.y ) * old( normal.z ) ) ) + old( this.coefficients[ 6 ].x ) * ( 0.315392 * ( 3 * old( normal.z ) * old( normal.z ) - 1 ) ) + old( this.coefficients[ 7 ].x ) * ( 1.092548 * ( old( normal.x ) * old( normal.z ) ) ) + old( this.coefficients[ 8 ].x ) * ( 0.546274 * ( old( normal.x ) * old( normal.x ) - old( normal.y ) * old( normal.y ) ) ) )
	 * @ensures Object.is( target.y, old( this.coefficients[ 0 ].y ) * ( 0.282095 ) + old( this.coefficients[ 1 ].y ) * ( 0.488603 * old( normal.y ) ) + old( this.coefficients[ 2 ].y ) * ( 0.488603 * old( normal.z ) ) + old( this.coefficients[ 3 ].y ) * ( 0.488603 * old( normal.x ) ) + old( this.coefficients[ 4 ].y ) * ( 1.092548 * ( old( normal.x ) * old( normal.y ) ) ) + old( this.coefficients[ 5 ].y ) * ( 1.092548 * ( old( normal.y ) * old( normal.z ) ) ) + old( this.coefficients[ 6 ].y ) * ( 0.315392 * ( 3 * old( normal.z ) * old( normal.z ) - 1 ) ) + old( this.coefficients[ 7 ].y ) * ( 1.092548 * ( old( normal.x ) * old( normal.z ) ) ) + old( this.coefficients[ 8 ].y ) * ( 0.546274 * ( old( normal.x ) * old( normal.x ) - old( normal.y ) * old( normal.y ) ) ) )
	 * @ensures Object.is( target.z, old( this.coefficients[ 0 ].z ) * ( 0.282095 ) + old( this.coefficients[ 1 ].z ) * ( 0.488603 * old( normal.y ) ) + old( this.coefficients[ 2 ].z ) * ( 0.488603 * old( normal.z ) ) + old( this.coefficients[ 3 ].z ) * ( 0.488603 * old( normal.x ) ) + old( this.coefficients[ 4 ].z ) * ( 1.092548 * ( old( normal.x ) * old( normal.y ) ) ) + old( this.coefficients[ 5 ].z ) * ( 1.092548 * ( old( normal.y ) * old( normal.z ) ) ) + old( this.coefficients[ 6 ].z ) * ( 0.315392 * ( 3 * old( normal.z ) * old( normal.z ) - 1 ) ) + old( this.coefficients[ 7 ].z ) * ( 1.092548 * ( old( normal.x ) * old( normal.z ) ) ) + old( this.coefficients[ 8 ].z ) * ( 0.546274 * ( old( normal.x ) * old( normal.x ) - old( normal.y ) * old( normal.y ) ) ) )
	 */
	getAt( normal, target ) {

		// normal is assumed to be unit length

		const x = normal.x, y = normal.y, z = normal.z;

		const coeff = this.coefficients;

		// band 0
		const w0 = 0.282095;

		// band 1
		const w1 = 0.488603 * y;
		const w2 = 0.488603 * z;
		const w3 = 0.488603 * x;

		// band 2
		const w4 = 1.092548 * ( x * y );
		const w5 = 1.092548 * ( y * z );
		const w6 = 0.315392 * ( 3.0 * z * z - 1.0 );
		const w7 = 1.092548 * ( x * z );
		const w8 = 0.546274 * ( x * x - y * y );

		// The target can be any of the nine coefficients.
		return target.set(
			coeff[ 0 ].x * w0 + coeff[ 1 ].x * w1 + coeff[ 2 ].x * w2 +
			coeff[ 3 ].x * w3 + coeff[ 4 ].x * w4 + coeff[ 5 ].x * w5 +
			coeff[ 6 ].x * w6 + coeff[ 7 ].x * w7 + coeff[ 8 ].x * w8,
			coeff[ 0 ].y * w0 + coeff[ 1 ].y * w1 + coeff[ 2 ].y * w2 +
			coeff[ 3 ].y * w3 + coeff[ 4 ].y * w4 + coeff[ 5 ].y * w5 +
			coeff[ 6 ].y * w6 + coeff[ 7 ].y * w7 + coeff[ 8 ].y * w8,
			coeff[ 0 ].z * w0 + coeff[ 1 ].z * w1 + coeff[ 2 ].z * w2 +
			coeff[ 3 ].z * w3 + coeff[ 4 ].z * w4 + coeff[ 5 ].z * w5 +
			coeff[ 6 ].z * w6 + coeff[ 7 ].z * w7 + coeff[ 8 ].z * w8
		);

	}

	/**
	 * Returns the irradiance (radiance convolved with cosine lobe) in the
	 * direction of the given normal.
	 *
	 * @param {Vector3} normal - The normal vector (assumed to be unit length)
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @return {Vector3} The irradiance.
	 * @requires this.coefficients.length === 9
	 * @ensures result === target
	 * @ensures Object.is( target.x, old( this.coefficients[ 0 ].x ) * ( 0.886227 ) + old( this.coefficients[ 1 ].x ) * ( 2 * 0.511664 * old( normal.y ) ) + old( this.coefficients[ 2 ].x ) * ( 2 * 0.511664 * old( normal.z ) ) + old( this.coefficients[ 3 ].x ) * ( 2 * 0.511664 * old( normal.x ) ) + old( this.coefficients[ 4 ].x ) * ( 2 * 0.429043 * old( normal.x ) * old( normal.y ) ) + old( this.coefficients[ 5 ].x ) * ( 2 * 0.429043 * old( normal.y ) * old( normal.z ) ) + old( this.coefficients[ 6 ].x ) * ( 0.743125 * old( normal.z ) * old( normal.z ) - 0.247708 ) + old( this.coefficients[ 7 ].x ) * ( 2 * 0.429043 * old( normal.x ) * old( normal.z ) ) + old( this.coefficients[ 8 ].x ) * ( 0.429043 * ( old( normal.x ) * old( normal.x ) - old( normal.y ) * old( normal.y ) ) ) )
	 * @ensures Object.is( target.y, old( this.coefficients[ 0 ].y ) * ( 0.886227 ) + old( this.coefficients[ 1 ].y ) * ( 2 * 0.511664 * old( normal.y ) ) + old( this.coefficients[ 2 ].y ) * ( 2 * 0.511664 * old( normal.z ) ) + old( this.coefficients[ 3 ].y ) * ( 2 * 0.511664 * old( normal.x ) ) + old( this.coefficients[ 4 ].y ) * ( 2 * 0.429043 * old( normal.x ) * old( normal.y ) ) + old( this.coefficients[ 5 ].y ) * ( 2 * 0.429043 * old( normal.y ) * old( normal.z ) ) + old( this.coefficients[ 6 ].y ) * ( 0.743125 * old( normal.z ) * old( normal.z ) - 0.247708 ) + old( this.coefficients[ 7 ].y ) * ( 2 * 0.429043 * old( normal.x ) * old( normal.z ) ) + old( this.coefficients[ 8 ].y ) * ( 0.429043 * ( old( normal.x ) * old( normal.x ) - old( normal.y ) * old( normal.y ) ) ) )
	 * @ensures Object.is( target.z, old( this.coefficients[ 0 ].z ) * ( 0.886227 ) + old( this.coefficients[ 1 ].z ) * ( 2 * 0.511664 * old( normal.y ) ) + old( this.coefficients[ 2 ].z ) * ( 2 * 0.511664 * old( normal.z ) ) + old( this.coefficients[ 3 ].z ) * ( 2 * 0.511664 * old( normal.x ) ) + old( this.coefficients[ 4 ].z ) * ( 2 * 0.429043 * old( normal.x ) * old( normal.y ) ) + old( this.coefficients[ 5 ].z ) * ( 2 * 0.429043 * old( normal.y ) * old( normal.z ) ) + old( this.coefficients[ 6 ].z ) * ( 0.743125 * old( normal.z ) * old( normal.z ) - 0.247708 ) + old( this.coefficients[ 7 ].z ) * ( 2 * 0.429043 * old( normal.x ) * old( normal.z ) ) + old( this.coefficients[ 8 ].z ) * ( 0.429043 * ( old( normal.x ) * old( normal.x ) - old( normal.y ) * old( normal.y ) ) ) )
	 */
	getIrradianceAt( normal, target ) {

		// normal is assumed to be unit length

		const x = normal.x, y = normal.y, z = normal.z;

		const coeff = this.coefficients;

		// band 0
		const w0 = 0.886227; // π * 0.282095

		// band 1
		const w1 = 2.0 * 0.511664 * y; // ( 2 * π / 3 ) * 0.488603
		const w2 = 2.0 * 0.511664 * z;
		const w3 = 2.0 * 0.511664 * x;

		// band 2
		const w4 = 2.0 * 0.429043 * x * y; // ( π / 4 ) * 1.092548
		const w5 = 2.0 * 0.429043 * y * z;
		const w6 = 0.743125 * z * z - 0.247708; // ( π / 4 ) * 0.315392 * 3
		const w7 = 2.0 * 0.429043 * x * z;
		const w8 = 0.429043 * ( x * x - y * y ); // ( π / 4 ) * 0.546274

		// The target can be any of the nine coefficients.
		return target.set(
			coeff[ 0 ].x * w0 + coeff[ 1 ].x * w1 + coeff[ 2 ].x * w2 +
			coeff[ 3 ].x * w3 + coeff[ 4 ].x * w4 + coeff[ 5 ].x * w5 +
			coeff[ 6 ].x * w6 + coeff[ 7 ].x * w7 + coeff[ 8 ].x * w8,
			coeff[ 0 ].y * w0 + coeff[ 1 ].y * w1 + coeff[ 2 ].y * w2 +
			coeff[ 3 ].y * w3 + coeff[ 4 ].y * w4 + coeff[ 5 ].y * w5 +
			coeff[ 6 ].y * w6 + coeff[ 7 ].y * w7 + coeff[ 8 ].y * w8,
			coeff[ 0 ].z * w0 + coeff[ 1 ].z * w1 + coeff[ 2 ].z * w2 +
			coeff[ 3 ].z * w3 + coeff[ 4 ].z * w4 + coeff[ 5 ].z * w5 +
			coeff[ 6 ].z * w6 + coeff[ 7 ].z * w7 + coeff[ 8 ].z * w8
		);

	}

	/**
	 * Adds the given SH to this instance.
	 *
	 * @param {SphericalHarmonics3} sh - The SH to add.
	 * @return {SphericalHarmonics3} A reference to this spherical harmonics.
	 * @requires this.coefficients.length === 9
	 * @requires sh.coefficients.length === 9
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 1 ] && this.coefficients[ 0 ] !== sh.coefficients[ 1 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 2 ] && this.coefficients[ 0 ] !== sh.coefficients[ 2 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 2 ] && this.coefficients[ 1 ] !== sh.coefficients[ 2 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 3 ] && this.coefficients[ 0 ] !== sh.coefficients[ 3 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 3 ] && this.coefficients[ 1 ] !== sh.coefficients[ 3 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 3 ] && this.coefficients[ 2 ] !== sh.coefficients[ 3 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 4 ] && this.coefficients[ 0 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 4 ] && this.coefficients[ 1 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 4 ] && this.coefficients[ 2 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 4 ] && this.coefficients[ 3 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 5 ] && this.coefficients[ 0 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 5 ] && this.coefficients[ 1 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 5 ] && this.coefficients[ 2 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 5 ] && this.coefficients[ 3 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 5 ] && this.coefficients[ 4 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 6 ] && this.coefficients[ 0 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 6 ] && this.coefficients[ 1 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 6 ] && this.coefficients[ 2 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 6 ] && this.coefficients[ 3 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 6 ] && this.coefficients[ 4 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 6 ] && this.coefficients[ 5 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 7 ] && this.coefficients[ 0 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 7 ] && this.coefficients[ 1 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 7 ] && this.coefficients[ 2 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 7 ] && this.coefficients[ 3 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 7 ] && this.coefficients[ 4 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 7 ] && this.coefficients[ 5 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 7 ] && this.coefficients[ 6 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 8 ] && this.coefficients[ 0 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 8 ] && this.coefficients[ 1 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 8 ] && this.coefficients[ 2 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 8 ] && this.coefficients[ 3 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 8 ] && this.coefficients[ 4 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 8 ] && this.coefficients[ 5 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 8 ] && this.coefficients[ 6 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 7 ] !== this.coefficients[ 8 ] && this.coefficients[ 7 ] !== sh.coefficients[ 8 ]
	 * @ensures result === this
	 * @ensures Object.is( this.coefficients[ 0 ].x, old( this.coefficients[ 0 ].x ) + old( sh.coefficients[ 0 ].x ) )
	 * @ensures Object.is( this.coefficients[ 0 ].y, old( this.coefficients[ 0 ].y ) + old( sh.coefficients[ 0 ].y ) )
	 * @ensures Object.is( this.coefficients[ 0 ].z, old( this.coefficients[ 0 ].z ) + old( sh.coefficients[ 0 ].z ) )
	 * @ensures Object.is( this.coefficients[ 1 ].x, old( this.coefficients[ 1 ].x ) + old( sh.coefficients[ 1 ].x ) )
	 * @ensures Object.is( this.coefficients[ 1 ].y, old( this.coefficients[ 1 ].y ) + old( sh.coefficients[ 1 ].y ) )
	 * @ensures Object.is( this.coefficients[ 1 ].z, old( this.coefficients[ 1 ].z ) + old( sh.coefficients[ 1 ].z ) )
	 * @ensures Object.is( this.coefficients[ 2 ].x, old( this.coefficients[ 2 ].x ) + old( sh.coefficients[ 2 ].x ) )
	 * @ensures Object.is( this.coefficients[ 2 ].y, old( this.coefficients[ 2 ].y ) + old( sh.coefficients[ 2 ].y ) )
	 * @ensures Object.is( this.coefficients[ 2 ].z, old( this.coefficients[ 2 ].z ) + old( sh.coefficients[ 2 ].z ) )
	 * @ensures Object.is( this.coefficients[ 3 ].x, old( this.coefficients[ 3 ].x ) + old( sh.coefficients[ 3 ].x ) )
	 * @ensures Object.is( this.coefficients[ 3 ].y, old( this.coefficients[ 3 ].y ) + old( sh.coefficients[ 3 ].y ) )
	 * @ensures Object.is( this.coefficients[ 3 ].z, old( this.coefficients[ 3 ].z ) + old( sh.coefficients[ 3 ].z ) )
	 * @ensures Object.is( this.coefficients[ 4 ].x, old( this.coefficients[ 4 ].x ) + old( sh.coefficients[ 4 ].x ) )
	 * @ensures Object.is( this.coefficients[ 4 ].y, old( this.coefficients[ 4 ].y ) + old( sh.coefficients[ 4 ].y ) )
	 * @ensures Object.is( this.coefficients[ 4 ].z, old( this.coefficients[ 4 ].z ) + old( sh.coefficients[ 4 ].z ) )
	 * @ensures Object.is( this.coefficients[ 5 ].x, old( this.coefficients[ 5 ].x ) + old( sh.coefficients[ 5 ].x ) )
	 * @ensures Object.is( this.coefficients[ 5 ].y, old( this.coefficients[ 5 ].y ) + old( sh.coefficients[ 5 ].y ) )
	 * @ensures Object.is( this.coefficients[ 5 ].z, old( this.coefficients[ 5 ].z ) + old( sh.coefficients[ 5 ].z ) )
	 * @ensures Object.is( this.coefficients[ 6 ].x, old( this.coefficients[ 6 ].x ) + old( sh.coefficients[ 6 ].x ) )
	 * @ensures Object.is( this.coefficients[ 6 ].y, old( this.coefficients[ 6 ].y ) + old( sh.coefficients[ 6 ].y ) )
	 * @ensures Object.is( this.coefficients[ 6 ].z, old( this.coefficients[ 6 ].z ) + old( sh.coefficients[ 6 ].z ) )
	 * @ensures Object.is( this.coefficients[ 7 ].x, old( this.coefficients[ 7 ].x ) + old( sh.coefficients[ 7 ].x ) )
	 * @ensures Object.is( this.coefficients[ 7 ].y, old( this.coefficients[ 7 ].y ) + old( sh.coefficients[ 7 ].y ) )
	 * @ensures Object.is( this.coefficients[ 7 ].z, old( this.coefficients[ 7 ].z ) + old( sh.coefficients[ 7 ].z ) )
	 * @ensures Object.is( this.coefficients[ 8 ].x, old( this.coefficients[ 8 ].x ) + old( sh.coefficients[ 8 ].x ) )
	 * @ensures Object.is( this.coefficients[ 8 ].y, old( this.coefficients[ 8 ].y ) + old( sh.coefficients[ 8 ].y ) )
	 * @ensures Object.is( this.coefficients[ 8 ].z, old( this.coefficients[ 8 ].z ) + old( sh.coefficients[ 8 ].z ) )
	 */
	add( sh ) {

		for ( let i = 0; i < 9; i ++ ) {

			this.coefficients[ i ].add( sh.coefficients[ i ] );

		}

		return this;

	}

	/**
	 * A convenience method for performing {@link SphericalHarmonics3#add} and
	 * {@link SphericalHarmonics3#scale} at once.
	 *
	 * @param {SphericalHarmonics3} sh - The SH to add.
	 * @param {float64} s - The scale factor.
	 * @return {SphericalHarmonics3} A reference to this spherical harmonics.
	 * @requires this.coefficients.length === 9
	 * @requires sh.coefficients.length === 9
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 1 ] && this.coefficients[ 0 ] !== sh.coefficients[ 1 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 2 ] && this.coefficients[ 0 ] !== sh.coefficients[ 2 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 2 ] && this.coefficients[ 1 ] !== sh.coefficients[ 2 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 3 ] && this.coefficients[ 0 ] !== sh.coefficients[ 3 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 3 ] && this.coefficients[ 1 ] !== sh.coefficients[ 3 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 3 ] && this.coefficients[ 2 ] !== sh.coefficients[ 3 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 4 ] && this.coefficients[ 0 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 4 ] && this.coefficients[ 1 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 4 ] && this.coefficients[ 2 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 4 ] && this.coefficients[ 3 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 5 ] && this.coefficients[ 0 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 5 ] && this.coefficients[ 1 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 5 ] && this.coefficients[ 2 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 5 ] && this.coefficients[ 3 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 5 ] && this.coefficients[ 4 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 6 ] && this.coefficients[ 0 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 6 ] && this.coefficients[ 1 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 6 ] && this.coefficients[ 2 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 6 ] && this.coefficients[ 3 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 6 ] && this.coefficients[ 4 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 6 ] && this.coefficients[ 5 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 7 ] && this.coefficients[ 0 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 7 ] && this.coefficients[ 1 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 7 ] && this.coefficients[ 2 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 7 ] && this.coefficients[ 3 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 7 ] && this.coefficients[ 4 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 7 ] && this.coefficients[ 5 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 7 ] && this.coefficients[ 6 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 8 ] && this.coefficients[ 0 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 8 ] && this.coefficients[ 1 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 8 ] && this.coefficients[ 2 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 8 ] && this.coefficients[ 3 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 8 ] && this.coefficients[ 4 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 8 ] && this.coefficients[ 5 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 8 ] && this.coefficients[ 6 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 7 ] !== this.coefficients[ 8 ] && this.coefficients[ 7 ] !== sh.coefficients[ 8 ]
	 * @ensures result === this
	 * @ensures Object.is( this.coefficients[ 0 ].x, old( this.coefficients[ 0 ].x ) + old( sh.coefficients[ 0 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 0 ].y, old( this.coefficients[ 0 ].y ) + old( sh.coefficients[ 0 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 0 ].z, old( this.coefficients[ 0 ].z ) + old( sh.coefficients[ 0 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 1 ].x, old( this.coefficients[ 1 ].x ) + old( sh.coefficients[ 1 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 1 ].y, old( this.coefficients[ 1 ].y ) + old( sh.coefficients[ 1 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 1 ].z, old( this.coefficients[ 1 ].z ) + old( sh.coefficients[ 1 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 2 ].x, old( this.coefficients[ 2 ].x ) + old( sh.coefficients[ 2 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 2 ].y, old( this.coefficients[ 2 ].y ) + old( sh.coefficients[ 2 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 2 ].z, old( this.coefficients[ 2 ].z ) + old( sh.coefficients[ 2 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 3 ].x, old( this.coefficients[ 3 ].x ) + old( sh.coefficients[ 3 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 3 ].y, old( this.coefficients[ 3 ].y ) + old( sh.coefficients[ 3 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 3 ].z, old( this.coefficients[ 3 ].z ) + old( sh.coefficients[ 3 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 4 ].x, old( this.coefficients[ 4 ].x ) + old( sh.coefficients[ 4 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 4 ].y, old( this.coefficients[ 4 ].y ) + old( sh.coefficients[ 4 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 4 ].z, old( this.coefficients[ 4 ].z ) + old( sh.coefficients[ 4 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 5 ].x, old( this.coefficients[ 5 ].x ) + old( sh.coefficients[ 5 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 5 ].y, old( this.coefficients[ 5 ].y ) + old( sh.coefficients[ 5 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 5 ].z, old( this.coefficients[ 5 ].z ) + old( sh.coefficients[ 5 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 6 ].x, old( this.coefficients[ 6 ].x ) + old( sh.coefficients[ 6 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 6 ].y, old( this.coefficients[ 6 ].y ) + old( sh.coefficients[ 6 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 6 ].z, old( this.coefficients[ 6 ].z ) + old( sh.coefficients[ 6 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 7 ].x, old( this.coefficients[ 7 ].x ) + old( sh.coefficients[ 7 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 7 ].y, old( this.coefficients[ 7 ].y ) + old( sh.coefficients[ 7 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 7 ].z, old( this.coefficients[ 7 ].z ) + old( sh.coefficients[ 7 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 8 ].x, old( this.coefficients[ 8 ].x ) + old( sh.coefficients[ 8 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 8 ].y, old( this.coefficients[ 8 ].y ) + old( sh.coefficients[ 8 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 8 ].z, old( this.coefficients[ 8 ].z ) + old( sh.coefficients[ 8 ].z ) * s )
	 */
	addScaledSH( sh, s ) {

		for ( let i = 0; i < 9; i ++ ) {

			this.coefficients[ i ].addScaledVector( sh.coefficients[ i ], s );

		}

		return this;

	}

	/**
	 * Scales this SH by the given scale factor.
	 *
	 * @param {float64} s - The scale factor.
	 * @return {SphericalHarmonics3} A reference to this spherical harmonics.
	 * @requires this.coefficients.length === 9
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 0 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 0 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 1 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 0 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 1 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 2 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 0 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 1 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 2 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 3 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 0 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 1 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 2 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 3 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 4 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 0 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 1 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 2 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 3 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 4 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 5 ]
	 * @requires this.coefficients[ 7 ] !== this.coefficients[ 0 ]
	 * @requires this.coefficients[ 7 ] !== this.coefficients[ 1 ]
	 * @requires this.coefficients[ 7 ] !== this.coefficients[ 2 ]
	 * @requires this.coefficients[ 7 ] !== this.coefficients[ 3 ]
	 * @requires this.coefficients[ 7 ] !== this.coefficients[ 4 ]
	 * @requires this.coefficients[ 7 ] !== this.coefficients[ 5 ]
	 * @requires this.coefficients[ 7 ] !== this.coefficients[ 6 ]
	 * @requires this.coefficients[ 8 ] !== this.coefficients[ 0 ]
	 * @requires this.coefficients[ 8 ] !== this.coefficients[ 1 ]
	 * @requires this.coefficients[ 8 ] !== this.coefficients[ 2 ]
	 * @requires this.coefficients[ 8 ] !== this.coefficients[ 3 ]
	 * @requires this.coefficients[ 8 ] !== this.coefficients[ 4 ]
	 * @requires this.coefficients[ 8 ] !== this.coefficients[ 5 ]
	 * @requires this.coefficients[ 8 ] !== this.coefficients[ 6 ]
	 * @requires this.coefficients[ 8 ] !== this.coefficients[ 7 ]
	 * @ensures result === this
	 * @ensures Object.is( this.coefficients[ 0 ].x, old( this.coefficients[ 0 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 0 ].y, old( this.coefficients[ 0 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 0 ].z, old( this.coefficients[ 0 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 1 ].x, old( this.coefficients[ 1 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 1 ].y, old( this.coefficients[ 1 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 1 ].z, old( this.coefficients[ 1 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 2 ].x, old( this.coefficients[ 2 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 2 ].y, old( this.coefficients[ 2 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 2 ].z, old( this.coefficients[ 2 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 3 ].x, old( this.coefficients[ 3 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 3 ].y, old( this.coefficients[ 3 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 3 ].z, old( this.coefficients[ 3 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 4 ].x, old( this.coefficients[ 4 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 4 ].y, old( this.coefficients[ 4 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 4 ].z, old( this.coefficients[ 4 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 5 ].x, old( this.coefficients[ 5 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 5 ].y, old( this.coefficients[ 5 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 5 ].z, old( this.coefficients[ 5 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 6 ].x, old( this.coefficients[ 6 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 6 ].y, old( this.coefficients[ 6 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 6 ].z, old( this.coefficients[ 6 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 7 ].x, old( this.coefficients[ 7 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 7 ].y, old( this.coefficients[ 7 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 7 ].z, old( this.coefficients[ 7 ].z ) * s )
	 * @ensures Object.is( this.coefficients[ 8 ].x, old( this.coefficients[ 8 ].x ) * s )
	 * @ensures Object.is( this.coefficients[ 8 ].y, old( this.coefficients[ 8 ].y ) * s )
	 * @ensures Object.is( this.coefficients[ 8 ].z, old( this.coefficients[ 8 ].z ) * s )
	 */
	scale( s ) {

		for ( let i = 0; i < 9; i ++ ) {

			this.coefficients[ i ].multiplyScalar( s );

		}

		return this;

	}

	/**
	 * Linear interpolates between the given SH and this instance by the given
	 * alpha factor.
	 *
	 * @param {SphericalHarmonics3} sh - The SH to interpolate with.
	 * @param {float64} alpha - The alpha factor.
	 * @return {SphericalHarmonics3} A reference to this spherical harmonics.
	 * @requires this.coefficients.length === 9
	 * @requires sh.coefficients.length === 9
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 1 ] && this.coefficients[ 0 ] !== sh.coefficients[ 1 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 2 ] && this.coefficients[ 0 ] !== sh.coefficients[ 2 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 2 ] && this.coefficients[ 1 ] !== sh.coefficients[ 2 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 3 ] && this.coefficients[ 0 ] !== sh.coefficients[ 3 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 3 ] && this.coefficients[ 1 ] !== sh.coefficients[ 3 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 3 ] && this.coefficients[ 2 ] !== sh.coefficients[ 3 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 4 ] && this.coefficients[ 0 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 4 ] && this.coefficients[ 1 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 4 ] && this.coefficients[ 2 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 4 ] && this.coefficients[ 3 ] !== sh.coefficients[ 4 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 5 ] && this.coefficients[ 0 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 5 ] && this.coefficients[ 1 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 5 ] && this.coefficients[ 2 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 5 ] && this.coefficients[ 3 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 5 ] && this.coefficients[ 4 ] !== sh.coefficients[ 5 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 6 ] && this.coefficients[ 0 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 6 ] && this.coefficients[ 1 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 6 ] && this.coefficients[ 2 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 6 ] && this.coefficients[ 3 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 6 ] && this.coefficients[ 4 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 6 ] && this.coefficients[ 5 ] !== sh.coefficients[ 6 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 7 ] && this.coefficients[ 0 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 7 ] && this.coefficients[ 1 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 7 ] && this.coefficients[ 2 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 7 ] && this.coefficients[ 3 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 7 ] && this.coefficients[ 4 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 7 ] && this.coefficients[ 5 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 7 ] && this.coefficients[ 6 ] !== sh.coefficients[ 7 ]
	 * @requires this.coefficients[ 0 ] !== this.coefficients[ 8 ] && this.coefficients[ 0 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 1 ] !== this.coefficients[ 8 ] && this.coefficients[ 1 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 2 ] !== this.coefficients[ 8 ] && this.coefficients[ 2 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 3 ] !== this.coefficients[ 8 ] && this.coefficients[ 3 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 4 ] !== this.coefficients[ 8 ] && this.coefficients[ 4 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 5 ] !== this.coefficients[ 8 ] && this.coefficients[ 5 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 6 ] !== this.coefficients[ 8 ] && this.coefficients[ 6 ] !== sh.coefficients[ 8 ]
	 * @requires this.coefficients[ 7 ] !== this.coefficients[ 8 ] && this.coefficients[ 7 ] !== sh.coefficients[ 8 ]
	 * @ensures result === this
	 * @ensures Object.is( this.coefficients[ 0 ].x, alpha === 0 ? old( this.coefficients[ 0 ].x ) : alpha === 1 ? old( sh.coefficients[ 0 ].x ) : old( this.coefficients[ 0 ].x ) + ( old( sh.coefficients[ 0 ].x ) - old( this.coefficients[ 0 ].x ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 0 ].y, alpha === 0 ? old( this.coefficients[ 0 ].y ) : alpha === 1 ? old( sh.coefficients[ 0 ].y ) : old( this.coefficients[ 0 ].y ) + ( old( sh.coefficients[ 0 ].y ) - old( this.coefficients[ 0 ].y ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 0 ].z, alpha === 0 ? old( this.coefficients[ 0 ].z ) : alpha === 1 ? old( sh.coefficients[ 0 ].z ) : old( this.coefficients[ 0 ].z ) + ( old( sh.coefficients[ 0 ].z ) - old( this.coefficients[ 0 ].z ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 1 ].x, alpha === 0 ? old( this.coefficients[ 1 ].x ) : alpha === 1 ? old( sh.coefficients[ 1 ].x ) : old( this.coefficients[ 1 ].x ) + ( old( sh.coefficients[ 1 ].x ) - old( this.coefficients[ 1 ].x ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 1 ].y, alpha === 0 ? old( this.coefficients[ 1 ].y ) : alpha === 1 ? old( sh.coefficients[ 1 ].y ) : old( this.coefficients[ 1 ].y ) + ( old( sh.coefficients[ 1 ].y ) - old( this.coefficients[ 1 ].y ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 1 ].z, alpha === 0 ? old( this.coefficients[ 1 ].z ) : alpha === 1 ? old( sh.coefficients[ 1 ].z ) : old( this.coefficients[ 1 ].z ) + ( old( sh.coefficients[ 1 ].z ) - old( this.coefficients[ 1 ].z ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 2 ].x, alpha === 0 ? old( this.coefficients[ 2 ].x ) : alpha === 1 ? old( sh.coefficients[ 2 ].x ) : old( this.coefficients[ 2 ].x ) + ( old( sh.coefficients[ 2 ].x ) - old( this.coefficients[ 2 ].x ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 2 ].y, alpha === 0 ? old( this.coefficients[ 2 ].y ) : alpha === 1 ? old( sh.coefficients[ 2 ].y ) : old( this.coefficients[ 2 ].y ) + ( old( sh.coefficients[ 2 ].y ) - old( this.coefficients[ 2 ].y ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 2 ].z, alpha === 0 ? old( this.coefficients[ 2 ].z ) : alpha === 1 ? old( sh.coefficients[ 2 ].z ) : old( this.coefficients[ 2 ].z ) + ( old( sh.coefficients[ 2 ].z ) - old( this.coefficients[ 2 ].z ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 3 ].x, alpha === 0 ? old( this.coefficients[ 3 ].x ) : alpha === 1 ? old( sh.coefficients[ 3 ].x ) : old( this.coefficients[ 3 ].x ) + ( old( sh.coefficients[ 3 ].x ) - old( this.coefficients[ 3 ].x ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 3 ].y, alpha === 0 ? old( this.coefficients[ 3 ].y ) : alpha === 1 ? old( sh.coefficients[ 3 ].y ) : old( this.coefficients[ 3 ].y ) + ( old( sh.coefficients[ 3 ].y ) - old( this.coefficients[ 3 ].y ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 3 ].z, alpha === 0 ? old( this.coefficients[ 3 ].z ) : alpha === 1 ? old( sh.coefficients[ 3 ].z ) : old( this.coefficients[ 3 ].z ) + ( old( sh.coefficients[ 3 ].z ) - old( this.coefficients[ 3 ].z ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 4 ].x, alpha === 0 ? old( this.coefficients[ 4 ].x ) : alpha === 1 ? old( sh.coefficients[ 4 ].x ) : old( this.coefficients[ 4 ].x ) + ( old( sh.coefficients[ 4 ].x ) - old( this.coefficients[ 4 ].x ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 4 ].y, alpha === 0 ? old( this.coefficients[ 4 ].y ) : alpha === 1 ? old( sh.coefficients[ 4 ].y ) : old( this.coefficients[ 4 ].y ) + ( old( sh.coefficients[ 4 ].y ) - old( this.coefficients[ 4 ].y ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 4 ].z, alpha === 0 ? old( this.coefficients[ 4 ].z ) : alpha === 1 ? old( sh.coefficients[ 4 ].z ) : old( this.coefficients[ 4 ].z ) + ( old( sh.coefficients[ 4 ].z ) - old( this.coefficients[ 4 ].z ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 5 ].x, alpha === 0 ? old( this.coefficients[ 5 ].x ) : alpha === 1 ? old( sh.coefficients[ 5 ].x ) : old( this.coefficients[ 5 ].x ) + ( old( sh.coefficients[ 5 ].x ) - old( this.coefficients[ 5 ].x ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 5 ].y, alpha === 0 ? old( this.coefficients[ 5 ].y ) : alpha === 1 ? old( sh.coefficients[ 5 ].y ) : old( this.coefficients[ 5 ].y ) + ( old( sh.coefficients[ 5 ].y ) - old( this.coefficients[ 5 ].y ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 5 ].z, alpha === 0 ? old( this.coefficients[ 5 ].z ) : alpha === 1 ? old( sh.coefficients[ 5 ].z ) : old( this.coefficients[ 5 ].z ) + ( old( sh.coefficients[ 5 ].z ) - old( this.coefficients[ 5 ].z ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 6 ].x, alpha === 0 ? old( this.coefficients[ 6 ].x ) : alpha === 1 ? old( sh.coefficients[ 6 ].x ) : old( this.coefficients[ 6 ].x ) + ( old( sh.coefficients[ 6 ].x ) - old( this.coefficients[ 6 ].x ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 6 ].y, alpha === 0 ? old( this.coefficients[ 6 ].y ) : alpha === 1 ? old( sh.coefficients[ 6 ].y ) : old( this.coefficients[ 6 ].y ) + ( old( sh.coefficients[ 6 ].y ) - old( this.coefficients[ 6 ].y ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 6 ].z, alpha === 0 ? old( this.coefficients[ 6 ].z ) : alpha === 1 ? old( sh.coefficients[ 6 ].z ) : old( this.coefficients[ 6 ].z ) + ( old( sh.coefficients[ 6 ].z ) - old( this.coefficients[ 6 ].z ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 7 ].x, alpha === 0 ? old( this.coefficients[ 7 ].x ) : alpha === 1 ? old( sh.coefficients[ 7 ].x ) : old( this.coefficients[ 7 ].x ) + ( old( sh.coefficients[ 7 ].x ) - old( this.coefficients[ 7 ].x ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 7 ].y, alpha === 0 ? old( this.coefficients[ 7 ].y ) : alpha === 1 ? old( sh.coefficients[ 7 ].y ) : old( this.coefficients[ 7 ].y ) + ( old( sh.coefficients[ 7 ].y ) - old( this.coefficients[ 7 ].y ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 7 ].z, alpha === 0 ? old( this.coefficients[ 7 ].z ) : alpha === 1 ? old( sh.coefficients[ 7 ].z ) : old( this.coefficients[ 7 ].z ) + ( old( sh.coefficients[ 7 ].z ) - old( this.coefficients[ 7 ].z ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 8 ].x, alpha === 0 ? old( this.coefficients[ 8 ].x ) : alpha === 1 ? old( sh.coefficients[ 8 ].x ) : old( this.coefficients[ 8 ].x ) + ( old( sh.coefficients[ 8 ].x ) - old( this.coefficients[ 8 ].x ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 8 ].y, alpha === 0 ? old( this.coefficients[ 8 ].y ) : alpha === 1 ? old( sh.coefficients[ 8 ].y ) : old( this.coefficients[ 8 ].y ) + ( old( sh.coefficients[ 8 ].y ) - old( this.coefficients[ 8 ].y ) ) * alpha )
	 * @ensures Object.is( this.coefficients[ 8 ].z, alpha === 0 ? old( this.coefficients[ 8 ].z ) : alpha === 1 ? old( sh.coefficients[ 8 ].z ) : old( this.coefficients[ 8 ].z ) + ( old( sh.coefficients[ 8 ].z ) - old( this.coefficients[ 8 ].z ) ) * alpha )
	 */
	lerp( sh, alpha ) {

		for ( let i = 0; i < 9; i ++ ) {

			this.coefficients[ i ].lerp( sh.coefficients[ i ], alpha );

		}

		return this;

	}

	/**
	 * Returns `true` if this spherical harmonics is equal with the given one.
	 *
	 * @param {SphericalHarmonics3} sh - The spherical harmonics to test for equality.
	 * @return {boolean} Whether this spherical harmonics is equal with the given one.
	 * @requires this.coefficients.length === 9
	 * @requires sh.coefficients.length === 9
	 * @ensures result === ( this.coefficients[ 0 ].x === sh.coefficients[ 0 ].x && this.coefficients[ 0 ].y === sh.coefficients[ 0 ].y && this.coefficients[ 0 ].z === sh.coefficients[ 0 ].z && this.coefficients[ 1 ].x === sh.coefficients[ 1 ].x && this.coefficients[ 1 ].y === sh.coefficients[ 1 ].y && this.coefficients[ 1 ].z === sh.coefficients[ 1 ].z && this.coefficients[ 2 ].x === sh.coefficients[ 2 ].x && this.coefficients[ 2 ].y === sh.coefficients[ 2 ].y && this.coefficients[ 2 ].z === sh.coefficients[ 2 ].z && this.coefficients[ 3 ].x === sh.coefficients[ 3 ].x && this.coefficients[ 3 ].y === sh.coefficients[ 3 ].y && this.coefficients[ 3 ].z === sh.coefficients[ 3 ].z && this.coefficients[ 4 ].x === sh.coefficients[ 4 ].x && this.coefficients[ 4 ].y === sh.coefficients[ 4 ].y && this.coefficients[ 4 ].z === sh.coefficients[ 4 ].z && this.coefficients[ 5 ].x === sh.coefficients[ 5 ].x && this.coefficients[ 5 ].y === sh.coefficients[ 5 ].y && this.coefficients[ 5 ].z === sh.coefficients[ 5 ].z && this.coefficients[ 6 ].x === sh.coefficients[ 6 ].x && this.coefficients[ 6 ].y === sh.coefficients[ 6 ].y && this.coefficients[ 6 ].z === sh.coefficients[ 6 ].z && this.coefficients[ 7 ].x === sh.coefficients[ 7 ].x && this.coefficients[ 7 ].y === sh.coefficients[ 7 ].y && this.coefficients[ 7 ].z === sh.coefficients[ 7 ].z && this.coefficients[ 8 ].x === sh.coefficients[ 8 ].x && this.coefficients[ 8 ].y === sh.coefficients[ 8 ].y && this.coefficients[ 8 ].z === sh.coefficients[ 8 ].z )
	 */
	equals( sh ) {

		for ( let i = 0; i < 9; i ++ ) {

			if ( ! this.coefficients[ i ].equals( sh.coefficients[ i ] ) ) {

				return false;

			}

		}

		return true;

	}

	/**
	 * Copies the values of the given spherical harmonics to this instance.
	 *
	 * @param {SphericalHarmonics3} sh - The spherical harmonics to copy.
	 * @return {SphericalHarmonics3} A reference to this spherical harmonics.
	 */
	copy( sh ) {

		return this.set( sh.coefficients );

	}

	/**
	 * Returns a new spherical harmonics with copied values from this instance.
	 *
	 * @return {SphericalHarmonics3} A clone of this instance.
	 */
	clone() {

		return new this.constructor().copy( this );

	}

	/**
	 * Sets the SH coefficients of this instance from the given array.
	 *
	 * @param {Array<float64>} array - An array holding the SH coefficients.
	 * @param {NonNegativeInteger} [offset=0] - The array offset where to start copying.
	 * @return {SphericalHarmonics3} A reference to this spherical harmonics.
	 */
	fromArray( array, offset = 0 ) {

		const coefficients = this.coefficients;

		for ( let i = 0; i < 9; i ++ ) {

			coefficients[ i ].fromArray( array, offset + ( i * 3 ) );

		}

		return this;

	}

	/**
	 * Returns an array with the SH coefficients, or copies them into the provided
	 * array. The coefficients are represented as numbers.
	 *
	 * @param {Array<float64>} [array=[]] - The target array.
	 * @param {NonNegativeInteger} [offset=0] - The array offset where to start copying.
	 * @return {Array<float64>} An array with flat SH coefficients.
	 */
	toArray( array = [], offset = 0 ) {

		const coefficients = this.coefficients;

		for ( let i = 0; i < 9; i ++ ) {

			coefficients[ i ].toArray( array, offset + ( i * 3 ) );

		}

		return array;

	}

	/**
	 * Computes the SH basis for the given normal vector.
	 *
	 * @param {Vector3} normal - The normal.
	 * @param {Array<float64>} shBasis - The target array holding the SH basis.
	 */
	static getBasisAt( normal, shBasis ) {

		// normal is assumed to be unit length

		const x = normal.x, y = normal.y, z = normal.z;

		// band 0
		shBasis[ 0 ] = 0.282095;

		// band 1
		shBasis[ 1 ] = 0.488603 * y;
		shBasis[ 2 ] = 0.488603 * z;
		shBasis[ 3 ] = 0.488603 * x;

		// band 2
		shBasis[ 4 ] = 1.092548 * x * y;
		shBasis[ 5 ] = 1.092548 * y * z;
		shBasis[ 6 ] = 0.315392 * ( 3 * z * z - 1 );
		shBasis[ 7 ] = 1.092548 * x * z;
		shBasis[ 8 ] = 0.546274 * ( x * x - y * y );

	}

}

export { SphericalHarmonics3 };
