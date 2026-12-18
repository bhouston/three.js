// Captures shots of page/scene.html to clips: node tools/capture.js [<shot> …] [--draft] [--force] [--still <frames>] [--set <key>=<value>,…]
// Without names, every shot of shots.js. A clip is written to <out>/clips/<mode>/<shot>.mp4 and captured again
// only when its shot, the page or the example changed. --still writes frames to <out>/stills/<shot>-<frame>.png, and --set overrides the query, to scout a camera with a small light map.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { shots } from '../shots.js';
import { encoder, modes, openPage, out, parseArgs, readPixels, root } from './lib.js';

const eases = {
	linear: ( t ) => t,
	in: ( t ) => t * t,
	out: ( t ) => t * ( 2 - t ),
	inOut: ( t ) => t * t * ( 3 - 2 * t )
};

function mix( a, b, t ) {

	if ( Array.isArray( a ) ) return a.map( ( value, i ) => mix( value, b[ i ], t ) );
	if ( typeof a === 'object' ) return Object.fromEntries( Object.keys( a ).map( ( key ) => [ key, mix( a[ key ], b[ key ], t ) ] ) );
	if ( typeof a === 'number' ) return a + ( b - a ) * t;

	return a;

}

// The value of a track at a frame. A track is one value for the whole clip or keyframes { frame, value, ease } sorted by frame.
function sample( track, frame ) {

	if ( ! Array.isArray( track ) || track[ 0 ]?.frame === undefined ) return track;

	const i = track.findIndex( ( key ) => key.frame > frame );

	if ( i === 0 ) return track[ 0 ].value;
	if ( i === - 1 ) return track[ track.length - 1 ].value;

	const a = track[ i - 1 ], b = track[ i ];

	return mix( a.value, b.value, eases[ b.ease ?? 'inOut' ]( ( frame - a.frame ) / ( b.frame - a.frame ) ) );

}

const stateAt = ( shot, frame ) => Object.fromEntries( Object.entries( shot.tracks ?? {} ).map( ( [ name, track ] ) => [ name, sample( track, frame ) ] ) );

// The hash of everything a clip depends on.
function cacheKey( shot, mode ) {

	const hash = crypto.createHash( 'sha256' ).update( JSON.stringify( shot ) + mode );

	for ( const file of [ 'page/scene.html', 'page/driver.js', '../../examples/webgpu_lightmap_baking.html' ] ) hash.update( fs.readFileSync( path.join( root, file ) ) );

	return hash.digest( 'hex' );

}

/**
 * Captures a shot unless its clip is up to date.
 *
 * @param {string} name - A shot of shots.js.
 * @param {Object} [options] - `draft` captures at 960 by 540, `force` ignores the cache, `still` is the frames to write as PNGs, `set` overrides the query.
 * @return {Promise<boolean>} Whether anything was captured.
 */
export async function capture( name, { draft = false, force = false, still, set = {} } = {} ) {

	if ( shots[ name ] === undefined ) throw new Error( `No shot "${ name }". Known: ${ Object.keys( shots ).join( ', ' ) }.` );

	const shot = { ...shots[ name ], query: { ...shots[ name ].query, ...set } };

	const mode = draft ? 'draft' : 'final', { width, height } = modes[ mode ];
	const base = path.join( out, 'clips', mode, name ), key = cacheKey( shot, mode );

	if ( still === undefined && ! force && fs.existsSync( base + '.mp4' ) && fs.existsSync( base + '.key' ) && fs.readFileSync( base + '.key', 'utf8' ) === key ) return false;

	fs.mkdirSync( path.dirname( base ), { recursive: true } );
	fs.mkdirSync( path.join( out, 'stills' ), { recursive: true } );
	fs.rmSync( base + '.key', { force: true } );

	const { browser, page, adapter } = await openPage( width, height, shot.query );

	try {

		const render = ( frame, frames = 1 ) => page.evaluate( async ( state, frames ) => {

			window.__explainer.apply( state );
			await window.__explainer.step( frames );

		}, stateAt( shot, frame ), frames );

		// stills: each frame is rendered after the history has settled on it

		if ( still !== undefined ) {

			for ( const frame of still ) {

				await render( frame, shot.warmup ?? 30 );

				const ffmpeg = encoder( [ '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${ width }x${ height }`, '-i', '-', '-frames:v', '1', path.join( out, 'stills', `${ name }-${ frame }.png` ) ] );
				await ffmpeg.write( await readPixels( page ) );
				await ffmpeg.end();

			}

			console.log( `${ name } (${ mode }, ${ adapter }): stills of ${ still.join( ', ' ) } in ${ path.join( out, 'stills' ) }` );
			return true;

		}

		// the temporal history settles on the first frame before the recording starts
		await render( 0, shot.warmup ?? 30 );

		const ffmpeg = encoder( [
			'-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${ width }x${ height }`, '-r', '30', '-i', '-',
			'-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-g', '30', '-pix_fmt', 'yuv420p',
			'-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', base + '.mp4'
		] );

		const start = Date.now(), count = shot.frames;

		for ( let frame = 0; frame < count; frame ++ ) {

			await render( frame );
			await ffmpeg.write( await readPixels( page ) );

		}

		await ffmpeg.end();

		fs.writeFileSync( base + '.key', key );

		console.log( `${ name } (${ mode }, ${ adapter }): ${ count } frames in ${ ( ( Date.now() - start ) / 1000 ).toFixed( 1 ) } s` );

	} finally {

		await browser.close();

	}

	return true;

}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {

	const { flags, args } = parseArgs();

	// --still 0,90,180 writes those frames as PNGs, --set resolution=256,tv=true overrides the query of the shots
	const still = flags.still === undefined ? undefined : String( flags.still ).split( ',' ).map( Number );
	const set = Object.fromEntries( String( flags.set ?? '' ).split( ',' ).filter( Boolean ).map( ( pair ) => pair.split( '=' ) ) );

	for ( const name of args.length > 0 ? args : Object.keys( shots ) ) await capture( name, { draft: flags.draft === true, force: flags.force === true, still, set } );

}
