// Builds the shorts: node tools/build.js [<short> ...] [--draft] [--say] [--force]
// Writes <out>/out/<short>.mp4 (1080 by 1920, 30 frames per second, H.264 and AAC) and <short>.srt,
// or <out>/out/draft/<short>.mp4 at half of the size and of the frames. Every short of script.json by default.
// A short is rendered again only when its project or its voiceover changed.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { edit } from './edit.js';
import { loadScript, modes, out, parseArgs, root } from './lib.js';
import { vo } from './vo.js';

const LIMIT = 30; // seconds a short may last

const { flags, args } = parseArgs();
const draft = flags.draft === true, { fps, quality } = modes[ draft ? 'draft' : 'final' ];
const folder = path.join( out, 'out', draft ? 'draft' : '' );
const stamp = ( seconds ) => new Date( seconds * 1000 ).toISOString().slice( 11, 23 ).replace( '.', ',' );

await vo( { say: flags.say === true } );

fs.mkdirSync( folder, { recursive: true } );

for ( const id of args.length > 0 ? args : loadScript().segments.map( ( segment ) => segment.id ) ) {

	const { project, duration, captions } = await edit( id, { draft } );
	const target = path.join( folder, id + '.mp4' ), keyFile = path.join( project, '..', id + '.key' ), audioKey = path.join( out, 'audio', id + '.key' );

	if ( duration > LIMIT ) console.warn( `${ id }: ${ duration.toFixed( 1 ) } s is over ${ LIMIT } s.` );

	const hash = crypto.createHash( 'sha256' ).update( fs.readFileSync( path.join( project, 'index.html' ) ) );
	if ( fs.existsSync( audioKey ) ) hash.update( fs.readFileSync( audioKey ) );
	const key = hash.digest( 'hex' );

	if ( flags.force !== true && fs.existsSync( target ) && fs.existsSync( keyFile ) && fs.readFileSync( keyFile, 'utf8' ) === key ) {

		console.log( `${ id }: up to date` );
		continue;

	}

	const raw = path.join( project, 'render.mp4' );

	execFileSync( path.join( root, 'node_modules/.bin/hyperframes' ), [ 'render', project, '--output', raw, '--quality', quality, '--fps', String( fps ), '--quiet' ], { stdio: 'inherit', env: { ...process.env, DO_NOT_TRACK: '1' } } );

	// the master the apps take: H.264 in yuv420p, AAC, and the index at the front
	execFileSync( 'ffmpeg', [ '-v', 'error', '-y', '-i', raw, '-c:v', 'libx264', '-crf', draft ? '23' : '16', '-pix_fmt', 'yuv420p', '-r', String( fps ), '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-t', duration.toFixed( 3 ), target ], { stdio: 'inherit' } );

	fs.rmSync( raw );
	fs.writeFileSync( path.join( folder, id + '.srt' ), captions.map( ( { text, start, duration }, i ) => `${ i + 1 }\n${ stamp( start ) } --> ${ stamp( start + duration ) }\n${ text }\n` ).join( '\n' ) );
	fs.writeFileSync( keyFile, key );

	console.log( `${ target } (${ duration.toFixed( 1 ) } s)` );

}
