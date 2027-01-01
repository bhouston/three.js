// Generates the HyperFrames project of one short from its segment of script.json, its diagram and its timed voiceover:
// node tools/edit.js <short> [--draft]. Nothing is timed by hand.

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { Timeline } from '../shared/timeline.js';
import { esc } from '../shared/draw.js';
import { loadScript, modes, out, parseArgs, root, timing } from './lib.js';

const LEAD = 0.1; // seconds before the first word
const TAIL = 2.2; // seconds the logo stays after the last word
const LIMIT = 28; // the most characters of a caption
const FONT = path.join( root, 'assets/barlow-condensed-900.woff2' ); // the heading font of the site

// Breaks a voiceover into captions, each from the start of its first word to the start of the next caption.
function captions( text, words, spoken ) {

	const groups = [];
	let group = null;

	for ( const [ index, time ] of words ) {

		const word = text.slice( index ).match( /\S+/ )[ 0 ];

		if ( group !== null && ( group.text.length + 1 + word.length > LIMIT || /[.!?:]$/.test( group.text ) ) ) {

			groups.push( group );
			group = null;

		}

		if ( group === null ) group = { text: word, start: time, words: [] };
		else group.text += ' ' + word;

		group.words.push( { word, time } );

	}

	groups.push( group );

	// a caption with no time of its own would never be seen: it joins the one before it
	for ( let i = groups.length - 1; i > 0; i -- ) {

		if ( ( groups[ i + 1 ]?.start ?? spoken ) - groups[ i ].start < 0.25 ) groups.splice( i - 1, 2, { text: groups[ i - 1 ].text + ' ' + groups[ i ].text, start: groups[ i - 1 ].start, words: [ ...groups[ i - 1 ].words, ...groups[ i ].words ] } );

	}

	return groups.map( ( group, i ) => ( { ...group, duration: ( groups[ i + 1 ]?.start ?? spoken ) - group.start } ) );

}

// What a diagram draws into and times against. See the README.
class Diagram {

	constructor( short, tl, words, spoken ) {

		this.id = short.id;
		this.text = short.text;
		this.tl = tl;
		this.words = words;
		this.end = LEAD + spoken; // the last word ends, and the end card starts: the picture of the first frame is back by then
		this.duration = this.end + TAIL;
		this.parts = [];

	}

	// Adds SVG to the frame. Later parts are drawn over earlier ones.
	add( ...svg ) {

		this.parts.push( svg.flat( Infinity ).join( '' ) );

	}

	// The second at which `phrase` of the voiceover starts, plus `shift`.
	cue( phrase, shift = 0 ) {

		const index = this.text.indexOf( phrase );

		if ( index === - 1 ) throw new Error( `${ this.id }: "${ phrase }" is not in the voiceover.` );

		return Math.max( 0, LEAD + this.words.findLast( ( word ) => word[ 0 ] <= index )[ 1 ] + shift );

	}

}

/**
 * Writes the HyperFrames project of a short to <out>/edit/<mode>/<id>/.
 *
 * @param {string} id - The id of a segment of script.json.
 * @param {Object} [options]
 * @param {boolean} [options.draft=false] - 540 by 960 at 15 frames per second.
 * @return {Promise<{project: string, duration: number, captions: Array<Object>}>}
 */
export async function edit( id, { draft = false } = {} ) {

	const mode = draft ? 'draft' : 'final', { width, height, fps } = modes[ mode ];
	const script = loadScript(), short = script.segments.find( ( segment ) => segment.id === id );

	if ( short === undefined ) throw new Error( `No short "${ id }" in script.json.` );

	const { spoken, words } = timing( short ), tl = new Timeline( width / 1080 ), diagram = new Diagram( short, tl, words, spoken ), { duration } = diagram;
	const file = path.join( root, 'diagrams', id + '.js' );

	// a diagram that changed is loaded again by a tool that stays open
	( await import( pathToFileURL( file ).href + '?' + fs.statSync( file ).mtimeMs ) ).default( diagram );

	const ids = diagram.parts.join( '' ).match( /(?<=\sid=")[^"]+/g ), twice = ids.filter( ( name, i ) => ids.indexOf( name ) !== i );

	if ( twice.length > 0 ) throw new Error( `${ id }: more than one element is called ${ twice }.` );

	const clip = ( name, start, length, z ) => `id="${ name }" class="clip overlay" data-start="${ start.toFixed( 3 ) }" data-duration="${ length.toFixed( 3 ) }" data-track-index="${ z }" style="z-index: ${ z }"`;
	const html = [ `<div ${ clip( 'diagram', 0, duration, 1 ) }><svg class="dg" viewBox="0 0 1080 1920">${ diagram.parts.join( '\n' ) }</svg></div>` ];

	if ( fs.existsSync( path.join( out, 'audio', id + '.wav' ) ) ) html.push( `<audio id="vo" class="clip" src="audio/${ id }.wav" data-start="${ LEAD }" data-duration="${ spoken.toFixed( 3 ) }" data-track-index="20" data-volume="1"></audio>` );

	// the first caption is on the first frame, and the end scene says what the last ones would
	const groups = captions( short.text, words, spoken ).filter( ( group ) => LEAD + group.start < ( diagram.captionsEnd ?? duration ) - 0.05 );

	groups.forEach( ( group, i ) => {

		const name = `caption${ i }`, start = i === 0 ? 0 : LEAD + group.start;

		html.push( `<div ${ clip( name, start, LEAD + group.start + group.duration - start, 5 ) } data-track-kind="captions"><div class="caption"><div><span>${ esc( group.text ) }</span></div></div></div>` );

	} );

	const target = path.join( out, 'edit', mode, id );

	fs.rmSync( target, { recursive: true, force: true } );
	fs.mkdirSync( target, { recursive: true } );

	// HyperFrames wants its media inside the project, so the audio is linked into it
	fs.mkdirSync( path.join( out, 'audio' ), { recursive: true } );
	fs.symlinkSync( path.join( out, 'audio' ), path.join( target, 'audio' ) );
	fs.copyFileSync( FONT, path.join( target, 'barlow.woff2' ) );

	fs.writeFileSync( path.join( target, 'index.html' ), `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${ width }, height=${ height }" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
html, body { width: ${ width }px; height: ${ height }px; font-size: ${ width / 67.5 }px; }
${ fs.readFileSync( path.join( root, 'shared', 'video.css' ), 'utf8' ) }
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${ duration.toFixed( 3 ) }" data-width="${ width }" data-height="${ height }" data-fps="${ fps }">
${ html.join( '\n' ) }
</div>
<script>
const tl = gsap.timeline( { paused: true } );
${ tl.lines.join( '\n' ) }
window.__timelines[ 'main' ] = tl;
tl.seek( 0 );
</script>
</body>
</html>
` );

	return { project: target, duration, captions: groups.map( ( group ) => ( { text: group.text, start: LEAD + group.start, duration: group.duration } ) ) };

}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {

	const { flags, args } = parseArgs();
	const { project, duration } = await edit( args[ 0 ], { draft: flags.draft === true } );

	console.log( `${ project } (${ duration.toFixed( 1 ) } s)` );

}
