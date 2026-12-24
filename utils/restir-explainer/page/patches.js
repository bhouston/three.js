// What the capture changes in the files it runs, so the footage is that of examples/webgpu_lights_restir.html and nothing
// rebuilt beside it. tools/lib.js applies this while serving; the files on disk stay as they are. Each entry replaces text
// that must be there: when the renderer changes, the capture fails and names the line that is gone.

// A light path can be switched off after it was sampled, so a comparison traces the same rays on both sides.
// `view` 1 shows the radiance cache on the surfaces the camera sees, and 2 which pixels hold a sample brighter than FOUND.
const SWITCHES = `
import { uniform as __uniform } from 'three/tsl';
export const __show = { direct: __uniform( 1 ), indirect: __uniform( 1 ), reflection: __uniform( 1 ), view: __uniform( 0 ) };
window.__show = __show;
const FOUND = 4;
`;

export const patches = {

	'examples/webgpu_lights_restir.html': [
		// the driver renders the frames, and draws the shaded frame before the temporal upscaling
		[ 'renderer.setAnimationLoop( animate );', '' ],
		// one more scene, __createSunRoom() of the driver: the room of the diagrams
		[ 'if ( params.preset === \'tunnel\' ) {', 'if ( params.preset === \'sun\' ) {\n\nanimateScene = __createSunRoom();\n\n} else if ( params.preset === \'tunnel\' ) {' ],
		[ 'const outputs = {', 'const outputs = window.__outputs = {\n\'Shaded\': beautyPass.getTextureNode(),\n\'Mean\': new window.__MeanNode( beautyPass.getTextureNode() ),' ],
		[ 'const useDenoise = output === beauty && params.denoise;', 'const isShaded = output === beauty || params.output === \'Shaded\' || params.output === \'Mean\', useDenoise = isShaded && params.denoise;' ],
		[ 'if ( output === beauty ) {', 'if ( isShaded ) {' ],
		[ 'updateOutput();\n\n\t\t\t\t// everything', 'window.__updateOutput = updateOutput; window.__temporal = [ diffuseTemporal, specularTemporal ];\nupdateOutput();\n\n\t\t\t\t// everything' ],
		[ 'renderer.inspector = new Inspector();', 'renderer.inspector = new Inspector(); renderer.inspector.domElement?.remove();' ],
	],

	'examples/jsm/lighting/restir/ReSTIRNode.js': [
		[ 'const LIGHT_CANDIDATES = 8;', SWITCHES + 'const LIGHT_CANDIDATES = 8;' ],
		// ?neighbors= and ?neighborHistory=, to show what more reuse in space does
		[ 'const NEIGHBORS = 2;', 'const __url = new URL( location.href ).searchParams;\nconst NEIGHBORS = Number( __url.get( \'neighbors\' ) ?? 2 );' ],
		[ 'const NEIGHBOR_HISTORY = 3;', 'const NEIGHBOR_HISTORY = Number( __url.get( \'neighborHistory\' ) ?? 3 );' ],
		[ 'i === 0 ? u.y : u.z', 'random4( pixel, frame, uint( 70 + i ) ).x' ],
		[ '( i === 0 ? w.x : w.y )', 'random4( pixel, frame, uint( 80 + i ) ).x' ],
		[ '.max( 0 ).mul( lightWeight ) ).toVar();', '.max( 0 ).mul( lightWeight ) ).mul( __show.direct ).toVar();' ],
		[ '.max( 0 ).mul( indirectWeight ) ) );', '.max( 0 ).mul( indirectWeight ) ).mul( __show.indirect ) );' ],
		[ 'If( dot( reflection, normal ).greaterThan( 0 ), () => {', 'If( dot( reflection, normal ).greaterThan( 0 ).and( __show.reflection.greaterThan( 0 ) ), () => {' ],
		[ 'const suppressFireflies =', `If( __show.view.greaterThan( 0 ), () => {

			diffuse.assign( scene.hitIrradiance( origin, normal, pixel, uint( DIMENSION_REFLECTION_HIT ), bool( false ), bool( false ) ) );

		} );

		// the pixels whose reservoir holds a point of the sunlit patch

		If( __show.view.greaterThan( 1 ), () => {

			const shade = normal.y.mul( 0.25 ).add( normal.x.mul( 0.15 ) ).add( 0.6 );
			diffuse.assign( select( luminance( radiance ).greaterThan( FOUND ), vec3( 3.4, 1.5, 0.25 ), vec3( 0.12, 0.17, 0.24 ) ).mul( shade ) );

		} );

		const suppressFireflies =` ],
	],

	// `bounces` 0 leaves the light that reaches a hit by further bounces out of the cache
	'examples/jsm/lighting/restir/ReSTIRScene.js': [
		[ 'const MATERIAL_STRIDE = 6;', `import { uniform as __uniform } from 'three/tsl';
const __bounces = window.__bounces = __uniform( 1 );
const MATERIAL_STRIDE = 6;` ],
		[ 'indirect.assign( indirect.min( this._maxIrradiance ) );', 'indirect.assign( indirect.min( this._maxIrradiance ).mul( __bounces ) );' ],
	],

	// the source of three.js, not the build of the last release
	'build/three.webgpu.js': 'export * from \'../src/Three.WebGPU.js\';',
	'build/three.tsl.js': 'export * from \'../src/Three.TSL.js\';',

};

export function patched( name, source ) {

	const changes = patches[ name ];

	if ( typeof changes === 'string' ) return changes;

	for ( const [ from, to ] of changes ) {

		if ( ! source.includes( from ) ) throw new Error( `${ name } no longer has "${ from }", which the capture replaces.` );
		source = source.replace( from, () => to );

	}

	return source;

}
