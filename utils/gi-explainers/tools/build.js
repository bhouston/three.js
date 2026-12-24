// Builds a video: node tools/build.js <video> [--draft] [--force]
// Voiceover, clips and the render each run again only when their inputs changed.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { capture } from './capture.js';
import { edit } from './edit.js';
import { out, parseArgs, root } from './lib.js';
import { vo } from './vo.js';

const { flags, args } = parseArgs();
const video = args[ 0 ], draft = flags.draft === true, mode = draft ? 'draft' : 'final';

if ( video === undefined ) {

	console.error( 'Usage: node tools/build.js <video> [--draft] [--force]' );
	process.exit( 1 );

}

await vo( video );

const shots = path.join( root, video, 'shots' );

for ( const file of fs.readdirSync( shots ).filter( ( file ) => file.endsWith( '.json' ) ) ) await capture( path.join( shots, file ), { draft, force: flags.force === true } );

const project = edit( video, draft );

// the render depends on the project and on the keys of the clips and the voiceover

const hash = crypto.createHash( 'sha256' );
const inputs = [ project, path.join( out, video, 'clips', mode ), path.join( out, video, 'audio' ) ].flatMap( ( directory ) => fs.readdirSync( directory, { recursive: true } ).map( ( file ) => path.join( directory, file ) ) );

for ( const file of inputs.sort() ) if ( /\.(html|key)$/.test( file ) ) hash.update( file ).update( fs.readFileSync( file ) );

const key = hash.digest( 'hex' ), target = path.join( out, video, 'out', mode + '.mp4' ), keyFile = path.join( out, video, 'out', mode + '.key' );

if ( flags.force !== true && fs.existsSync( target ) && fs.existsSync( keyFile ) && fs.readFileSync( keyFile, 'utf8' ) === key ) {

	console.log( `${ video } (${ mode }): the render is up to date` );

} else {

	fs.mkdirSync( path.dirname( target ), { recursive: true } );
	fs.rmSync( keyFile, { force: true } );

	execFileSync( path.join( root, 'node_modules/.bin/hyperframes' ), [ 'render', project, '--output', target, '--quality', draft ? 'draft' : 'delivery', '--fps', '30', '--quiet', '--no-best-effort' ], { stdio: 'inherit', env: { ...process.env, DO_NOT_TRACK: '1' } } );

	fs.writeFileSync( keyFile, key );

}

console.log( target );
