// Generates the scratch voiceover of a video: node tools/vo.js <video>
// Writes <out>/<video>/audio/<segment>.wav for the segments whose text changed, and durations.json.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { out, parseArgs, root } from './lib.js';

/**
 * Generates the voiceover of the segments whose text changed and measures all of them.
 *
 * @param {string} video - The name of the video.
 * @return {Object<string,number>} The duration of the audio of each segment in seconds.
 */
export function vo( video ) {

	const script = JSON.parse( fs.readFileSync( path.join( root, video, 'script.json' ), 'utf8' ) );
	const directory = path.join( out, video, 'audio' ), durations = {};

	fs.mkdirSync( directory, { recursive: true } );

	for ( const { id, text } of script.segments ) {

		if ( ! text ) continue;

		const file = path.join( directory, id + '.wav' ), keyFile = path.join( directory, id + '.key' );
		const key = crypto.createHash( 'sha256' ).update( JSON.stringify( [ text, script.voice, script.rate ] ) ).digest( 'hex' );

		// a recorded voiceover replaces the wav and keeps the key

		if ( ! fs.existsSync( file ) || ! fs.existsSync( keyFile ) || fs.readFileSync( keyFile, 'utf8' ) !== key ) {

			execFileSync( 'say', [ '-v', script.voice ?? 'Samantha', '-r', String( script.rate ?? 175 ), '-o', file, '--data-format=LEI16@48000', text ] );
			fs.writeFileSync( keyFile, key );
			console.log( `${ video }/${ id }: voiceover generated` );

		}

		durations[ id ] = Number( execFileSync( 'ffprobe', [ '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file ], { encoding: 'utf8' } ) );

	}

	fs.writeFileSync( path.join( directory, 'durations.json' ), JSON.stringify( durations, null, '\t' ) );

	return durations;

}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) vo( parseArgs().args[ 0 ] );
