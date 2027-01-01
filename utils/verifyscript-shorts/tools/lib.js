import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

// The sources are here, in utils/verifyscript-shorts/. Everything a tool writes goes below the output root.
export const root = path.dirname( path.dirname( fileURLToPath( import.meta.url ) ) );
export const out = process.env.VERIFYSCRIPT_VIDEOS_OUT ?? path.join( os.homedir(), 'Coding/OpenSource/three.js-explainers/verifyscript' );

// A short is 9:16. A draft is half of the resolution and half of the frames.
export const modes = {
	draft: { width: 540, height: 960, fps: 15, quality: 'draft' },
	final: { width: 1080, height: 1920, fps: 30, quality: 'high' },
};

// Characters of narration per second, used for a short that has no voiceover yet.
const SCRATCH_RATE = 20;

export function parseArgs( argv = process.argv.slice( 2 ) ) {

	const flags = {}, args = [];

	for ( let i = 0; i < argv.length; i ++ ) {

		if ( ! argv[ i ].startsWith( '--' ) ) args.push( argv[ i ] );
		else if ( i + 1 < argv.length && ! argv[ i + 1 ].startsWith( '--' ) ) flags[ argv[ i ].slice( 2 ) ] = argv[ ++ i ];
		else flags[ argv[ i ].slice( 2 ) ] = true;

	}

	return { flags, args };

}

// script.json: the voice, and one segment per short.
export function loadScript() {

	return JSON.parse( fs.readFileSync( path.join( root, 'script.json' ), 'utf8' ) );

}

// The index of the first character of each word of a text.
export function wordStarts( text ) {

	return [ ...text.matchAll( /\S+/g ) ].map( ( match ) => match.index );

}

/**
 * The timing of a short: the length of its voiceover and when each word of its text starts.
 * Measured from the voiceover when there is one, and estimated from the length of the text otherwise.
 *
 * @param {Object} segment - A short of the script.
 * @return {{spoken: number, words: Array<Array<number>>, measured: boolean}}
 */
export function timing( segment ) {

	const text = segment.text, file = path.join( out, 'audio', segment.id + '.words.json' );

	if ( fs.existsSync( file ) ) {

		const data = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		if ( data.text === text ) return { spoken: data.duration, words: data.words, measured: true };

	}

	return { spoken: text.length / SCRATCH_RATE, words: wordStarts( text ).map( ( index ) => [ index, index / SCRATCH_RATE ] ), measured: false };

}
