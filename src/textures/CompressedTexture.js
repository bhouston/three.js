import { Texture } from './Texture.js';

/**
 * Creates a texture based on data in compressed form.
 *
 * These texture are usually loaded with {@link CompressedTextureLoader}.
 *
 * @augments Texture
 */
class CompressedTexture extends Texture {

	/**
	 * Constructs a new compressed texture.
	 *
	 * @param {Array<Object>} [mipmaps=[]] - This array holds for all mipmaps (including the bases mip)
	 * the data and dimensions.
	 * @param {NonNegativeInteger} width - The width of the texture.
	 * @param {NonNegativeInteger} height - The height of the texture.
	 * @param {int} [format=RGBAFormat] - The texture format.
	 * @param {int} [type=UnsignedByteType] - The texture type.
	 * @param {int} [mapping=Texture.DEFAULT_MAPPING] - The texture mapping.
	 * @param {int} [wrapS=ClampToEdgeWrapping] - The wrapS value.
	 * @param {int} [wrapT=ClampToEdgeWrapping] - The wrapT value.
	 * @param {int} [magFilter=LinearFilter] - The mag filter value.
	 * @param {int} [minFilter=LinearMipmapLinearFilter] - The min filter value.
	 * @param {float64} [anisotropy=Texture.DEFAULT_ANISOTROPY] - The anisotropy value.
	 * @param {string} [colorSpace=NoColorSpace] - The color space.
	 */
	constructor( mipmaps = [], width, height, format, type, mapping, wrapS, wrapT, magFilter, minFilter, anisotropy, colorSpace ) {

		super( null, mapping, wrapS, wrapT, magFilter, minFilter, format, type, anisotropy, colorSpace );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isCompressedTexture = true;

		/**
		 * The image property of a compressed texture just defines its dimensions.
		 *
		 * @type {{width:NonNegativeInteger,height:NonNegativeInteger}}
		 */
		this.image = { width: width, height: height };

		/**
		 * This array holds for all mipmaps (including the bases mip) the data and dimensions.
		 *
		 * @type {Array<Object>}
		 */
		this.mipmaps = mipmaps;

		/**
		 * If set to `true`, the texture is flipped along the vertical axis when
		 * uploaded to the GPU.
		 *
		 * Overwritten and set to `false` by default since it is not possible to
		 * flip compressed textures.
		 *
		 * @type {boolean}
		 * @default false
		 * @readonly
		 */
		this.flipY = false;

		/**
		 * Whether to generate mipmaps (if possible) for a texture.
		 *
		 * Overwritten and set to `false` by default since it is not
		 * possible to generate mipmaps for compressed data. Mipmaps
		 * must be embedded in the compressed texture file.
		 *
		 * @type {boolean}
		 * @default false
		 * @readonly
		 */
		this.generateMipmaps = false;

	}

}

export { CompressedTexture };
