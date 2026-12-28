// The voiceover: node tools/vo.js [--say] | node tools/vo.js --import <segment> <audio file>
//
// Writes <out>/audio/<segment>.wav and <segment>.words.json, the time at which each word of the text starts.
// A segment is spoken again only when its text or the voice changed. The voice is ElevenLabs when
// ELEVENLABS_API_KEY is set, in the environment or in <out>/.env. Without a key the stale segments are
// listed in audio/todo.json, to be spoken elsewhere and brought in with --import, or spoken by macOS `say` with --say.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { loadScript, out, parseArgs, wordStarts } from './lib.js';

const MODEL = 'eleven_v4';
const WHISPER = process.env.WHISPER_MODEL ?? path.join( out, 'models', 'ggml-base.en.bin' );

for ( const file of [ path.join( out, '.env' ), path.join( out, '..', '.env' ) ] ) {

	try {

		process.loadEnvFile( file );

	} catch {

		// no .env here: the key is in the environment, in the other file, or there is none

	}

}

const directory = path.join( out, 'audio' );
const hashOf = ( value ) => crypto.createHash( 'sha256' ).update( JSON.stringify( value ) ).digest( 'hex' );
const ffmpeg = ( ...args ) => execFileSync( 'ffmpeg', [ '-v', 'error', '-y', ...args ] );

// The text as it is spoken: `say` of the script maps what is written to how it is pronounced.
function spokenText( script, text ) {

	for ( const [ written, spoken ] of Object.entries( script.say ?? {} ) ) text = text.replaceAll( written, spoken );
	return text;

}

async function speak( text, voiceId, file ) {

	const response = await fetch( `https://api.elevenlabs.io/v1/text-to-speech/${ voiceId }`, {
		method: 'POST',
		headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
		body: JSON.stringify( { text, model_id: MODEL } ),
	} );

	if ( ! response.ok ) throw new Error( `ElevenLabs ${ response.status }: ${ await response.text() }` );

	execFileSync( 'ffmpeg', [ '-v', 'error', '-y', '-i', '-', '-ar', '48000', '-c:a', 'pcm_s16le', file ], { input: Buffer.from( await response.arrayBuffer() ) } );

}

const normalize = ( word ) => word.toLowerCase().replace( /[^a-z0-9]/g, '' );

// When each word of `text` starts in `file`. whisper hears the words and their times; they are matched to the
// written words by their longest common subsequence, and a written word that was not heard as written
// (a number, a name) takes its time from its neighbours.
function alignWords( text, file, duration ) {

	const base = file.replace( /\.wav$/, '.whisper' );

	ffmpeg( '-i', file, '-ar', '16000', '-ac', '1', base + '.wav' );
	execFileSync( 'whisper-cli', [ '-m', WHISPER, '-f', base + '.wav', '-ml', '1', '-sow', '-oj', '-of', base, '-np' ], { stdio: 'ignore' } );

	const heard = JSON.parse( fs.readFileSync( base + '.json', 'utf8' ) ).transcription
		.map( ( { text, offsets } ) => ( { word: normalize( text ), time: offsets.from / 1000 } ) )
		.filter( ( { word } ) => word !== '' );

	fs.rmSync( base + '.wav' );
	fs.rmSync( base + '.json' );

	const starts = wordStarts( text ), written = starts.map( ( index ) => normalize( text.slice( index ).match( /\S+/ )[ 0 ] ) );
	const n = written.length, m = heard.length;
	const table = Array.from( { length: n + 1 }, () => new Uint16Array( m + 1 ) );

	for ( let i = n - 1; i >= 0; i -- ) {

		for ( let j = m - 1; j >= 0; j -- ) {

			table[ i ][ j ] = written[ i ] === heard[ j ].word ? table[ i + 1 ][ j + 1 ] + 1 : Math.max( table[ i + 1 ][ j ], table[ i ][ j + 1 ] );

		}

	}

	const times = new Array( n ).fill( null );

	for ( let i = 0, j = 0; i < n && j < m; ) {

		if ( written[ i ] === heard[ j ].word ) times[ i ++ ] = heard[ j ++ ].time;
		else if ( table[ i + 1 ][ j ] >= table[ i ][ j + 1 ] ) i ++;
		else j ++;

	}

	// the words in between are spread by their position in the text

	const anchors = [[ 0, 0 ], ...starts.map( ( index, i ) => [ index, times[ i ] ] ).filter( ( anchor ) => anchor[ 1 ] !== null ), [ text.length, duration ]];

	return starts.map( ( index, i ) => {

		if ( times[ i ] !== null ) return [ index, times[ i ] ];

		const next = anchors.findIndex( ( anchor ) => anchor[ 0 ] > index ), [ c0, t0 ] = anchors[ next - 1 ], [ c1, t1 ] = anchors[ next ];
		return [ index, + ( t0 + ( t1 - t0 ) * ( index - c0 ) / ( c1 - c0 ) ).toFixed( 3 ) ];

	} );

}

/**
 * Speaks the segments whose text changed and times the words of all of them.
 *
 * @param {Object} [options]
 * @param {boolean} [options.say=false] - Speak with macOS `say` when there is no ElevenLabs key.
 * @returns {Promise<Array<string>>} The ids of the segments that still have no voiceover.
 */
export async function vo( { say = false } = {} ) {

	const script = loadScript(), eleven = process.env.ELEVENLABS_API_KEY !== undefined;
	const speed = script.speed ?? 1, todo = [];

	fs.mkdirSync( directory, { recursive: true } );

	for ( const { id, text } of script.segments ) {

		if ( ! text ) continue;

		const raw = path.join( directory, id + '.raw.wav' ), file = path.join( directory, id + '.wav' );
		const keyFile = path.join( directory, id + '.key' ), wordsFile = path.join( directory, id + '.words.json' );
		const spoken = spokenText( script, text ), key = hashOf( [ spoken, script.voiceId, MODEL ] );

		if ( ! fs.existsSync( raw ) || ! fs.existsSync( keyFile ) || fs.readFileSync( keyFile, 'utf8' ) !== key ) {

			if ( eleven ) await speak( spoken, script.voiceId, raw );
			else if ( say ) execFileSync( 'say', [ '-v', 'Samantha', '-r', '175', '-o', raw, '--data-format=LEI16@48000', spoken ] );
			else {

				todo.push( { id, voiceId: script.voiceId, model: MODEL, text: spoken } );
				continue;

			}

			fs.writeFileSync( keyFile, key );
			console.log( `${ id }: voiceover generated` );

		}

		// the words are timed again when the audio, the text or the speed changed

		const wordsKey = hashOf( [ key, text, speed, fs.statSync( raw ).mtimeMs ] );
		const words = fs.existsSync( wordsFile ) ? JSON.parse( fs.readFileSync( wordsFile, 'utf8' ) ) : {};

		if ( words.key !== wordsKey || ! fs.existsSync( file ) ) {

			ffmpeg( '-i', raw, '-af', `atempo=${ speed }`, file );

			const duration = Number( execFileSync( 'ffprobe', [ '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file ], { encoding: 'utf8' } ) );

			fs.writeFileSync( wordsFile, JSON.stringify( { key: wordsKey, text, duration, words: alignWords( text, file, duration ) } ) );

		}

	}

	fs.writeFileSync( path.join( directory, 'todo.json' ), JSON.stringify( todo, null, '\t' ) );

	if ( todo.length > 0 ) console.warn( `No voiceover yet for: ${ todo.map( ( { id } ) => id ).join( ', ' ) }. Their texts are in ${ path.join( directory, 'todo.json' ) }.` );

	return todo.map( ( { id } ) => id );

}

// Takes a recording of a segment as its voiceover, as long as its text does not change.
function importAudio( id, source ) {

	const script = loadScript(), segment = script.segments.find( ( segment ) => segment.id === id );

	if ( ! segment?.text ) throw new Error( `No segment "${ id }" with a text.` );

	fs.mkdirSync( directory, { recursive: true } );
	ffmpeg( '-i', source, '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', path.join( directory, id + '.raw.wav' ) );
	fs.writeFileSync( path.join( directory, id + '.key' ), hashOf( [ spokenText( script, segment.text ), script.voiceId, MODEL ] ) );

}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {

	const { flags, args } = parseArgs();

	if ( flags.import !== undefined ) importAudio( flags.import, args[ 0 ] );

	await vo( { say: flags.say === true } );

}
