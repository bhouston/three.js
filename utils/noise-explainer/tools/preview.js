// Stills of one segment, to look at a diagram while writing it:
// node tools/preview.js <segment> [--at 1,4.5,9 | --cues "a phrase|another phrase" | --frames 6] [--final]
// Writes <out>/preview/<segment>/shots/at-<seconds>s.png, at 1280 by 720 unless --final.
// --cues takes phrases of the voiceover and shows the frame 0.6 s after each starts.

import path from 'path';
import { execFileSync } from 'child_process';
import { edit } from './edit.js';
import { loadScript, parseArgs, root, timing } from './lib.js';

const { flags, args } = parseArgs();

if ( args[ 0 ] === undefined ) {

	console.error( 'Usage: node tools/preview.js <segment> [--at 1,4.5,9 | --cues "phrase|phrase" | --frames 6] [--final]' );
	process.exit( 1 );

}

const { project, duration } = await edit( { draft: flags.final !== true, only: args[ 0 ] } );
const shots = path.join( project, 'shots' );

let times = flags.at;

if ( flags.cues !== undefined ) {

	const segment = loadScript().segments.find( ( segment ) => segment.id === args[ 0 ] ), { words } = timing( segment );

	times = flags.cues.split( '|' ).map( ( phrase ) => {

		const index = segment.text.indexOf( phrase );
		if ( index === - 1 ) throw new Error( `"${ phrase }" is not in the voiceover.` );
		return ( words.findLast( ( word ) => word[ 0 ] <= index )[ 1 ] + 0.6 ).toFixed( 2 );

	} ).join( ',' );

}

if ( times === undefined ) {

	const count = Number( flags.frames ?? 6 );
	times = Array.from( { length: count }, ( _, i ) => ( duration * ( i + 0.9 ) / count ).toFixed( 2 ) ).join( ',' );

}

execFileSync( path.join( root, 'node_modules/.bin/hyperframes' ), [ 'snapshot', project, '--at', times, '--no-end', '--keep', '--output', shots ], { stdio: [ 'ignore', 'ignore', 'inherit' ], env: { ...process.env, DO_NOT_TRACK: '1' } } );

console.log( `${ args[ 0 ] }: ${ duration.toFixed( 1 ) } s. Stills at ${ times } s in ${ shots }` );
