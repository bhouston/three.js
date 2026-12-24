// Generates the HyperFrames project of a video from its script, the measured voiceover and the clips:
// node tools/edit.js <video> [--draft]. Nothing is timed by hand. The script is described in docs/pipeline.md.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as components from '../shared/components.js';
import { out, parseArgs, root, sizes } from './lib.js';

const AGENDA = 2.5; // seconds an agenda card is shown
const SLOWEST = 0.7; // the lowest speed a clip is played at to fill its slot

// Breaks a voiceover into caption lines and spreads the time over them by their length.
function captionLines( text, start, duration ) {

	const lines = [];
	let line = '';

	for ( const word of text.split( /\s+/ ) ) {

		if ( line !== '' && ( line.length + word.length > 46 || /[.!?]$/.test( line ) ) ) {

			lines.push( line );
			line = '';

		}

		line += ( line === '' ? '' : ' ' ) + word;

	}

	lines.push( line );

	const total = lines.reduce( ( sum, line ) => sum + line.length, 0 );
	let time = start;

	return lines.map( ( text ) => {

		const length = duration * text.length / total, line = { text, start: time, duration: length };
		time += length;
		return line;

	} );

}

/**
 * Writes <out>/<video>/edit/<mode>/, a HyperFrames project.
 *
 * @param {string} video - The name of the video.
 * @param {boolean} [draft=false] - Whether the edit is 960 by 540 and uses the draft clips.
 * @return {string} The directory of the project.
 */
export function edit( video, draft = false ) {

	const mode = draft ? 'draft' : 'final', [ width, height ] = sizes[ mode ];
	const source = path.join( root, video ), target = path.join( out, video, 'edit', mode );
	const script = JSON.parse( fs.readFileSync( path.join( source, 'script.json' ), 'utf8' ) );
	const durations = JSON.parse( fs.readFileSync( path.join( out, video, 'audio', 'durations.json' ), 'utf8' ) );
	const clipSource = ( name ) => `clips/${ name }.mp4`;
	const clipLength = ( name ) => JSON.parse( fs.readFileSync( path.join( source, 'shots', name + '.json' ), 'utf8' ) ).frames / 30;

	if ( ! script.segments[ 0 ].visuals?.some( ( visual ) => visual.type === 'title' ) ) throw new Error( `${ video }: the first segment has no title card.` );

	// the agenda is the segments that start a section, and each of them is preceded by a card of it

	const sections = script.segments.filter( ( segment ) => segment.section !== undefined ).map( ( segment ) => segment.section );
	const html = [], tweens = [], diagrams = new Map();
	let time = 0, current = - 1;

	for ( const segment of script.segments ) {

		const { id, text = '', visuals = [] } = segment;

		if ( segment.section !== undefined ) {

			html.push( components.agenda( { id: `${ id }-agenda`, sections, current: ++ current, start: time, duration: AGENDA }, tweens ) );
			time += AGENDA;

		}

		const spoken = durations[ id ] ?? 0, length = Math.max( segment.duration ?? 0, spoken + ( segment.pad ?? 0.4 ) );

		html.push( `\n<!-- ${ id }: beat ${ segment.beat }, ${ time.toFixed( 2 ) } to ${ ( time + length ).toFixed( 2 ) } -->` );

		if ( text !== '' ) {

			html.push( components.audio( { id: `${ id }-vo`, src: `audio/${ id }.wav`, start: time, duration: spoken } ) );

			for ( const [ i, line ] of captionLines( text, time, spoken ).entries() ) html.push( components.caption( { id: `${ id }-caption${ i }`, ...line } ) );

		}

		for ( const [ i, visual ] of visuals.entries() ) {

			// a visual starts at a time in the segment or at a word of the voiceover, and lasts to the end of the segment by default

			let at = visual.at ?? 0;

			if ( visual.atWord !== undefined ) {

				const index = text.indexOf( visual.atWord );
				if ( index === - 1 ) throw new Error( `${ video }/${ id }: "${ visual.atWord }" is not in the voiceover.` );
				at = spoken * index / text.length;

			}

			const start = time + at, vid = `${ id }-${ visual.type }${ i }`;
			let duration = visual.duration ?? length - at;

			// a clip shows its frames from `in` to `out`, or to its end. A slot longer than that plays them slower, down to SLOWEST

			let rate = 1;

			const footage = ( name ) => {

				const from = visual.in ?? 0, to = Math.min( clipLength( name ), visual.out ?? Infinity );

				rate = Math.min( 1, ( to - from ) / duration );

				if ( rate < SLOWEST ) {

					// ponytail: slowing repeats frames. Capture the shot longer if a slot is this far off
					console.warn( `${ video }/${ id }: the clip ${ name } is ${ ( duration - ( to - from ) / SLOWEST ).toFixed( 2 ) } s shorter than its slot even at ${ SLOWEST } of its speed, which goes black.` );
					rate = SLOWEST;
					duration = ( to - from ) / rate;

				}

				return clipSource( name );

			};

			if ( visual.type === 'clip' ) {

				html.push( components.clip( { id: vid, src: footage( visual.clip ), start, duration, mediaStart: visual.in, rate } ) );

			} else if ( visual.type === 'wipe' ) {

				html.push( components.wipe( { ...visual, id: vid, left: footage( visual.left ), right: footage( visual.right ), start, duration, mediaStart: visual.in, rate, width }, tweens ) );

			} else if ( visual.type === 'diagram' ) {

				// cue( 'a phrase' ) in a diagram is the time the voiceover reaches the phrase, in seconds of the diagram

				diagrams.set( visual.name, ( phrase ) => {

					const index = text.indexOf( phrase );
					if ( index === - 1 ) throw new Error( `${ video }/${ id }: "${ phrase }" of the diagram ${ visual.name } is not in the voiceover.` );
					return ( spoken * index / text.length - at ).toFixed( 3 );

				} );
				html.push( components.diagram( { name: visual.name, start, duration, width, height } ) );

			} else if ( visual.type === 'callout' ) {

				let positions = [ visual.point ];

				if ( visual.anchor !== undefined ) {

					// the callout follows its anchor through the frames of the clip it is on

					const on = visuals.find( ( other ) => other.type === 'clip' && ( visual.clip === undefined || other.clip === visual.clip ) );
					const sidecar = JSON.parse( fs.readFileSync( path.join( out, video, 'clips', mode, on.clip + '.anchors.json' ), 'utf8' ) );
					const speed = Number( html.findLast( ( line ) => line.includes( `clips/${ on.clip }.mp4` ) ).match( /data-playback-rate="([\d.]+)"/ )[ 1 ] );
					const first = Math.round( ( ( on.in ?? 0 ) + ( at - ( on.at ?? 0 ) ) * speed ) * 30 );

					positions = sidecar.anchors[ visual.anchor ].slice( first, first + Math.ceil( duration * speed * 30 ) + 1 ).filter( ( position, i ) => i % 2 === 0 );

				}

				html.push( components.callout( { id: vid, text: visual.text, start, duration, positions, width, height }, tweens ) );

			} else if ( visual.type in components ) {

				html.push( components[ visual.type ]( { ...visual, id: vid, number: current + 1, start, duration }, tweens ) );

			} else {

				throw new Error( `${ video }/${ id }: unknown visual "${ visual.type }".` );

			}

		}

		time += length;

	}

	html.push( components.brand( { text: script.brand ?? 'ben3d.ca', duration: time } ) );

	fs.rmSync( target, { recursive: true, force: true } );
	fs.mkdirSync( path.join( target, 'compositions' ), { recursive: true } );

	// HyperFrames wants its media inside the project and does not follow links out of it. A copy-on-write clone takes no space where the disk supports it

	const clone = { recursive: true, mode: fs.constants.COPYFILE_FICLONE };
	fs.cpSync( path.join( target, '..', '..', 'clips', mode ), path.join( target, 'clips' ), clone );
	fs.cpSync( path.join( target, '..', '..', 'audio' ), path.join( target, 'audio' ), clone );

	// a diagram is written for 1920 by 1080 and takes the size of the edit

	for ( const [ name, cue ] of diagrams ) {

		const diagram = fs.readFileSync( path.join( source, 'diagrams', name + '.html' ), 'utf8' );
		fs.writeFileSync( path.join( target, 'compositions', name + '.html' ), diagram.replace( /cue\( '([^']+)' \)/g, ( match, phrase ) => cue( phrase ) ).replace( 'data-width="1920" data-height="1080"', `data-width="${ width }" data-height="${ height }"` ) );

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
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${ time.toFixed( 3 ) }" data-width="${ width }" data-height="${ height }" data-fps="30">
${ html.join( '\n' ) }
</div>
<script>
const s = ${ width / 1920 };
const tl = gsap.timeline( { paused: true } );
${ tweens.join( '\n' ) }
window.__timelines[ 'main' ] = tl;
tl.seek( 0 );
</script>
</body>
</html>
` );

	return target;

}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {

	const { flags, args } = parseArgs();
	console.log( edit( args[ 0 ], flags.draft === true ) );

}
