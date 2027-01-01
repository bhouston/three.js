// Captures scenes/<scene>.js, a three.js scene, to a clip with an alpha channel:
// node tools/capture.js <scene> [--size 900x600] [--seconds 4] [--theme ink] [--still 1.5] [--force]
// Writes <out>/clips/<scene>.webm (VP9 with alpha, 30 frames per second), again only when the scene or its size, length or theme changed.
// --still writes the frame of that second to <out>/clips/stills/<scene>-<second>.png instead, over the ground of the theme.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { THEMES as themes } from '../shared/themes.js';
import { openPage, out, parseArgs, root } from './lib.js';

const FPS = 30;

// A scene file and the scene files it imports, so that a clip is captured again when any of them changes.
function sources( file, seen = new Set() ) {

	if ( seen.has( file ) ) return seen;
	seen.add( file );

	for ( const [ , name ] of fs.readFileSync( file, 'utf8' ).matchAll( /from '(\.\/[^']+)'/g ) ) sources( path.join( path.dirname( file ), name ), seen );

	return seen;

}

/**
 * Captures a scene unless its clip is up to date.
 *
 * @param {string} name - A scene of scenes/.
 * @param {Object} options
 * @param {number} options.width - The width of the clip, even.
 * @param {number} options.height - The height of the clip, even.
 * @param {number} options.duration - The seconds of the clip.
 * @param {string} options.theme - The name of the theme whose colors the scene is given.
 * @param {number} [options.still] - The one second to write as a PNG.
 * @param {boolean} [options.force=false] - Ignores the cache.
 * @return {Promise<string>} The key of the clip: it changes when the clip does.
 */
export async function capture( name, { width, height, duration, theme, still, force = false } ) {

	const source = path.join( root, 'scenes', name + '.js' );

	if ( ! fs.existsSync( source ) ) throw new Error( `No scene "${ name }" in scenes/.` );
	if ( width % 2 || height % 2 ) throw new Error( `${ name }: ${ width } by ${ height } is not even.` );

	const base = path.join( out, 'clips', name ), frames = Math.round( duration * FPS );
	const key = crypto.createHash( 'sha256' ).update( JSON.stringify( [ width, height, frames, themes[ theme ] ] ) ).update( [ ...sources( source ) ].map( ( file ) => fs.readFileSync( file, 'utf8' ) ).join( '' ) ).update( fs.readFileSync( path.join( root, 'page/scene.html' ) ) ).digest( 'hex' );

	if ( still === undefined && ! force && fs.existsSync( base + '.webm' ) && fs.existsSync( base + '.key' ) && fs.readFileSync( base + '.key', 'utf8' ) === key ) return key;

	fs.mkdirSync( path.join( out, 'clips', 'stills' ), { recursive: true } );
	fs.rmSync( base + '.key', { force: true } );

	const { page, close, adapter } = await openPage( width, height, { scene: name, duration, theme: JSON.stringify( themes[ theme ] ) } );

	try {

		const input = [ '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${ width }x${ height }`, '-r', String( FPS ), '-i', '-' ];
		const ffmpeg = spawn( 'ffmpeg', [ '-hide_banner', '-loglevel', 'error', '-y', ...( still !== undefined ?
			[ '-f', 'lavfi', '-i', `color=${ themes[ theme ].ground }:s=${ width }x${ height }`, ...input, '-filter_complex', 'overlay=format=auto', '-frames:v', '1', path.join( out, 'clips', 'stills', `${ name }-${ still }.png` ) ] :
			[ ...input, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '18', '-b:v', '0', '-g', '15', '-row-mt', '1', base + '.webm' ] ) ], { stdio: [ 'pipe', 'inherit', 'inherit' ] } );
		const done = new Promise( ( resolve, reject ) => ffmpeg.on( 'close', ( code ) => code === 0 ? resolve() : reject( new Error( `ffmpeg exited with ${ code }.` ) ) ) );

		// renders a frame and returns its pixels as raw RGBA
		const frame = async ( t ) => Buffer.from( await page.evaluate( async ( t ) => {

			window.__explainer.step( t );

			const data = await new Promise( ( resolve ) => {

				const reader = new FileReader();
				reader.onload = () => resolve( reader.result );
				reader.readAsDataURL( new Blob( [ window.__explainer.pixels() ] ) );

			} );

			return data.slice( data.indexOf( ',' ) + 1 );

		}, t ), 'base64' );

		const first = still === undefined ? 0 : Math.round( still * FPS ), count = still === undefined ? frames : 1;

		// pipelines compile and a temporal history settles before the recording starts
		for ( let i = await page.evaluate( () => window.__explainer.warmup ); i > 0; i -- ) await frame( first / FPS );

		for ( let i = first; i < first + count; i ++ ) await new Promise( async ( resolve ) => ffmpeg.stdin.write( await frame( i / FPS ), resolve ) );

		ffmpeg.stdin.end();
		await done;

		if ( still === undefined ) fs.writeFileSync( base + '.key', key );

		console.log( still === undefined ? `${ base }.webm (${ count } frames, ${ adapter })` : path.join( out, 'clips', 'stills', `${ name }-${ still }.png` ) );

	} finally {

		await close();

	}

	return key;

}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {

	const { flags, args } = parseArgs();
	const [ width, height ] = ( flags.size ?? '900x600' ).split( 'x' ).map( Number );

	await capture( args[ 0 ], { width, height, duration: Number( flags.seconds ?? 4 ), theme: flags.theme ?? 'ink', still: flags.still === undefined ? undefined : Number( flags.still ), force: flags.force === true } );

}
