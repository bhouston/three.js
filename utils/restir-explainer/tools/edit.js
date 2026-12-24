// Generates the HyperFrames project of the video from the script, the diagrams and the timed voiceover:
// node tools/edit.js [--draft] [--only <segment>] [--layer picture|captions|brand]. Nothing is timed by hand.

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import * as components from '../shared/components.js';
import { Timeline } from '../shared/timeline.js';
import { shots } from '../shots.js';
import { C, group, rect, tag, textWidth } from '../shared/draw.js';
import { loadScript, modes, out, parseArgs, root, timing } from './lib.js';

// Keep the white seam visible over bright footage as well as dark scenes.
const seam = ( x, id ) => group( id, [
	rect( x - 7, 0, 14, 1080, { fill: C.ground, opacity: 0.65 } ),
	rect( x - 4, 0, 8, 1080, { fill: '#fff' } ),
] );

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

		if ( line === null ) line = { text: word, start: time };
		else line.text += ' ' + word;

	}

	if ( line !== null ) lines.push( line );

	// a line with no time of its own (its word starts with the next line) would never be cleared: it joins the line before it
	for ( let i = lines.length - 1; i > 0; i -- ) {

		if ( ( lines[ i + 1 ]?.start ?? spoken ) - lines[ i ].start < 0.25 ) lines.splice( i - 1, 2, { text: lines[ i - 1 ].text + ' ' + lines[ i ].text, start: lines[ i - 1 ].start } );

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
	clipTag( name, at, duration, mediaStart, z, speed ) {

		if ( shots[ name ] === undefined ) throw new Error( `${ this.id }: no shot "${ name }" in shots.js.` );

		const rate = speed ?? Math.min( 1, ( shots[ name ].frames / 30 - mediaStart ) / duration );

		if ( rate < 0.5 ) console.warn( `${ this.id }: the clip "${ name }" is stretched to ${ rate.toFixed( 2 ) } of its speed.` );

		return `<video id="${ this.id }-v${ z }" class="clip" src="clips/${ name }.mp4" data-start="${ ( this.start + at ).toFixed( 3 ) }" data-duration="${ duration.toFixed( 3 ) }" data-media-start="${ mediaStart }" data-playback-rate="${ rate.toFixed( 3 ) }" data-track-index="${ z }" style="z-index: ${ z }" muted playsinline></video>`;

	}

	/**
	 * Shows a captured clip under the diagram in `rect` ( [ x, y, w, h ] of the 1920 by 1080 frame, cropped to fill it).
	 * `at` and `duration` are seconds of the segment, `in` is the second of the clip it starts at.
	 */
	video( name, { at = 0, duration = this.duration - at, in: mediaStart = 0, rect: box = [ 0, 0, 1920, 1080 ] } = {} ) {

		const z = this.media.length + 1;

		this.media.push( `<div class="strip" style="z-index: ${ z }; left: ${ box[ 0 ] / 19.2 }%; top: ${ box[ 1 ] / 10.8 }%; width: ${ box[ 2 ] / 19.2 }%; height: ${ box[ 3 ] / 10.8 }%; border-radius: ${ box[ 2 ] === 1920 ? 0 : 0.75 }rem">${ this.clipTag( name, at, duration, mediaStart, z ) }</div>` );

	}

	/**
	 * Clips that fill the frame, each wiped over the one before it from left to right. A clip is { shot, label, fill, at }: its wipe
	 * starts at `at`, in seconds of the segment, and crosses the whole frame in `sweep` seconds. The clips keep the same time, so
	 * shots that share a camera move stay together. `note` is a line at the bottom left, about how the clips were rendered.
	 */
	wipes( clips, { sweep = 1.8, note, sync = true } = {} ) {

		const base = Object.getPrototypeOf( this.tl ), first = clips[ 0 ].at ?? 0;
		const rate = Math.min( 1, ...clips.map( ( { shot } ) => shots[ shot ].frames / 30 / ( this.duration - first ) ) );

		clips.forEach( ( { shot, label, fill = C.ink, at = 0 }, i ) => {

			const n = this.media.length + 1, id = `${ this.id }-wipe${ n }`, next = clips[ i + 1 ];
			const duration = ( next ? next.at + sweep : this.duration ) - at;

			this.media.push( `<div id="${ id }" class="strip wipe" style="z-index: ${ n }; left: 0; top: 0; height: 100%; width: ${ i === 0 ? 100 : 0 }%">${ this.clipTag( shot, at, duration, sync ? + ( ( at - first ) * rate ).toFixed( 3 ) : 0, n, sync ? rate : undefined ) }</div>` );

			const w = label ? textWidth( label, 30 ) + 56 : 0, name = `label${ n }`;

			if ( i > 0 ) {

				base.fromTo( `#${ id }`, { width: '0%' }, { width: '100%', duration: sweep, ease: 'none' }, this.start + at );
				this.add( group( `line${ n }`, seam( 0, `seam${ n }` ), { opacity: 0 } ) );
				this.tl.set( `#line${ n }`, { opacity: 1 }, at ).to( `#line${ n }`, { x: 1920, duration: sweep, ease: 'none' }, at ).set( `#line${ n }`, { opacity: 0 }, at + sweep );

			}

			if ( ! label ) return;

			// a label is at the left while its clip is alone, and at the right while the next clip comes over it
			this.add( tag( 96, 176, label, { id: name, fill } ) );
			if ( i > 0 ) this.tl.show( `#${ name }`, at + sweep * ( 96 + w ) / 1920, { duration: 0.15 } );
			if ( next === undefined ) return;

			this.tl.hide( `#${ name }`, Math.max( at, next.at - 0.1 ), { duration: 0.1 } );
			this.add( tag( 1824, 176, label, { id: name + 'r', anchor: 'end', fill } ) );
			this.tl.show( `#${ name }r`, next.at - 0.1, { duration: 0.15 } ).hide( `#${ name }r`, next.at + sweep * ( 1824 - w ) / 1920 - 0.1, { duration: 0.1 } );

		} );

		if ( note ) this.add( tag( 96, 845, note, { id: 'note', fill: C.dim } ) );

	}

	html() {

		// the ids of a diagram are its own: they are prefixed here, as its selectors are by its timeline
		const body = this.parts.join( '\n' )
			.replace( /\bid="([^"]+)"/g, `id="${ this.id }-$1"` )
			.replace( /url\(#([^)]+)\)/g, `url(#${ this.id }-$1)` )
			.replace( /href="#([^"]+)"/g, `href="#${ this.id }-$1"` );

		return `<svg class="dg" viewBox="0 0 1920 1080">${ this.media.length === 0 ? '<rect class="dg-card" width="1920" height="1080" />' : '' }\n${ body }\n</svg>`;

	}

}

/**
 * Writes a HyperFrames project to <out>/edit/<mode>/, or <out>/preview/<only>/ for a single segment.
 *
 * @param {Object} [options]
 * @param {boolean} [options.draft=false] - 960 by 540.
 * @param {string} [options.only] - The id of the one segment to make a project of.
 * @param {string} [options.layer] - One layer of the video: `picture` (diagrams, cards and voiceover), or `captions` or `brand`, each on a transparent ground. All of them in one by default.
 * @returns {Promise<{project: string, duration: number, starts: Object<string,number>, captions: Array<Object>}>}
 */
export async function edit( { draft = false, only, layer } = {} ) {

	const mode = draft ? 'draft' : 'final', { width, height, fps } = modes[ mode ];
	const target = only ? path.join( out, 'preview', only ) : path.join( out, 'edit', mode, layer ?? 'all' );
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

			for ( const [ i, line ] of captionLines( text, words, spoken ).entries() ) captions.push( { id: `${ id }-caption${ i }`, text: line.text, start: time + line.start, duration: line.duration } );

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

	if ( layer === undefined || layer === 'captions' ) body.push( ...captions.map( ( caption ) => components.caption( caption ) ) );

	fs.rmSync( target, { recursive: true, force: true } );
	fs.mkdirSync( target, { recursive: true } );

	// HyperFrames reads no media outside the project, also not through a symbolic link, so the files are linked into it
	for ( const [ name, source ] of [[ 'audio', path.join( out, 'audio' ) ], [ 'clips', path.join( out, 'clips', mode ) ]] ) {

		fs.mkdirSync( source, { recursive: true } );
		fs.mkdirSync( path.join( target, name ) );
		for ( const file of fs.readdirSync( source ) ) if ( /\.(wav|mp4)$/.test( file ) ) fs.linkSync( path.join( source, file ), path.join( target, name, file ) );

	}

	fs.writeFileSync( path.join( target, 'index.html' ), `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${ width }, height=${ height }" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
html, body { width: ${ width }px; height: ${ height }px; font-size: ${ width / 120 }px; }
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
${ layer === 'captions' || layer === 'brand' ? '' : tl.lines.join( '\n' ) }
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
