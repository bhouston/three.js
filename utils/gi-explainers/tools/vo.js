// Generates the voiceover of a video: node tools/vo.js <video>
// Writes <out>/<video>/audio/<segment>.wav for the segments whose text changed, and durations.json.
// The voice is ElevenLabs when ELEVENLABS_API_KEY is set, in the environment or in <out>/.env, and macOS `say` otherwise.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { out, parseArgs, root } from './lib.js';

const MODEL = 'eleven_v4', VOICE = 'JBFqnCBsd6RMkjVDRZzb'; // George

try {

	process.loadEnvFile( path.join( out, '.env' ) );

} catch {}

// Speaks a text with ElevenLabs and writes it as it comes, as a 48 kHz wav.
async function speak( text, voiceId, file ) {

	const response = await fetch( `https://api.elevenlabs.io/v1/text-to-speech/${ voiceId }`, {
		method: 'POST',
		headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
		body: JSON.stringify( { text, model_id: MODEL } )
	} );

	if ( ! response.ok ) throw new Error( `ElevenLabs ${ response.status }: ${ await response.text() }` );

	execFileSync( 'ffmpeg', [ '-v', 'error', '-y', '-i', '-', '-ar', '48000', '-c:a', 'pcm_s16le', file ], { input: Buffer.from( await response.arrayBuffer() ) } );

}

/**
 * Generates the voiceover of the segments whose text changed and measures all of them.
 *
 * @param {string} video - The name of the video.
 * @return {Promise<Object<string,number>>} The duration of the audio of each segment in seconds.
 */
export async function vo( video ) {

	const script = JSON.parse( fs.readFileSync( path.join( root, video, 'script.json' ), 'utf8' ) );
	const directory = path.join( out, video, 'audio' ), durations = {};

	const eleven = process.env.ELEVENLABS_API_KEY !== undefined, voiceId = script.voiceId ?? VOICE;

	if ( ! eleven ) console.warn( 'ELEVENLABS_API_KEY is not set: the voiceover is a scratch one from `say`.' );

	fs.mkdirSync( directory, { recursive: true } );

	for ( const { id, text } of script.segments ) {

		if ( ! text ) continue;

		const file = path.join( directory, id + '.wav' ), keyFile = path.join( directory, id + '.key' );
		const key = crypto.createHash( 'sha256' ).update( JSON.stringify( eleven ? [ text, voiceId, MODEL ] : [ text, script.voice, script.rate ] ) ).digest( 'hex' );

		// ElevenLabs is kept as spoken in <segment>.raw.wav, so a change of `speed` does not speak again
		const source = eleven ? path.join( directory, id + '.raw.wav' ) : file;

		// a recorded voiceover replaces the wav and keeps the key

		if ( ! fs.existsSync( source ) || ! fs.existsSync( keyFile ) || fs.readFileSync( keyFile, 'utf8' ) !== key ) {

			if ( eleven ) await speak( text, voiceId, source );
			else execFileSync( 'say', [ '-v', script.voice ?? 'Samantha', '-r', String( script.rate ?? 175 ), '-o', file, '--data-format=LEI16@48000', text ] );
			fs.writeFileSync( keyFile, key );
			console.log( `${ video }/${ id }: voiceover generated` );

		}

		if ( eleven ) execFileSync( 'ffmpeg', [ '-v', 'error', '-y', '-i', source, '-af', `atempo=${ script.speed ?? 1 }`, file ] );

		durations[ id ] = Number( execFileSync( 'ffprobe', [ '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file ], { encoding: 'utf8' } ) );

	}

	fs.writeFileSync( path.join( directory, 'durations.json' ), JSON.stringify( durations, null, '\t' ) );

	return durations;

}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) await vo( parseArgs().args[ 0 ] );
