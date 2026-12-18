// Measures what each room costs to bake, to deliver and to render: node tools/measure.js [<scene> …] [--seconds 4] [--rounds 2] [--assets]
// Writes measurements.json beside script.json, which the diagrams read, and prints a table. Without names, the kitchen, the bathroom and the living room.
// --assets only refreshes the sizes of the models and the materials in the file, without baking.
//
// The page is 1920 by 1080 with vsync and the frame rate limit off. The frame time is the reciprocal of the frames
// the GPU completes over several seconds, with TAAU at 0.75 of the resolution, and at the full resolution beside it.
// The delivered sizes are those of page/measure.js: the light map as an Ultra HDR JPEG, the probe grid as half
// floats, and each reflection probe as a 1024 by 512 latitude-longitude Ultra HDR JPEG.

import fs from 'fs';
import path from 'path';
import { openPage, parseArgs, root } from './lib.js';

const { flags, args } = parseArgs();
const scenes = args.length > 0 ? args : [ 'Kitchen', 'Bathroom', 'Living Room' ];
const file = path.join( root, 'measurements.json' );
const results = flags.assets ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : [];

// the model and its procedural materials as the example downloads them, the kitchen with one of its three schemes
function assets( scene ) {

	const name = scene.split( ' ' )[ 0 ].toLowerCase(), examples = path.join( root, '../../examples' );
	const files = [ '', 'common', 'classic' ].map( ( folder ) => path.join( examples, 'materials', name, folder ) ).filter( ( folder ) => fs.existsSync( folder ) )
		.flatMap( ( folder ) => fs.readdirSync( folder, { withFileTypes: true } ).filter( ( entry ) => entry.isFile() ).map( ( entry ) => path.join( folder, entry.name ) ) );

	return {
		modelMB: fs.statSync( path.join( examples, `models/gltf/${ name }.glb` ) ).size / 2 ** 20,
		materialsKB: files.reduce( ( sum, entry ) => sum + fs.statSync( entry ).size, 0 ) / 1024,
		materials: files.filter( ( entry ) => entry.endsWith( '.mtlx' ) ).length
	};

}

for ( const scene of flags.assets ? [] : scenes ) {

	const { browser, page, adapter } = await openPage( 1920, 1080, { scene, measure: 1 }, [ '--disable-gpu-vsync', '--disable-frame-rate-limit' ] );

	try {

		results.push( { adapter, ...await page.evaluate( ( options ) => window.__explainer.measure( options ), { seconds: Number( flags.seconds ?? 4 ), rounds: Number( flags.rounds ?? 2 ) } ) } );

	} finally {

		await browser.close();

	}

}

// the diagrams read their numbers from this file, so it is kept with the sources
for ( const result of results ) result.assets = assets( result.scene );

fs.writeFileSync( file, JSON.stringify( results, null, '\t' ) + '\n' );

const ms = ( fps ) => ( 1000 / fps ).toFixed( 1 ), fixed = ( value, digits = 1 ) => value.toFixed( digits );

const rows = [
	[ 'Bake, first: unwrap, BVH, light map, probes (s)', ( r ) => fixed( r.bake.firstSeconds ) ],
	[ 'Bake again: light map, probes (s)', ( r ) => fixed( r.bake.againSeconds ) ],
	[ 'Probe grid alone (s)', ( r ) => fixed( r.bake.gridSeconds, 2 ) ],
	[ 'Reflection probes alone (s)', ( r ) => fixed( r.bake.reflectionSeconds, 2 ) ],
	[ 'GPU memory at the peak of the bake (MB)', ( r ) => fixed( r.bake.peakMB, 0 ) ],
	[ 'Light map, Ultra HDR JPEG (MB)', ( r ) => fixed( r.delivered.lightMapMB, 2 ) ],
	[ 'Light probes (KB)', ( r ) => `${ fixed( r.delivered.gridKB, 0 ) } (${ r.delivered.gridProbes.join( ' × ' ) })` ],
	[ 'Reflection probes, Ultra HDR JPEG (MB)', ( r ) => `${ fixed( r.delivered.reflectionMB, 2 ) } (${ r.delivered.reflectionProbes })` ],
	[ 'Total baked lighting delivered (MB)', ( r ) => fixed( r.delivered.totalMB, 2 ) ],
	[ 'glTF model (MB)', ( r ) => fixed( r.assets.modelMB, 2 ) ],
	[ 'MaterialX materials (KB)', ( r ) => `${ fixed( r.assets.materialsKB, 0 ) } (${ r.assets.materials })` ],
	[ 'Model, materials and baked lighting (MB)', ( r ) => fixed( r.assets.modelMB + r.assets.materialsKB / 1024 + r.delivered.totalMB, 2 ) ],
	[ 'Baked layers on the GPU (MB)', ( r ) => fixed( r.runtime.layersMB, 0 ) ],
	[ 'Frame, direct light only, TAAU 0.75 (ms)', ( r ) => ms( r.fps.direct ) ],
	[ 'Frame, with the light map (ms)', ( r ) => ms( r.fps.lightMap ) ],
	[ 'Frame, with the light probes (ms)', ( r ) => ms( r.fps.lightProbes ) ],
	[ 'Frame, all layers, TAAU 0.75 (ms)', ( r ) => ms( r.fps.all ) ],
	[ 'Frame, all layers, full resolution (ms)', ( r ) => ms( r.fps.allNative ) ]
];

console.log( `${ results[ 0 ].adapter }, ${ results[ 0 ].viewport.join( ' × ' ) }\n` );
console.log( `| Measure | ${ results.map( ( r ) => r.scene ).join( ' | ' ) } |\n| --- | ${ results.map( () => '---' ).join( ' | ' ) } |` );

for ( const [ name, value ] of rows ) console.log( `| ${ name } | ${ results.map( value ).join( ' | ' ) } |` );
