// A turning resolution chart of thin spokes and rings, rendered at a quarter of the resolution: to the left of a divider that
// frame upscaled bilinearly, to the right the jittered frames accumulated by TAAUNode (the chain of webgpu_upscaling_taau).
// `create( 'hook' )` keeps the divider in the middle, `'wipe'` wipes from all low resolution to all upsampled and back to the hook.

import { mrt, output, pass, velocity, screenUV, texture, uniform, mix, step, vec4, color } from 'three/tsl';
import { taau } from 'three/addons/tsl/display/TAAUNode.js';

const SCALE = 0.25, SPOKES = 30, TURN = 0.025; // radians per second

export const create = ( mode ) => async function ( { THREE, renderer, width, height, theme, duration } ) {

	const scene = new THREE.Scene();
	scene.background = new THREE.Color( theme.ground );

	const camera = new THREE.PerspectiveCamera( 30, width / height, 0.1, 50 );
	camera.position.set( 0, 0, 8.2 );

	renderer.toneMapping = THREE.NoToneMapping;

	// the chart: spokes that thin to nothing at the centre, and thin rings around them

	const chart = new THREE.Group(), flat = ( color ) => new THREE.MeshBasicMaterial( { color, side: THREE.DoubleSide } );
	const positions = [];

	for ( let i = 0; i < SPOKES; i ++ ) {

		const a = i / SPOKES * Math.PI * 2, b = ( i + 0.5 ) / SPOKES * Math.PI * 2;
		positions.push( 0, 0, 0, Math.cos( a ) * 1.45, Math.sin( a ) * 1.45, 0, Math.cos( b ) * 1.45, Math.sin( b ) * 1.45, 0 );

	}

	const spokes = new THREE.BufferGeometry();
	spokes.setAttribute( 'position', new THREE.Float32BufferAttribute( positions, 3 ) );
	chart.add( new THREE.Mesh( spokes, flat( theme.ink ) ) );

	[ theme.sun, theme.warn, theme.bounce, theme.sun, theme.warn, theme.bounce ].forEach( ( color, i ) => chart.add( new THREE.Mesh( new THREE.RingGeometry( 1.55 + i * 0.075, 1.55 + i * 0.075 + 0.03, 128 ), flat( color ) ) ) );

	for ( let i = 0; i < 48; i ++ ) {

		const tick = new THREE.Mesh( new THREE.PlaneGeometry( 0.032, 0.26 ), flat( theme.ink ) ), a = i / 48 * Math.PI * 2;
		tick.position.set( Math.cos( a ) * 2.17, Math.sin( a ) * 2.17, 0 );
		tick.rotation.z = a + Math.PI / 2 + 0.5;
		chart.add( tick );

	}

	chart.rotation.x = - 0.32;
	const spin = new THREE.Group();
	spin.add( chart );
	scene.add( spin );

	// one low-resolution frame, without jitter, to upscale as it is

	const low = new THREE.RenderTarget( Math.round( width * SCALE ), Math.round( height * SCALE ), { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter } );

	// the jittered low-resolution pass, and its accumulation at the resolution of the output

	const scenePass = pass( scene, camera, { samples: 0 } );
	scenePass.setResolutionScale( SCALE );
	scenePass.setMRT( mrt( { output, velocity } ) );

	const upsampled = taau( scenePass.getTextureNode( 'output' ), scenePass.getTextureNode( 'depth' ), scenePass.getTextureNode( 'velocity' ), camera );

	// upsampled to the right of `split`
	const split = uniform( 0.5 ), line = step( screenUV.x.sub( split ).abs(), 2.5 / width );

	const pipeline = new THREE.RenderPipeline( renderer );
	pipeline.outputNode = mix( mix( upsampled, texture( low.texture ), step( screenUV.x, split ) ), vec4( color( theme.ink ), 1 ), line );

	const ease = ( x ) => x * x * ( 3 - 2 * x ), clamp = ( x ) => Math.min( 1, Math.max( 0, x ) );

	return { scene, camera, warmup: 48, update( t ) {

		// the wipe stops where the hook starts
		chart.rotation.z = TURN * ( mode === 'wipe' ? t - duration : t );

		if ( mode === 'wipe' ) split.value = 1.01 - 1.02 * ease( clamp( ( t - 0.5 ) / 1.7 ) ) + 0.51 * ease( clamp( ( t - duration + 1.5 ) / 1 ) );

	}, render() {

		renderer.setRenderTarget( low );
		renderer.render( scene, camera );
		renderer.setRenderTarget( null );

		pipeline.render();

	} };

};

export default create( 'hook' );
