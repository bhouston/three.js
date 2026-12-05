/**
 * Adds the RGB of an indirect source to the value, scaled down by the coverage in its alpha.
 *
 * @param {Node<vec3>} value - The radiance or irradiance gathered by the material.
 * @param {?Node<vec4>} source - The indirect source, or `null` for none.
 * @return {Node<vec3>} The combined value.
 */
export const applyIndirectCoverage = ( value, source ) => source !== null ? value.mul( source.a.oneMinus() ).add( source.rgb ) : value;

/**
 * Returns the indirect diffuse source of the context, see `builtinIndirectDiffuseContext()`. Materials with `transparent` enabled are skipped.
 *
 * @param {NodeBuilder} builder - The current node builder.
 * @return {?Node<vec4>} The indirect diffuse source, or `null` for none.
 */
export const getIndirectDiffuseNode = ( { context, material } ) => {

	// the sources of `builtinIndirectContext()`, resolved by `IndirectLightingNode`

	if ( context.resolvedIndirectDiffuse ) return context.resolvedIndirectDiffuse;

	const source = context.indirectDiffuse;

	return source && source.isNode === true && material.transparent !== true ? source.toVar() : null;

};
