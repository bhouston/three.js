import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { draw } from './scenes.js';

const out = process.env.OUT || process.env.HOME + '/Coding/OpenSource/three.js-explainers/clipmaps';
const json = path => JSON.parse( readFileSync( path, 'utf8' ) );
const { segments, brand } = json( 'script.json' );
const fps = 24;
const canvas = createCanvas( 1280, 720 );
const c = canvas.getContext( '2d' );
const images = {};
for ( const id of [ 'hard', 'soft', 'direct', 'bounce', 'voxels', 'probe', 'probe0', 'probe1', 'probe2', 'probe3' ] ) {

	images[ id ] = await loadImage( out + '/' + id + '.png' );

}

const time = seconds => new Date( Math.round( seconds * 1000 ) ).toISOString().slice( 11, 23 ).replace( '.', ',' );
let offset = 0, index = 0, captions = '', list = '';

for ( const [ number, { id, text } ] of segments.entries() ) {

	const audio = json( out + '/audio/' + id + '.words.json' );
	if ( audio.text !== text ) throw new Error( 'Stale audio for ' + id );
	const frames = Math.ceil( ( audio.duration + ( id === 'end' ? 2 : 0.4 ) ) * fps );
	const duration = frames / fps;
	const cue = phrase => {

		const at = text.indexOf( phrase );
		if ( at < 0 ) throw new Error( phrase );
		return audio.words.find( ( [ i ] ) => i >= at )[ 1 ];

	};

	const lines = [];
	let start = 0;
	for ( const [ i, [ pos, t ]] of audio.words.entries() ) {

		const end = audio.words[ i + 1 ]?.[ 0 ] ?? text.length;
		const line = text.slice( start, end ).trim();
		const next = audio.words[ i + 2 ]?.[ 0 ] ?? text.length;
		if ( i === 0 || start === pos ) lines.push( { t: i === 0 ? 0 : t } );
		if ( next - start > 60 || end === text.length || ( line.length > 24 && /[.?!]$/.test( line ) ) ) {

			lines.at( - 1 ).line = line;
			start = end;

		}

	}

	for ( const [ i, { t, line } ] of lines.entries() ) {

		const end = lines[ i + 1 ]?.t ?? duration;
		captions += ++ index + '\n' + time( offset + t ) + ' --> ' + time( offset + end ) + '\n' + line + '\n\n';

	}

	console.log( id, time( offset ) );
	offset += duration;
	list += 'file \'' + id + '.mp4\'\n';
	if ( process.argv.length > 2 && ! process.argv.slice( 2 ).includes( id ) ) continue;
	const encoder = spawn( 'ffmpeg', [
		'-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1280x720', '-r', String( fps ), '-i', '-',
		'-i', out + '/audio/' + id + '.wav', '-af', 'apad', '-t', String( duration ),
		'-c:v', 'libx264', '-crf', '17', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', out + '/' + id + '.mp4'
	], { stdio: [ 'pipe', 'inherit', 'inherit' ] } );

	for ( let frame = 0; frame < frames; frame ++ ) {

		const t = frame / fps;
		const caption = lines.findLast( line => line.t <= t ).line;
		c.save();
		draw( c, images, { id, number, t, duration, cue, caption, brand } );
		c.restore();
		if ( ! encoder.stdin.write( Buffer.from( canvas.data() ) ) ) await once( encoder.stdin, 'drain' );

	}

	encoder.stdin.end();
	if ( ( await once( encoder, 'close' ) )[ 0 ] !== 0 ) throw new Error( id );

}

writeFileSync( out + '/clipmaps.srt', captions );
writeFileSync( out + '/list.txt', list );
execFileSync( 'ffmpeg', [ '-v', 'error', '-y', '-f', 'concat', '-i', out + '/list.txt', '-c', 'copy', '-movflags', '+faststart', out + '/clipmaps.mp4' ] );
