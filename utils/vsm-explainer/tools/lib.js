import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

// The sources are here, in utils/vsm-explainer. Everything a tool writes goes below the output root.
export const root = path.dirname( path.dirname( fileURLToPath( import.meta.url ) ) );
export const out = process.env.VSM_EXPLAINER_OUT ?? path.join( os.homedir(), 'Coding/OpenSource/three.js-explainers/virtual-shadow-maps' );


export function parseArgs( argv = process.argv.slice( 2 ) ) {

	const flags = {}, args = [];

	for ( let i = 0; i < argv.length; i ++ ) {

		if ( ! argv[ i ].startsWith( '--' ) ) args.push( argv[ i ] );
		else if ( i + 1 < argv.length && ! argv[ i + 1 ].startsWith( '--' ) ) flags[ argv[ i ].slice( 2 ) ] = argv[ ++ i ];
		else flags[ argv[ i ].slice( 2 ) ] = true;

	}

	return { flags, args };

}

export function loadScript() {

	return JSON.parse( fs.readFileSync( path.join( root, 'script.json' ), 'utf8' ) );

}

// The start of each word of a text as [ index of its first character, seconds ].
export function wordStarts( text ) {

	return [ ...text.matchAll( /\S+/g ) ].map( ( match ) => match.index );

}
