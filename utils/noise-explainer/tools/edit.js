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

		this.media.push( `<div class="strip" style="z-index: ${ z }; left: ${ box[ 0 ] / 19.2 }%; top: ${ box[ 1 ] / 10.8 }%; width: ${ box[ 2 ] / 19.2 }%; height: ${ box[ 3 ] / 10.8 }%; border-radius: 0.75rem">${ this.clipTag( name, at, duration, mediaStart, z ) }</div>` );

	}

	/**
	 * The frame in two halves, each a wipe between two clips of one shot: `halves` is two of { title, before, after }, shots of shots.js.
	 * `labels` name what is left and right of the lines, [ before, after ]. Both lines move together: they rest on the left, showing
	 * `after`, cross to the right, rest there, showing `before`, and come back, for as long as the slot lasts. The wipe starts with `after`
	 * when `first` is 'after'. With `fixed`, 0 to 1, they stay at that share of a half. A note at the bottom left says how much the
	 * pixels of the clips are enlarged.
	 */
	split( halves, { labels, at = 0, duration = this.duration - at, in: mediaStart = 0, first = 'before', rest = 2, sweep = 1.6, fixed } ) {

		const base = Object.getPrototypeOf( this.tl ), n = this.splits = ( this.splits ?? 0 ) + 1;
		const tagW = ( label ) => textWidth( label, 30 ) + 56, EDGE = 32;

		// the position of the lines, 0 to 1 of a half, as [ time, position ] of straight moves
		const keys = [ [ at, fixed ?? ( first === 'before' ? 1 : 0 ) ] ];

		for ( let time = fixed === undefined ? at + rest : Infinity; time + sweep < at + duration; time += rest + sweep ) {

			const from = keys[ keys.length - 1 ][ 1 ];
			keys.push( [ time, from ], [ time + sweep, 1 - from ] );

		}

		// when the lines cross `position`, and whether they go right
		const crossings = ( position ) => keys.flatMap( ( [ time, to ], i ) => {

			if ( i === 0 ) return [];

			const [ start, from ] = keys[ i - 1 ];
			return from !== to && ( from - position ) * ( to - position ) < 0 ? [ [ start + ( time - start ) * ( position - from ) / ( to - from ), to > from ] ] : [];

		} );

		halves.forEach( ( { title, before, after }, h ) => {

			const x = h * 960, id = `${ this.id }-split${ n }-${ h }`, line = `split${ n }-line${ h }`, percent = ( position ) => `${ ( position * 50 ).toFixed( 2 ) }%`;

			// `after` fills the half, and `before` is in a box over it whose width is the position of the line
			this.media.push( `<div class="strip" style="z-index: 1; left: ${ h * 50 }%; top: 0; width: 50%; height: 100%">${ this.clipTag( after, at, duration, mediaStart, this.media.length + 1 ) }</div>` );
			this.media.push( `<div id="${ id }" class="strip wipe half" style="z-index: 2; left: ${ h * 50 }%; top: 0; height: 100%; width: ${ percent( keys[ 0 ][ 1 ] ) }">${ this.clipTag( before, at, duration, mediaStart, this.media.length + 1 ) }</div>` );

			this.add( seam( x + keys[ 0 ][ 1 ] * 960, line ) );

			keys.forEach( ( [ time, to ], i ) => {

				if ( i === 0 || to === keys[ i - 1 ][ 1 ] ) return;

				base.to( `#${ id }`, { width: percent( to ), duration: sweep, ease: 'none' }, this.start + time - sweep );
				this.tl.to( `#${ line }`, { x: ( to - keys[ 0 ][ 1 ] ) * 960, duration: sweep, ease: 'none' }, time - sweep );

			} );

			// a label is hidden while the line is on it or has passed it, so it never names the other clip. The labels are a row
			// below the title of the half: a label that says what a setup does is too long to share its row.
			const names = [ [ `split${ n }-before${ h }`, labels[ 0 ], x + EDGE, 'start', C.warn, ( EDGE + tagW( labels[ 0 ] ) + 16 ) / 960, true ], [ `split${ n }-after${ h }`, labels[ 1 ], x + 960 - EDGE, 'end', C.good, 1 - ( EDGE + tagW( labels[ 1 ] ) + 16 ) / 960, false ] ];

			for ( const [ name, label, tx, anchor, fill, edge, shownRight ] of names ) {

				this.add( tag( tx, 248, label, { id: name, anchor, fill } ) );

				if ( fixed === undefined && ( keys[ 0 ][ 1 ] === 1 ) !== shownRight ) this.tl.set( `#${ name }`, { opacity: 0 }, 0 );

				for ( const [ time, right ] of crossings( edge ) ) this.tl.to( `#${ name }`, { opacity: right === shownRight ? 1 : 0, duration: 0.1 }, time );

			}

			this.add( tag( x + 480, 176, title, { id: `split${ n }-title${ h }`, anchor: 'middle' } ) );

		} );

		// the two halves are apart
		this.add( rect( 954, 0, 12, 1080, { fill: C.ground } ) );

		this.add( tag( EDGE, 968, `${ Math.round( this.tl.scale * 1080 / shots[ halves[ 0 ].before ].query.res ) }× zoom`, { id: `split${ n }-zoom` } ) );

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
 * @param {boolean} [options.draft=false] - 1280 by 720 at 15 frames per second.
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

	// HyperFrames wants its media inside the project, so the audio is linked into it
	fs.mkdirSync( path.join( out, 'audio' ), { recursive: true } );
	fs.symlinkSync( path.join( out, 'audio' ), path.join( target, 'audio' ) );
	fs.mkdirSync( path.join( out, 'clips', mode ), { recursive: true } );
	fs.symlinkSync( path.join( out, 'clips', mode ), path.join( target, 'clips' ) );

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
