// Generates the HyperFrames project of one short from its segment of script.json, its diagram and its timed voiceover:
// node tools/edit.js <short> [--draft]. Nothing is timed by hand.

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { Timeline } from '../shared/timeline.js';
import { esc, setTheme } from '../shared/draw.js';
import { capture } from './capture.js';
import { loadScript, modes, out, parseArgs, root, timing } from './lib.js';

const LEAD = 0.1; // seconds before the first word
const COVER = 1.8; // seconds the cover is shown
const TAIL = 1.6; // seconds of the end card, after the last word

// The most characters of a caption, by how the theme sets them.
const LIMIT = { plate: 28, karaoke: 28, pop: 13 };

// Breaks a voiceover into captions, each from the start of its first word to the start of the next caption.
function captions( text, words, spoken, limit ) {

	const groups = [];
	let group = null;

	for ( const [ index, time ] of words ) {

		const word = text.slice( index ).match( /\S+/ )[ 0 ];

		if ( group !== null && ( group.text.length + 1 + word.length > limit || /[.!?:]$/.test( group.text ) ) ) {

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
		this.clips = [];

	}

	// Adds SVG to the frame. Later parts are drawn over earlier ones.
	add( ...svg ) {

		this.parts.push( svg.flat( Infinity ).join( '' ) );

	}

	// Shows scenes/<name>.js, a three.js scene on a transparent ground, over the diagram: in `rect` ([ x, y, width, height ] of the
	// frame, even numbers) from `at` for `duration` seconds, fading in and out. The scene gets the time of the clip, from 0.
	video( name, { at, duration, rect, fade = 0.25 } ) {

		const id = `clip${ this.clips.length }`;

		this.clips.push( { id, name, at, duration, rect } );

		if ( at > 0 ) this.tl.fromTo( '#' + id, { opacity: 0 }, { opacity: 1, duration: fade }, at );
		if ( at + duration < this.duration ) this.tl.to( '#' + id, { opacity: 0, duration: fade }, at + duration - fade );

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

	const theme = setTheme( short.style ), { spoken, words } = timing( short );
	const tl = new Timeline( width / 1080 ), diagram = new Diagram( short, tl, words, spoken ), { duration, end } = diagram;
	const file = path.join( root, 'diagrams', id + '.js' );

	// a diagram that changed is loaded again by a tool that stays open
	( await import( pathToFileURL( file ).href + '?' + fs.statSync( file ).mtimeMs ) ).default( diagram );

	const clip = ( name, start, length, z ) => `id="${ name }" class="clip overlay" data-start="${ start.toFixed( 3 ) }" data-duration="${ length.toFixed( 3 ) }" data-track-index="${ z }" style="z-index: ${ z }"`;
	const kicker = esc( short.category ), lines = short.title.map( esc );

	// a long line of the title is set smaller, so that it does not wrap
	const longest = Math.max( ...short.title.map( ( line ) => line.length ) ), shrink = longest > 14 ? ` style="font-size: ${ ( 6.75 * 14 / longest ).toFixed( 2 ) }rem"` : '';

	// the three.js clips of the diagram, captured when they changed. Their keys are in the project, so that it is rendered again with them.
	const videos = [];

	for ( const { id, name, at, duration: length, rect: [ x, y, w, h ] } of diagram.clips ) {

		const key = await capture( name, { width: w, height: h, duration: length, theme: short.style } );

		videos.push( `<video id="${ id }" class="clip" src="clips/${ name }.webm" data-key="${ key }" data-start="${ at.toFixed( 3 ) }" data-duration="${ length.toFixed( 3 ) }" data-media-start="0" data-track-index="${ 10 + videos.length }" style="position: absolute; z-index: 1; left: ${ x / 10.8 }%; top: ${ y / 19.2 }%; width: ${ w / 10.8 }%; height: ${ h / 19.2 }%" muted playsinline></video>` );

	}

	const html = [
		`<div ${ clip( 'diagram', 0, duration, 1 ) }><svg class="dg" viewBox="0 0 1080 1920"><rect class="dg-card" width="1080" height="1920" />${ theme.backdrop ?? '' }\n${ diagram.parts.join( '\n' ) }\n</svg></div>`,
		...videos,
		`<div ${ clip( 'cover', 0, COVER, 3 ) }><div class="cover"><h4>${ kicker }</h4><h1${ shrink }>${ lines.join( '<br />' ) }</h1></div></div>`,
		`<div ${ clip( 'header', COVER - 0.3, duration - COVER + 0.3, 2 ) }><div class="header"><h4>${ kicker }</h4><h2>${ lines.join( ' ' ) }</h2></div></div>`,
		`<div ${ clip( 'end', end, TAIL, 4 ) }><div class="end"><h3>${ esc( short.takeaway ) }</h3><br /><p>${ esc( script.brand ) }</p></div></div>`,
	];

	tl.to( '#cover .cover', { opacity: 0, duration: 0.3 }, COVER - 0.3 );
	tl.fromTo( '#header .header', { opacity: 0 }, { opacity: 1, duration: 0.3 }, COVER - 0.3 );
	tl.fromTo( '#end .end', { opacity: 0, y: 24 * tl.scale }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, end );

	if ( fs.existsSync( path.join( out, 'audio', id + '.wav' ) ) ) html.push( `<audio id="vo" class="clip" src="audio/${ id }.wav" data-start="${ LEAD }" data-duration="${ spoken.toFixed( 3 ) }" data-track-index="20" data-volume="1"></audio>` );

	// the first caption is on the first frame, with the cover

	const groups = captions( short.text, words, spoken, LIMIT[ theme.captions ] );

	groups.forEach( ( group, i ) => {

		const name = `caption${ i }`, start = i === 0 ? 0 : LEAD + group.start, length = LEAD + group.start + group.duration - start;
		let inner = `<span id="${ name }-text">${ esc( group.text ) }</span>`;

		if ( theme.captions === 'karaoke' ) {

			inner = group.words.map( ( { word, time }, j ) => {

				// a word is lit while it is said, and stays bright after it
				tl.set( `#${ name }-w${ j }`, { color: theme.sun }, LEAD + time );
				if ( j + 1 < group.words.length ) tl.set( `#${ name }-w${ j }`, { color: theme.ink }, LEAD + group.words[ j + 1 ].time );

				return `<span id="${ name }-w${ j }">${ esc( word ) }</span>`;

			} ).join( ' ' );

		}

		if ( theme.captions === 'pop' && i > 0 ) tl.fromTo( `#${ name }-text`, { scale: 0.75 }, { scale: 1, duration: 0.12, ease: 'back.out( 2.5 )' }, start );

		html.push( `<div ${ clip( name, start, length, 5 ) } data-track-kind="captions"><div class="caption ${ theme.captions }"><div>${ inner }</div></div></div>` );

	} );

	const target = path.join( out, 'edit', mode, id );

	fs.rmSync( target, { recursive: true, force: true } );
	fs.mkdirSync( target, { recursive: true } );

	// HyperFrames wants its media inside the project, so the audio is linked into it
	fs.mkdirSync( path.join( out, 'audio' ), { recursive: true } );
	fs.symlinkSync( path.join( out, 'audio' ), path.join( target, 'audio' ) );
	fs.mkdirSync( path.join( out, 'clips' ), { recursive: true } );
	fs.symlinkSync( path.join( out, 'clips' ), path.join( target, 'clips' ) );

	const vars = { ground: theme.ground, panel: theme.panel, ink: theme.ink, dim: theme.dim, sun: theme.sun, font: theme.font, head: theme.head, mono: theme.mono, 'cap-bg': theme.capBg, 'cap-fg': theme.capFg };

	fs.writeFileSync( path.join( target, 'index.html' ), `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${ width }, height=${ height }" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
html, body { width: ${ width }px; height: ${ height }px; font-size: ${ width / 67.5 }px; }
:root { ${ Object.entries( vars ).filter( ( [ , value ] ) => value !== undefined ).map( ( [ key, value ] ) => `--${ key }: ${ value };` ).join( ' ' ) } }
${ fs.readFileSync( path.join( root, 'shared', 'shorts.css' ), 'utf8' ) }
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
