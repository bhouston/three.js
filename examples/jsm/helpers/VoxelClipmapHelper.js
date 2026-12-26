import { AlwaysDepth, BackSide, Box3, Box3Helper, BoxGeometry, Color, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { Break, Discard, Fn, If, abs, cameraNear, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, float, int, max, min, mix, normalize, positionGeometry, positionWorld, screenSize, select, smoothstep, step, uniform, uniformArray, vec3, vec4 } from 'three/tsl';

/**
 * Visualizes a {@link VoxelClipmap} by drawing the first voxel on each camera ray in place of the scene,
 * as a cube or as a surfel, with an outline around each and a box around each level.
 *
 * All levels are shown by default, the finest one at each position. Set `level` to compare a single one.
 *
 * ```js
 * const helper = new VoxelClipmapHelper( clipmap );
 * helper.mode.value = VoxelClipmapHelper.Modes.Albedo;
 * scene.add( helper );
 * ```
 *
 * @augments Mesh
 * @three_import import { VoxelClipmapHelper } from 'three/addons/helpers/VoxelClipmapHelper.js';
 */
class VoxelClipmapHelper extends Mesh {

	/**
	 * Constructs a new voxel clipmap helper.
	 *
	 * @param {VoxelClipmap} clipmap - The clipmap to visualize.
	 * @param {?function(Node<vec3>, Node<float>): Node<vec3>} [getRadiance=null] - Returns the radiance of the voxel
	 * at a position and level for the `Radiance` mode, to show what a technique stores for the voxels.
	 */
	constructor( clipmap, getRadiance = null ) {

		super( new BoxGeometry(), new MeshBasicNodeMaterial( { visible: false } ) );

		/**
		 * This flag can be used for type testing. The clipmap does not voxelize its helper.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isVoxelClipmapHelper = true;

		this.type = 'VoxelClipmapHelper';

		/**
		 * The clipmap.
		 *
		 * @type {VoxelClipmap}
		 */
		this.clipmap = clipmap;

		/**
		 * What the voxels show, one of {@link VoxelClipmapHelper.Modes}.
		 *
		 * @type {UniformNode<int>}
		 * @default 0
		 */
		this.mode = uniform( 0, 'int' );

		/**
		 * Whether a voxel is drawn as a cube or as a surfel, a disk that faces along its normal and is
		 * seen from its front only. One of {@link VoxelClipmapHelper.Shapes}.
		 *
		 * @type {UniformNode<int>}
		 * @default 0
		 */
		this.shape = uniform( 0, 'int' );

		/**
		 * The level to show. All levels are shown if it is negative.
		 *
		 * @type {UniformNode<float>}
		 * @default -1
		 */
		this.level = uniform( - 1 );

		/**
		 * The ambient light of the `Lit` mode.
		 *
		 * @type {UniformNode<float>}
		 * @default 0.5
		 */
		this.ambient = uniform( 0.5 );

		/**
		 * Whether to draw the boxes around the levels and the edges of the voxels in the color of their level.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.showLevelBounds = true;

		this.frustumCulled = false;
		this.renderOrder = 1;

		this._getRadiance = getRadiance;
		this._tint = uniform( 0 );
		this._version = 0;

		// a box around each level

		for ( let i = 0; i < clipmap.levelCount; i ++ ) {

			const box = new Box3Helper( new Box3(), new Color().setHSL( i / clipmap.levelCount, 0.9, 0.6 ) );
			box.renderOrder = 2;

			this.add( box );

		}

	}

	updateMatrixWorld( force ) {

		const { clipmap } = this;

		// the voxels are read through nodes that change when the scene is voxelized again

		if ( clipmap.version !== this._version ) {

			this.material.dispose();
			this.material = this._createMaterial();
			this._version = clipmap.version;

		}

		this._tint.value = this.showLevelBounds ? 0.8 : 0;

		for ( let i = 0; i < clipmap.levelCount; i ++ ) {

			const box = this.children[ i ];

			clipmap.getLevelBounds( i, box.box );
			box.visible = this.showLevelBounds && ( this.level.value < 0 || this.level.value === i );

		}

		super.updateMatrixWorld( force );

	}

	/**
	 * Frees the GPU resources of the helper.
	 */
	dispose() {

		this.geometry.dispose();
		this.material.dispose();

		for ( const box of this.children ) box.dispose();

	}

	_createMaterial() {

		const { clipmap } = this;
		const colors = uniformArray( this.children.map( box => box.material.color ) );
		const hitPosition = vec3( 0 ).toVar( 'hitPosition' );

		const trace = Fn( () => {

			const direction = normalize( positionWorld.sub( cameraPosition ) ).toConst();
			const color = vec4( 0 ).toVar();

			const isSingle = this.level.greaterThanEqual( 0 );
			const minLevel = max( this.level, 0 );
			const maxLevel = select( isSingle, this.level, clipmap.levelCount - 1 );

			// a camera outside of the levels sees them from where its ray enters

			const inverse = direction.sign().div( direction.abs().max( 1e-6 ) ).toConst();
			const extent = clipmap.getVoxelSize( maxLevel ).mul( clipmap.resolution / 2 - 2 ).toConst();
			const near = clipmap.center.sub( cameraPosition ).mul( inverse ).sub( extent.mul( inverse.abs() ) ).toConst();
			const start = max( near.x, near.y, near.z, 0 ).add( extent.mul( 1e-4 ) ).toConst();
			const origin = cameraPosition.add( direction.mul( start ) ).toConst();

			clipmap.march( origin, direction, ( { voxel, level, size, distance, opacity, getDirect, getSurface } ) => {

				const point = origin.add( direction.mul( distance ) ).toConst();

				// the side of the cube

				const offset = point.div( size ).fract().sub( 0.5 ).toConst();
				const extent = abs( offset ).toConst();
				const side = step( max( extent.x, extent.y, extent.z ), extent ).toConst();
				const isSurfel = this.shape.equal( VoxelClipmapHelper.Shapes.Surfel );
				const shade = select( isSurfel, 1, side.dot( vec3( 0.8, 1, 0.65 ) ).min( 1 ) ).toConst();

				// outlines, which fade out where the cubes become small

				const pixelSize = float( 2 ).div( cameraProjectionMatrix.element( 1 ).element( 1 ).mul( screenSize.y ) );
				const middle = extent.x.add( extent.y ).add( extent.z ).sub( max( extent.x, extent.y, extent.z ) ).sub( min( extent.x, extent.y, extent.z ) );
				const width = distance.add( start ).mul( pixelSize ).div( size ).toConst();
				const outline = step( float( 0.5 ).sub( max( width, 0.015 ) ), middle ).mul( smoothstep( 0.02, 0.1, width ).oneMinus() );

				const { albedo, normal } = getSurface();
				const direct = getDirect();

				// the surfel of the voxel

				const center = voxel.add( 0.5 ).mul( size ).toConst();
				const radius = size.mul( 0.45 );
				const facing = direction.dot( normal ).toConst();
				const disk = origin.add( direction.mul( center.sub( origin ).dot( normal ).div( facing.min( - 1e-6 ) ) ) ).toConst();

				const levelColor = colors.element( int( level ) );

				const modes = [
					direct.add( albedo.mul( this.ambient ) ).mul( shade ),
					direct.mul( shade ),
					albedo.mul( shade ),
					normal.mul( 0.5 ).add( 0.5 ),
					vec3( opacity ).mul( shade ),
					levelColor.mul( shade )
				];

				if ( this._getRadiance !== null ) modes.push( this._getRadiance( center, level ).mul( shade ) );

				// a ray that misses the surfel goes on to the next voxel

				If( isSurfel.not().or( facing.lessThan( 0 ).and( disk.distance( center ).lessThan( radius ) ) ), () => {

					// the edge of the cube or the surfel is darker, or has the color of the level with the level bounds

					const edge = select( isSurfel, disk.distance( center ).div( radius ).smoothstep( 0.8, 0.85 ), outline ).toConst();
					modes.forEach( ( value, i ) => If( this.mode.equal( i ), () => {

						color.assign( vec4( mix( value, mix( value.mul( 0.6 ), levelColor, this._tint ), edge ), 1 ) );

					} ) );

					hitPosition.assign( select( isSurfel, disk, point ) );
					Break();

				} );

			}, 256, minLevel, maxLevel );

			// the scene stays visible where no voxel is hit

			Discard( color.a.equal( 0 ) );

			return color.rgb;

		} );

		// a box around the camera behind its near plane, the voxels are drawn at their own depth

		const material = new MeshBasicNodeMaterial( { side: BackSide, depthFunc: AlwaysDepth } );
		material.positionNode = positionGeometry.mul( cameraNear.mul( 4 ) ).add( cameraPosition );
		material.colorNode = trace();

		const clip = cameraProjectionMatrix.mul( cameraViewMatrix ).mul( vec4( hitPosition, 1 ) );
		material.depthNode = clip.z.div( clip.w );

		return material;

	}

}

/**
 * The shapes of {@link VoxelClipmapHelper#shape}.
 *
 * @type {Object<string, number>}
 */
VoxelClipmapHelper.Shapes = { Voxel: 0, Surfel: 1 };

/**
 * The modes of {@link VoxelClipmapHelper#mode}. `Radiance` requires the `getRadiance` callback.
 *
 * @type {Object<string, number>}
 */
VoxelClipmapHelper.Modes = { Lit: 0, Direct: 1, Albedo: 2, Normals: 3, Opacity: 4, Levels: 5, Radiance: 6 };

export { VoxelClipmapHelper };
