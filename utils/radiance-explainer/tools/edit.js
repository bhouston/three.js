// Generates the HyperFrames project of the video from the script, the diagrams and the timed voiceover:
// node tools/edit.js [--draft] [--only <segment>] [--layer picture|captions|brand]. Nothing is timed by hand.

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import * as components from '../shared/components.js';
import { Timeline } from '../shared/timeline.js';
import { shots } from '../shots.js';
import { BACKDROP, C, FONTS, group, rect, tag } from '../shared/draw.js';
import { loadScript, modes, out, parseArgs, root, timing, variant } from './lib.js';

const AGENDA = 2.5; // seconds an agenda card is shown

// Breaks a voiceover into caption lines, each from the start of its first word to the start of the next line.
function captionLines( text, words, spoken ) {

	const lines = [];
	let line = null;

	for ( const [ index, time ] of words ) {

		const word = text.slice( index ).match( /\S+/ )[ 0 ];

		if ( line !== null && ( line.text.length + word.length > 46 || /[.!?:]$/.test( line.text ) ) ) {

			lines.push( line );
			line = null;

		}

		if ( line === null ) line = { text: word, start: time, words: [] };
		else line.text += ' ' + word;

		line.words.push( { word, time } );

	}

	if ( line !== null ) lines.push( line );

	// a line with no time of its own (its word starts with the next line) would never be cleared: it joins the line before it
	for ( let i = lines.length - 1; i > 0; i -- ) {

		if ( ( lines[ i + 1 ]?.start ?? spoken ) - lines[ i ].start < 0.25 ) lines.splice( i - 1, 2, { text: lines[ i - 1 ].text + ' ' + lines[ i ].text, start: lines[ i - 1 ].start, words: [ ...lines[ i - 1 ].words, ...lines[ i ].words ] } );

	}

	return lines.map( ( line, i ) => ( { ...line, duration: ( lines[ i + 1 ]?.start ?? spoken ) - line.start } ) );

}

// What a diagram draws into and times against. See docs/diagrams.md.
class Diagram {

	constructor( id, tl, text, words, duration, start ) {

		this.id = id;
		this.start = start;
		this.media = [];
		this.tl = tl;
		this.text = text;
		this.words = words;
		this.duration = duration;
		this.parts = [];

	}

	// Adds SVG to the frame. Later parts are drawn over earlier ones.
	add( ...svg ) {

		this.parts.push( svg.flat( Infinity ).join( '' ) );

	}

	// The second of the segment at which `phrase` of its voiceover starts, plus `shift`.
	cue( phrase, shift = 0 ) {

		const index = this.text.indexOf( phrase );

		if ( index === - 1 ) throw new Error( `${ this.id }: "${ phrase }" is not in the voiceover.` );

		return Math.max( 0, this.words.findLast( ( word ) => word[ 0 ] <= index )[ 1 ] + shift );

	}

	// One <video> of a captured clip, from `at` for `duration` seconds of the segment. A slot longer than the clip plays it slower.
	clipTag( name, at, duration, mediaStart, z ) {

		if ( shots[ name ] === undefined ) throw new Error( `${ this.id }: no shot "${ name }" in shots.js.` );

		const rate = Math.min( 1, ( shots[ name ].frames / 30 - mediaStart ) / duration );

		if ( rate < 0.5 ) console.warn( `${ this.id }: the clip "${ name }" is stretched to ${ rate.toFixed( 2 ) } of its speed.` );

		return `<video id="${ this.id }-v${ z }" class="clip" src="clips/${ name }.mp4" data-start="${ ( this.start + at ).toFixed( 3 ) }" data-duration="${ duration.toFixed( 3 ) }" data-media-start="${ mediaStart }" data-playback-rate="${ rate.toFixed( 3 ) }" data-track-index="${ z }" style="z-index: ${ z }" muted playsinline></video>`;

	}

	/**
	 * Shows a captured clip under the diagram in `rect` ( [ x, y, w, h ] of the 1920 by 1080 frame, cropped to fill it).
	 * `at` and `duration` are seconds of the segment, `in` is the second of the clip it starts at.
	 */
	video( name, { at = 0, duration = this.duration - at, in: mediaStart = 0, rect: box } ) {

		const z = this.media.length + 1;

		this.media.push( `<div class="strip" style="z-index: ${ z }; left: ${ box[ 0 ] / 19.2 }%; top: ${ box[ 1 ] / 10.8 }%; width: ${ box[ 2 ] / 19.2 }%; height: ${ box[ 3 ] / 10.8 }%${ box[ 2 ] === 1920 ? '' : '; border-radius: 0.75rem' }">${ this.clipTag( name, at, duration, mediaStart, z ) }</div>` );

	}

	/**
	 * A complete wipe between two clips over the whole frame: `before` alone, then a line crosses from left to right in `sweep`
	 * seconds from `at`, then `after` alone. Both play the same seconds of their shots. `labels` name them, [ before, after ].
	 */
	wipe( before, after, { at, sweep = 1.8, labels } ) {

		const base = Object.getPrototypeOf( this.tl ), box = `${ this.id }-wipe`;

		this.media.push( `<div class="strip" style="z-index: 1; inset: 0">${ this.clipTag( before, 0, this.duration, 0, 1 ) }</div>` );
		this.media.push( `<div id="${ box }" class="strip wipe" style="z-index: 2; left: 0; top: 0; height: 100%; width: 0%">${ this.clipTag( after, 0, this.duration, 0, 2 ) }</div>` );

		base.to( `#${ box }`, { width: '100%', duration: sweep, ease: 'none' }, this.start + at );
		this.seam( at, sweep );

		this.add( tag( 96, 176, labels[ 0 ], { id: 'wipe-before' } ), tag( 96, 176, labels[ 1 ], { id: 'wipe-after', fill: C.good } ) );
		this.tl.to( '#wipe-before', { opacity: 0, duration: 0.15 }, at );
		this.tl.show( '#wipe-after', at + sweep * 0.35, { duration: 0.2 } );

	}

	// The line of a wipe, which crosses the frame from left to right.
	seam( at, sweep ) {

		const id = `seam${ this.seams = ( this.seams ?? 0 ) + 1 }`;

		this.add( group( id, [ rect( - 27, 0, 14, 1080, { fill: C.ground, opacity: 0.65 } ), rect( - 24, 0, 8, 1080, { fill: '#fff' } ) ] ) );
		this.tl.to( `#${ id }`, { x: 1960, duration: sweep * 1960 / 1920, ease: 'none' }, at );

	}

	html() {

		// the ids of a diagram are its own: they are prefixed here, as its selectors are by its timeline
		const body = this.parts.join( '\n' )
			.replace( /\bid="([^"]+)"/g, `id="${ this.id }-$1"` )
			.replace( /url\(#([^)]+)\)/g, `url(#${ this.id }-$1)` )
			.replace( /href="#([^"]+)"/g, `href="#${ this.id }-$1"` );

		return `<svg class="dg" viewBox="0 0 1920 1080">${ this.media.length === 0 ? BACKDROP : '' }\n${ body }\n</svg>`;

	}

}

/**
 * Writes a HyperFrames project to <out>/edit/<mode>/, or <out>/preview/<only>/ for a single segment.
 *
 * @param {Object} [options]
 * @param {boolean} [options.draft=false] - 960 by 540 at 15 frames per second.
 * @param {string} [options.only] - The id of the one segment to make a project of.
 * @param {string} [options.layer] - One layer of the video: `picture` (diagrams, cards and voiceover), or `captions` or `brand`, each on a transparent ground. All of them in one by default.
 * @returns {Promise<{project: string, duration: number, starts: Object<string,number>, captions: Array<Object>}>}
 */
export async function edit( { draft = false, only, layer } = {} ) {

	const mode = draft ? 'draft' : 'final', { width, height, fps } = modes[ mode ];
	const target = only ? path.join( out, 'preview', only ) : path.join( out, 'edit', variant + mode, layer ?? 'all' );
	const script = loadScript();

	if ( only && ! script.segments.some( ( segment ) => segment.id === only ) ) throw new Error( `No segment "${ only }".` );

	// the agenda is the segments that start a section, and each of them is preceded by a card of it

	const sections = script.segments.filter( ( segment ) => segment.section !== undefined ).map( ( segment ) => segment.section );
	const html = [], captions = [], tl = new Timeline( width / 1920 ), starts = {};
	let time = 0, current = - 1, sectionStart = 0;

	const closeSection = () => {

		if ( current >= 0 && time > sectionStart ) html.push( components.section( { id: `section${ current }`, number: current + 1, text: sections[ current ], start: sectionStart, duration: time - sectionStart }, tl ) );

	};

	for ( const segment of script.segments ) {

		const { id, text = '' } = segment, shown = only === undefined || only === id;

		if ( only !== undefined && starts[ only ] !== undefined ) break;

		if ( segment.section !== undefined ) {

			if ( shown ) closeSection();
			current ++;

			if ( only === undefined ) {

				html.push( components.agenda( { id: `${ id }-agenda`, sections, current, start: time, duration: AGENDA }, tl ) );
				time += AGENDA;

			}

			sectionStart = time;

		}

		if ( ! shown ) continue;

		const { spoken, words } = timing( segment );
		const length = Math.max( segment.duration ?? 0, spoken + ( segment.pad ?? 0.5 ) );

		starts[ id ] = time;
		html.push( `\n<!-- ${ id }: ${ time.toFixed( 2 ) } to ${ ( time + length ).toFixed( 2 ) } -->` );

		if ( segment.title !== undefined ) html.push( components.title( { id: `${ id }-title`, ...segment.title, start: time, duration: length }, tl ) );

		if ( text !== '' ) {

			if ( fs.existsSync( path.join( out, 'audio', id + '.wav' ) ) ) html.push( components.audio( { id: `${ id }-vo`, src: `audio/${ id }.wav`, start: time, duration: spoken } ) );

			for ( const [ i, line ] of captionLines( text, words, spoken ).entries() ) captions.push( { id: `${ id }-caption${ i }`, text: line.text, words: line.words.map( ( { word, time: at } ) => ( { word, time: time + at } ) ), start: time + line.start, duration: line.duration } );

		}

		const file = path.join( root, 'diagrams', ( segment.diagram ?? id ) + '.js' );

		if ( fs.existsSync( file ) ) {

			const diagram = new Diagram( id, tl.view( time, id ), text, words, length, time );

			// a diagram that changed is loaded again by a tool that stays open
			( await import( pathToFileURL( file ).href + '?' + fs.statSync( file ).mtimeMs ) ).default( diagram );

			html.push( ...diagram.media );
			html.push( `<div id="${ id }" class="clip overlay" data-start="${ time.toFixed( 3 ) }" data-duration="${ length.toFixed( 3 ) }" data-track-index="8" style="z-index: 8">${ diagram.html() }</div>` );

		} else if ( segment.title === undefined ) {

			console.warn( `${ id }: no diagram, diagrams/${ segment.diagram ?? id }.js is missing.` );

		}

		time += length;

	}

	closeSection();

	// the layers: the captions and the mark can be rendered apart from the picture, to change them without it

	const brand = components.brand( { text: script.brand ?? 'ben3d.ca', duration: layer === 'brand' ? 1 : time } );
	const body = layer === 'captions' ? [] : layer === 'brand' ? [ brand ] : layer === 'picture' ? html : [ ...html, brand ];
	const length = layer === 'brand' ? 1 : time;

	// the layer of the captions has a timeline of its own, without the tweens of the picture
	const timeline = layer === 'captions' || layer === 'brand' ? new Timeline( tl.scale ) : tl;

	if ( layer === undefined || layer === 'captions' ) body.push( ...captions.map( ( caption ) => components.caption( caption, timeline ) ) );

	fs.rmSync( target, { recursive: true, force: true } );
	fs.mkdirSync( target, { recursive: true } );

	// HyperFrames only reads media inside the project and follows no links out of it, so it gets copies (clones, where the disk can)
	for ( const name of [ 'audio', 'clips' ] ) {

		fs.mkdirSync( path.join( out, name ), { recursive: true } );
		fs.cpSync( path.join( out, name ), path.join( target, name ), { recursive: true, mode: fs.constants.COPYFILE_FICLONE, filter: ( file ) => ! /\.(key|json)$|\.raw\.wav$/.test( file ) } );

	}

	fs.writeFileSync( path.join( target, 'index.html' ), `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${ width }, height=${ height }" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
html, body { width: ${ width }px; height: ${ height }px; font-size: ${ width / 120 }px; }
:root { ${ Object.entries( { ...C, ...FONTS } ).map( ( [ key, value ] ) => `--${ key }: ${ value };` ).join( ' ' ) } }
${ fs.readFileSync( path.join( root, 'shared', 'explainer.css' ), 'utf8' ) }
${ layer === 'captions' || layer === 'brand' ? 'html, body { background: transparent; }' : '' }
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${ length.toFixed( 3 ) }" data-width="${ width }" data-height="${ height }" data-fps="${ fps }">
${ body.join( '\n' ) }
</div>
<script>
const tl = gsap.timeline( { paused: true } );
${ timeline.lines.join( '\n' ) }
window.__timelines[ 'main' ] = tl;
tl.seek( 0 );
</script>
</body>
</html>
` );

	return { project: target, duration: time, starts, captions };

}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {

	const { flags } = parseArgs();
	const { project, duration } = await edit( { draft: flags.draft === true, only: flags.only, layer: flags.layer } );

	console.log( `${ project } (${ ( duration / 60 ).toFixed( 1 ) } min)` );

}
