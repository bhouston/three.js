import { Group, Box3, Box3Helper } from 'three/webgpu';

// red, orange, yellow, green, blue, indigo, violet

const COLORS = [ 0xff0000, 0xff8000, 0xffff00, 0x00ff00, 0x0000ff, 0x4b0082, 0x9400d3 ];

/**
 * Visualizes the clipmap levels of a {@link VXGIVolume} as wireframe boxes, colored like
 * a rainbow from the finest level in red to the coarsest one.
 *
 * @augments Group
 * @three_import import { VXGIVolumeHelper } from 'three/addons/lighting/vxgi/VXGIVolumeHelper.js';
 */
class VXGIVolumeHelper extends Group {

	/**
	 * Constructs a new volume helper.
	 *
	 * @param {VXGIVolume} volume - The volume to visualize.
	 */
	constructor( volume ) {

		super();

		/**
		 * The volume to visualize.
		 *
		 * @type {VXGIVolume}
		 */
		this.volume = volume;

		for ( let i = 0; i < 8; i ++ ) {

			const box = new Box3Helper( new Box3(), COLORS[ i % COLORS.length ] );
			// the outlines stay visible through the scene

			box.material.toneMapped = false;
			box.material.depthTest = false;
			box.material.depthWrite = false;
			box.material.transparent = true;
			box.renderOrder = Infinity;

			this.add( box );

		}

	}

	updateMatrixWorld( force ) {

		const children = this.children;

		for ( let i = 0; i < children.length; i ++ ) {

			children[ i ].visible = i < this.volume.levelCount;
			this.volume.getLevelBounds( i, children[ i ].box );

		}

		super.updateMatrixWorld( force );

	}

	/**
	 * Frees the GPU-related resources allocated by this instance.
	 */
	dispose() {

		for ( const child of this.children ) child.dispose();

	}

}

export { VXGIVolumeHelper };
