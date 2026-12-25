// The measurements of the SSR denoiser research program: which candidates run on which scene, input, speed and seed.

const SCENES = [ 'Floor', 'Staircase', 'Motion', 'Edges', 'Light switch', 'Curved gloss' ];
const CARDS = [ 'Card: constant', 'Card: clean', 'Card: known noise', 'Card: firefly' ];

const raw = { name: 'Input', type: 'raw' };
const threejs = { name: 'three.js', type: 'threejs' };

const rungs = ( type, names ) => names.map( ( rung ) => ( { name: rung, type, options: { rung } } ) );
const variants = ( type, rung, list ) => Object.entries( list ).map( ( [ name, options ] ) => ( { name, type, options: { rung, ...options } } ) );

// the shared base and the two ladders, each rung adds one feature

const base = rungs( 'temporal', [ 'B1', 'B2', 'B3', 'B4', 'B5' ] );
const amd = rungs( 'ffx', [ 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7' ] );
const reblur = rungs( 'reblur', [ 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9', 'N10', 'N11' ] );

// the complete AMD denoiser without one feature, and with the published behaviors under question

const amdWithout = variants( 'ffx', 'A7', {
	'A7 - A1 pick': { pick: false, search: false },
	'A7 - A2 search': { search: false },
	'A7 - A3 tile average': { tileAverage: false },
	'A7 - A4 variance': { variance: false },
	'A7 - A5 prefilter': { prefilter: false },
	'A7 - A6 clip': { clip: false },
	'A7 - A7 pull': { pull: false },
	'A7 - B5 short history': { roughnessFrames: false },
	'A7 - A3 - A6': { tileAverage: false, clip: false },
	'A7 + N5 history fix': { historyFix: true }
} );

const amdSwitches = variants( 'ffx', 'A7', {
	'A7 late statistics': { lateStatistics: true },
	'A7 drop black': { dropBlack: true },
	'A7 variance swapped': { varianceBlend: 'swapped' },
	'A7 no radiance weights': { radianceWeights: false },
	'A7 stability 0.3': { stabilityFactor: 0.3 },
	'A7 stability 1.0': { stabilityFactor: 1 },
	'AMD published': { lateStatistics: true, dropBlack: true },
	'AMD published, no radiance weights': { lateStatistics: true, dropBlack: true, radianceWeights: false }
} );

// the complete ReBLUR without one feature, the pairs that may hide each other, and its settings under question

const reblurWithout = variants( 'reblur', 'N11', {
	'N11 - N2 feedback': { feedback: false },
	'N11 - N3 lobe kernel': { lobe: false },
	'N11 - N4 hit distance': { hitDistance: false },
	'N11 - N5 history fix': { historyFix: false },
	'N11 - N6 pre-blur': { prePass: false },
	'N11 - N7 confidence': { temporal: 'base' },
	'N11 - N8 post-blur': { postBlur: false },
	'N11 - N9 fast history': { fastHistory: false },
	'N11 - N10 firefly limit': { fireflySuppressor: false, antiFirefly: false },
	'N11 - N11 stabilization': { stabilization: false },
	'N11 - N2 - N11': { feedback: false, stabilization: false },
	'N11 - N9 - N10': { fastHistory: false, fireflySuppressor: false, antiFirefly: false },
	'N11 - N6 - N8': { prePass: false, postBlur: false },
	'N11, pre-blur only for motion': { prePassOnlyForMotion: true },
	'N11, pre-blur only for motion - N8': { prePassOnlyForMotion: true, postBlur: false },
	'N11, bilinear history': { catmullRom: false },
	'N11 - anti-firefly': { antiFirefly: false },
	'N11 - N9 + AMD clip': { fastHistory: false, frameClip: true }
} );

// the pre-blur changes the hit distance that the virtual point is built from

const prePassPairs = [
	...variants( 'reblur', 'N6', { 'N6': {}, 'N6 - B4 virtual point': { virtualPoint: false } } ),
	...variants( 'reblur', 'N5', { 'N5': {}, 'N5 - B4 virtual point': { virtualPoint: false } } )
];

// the complete denoisers that are compared at the end

const complete = [
	threejs,
	{ name: 'AMD (ladder A7)', type: 'ffx', options: { rung: 'A7' } },
	{ name: 'AMD published', type: 'ffx', options: { rung: 'published' } },
	{ name: 'NVIDIA ReBLUR', type: 'reblur', options: { rung: 'N11' } },
	{ name: 'pmndrs FFX', type: 'pmndrs', options: { algorithm: 'ffx' } },
	{ name: 'pmndrs SVGF', type: 'pmndrs', options: { algorithm: 'svgf' } },
	{ name: 'pmndrs A-SVGF', type: 'pmndrs', options: { algorithm: 'asvgf' } },
	{ name: 'pmndrs recurrent', type: 'pmndrs', options: { algorithm: 'recurrent' } },
	{ name: 'Unity SSR accumulation', type: 'hdrp', options: { mode: 'ssr' } },
	{ name: 'Unity RT denoiser', type: 'hdrp', options: { mode: 'raytraced' } },
	{ name: 'Unity ReBlur', type: 'hdrp', options: { mode: 'reblur' } }
];

const jobs = [];

// candidates of one group run in batches on the same input, with the raw input in each as a check

function add( group, list, { scene = 'Floor', input = 'Production SSR', speed = 1, seed = 0, pairs = false, size, stillFrames = 64, loopFrames = 120, referenceRays = 256, reference = 'matched', tracer = null, label = '' } = {} ) {

	for ( let i = 0; i < list.length; i += 10 ) {

		const candidates = [ raw, ...list.slice( i, i + 10 ) ];
		const key = [ size ? size.join( 'x' ) : '960x540', scene, input, speed, reference, stillFrames, loopFrames, referenceRays, label ].join( '/' );

		jobs.push( { id: `${ group }/${ key }/seed ${ seed }/${ i / 10 }`, group, key, label, scene, input, speed, seed, pairs, size, stillFrames, loopFrames, referenceRays, reference, tracer, candidates } );

	}

}

for ( const input of CARDS ) {

	add( 'cards', [ ...base, ...amd, ...reblur, ...complete ], { input, loopFrames: 60 } );

}

for ( const scene of SCENES ) {

	add( 'ladder', [ ...base, ...amd, ...reblur, threejs ], { scene } );
	add( 'amd-without', [ ...amdWithout, ...amdSwitches ], { scene } );
	add( 'reblur-without', [ ...reblurWithout, ...prePassPairs ], { scene } );
	add( 'complete', complete, { scene } );
	add( 'complete', complete, { scene, input: 'Ideal rays' } );

}

// seeds, for the spread of every number and the split into bias and variance

for ( const scene of [ 'Floor', 'Motion', 'Staircase' ] ) {

	for ( let seed = 1; seed < 8; seed ++ ) add( 'seeds', [ ...complete, base[ 3 ] ], { scene, seed, pairs: true } );

}

// a quarter of the speed and four times the speed

for ( const scene of [ 'Floor', 'Motion', 'Edges' ] ) {

	for ( const speed of [ 0.25, 4 ] ) add( 'speed', [ ...complete, base[ 3 ] ], { scene, speed } );

}

// mixes of the features that did best: plain accumulation, one blur of the output, and a way to drop outdated history

const mixes = [
	{ name: 'B4 + anti-lag', type: 'temporal', options: { rung: 'B4', antiLag: true } },
	...variants( 'reblur', 'N1', {
		'B4 + blur': {},
		'B4 + blur + anti-lag 3 sigma': { antiLag: true, antiLagSigma: 3 },
		'B4 + blur + anti-lag': { antiLag: true },
		'B4 + blur + anti-lag 6 sigma': { antiLag: true, antiLagSigma: 6 },
		'B4 + blur + clip of the output': { frameClip: true },
		'B4 + blur + clip of the history': { frameClip: true, feedback: 'fix' }
	} ),
	...variants( 'reblur', 'N4', {
		'B4 + lobe blur': { feedback: false },
		'B4 + lobe blur + anti-lag': { feedback: false, antiLag: true },
		'B4 + lobe blur + NVIDIA accumulation + clip of the history': { feedback: 'fix', frameClip: true, temporal: 'nrd' }
	} )
];

for ( const scene of SCENES ) add( 'mix', mixes, { scene } );

// the settings of the three.js denoiser of PR #374

const threejsSettings = [
	threejs,
	{ name: 'three.js, strength 0.25', type: 'threejs', options: { denoise: { strength: 0.25 } } },
	{ name: 'three.js, strength 0', type: 'threejs', options: { denoise: { strength: 0 } } },
	{ name: 'three.js, radius 10', type: 'threejs', options: { denoise: { radius: 10 } } },
	{ name: 'three.js, clamp 1', type: 'threejs', options: { reproject: { clampIntensity: 1 } } },
	{ name: 'three.js, clamp 0', type: 'threejs', options: { reproject: { clampIntensity: 0 } } },
	{ name: 'three.js, no flicker suppression', type: 'threejs', options: { reproject: { flickerSuppression: 0 } } },
	{ name: 'three.js, no hit point reprojection', type: 'threejs', options: { reproject: { hitPointReprojection: false } } },
	{ name: 'three.js, 8 frames', type: 'threejs', options: { reproject: { maxFrames: 8 }, denoise: { maxFrames: 8 } } },
	{ name: 'three.js, resting clamp 0.25', type: 'threejs', options: { reproject: { restingClamp: 0.25 } } },
	{ name: 'three.js, resting clamp 1', type: 'threejs', options: { reproject: { restingClamp: 1 } } },
	{ name: 'three.js, resting clamp 1, clamp 1', type: 'threejs', options: { reproject: { restingClamp: 1, clampIntensity: 1 } } }
];

for ( const scene of SCENES ) add( 'threejs', threejsSettings, { scene } );

// the pmndrs filters as the package ships them, as AMD published its denoiser, and with the other handling of misses and hit distance

const pmndrs = [
	{ name: 'pmndrs FFX as AMD', type: 'pmndrs', options: { algorithm: 'ffx', preserveEnergy: false, currentFrameStatistics: false, f16Rounding: 'store' } },
	{ name: 'pmndrs FFX, hit distance kept', type: 'pmndrs', options: { algorithm: 'ffx', dominantFactor: 'keep' } },
	{ name: 'pmndrs SVGF, coverage mode', type: 'pmndrs', options: { algorithm: 'svgf', coverage: 'mode' } },
	{ name: 'pmndrs A-SVGF, coverage mode', type: 'pmndrs', options: { algorithm: 'asvgf', coverage: 'mode' } },
	{ name: 'pmndrs recurrent, coverage mode', type: 'pmndrs', options: { algorithm: 'recurrent', coverage: 'mode' } },
	{ name: 'pmndrs recurrent, hit distance kept', type: 'pmndrs', options: { algorithm: 'recurrent', dominantFactor: 'keep' } }
];

for ( const scene of [ 'Floor', 'Motion', 'Edges' ] ) add( 'pmndrs', [ ...complete.filter( ( candidate ) => candidate.type === 'pmndrs' ), ...pmndrs ], { scene } );

// the features of the SVGF filter of the package, through its options

const svgf = [
	...variants( 'pmndrs', undefined, {
		'SVGF, 1 a-trous pass': { algorithm: 'svgf', atrousIterations: 1 },
		'SVGF, 3 a-trous passes': { algorithm: 'svgf', atrousIterations: 3 },
		'SVGF, no luminance edge stop': { algorithm: 'svgf', sigmaLuminance: 1e4 },
		'SVGF, 5x5 kernel': { algorithm: 'svgf', kernel: '5x5' },
		'SVGF, variance of the mean': { algorithm: 'svgf', luminanceVariance: 'mean' },
		'SVGF, 32 frames': { algorithm: 'svgf', temporalAlpha: 1 / 32, maxHistory: 32 },
		'A-SVGF, plain anti-lag': { algorithm: 'asvgf', antiLagRobust: false },
		'A-SVGF, anti-lag on luminance only': { algorithm: 'asvgf', antiLagChroma: false },
		'A-SVGF, noise floor 4': { algorithm: 'asvgf', antiLagNoiseFloor: 4 },
		'A-SVGF, 32 frames': { algorithm: 'asvgf', temporalAlpha: 1 / 32, maxHistory: 32 }
	} )
];

// the cheaper configurations that the features above suggest

const svgfCheap = variants( 'pmndrs', undefined, {
	'A-SVGF, 3 a-trous passes': { algorithm: 'asvgf', atrousIterations: 3 },
	'A-SVGF, 3 a-trous passes, noise floor 4': { algorithm: 'asvgf', atrousIterations: 3, antiLagNoiseFloor: 4 }
} );

for ( const scene of SCENES ) {

	add( 'svgf', svgf, { scene } );
	add( 'svgf', svgfCheap, { scene, label: 'cheap' } );

}

// how far the tracer itself is from rays without reuse: the input and its long mean against the reference without ray reuse

const means = [
	{ name: 'Mean of 512 frames, float', type: 'temporal', options: { rung: 'B1', maxFrames: 100000, float: true } },
	{ name: '32 frames, float', type: 'temporal', options: { rung: 'B1', float: true } },
	{ name: '32 frames, half float rounded down', type: 'temporal', options: { rung: 'B1', rounding: 'down' } },
	{ name: '32 frames, half float to nearest', type: 'temporal', options: { rung: 'B1' } },
	{ name: '32 frames, half float with dither', type: 'temporal', options: { rung: 'B1', rounding: 'dither' } },
	{ name: 'Mean of 512 frames, half float rounded down', type: 'temporal', options: { rung: 'B1', maxFrames: 100000, rounding: 'down' } },
	{ name: 'Mean of 512 frames, half float to nearest', type: 'temporal', options: { rung: 'B1', maxFrames: 100000 } },
	{ name: 'Mean of 512 frames, half float with dither', type: 'temporal', options: { rung: 'B1', maxFrames: 100000, rounding: 'dither' } },
	threejs,
	{ name: 'three.js, half float to nearest', type: 'threejs', options: { rounding: true } }
];

for ( const scene of SCENES ) {

	for ( const input of [ 'Production SSR', 'Ideal rays' ] ) add( 'tracer-bias', means, { scene, input, reference: 'ideal', stillFrames: 512, loopFrames: 0, referenceRays: 1024 } );

	add( 'tracer-bias', means, { scene, stillFrames: 512, loopFrames: 0, referenceRays: 1024 } );

}

// more rays per pixel, everywhere and only where the history is missing

const rays = [ threejs, base[ 3 ], { name: 'AMD (ladder A7)', type: 'ffx', options: { rung: 'A7' } }, { name: 'pmndrs SVGF', type: 'pmndrs', options: { algorithm: 'svgf' } }, { name: 'Extra rays', type: 'raymask' } ];

for ( const scene of [ 'Floor', 'Motion', 'Edges', 'Light switch' ] ) {

	add( 'tracer-rays', rays, { scene, label: '2 rays', tracer: { rays: 2 } } );
	add( 'tracer-rays', rays, { scene, label: '4 rays where history is missing', tracer: { rays: 4, adaptive: true } } );
	add( 'tracer-rays', rays, { scene, input: 'Ideal rays', label: '5 rays', tracer: { rays: 5 } } );

}

// the finalists at full HD, and the frames of them that the report shows

const finalists = [
	threejs,
	{ name: 'three.js, resting clamp 1', type: 'threejs', options: { reproject: { restingClamp: 1 } } },
	...complete.filter( ( candidate ) => [ 'AMD (ladder A7)', 'NVIDIA ReBLUR', 'pmndrs SVGF', 'pmndrs A-SVGF', 'pmndrs recurrent', 'Unity RT denoiser' ].includes( candidate.name ) ),
	base[ 3 ],
	mixes[ 1 ]
];

for ( const scene of [ 'Floor', 'Motion', 'Light switch', 'Curved gloss' ] ) add( 'finalists', finalists, { scene, size: [ 1920, 1080 ] } );

// frame 63 is the last still frame; the light of Light switch changes color at frame 94 and turns off at frame 136

const captures = [ 'Floor', 'Motion', 'Light switch', 'Curved gloss' ].map( ( scene ) => ( { scene, input: 'Production SSR', stillFrames: 64, loopFrames: 120, referenceRays: 256, reference: 'matched', capture: scene === 'Light switch' ? [ 63, 100, 142 ] : [ 63, 124 ], candidates: [ raw, ...finalists, threejsSettings.find( ( candidate ) => candidate.name === 'three.js, resting clamp 0.25' ), svgf.find( ( candidate ) => candidate.name === 'A-SVGF, noise floor 4' ) ] } ) );

// FAST blue noise textures in place of the tracer's Hierarchical Hashed Weyl noise

const noises = [ threejs, base[ 3 ], mixes[ 1 ], ...complete.filter( ( candidate ) => [ 'AMD (ladder A7)', 'NVIDIA ReBLUR', 'pmndrs SVGF', 'pmndrs A-SVGF' ].includes( candidate.name ) ) ];

for ( const scene of [ 'Floor', 'Motion', 'Edges', 'Light switch' ] ) {

	add( 'tracer-noise', noises, { scene, label: 'Hashed Weyl', tracer: {} } );
	add( 'tracer-noise', noises, { scene, label: 'FAST spatial', tracer: { noise: 'spatial' } } );
	add( 'tracer-noise', noises, { scene, label: 'FAST spatio-temporal', tracer: { noise: 'spatio-temporal' } } );

}

// ray reuse against rays without it under the same denoiser, both against the reference without reuse

const reuse = [ threejs, ...complete.filter( ( candidate ) => [ 'AMD (ladder A7)', 'pmndrs A-SVGF' ].includes( candidate.name ) ), svgf.find( ( candidate ) => candidate.name === 'A-SVGF, noise floor 4' ), svgfCheap[ 1 ] ];

for ( const scene of SCENES ) {

	add( 'reuse', reuse, { scene, input: 'Production SSR', reference: 'ideal', label: 'Ray reuse' } );
	add( 'reuse', reuse, { scene, input: 'Ideal rays', reference: 'ideal', label: 'No reuse' } );

}

// the raw input and its accumulation with each FAST texture, to judge the pattern of the noise by eye

for ( const noise of [ 'spatial', 'spatio-temporal' ] ) captures.push( { ...captures[ 0 ], folder: `Floor, FAST ${ noise }`, capture: [ 3, 63 ], candidates: [ raw, base[ 3 ] ], tracer: { noise } } );

// the reference of a scene, input and speed is rendered once for the jobs that follow each other

jobs.sort( ( a, b ) => a.key.localeCompare( b.key ) );

// speed, measured by speed.js: the pipeline with each candidate in turn, in rounds of short runs

const timing = { scene: 'Floor', input: 'Production SSR', seconds: 5, rounds: 3, sizes: [[ 960, 540 ], [ 1920, 1080 ]], candidates: [ raw, base[ 3 ], ...complete, svgf.find( ( candidate ) => candidate.name === 'SVGF, 3 a-trous passes' ), svgfCheap[ 0 ], pmndrs.find( ( candidate ) => candidate.name === 'pmndrs A-SVGF, coverage mode' ) ] };

export { jobs, timing, captures };
