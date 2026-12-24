// Captures a shot of an example to a clip: node tools/capture.js <video>/shots/<name>.json [--draft] [--force]
// The shot JSON is described in docs/pipeline.md.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { encoder, git, openPage, out, parseArgs, readPixels, repo, root, sizes, withGPULock } from './lib.js';

const eases = {
	linear: ( t ) => t,
	in: ( t ) => t * t,
	out: ( t ) => t * ( 2 - t ),
	inOut: ( t ) => t * t * ( 3 - 2 * t )
};

const mix = ( a, b, t ) => Array.isArray( a ) ? a.map( ( value, i ) => mix( value, b[ i ], t ) ) : a + ( b - a ) * t;

// The value of a track at a frame. A track is one state for the whole clip or keyframes sorted by frame.
function sample( track, frame, resolve ) {

	const keys = ( Array.isArray( track ) ? track : [ track ] ).map( ( key ) => resolve( typeof key === 'string' ? { frame: 0, shot: key, state: key } : key ) );

	let i = keys.findIndex( ( key ) => key.frame > frame );
	if ( i === - 1 ) i = keys.length;
	if ( i === 0 || i === keys.length ) return keys[ Math.max( i - 1, 0 ) ];

	const a = keys[ i - 1 ], b = keys[ i ], t = eases[ b.ease ?? 'linear' ]( ( frame - a.frame ) / ( b.frame - a.frame ) );
	const result = {};

	for ( const name in a ) if ( name !== 'frame' && name !== 'ease' ) result[ name ] = mix( a[ name ], b[ name ], t );

	return result;

}

// The hash of everything a clip depends on: the shot, the resolution and the three.js sources the page loads.
function cacheKey( shot, mode ) {

	const hash = crypto.createHash( 'sha256' );
	// keyed on the base of the branch, not HEAD, so a commit keeps the clips; the other methods' sources are left out
	const base = git( 'merge-base', 'HEAD', 'bhouston/realtime-gi-3' ).trim();
	const own = { surfels: 'surfels/**', cards: 'Card*', vxgi: 'vxgi/**', surface: 'surf*/**' };
	const others = Object.keys( own ).filter( ( name ) => ! shot.page.includes( name ) && ! ( name === 'surfels' && shot.page.includes( 'surface' ) ) ).map( ( name ) => `:(exclude,glob)examples/jsm/lighting/${ own[ name ] }` );
	const paths = [ '--', 'src', 'examples/jsm', `examples/${ shot.page }.html`, ...others ];
	const files = [ ...new Set( ( git( 'diff', '--name-only', base, ...paths ) + '\n' + git( 'ls-files', '-o', '--exclude-standard', ...paths ) ).split( '\n' ).filter( Boolean ) ) ];

	hash.update( JSON.stringify( shot ) + mode + base );

	for ( const file of files.sort() ) {

		hash.update( file );
		if ( fs.existsSync( path.join( repo, file ) ) ) hash.update( fs.readFileSync( path.join( repo, file ) ) );

	}

	return hash.digest( 'hex' );

}

/**
 * Captures a shot unless its clip is up to date.
 *
 * @param {string} file - The shot JSON, at <video>/shots/<name>.json.
 * @param {Object} [options] - `draft` captures at 960 by 540, `force` ignores the cache.
 * @return {Promise<boolean>} Whether the clip was captured.
 */
export async function capture( file, { draft = false, force = false } = {} ) {

	file = path.resolve( file );

	const shot = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	const mode = draft ? 'draft' : 'final', [ width, height ] = sizes[ mode ];
	const video = path.basename( path.dirname( path.dirname( file ) ) ), name = path.basename( file, '.json' );
	const base = path.join( out, video, 'clips', mode, name );
	const key = cacheKey( shot, mode );

	if ( ! force && fs.existsSync( base + '.mp4' ) && fs.existsSync( base + '.key' ) && fs.readFileSync( base + '.key', 'utf8' ) === key ) {

		console.log( `${ video }/${ name } (${ mode }): up to date` );
		return false;

	}

	fs.mkdirSync( path.dirname( base ), { recursive: true } );
	fs.rmSync( base + '.key', { force: true } );
	fs.rmSync( base + '.anchors.json', { force: true } );

	await withGPULock( async () => {

		const loadStart = Date.now();
		const { browser, page, adapter } = await openPage( shot.page, width, height, { view: shot.view ?? 'final' } );

		try {

			const { shots, suns } = await page.evaluate( () => ( { shots: window.__explainer.shots, suns: window.__explainer.suns } ) );

			const camera = ( { shot, ...key } ) => ( { near: 0.1, ...shots[ shot ], ...key } );
			const sun = ( { state = 'noon', ...key } ) => ( { ...suns[ state ], ...key } );
			const stateAt = ( frame ) => ( {
				camera: sample( shot.camera ?? 'A', frame, camera ),
				sun: sample( shot.sun ?? 'noon', frame, sun ),
				// further properties of the contract, as keyframes of a `value`
				tracks: Object.fromEntries( Object.entries( shot.tracks ?? {} ).map( ( [ name, track ] ) => [ name, sample( track, frame, ( key ) => key ).value ] ) ),
				events: ( shot.events ?? [] ).filter( ( event ) => event.frame === frame )
			} );

			// applies the state of a frame and renders it

			const render = ( state, frames ) => page.evaluate( async ( { camera, sun, events, tracks }, frames, [ width, height ] ) => {

				const explainer = window.__explainer;

				explainer.setCamera( camera );
				explainer.sunElevationDeg = sun.elevation;
				explainer.sunAzimuthDeg = sun.azimuth;
				explainer.exposure = sun.exposure;
				Object.assign( explainer, tracks );

				for ( const event of events ) {

					if ( event.view !== undefined ) explainer.view = event.view;
					if ( event.freezeGI !== undefined ) explainer.freezeGI = event.freezeGI;
					if ( event.pickPixel !== undefined ) explainer.pickPixel( event.pickPixel[ 0 ] * width, event.pickPixel[ 1 ] * height );
					if ( event.resetHistory === true ) explainer.resetHistory();
					if ( event.set !== undefined ) Object.assign( explainer, event.set );

				}

				await explainer.step( frames );

				return explainer.anchors;

			}, state, frames, [ width, height ] );

			await page.evaluate( ( anchors, set, rays ) => {

				for ( const name in anchors ) window.__explainer.addAnchor( name, anchors[ name ] );

				// properties of the contract the clip starts with, before the warm-up
				Object.assign( window.__explainer, set );
				if ( rays !== null ) window.__explainer.setRays( ...rays );

			}, shot.anchors ?? {}, shot.set ?? {}, shot.rays ?? null );

			// the caches settle on the first frame before the recording starts

			if ( ( shot.warmup ?? 0 ) > 0 ) await render( { ...stateAt( 0 ), events: [] }, shot.warmup );

			const ffmpeg = encoder( [
				'-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${ width }x${ height }`, '-r', '30', '-i', '-',
				'-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-g', '30', '-pix_fmt', 'yuv420p',
				'-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', base + '.mp4'
			] );

			const anchors = {}, recordStart = Date.now();

			for ( let frame = 0; frame < shot.frames; frame ++ ) {

				const positions = await render( stateAt( frame ), 1 );

				for ( const name in positions ) ( anchors[ name ] ??= [] ).push( positions[ name ] );

				await ffmpeg.write( await readPixels( page ) );

			}

			await ffmpeg.end();

			const seconds = ( Date.now() - recordStart ) / 1000;

			if ( Object.keys( anchors ).length > 0 ) fs.writeFileSync( base + '.anchors.json', JSON.stringify( { fps: 30, frames: shot.frames, anchors } ) );
			fs.writeFileSync( base + '.key', key );

			console.log( `${ video }/${ name } (${ mode }, ${ adapter }): ${ shot.frames } frames in ${ seconds.toFixed( 1 ) } s, ${ ( shot.frames / seconds ).toFixed( 1 ) } frames per second, after ${ ( ( recordStart - loadStart ) / 1000 ).toFixed( 1 ) } s of loading and warm-up` );

		} finally {

			await browser.close();

		}

	} );

	return true;

}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {

	const { flags, args } = parseArgs();

	if ( args.length === 0 ) {

		console.error( `Usage: node tools/capture.js <video>/shots/<name>.json [--draft] [--force]   (run in ${ root })` );
		process.exit( 1 );

	}

	for ( const file of args ) await capture( file, { draft: flags.draft === true, force: flags.force === true } );

}
