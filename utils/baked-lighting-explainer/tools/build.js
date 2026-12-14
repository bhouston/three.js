// Builds the video: node tools/build.js [--draft] [--say] [--no-vo] [--force]
// Writes <out>/out/draft.mp4 (960 by 540, 10 frames per second) or final.mp4 (1920 by 1080, 30).
//
// The clips of shots.js are captured first, from the dev server, when they are stale.
// The video is rendered in layers that are then laid over each other: the picture (clips, drawn diagrams and cards),
// the labels over the clips, the captions and the mark in the corner. The voiceover is a track of its own. A layer is
// made again only when it changed, so new captions, a reworded label or another take of a sentence do not render the
// picture again. The layers stay in <out>/out/<mode>/: picture.mp4, labels.mov, captions.mov, brand.mov, voiceover.wav
// and captions.srt, to be laid over each other in another editor too.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { shots } from '../shots.js';
import { capture } from './capture.js';
import { edit } from './edit.js';
import { modes, out, parseArgs, root } from './lib.js';
import { vo } from './vo.js';

const { flags } = parseArgs();
const draft = flags.draft === true, mode = draft ? 'draft' : 'final', { fps, quality } = modes[ mode ];
const layers = path.join( out, 'out', mode );

// --no-vo leaves the voiceover as it is: a new or reworded segment is then silent, timed by the length of its text
if ( flags[ 'no-vo' ] !== true ) await vo( { say: flags.say === true } );

for ( const name of Object.keys( shots ) ) await capture( name, { draft } );

fs.mkdirSync( layers, { recursive: true } );

const files = {};
let duration = 0, captions = [], audio = [];

for ( const layer of [ 'picture', 'labels', 'captions', 'brand' ] ) {

	const result = await edit( { draft, layer } );
	const file = files[ layer ] = path.join( layers, layer + ( layer === 'picture' ? '.mp4' : '.mov' ) ), keyFile = path.join( layers, layer + '.key' );

	( { duration, captions, audio } = result );

	// a layer depends on its project and, for the picture, on the clips

	const hash = crypto.createHash( 'sha256' ).update( fs.readFileSync( path.join( result.project, 'index.html' ) ) );

	if ( layer === 'picture' ) for ( const name of fs.readdirSync( path.join( out, 'clips', mode ) ).sort() ) if ( name.endsWith( '.key' ) ) hash.update( fs.readFileSync( path.join( out, 'clips', mode, name ) ) );

	const key = hash.digest( 'hex' );

	if ( flags.force !== true && fs.existsSync( file ) && fs.existsSync( keyFile ) && fs.readFileSync( keyFile, 'utf8' ) === key ) {

		console.log( `${ layer }: up to date` );
		continue;

	}

	fs.rmSync( keyFile, { force: true } );

	execFileSync( path.join( root, 'node_modules/.bin/hyperframes' ), [ 'render', result.project, '--output', file, '--quality', quality, '--fps', String( fps ), ...( layer === 'picture' ? [] : [ '--format', 'mov' ] ), '--quiet' ], { stdio: 'inherit', env: { ...process.env, DO_NOT_TRACK: '1' } } );

	fs.writeFileSync( keyFile, key );

}

// the captions as a file too, for a player or a site that shows its own

const stamp = ( seconds ) => new Date( seconds * 1000 ).toISOString().slice( 11, 23 ).replace( '.', ',' );

fs.writeFileSync( path.join( layers, 'captions.srt' ), captions.map( ( { text, start, duration }, i ) => `${ i + 1 }\n${ stamp( start ) } --> ${ stamp( start + duration ) }\n${ text }\n` ).join( '\n' ) );

// the voiceover: each segment at its start, in one track

const voiceover = path.join( layers, 'voiceover.wav' );

if ( audio.length > 0 ) {

	execFileSync( 'ffmpeg', [
		'-v', 'error', '-y',
		...audio.flatMap( ( { src } ) => [ '-i', path.join( out, src ) ] ),
		'-filter_complex', audio.map( ( { start }, i ) => `[${ i }:a]adelay=${ Math.round( start * 1000 ) }:all=1[a${ i }]` ).join( ';' ) + ';' + audio.map( ( _, i ) => `[a${ i }]` ).join( '' ) + `amix=inputs=${ audio.length }:normalize=0[a]`,
		'-map', '[a]', '-t', duration.toFixed( 3 ), voiceover,
	], { stdio: 'inherit' } );

} else {

	fs.rmSync( voiceover, { force: true } );

}

const target = path.join( out, 'out', mode + '.mp4' );
const spoken = audio.length > 0;

execFileSync( 'ffmpeg', [
	'-v', 'error', '-y',
	'-i', files.picture, '-i', files.labels, '-i', files.captions, '-stream_loop', '-1', '-i', files.brand, ...( spoken ? [ '-i', voiceover ] : [] ),
	'-filter_complex', '[0:v][1:v]overlay=eof_action=pass[a];[a][2:v]overlay=eof_action=pass[b];[b][3:v]overlay[v]',
	'-map', '[v]', ...( spoken ? [ '-map', '4:a', '-c:a', 'aac', '-b:a', '192k' ] : [] ), '-c:v', 'libx264', '-crf', draft ? '23' : '16', '-pix_fmt', 'yuv420p', '-r', String( fps ), '-t', duration.toFixed( 3 ),
	target,
], { stdio: 'inherit' } );

console.log( `${ target } (${ ( duration / 60 ).toFixed( 1 ) } min)` );
