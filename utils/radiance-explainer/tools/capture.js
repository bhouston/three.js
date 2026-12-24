// Captures shots of page/scene.html to clips: node tools/capture.js [<shot> …] [--force] [--still <frame>]
// Without names, every shot of shots.js. A clip is written to <out>/clips/<shot>.mp4 and captured again only when its
// shot, the page or the commit of its build changed. --still writes one frame to <out>/stills/<shot>-<frame>.png.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { shots } from '../shots.js';
import { builds, clip, encoder, openPage, out, parseArgs, readPixels, root } from './lib.js';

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

// The hash of everything a clip depends on: the shot, the page and the commit of its build.
export function cacheKey( shot ) {

	const commit = execFileSync( 'git', [ '-C', path.join( builds, shot.query.build ), 'rev-parse', 'HEAD' ] );
	return crypto.createHash( 'sha256' ).update( JSON.stringify( shot ) ).update( fs.readFileSync( path.join( root, 'page/scene.html' ) ) ).update( commit ).digest( 'hex' );

}

/**
 * Captures a shot unless its clip is up to date.
 *
 * @param {string} name - A shot of shots.js.
 * @param {Object} [options] - `force` ignores the cache, `still` is the one frame to write as a PNG.
 * @return {Promise<boolean>} Whether anything was captured.
 */
export async function capture( name, { force = false, still } = {} ) {

	const shot = shots[ name ];

	if ( shot === undefined ) throw new Error( `No shot "${ name }". Known: ${ Object.keys( shots ).join( ', ' ) }.` );

	const { width, height } = clip;
	const base = path.join( out, 'clips', name ), key = cacheKey( shot );

	if ( still === undefined && ! force && fs.existsSync( base + '.mp4' ) && fs.existsSync( base + '.key' ) && fs.readFileSync( base + '.key', 'utf8' ) === key ) return false;

	fs.mkdirSync( path.dirname( base ), { recursive: true } );
	fs.mkdirSync( path.join( out, 'stills' ), { recursive: true } );
	if ( still === undefined ) fs.rmSync( base + '.key', { force: true } ); // a still leaves the clip as it is

	const { page, close, adapter } = await openPage( width, height, shot.query );

	try {

		const render = ( frame, frames = 1 ) => page.evaluate( async ( state, frames ) => {

			window.__explainer.apply( state );
			await window.__explainer.step( frames );

		}, stateAt( shot, frame ), frames );

		const first = still ?? 0, count = still === undefined ? shot.frames : 1;

		const ffmpeg = encoder( still !== undefined ? [ '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${ width }x${ height }`, '-i', '-', '-frames:v', '1', path.join( out, 'stills', `${ name }-${ still }.png` ) ] : [
			'-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${ width }x${ height }`, '-r', '30', '-i', '-',
			'-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-g', '30', '-pix_fmt', 'yuv420p',
			'-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', base + '.mp4'
		] );

		const start = Date.now();

		// what accumulates over time settles before the first frame
		await render( first, shot.warmup );

		for ( let frame = first; frame < first + count; frame ++ ) {

			await render( frame, shot.substeps );
			await ffmpeg.write( await readPixels( page ) );

		}

		await ffmpeg.end();

		if ( still === undefined ) fs.writeFileSync( base + '.key', key );

		console.log( `${ name } (${ adapter }): ${ count } frames in ${ ( ( Date.now() - start ) / 1000 ).toFixed( 1 ) } s` );

	} finally {

		await close();

	}

	return true;

}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {

	const { flags, args } = parseArgs();

	for ( const name of args.length > 0 ? args : Object.keys( shots ) ) await capture( name, { force: flags.force === true, still: flags.still === undefined ? undefined : Number( flags.still ) } );

}
