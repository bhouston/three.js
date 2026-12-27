// Builds the video: node tools/build.js [--draft] [--say] [--force] [--script short]
// Writes <out>/out/draft.mp4 (960 by 540, 15 frames per second) or final.mp4 (1920 by 1080, 30).
//
// The clips of shots.js are captured first, from the checkouts of the README, when they are stale.
// The video is rendered in three layers that are then laid over each other: the picture with the voiceover,
// the captions and the mark in the corner. A layer is rendered again only when it changed, so new captions
// or another mark do not render the picture again. The layers stay in <out>/out/<mode>/, with captions.srt.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { shots } from '../shots.js';
import { capture } from './capture.js';
import { edit } from './edit.js';
import { loadScript, modes, out, parseArgs, root, variant } from './lib.js';
import { vo } from './vo.js';

const { flags } = parseArgs();
const draft = flags.draft === true, mode = draft ? 'draft' : 'final', { fps, quality } = modes[ mode ];
const layers = path.join( out, 'out', variant + mode );

await vo( { say: flags.say === true } );

// a script that names its shots needs no others
for ( const name of loadScript().shots ?? Object.keys( shots ) ) await capture( name );

fs.mkdirSync( layers, { recursive: true } );

const files = {};
let duration = 0, captions = [];

for ( const layer of [ 'picture', 'captions', 'brand' ] ) {

	const result = await edit( { draft, layer } );
	const file = files[ layer ] = path.join( layers, layer + ( layer === 'picture' ? '.mp4' : '.mov' ) ), keyFile = path.join( layers, layer + '.key' );

	( { duration, captions } = result );

	// a layer depends on its project and, for the picture, on the voiceover

	const hash = crypto.createHash( 'sha256' ).update( fs.readFileSync( path.join( result.project, 'index.html' ) ) );

	if ( layer === 'picture' ) for ( const directory of [ path.join( out, 'audio' ), path.join( out, 'clips' ) ] ) for ( const name of fs.readdirSync( directory ).sort() ) if ( name.endsWith( '.key' ) ) hash.update( fs.readFileSync( path.join( directory, name ) ) );

	const key = hash.digest( 'hex' );

	if ( flags.force !== true && fs.existsSync( file ) && fs.existsSync( keyFile ) && fs.readFileSync( keyFile, 'utf8' ) === key ) {

		console.log( `${ layer }: up to date` );
		continue;

	}

	fs.rmSync( keyFile, { force: true } );

	execFileSync( path.join( root, 'node_modules/.bin/hyperframes' ), [ 'render', result.project, '--output', file, '--quality', quality, '--fps', String( fps ), ...( layer === 'picture' ? [] : [ '--format', 'mov' ] ), '--quiet' ], { stdio: 'inherit', env: { ...process.env, DO_NOT_TRACK: '1' } } );

	// it leaves out media it cannot read with no more than a warning

	if ( layer === 'picture' && ! execFileSync( 'ffprobe', [ '-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', file ], { encoding: 'utf8' } ).includes( 'audio' ) ) throw new Error( 'The picture has no sound: its media was not read.' );

	fs.writeFileSync( keyFile, key );

}

// the captions as a file too, for a player or a site that shows its own

const stamp = ( seconds ) => new Date( seconds * 1000 ).toISOString().slice( 11, 23 ).replace( '.', ',' );

fs.writeFileSync( path.join( layers, 'captions.srt' ), captions.map( ( { text, start, duration }, i ) => `${ i + 1 }\n${ stamp( start ) } --> ${ stamp( start + duration ) }\n${ text }\n` ).join( '\n' ) );

const target = path.join( out, 'out', variant + mode + '.mp4' );

execFileSync( 'ffmpeg', [
	'-v', 'error', '-y',
	'-i', files.picture, '-i', files.captions, '-stream_loop', '-1', '-i', files.brand,
	'-filter_complex', '[0:v][1:v]overlay=eof_action=pass[a];[a][2:v]overlay[v]',
	'-map', '[v]', '-map', '0:a?', '-c:a', 'copy', '-c:v', 'libx264', '-crf', draft ? '23' : '16', '-pix_fmt', 'yuv420p', '-r', String( fps ), '-t', duration.toFixed( 3 ),
	target,
], { stdio: 'inherit' } );

console.log( `${ target } (${ ( duration / 60 ).toFixed( 1 ) } min)` );
