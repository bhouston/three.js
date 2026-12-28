import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { draw } from './scenes.js';
import { fps, out } from './record.js';
const json = path => JSON.parse( readFileSync( path, 'utf8' ) );
const { segments, brand } = json( 'script.json' );

const canvas = createCanvas( 1920, 1080 );
const c = canvas.getContext( '2d' );
const maps = [];
for ( const size of [ 512, 256, 128 ] ) {

	maps.push( await loadImage( execFileSync( 'ffmpeg', [
		'-v', 'error', '-ss', '1', '-i', out + '/shots/terrain.mp4', '-vf', 'crop=1080:1080,scale=' + size + ':' + size,
		'-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'
	], { maxBuffer: 4000000 } ) ) );

}

// Shot name, in point, duration. Full scenes are retimed to their voice take.
const reels = {
	open: [[ 'terrain', 3, 7.9 ], [ 'gi', 10, 1.4 ], [ 'particles', 4, 1.5 ]],
	terrain: [[ 'terrain', 0, 18 ]],
	cost: [[ 'overhead', 0, 10.53 ]],
	snap: [[ 'overhead', 10.53, 5.47 ]],
	pages: [[ 'street', 0, 6 ]],
	gi: [[ 'gi', 0, 14 ]],
	particles: [[ 'particles', 0, 20 ]],
	sun: [[ 'sun', 0, 15 ]],
	split: [[ 'split', 0, 18 ]],
	end: [[ 'terrain', 14, 1.7 ], [ 'gi', 9, 2 ], [ 'particles', 5, 2 ], [ 'split', 14, 2.5 ], [ 'terrain', 0, 5 ]]
};

function background( id, duration ) {

	const shots = reels[ id ];
	if ( ! shots ) return [];
	const seconds = shots.reduce( ( sum, shot ) => sum + shot[ 2 ], 0 );
	const inputs = shots.flatMap( ( [ key, start, length ] ) => [ '-ss', String( start ), '-t', String( length ), '-i', out + '/shots/' + key + '.mp4' ] );
	const tracks = shots.map( ( _, i ) => '[' + ( i + 2 ) + ':v]' ).join( '' );
	const speed = shots.length === 1 && ! [ 'snap', 'pages' ].includes( id ) ? duration / seconds : 1;
	return [ ...inputs, '-filter_complex', tracks + 'concat=n=' + shots.length + ':v=1:a=0,setpts=' + speed + '*PTS,fps=30,tpad=stop_mode=clone:stop_duration=30[scene];[scene][0:v]overlay=shortest=1:format=auto[v]', '-map', '[v]', '-map', '1:a' ];

}

const time = seconds => new Date( Math.round( seconds * 1000 ) ).toISOString().slice( 11, 23 ).replace( '.', ',' );
let offset = 0, index = 0, captions = '', list = '';

for ( const { id, text } of segments ) {

	const audio = json( out + '/audio/' + id + '.words.json' );
	if ( audio.text !== text ) throw new Error( 'Stale audio for ' + id );
	const frames = Math.ceil( ( audio.duration + ( id === 'end' ? 2.4 : 0.45 ) ) * fps );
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
		'-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1920x1080', '-r', String( fps ), '-i', '-',
		'-i', out + '/audio/' + id + '.wav', ...background( id, duration ), '-af', 'apad', '-t', String( duration ),
		'-c:v', 'libx264', '-crf', '17', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', out + '/' + id + '.mp4'
	], { stdio: [ 'pipe', 'inherit', 'inherit' ] } );

	for ( let frame = 0; frame < frames; frame ++ ) {

		const t = frame / fps;
		c.clearRect( 0, 0, 1920, 1080 );
		c.save();
		c.scale( 1.5, 1.5 );
		draw( c, { id, t, duration, cue, brand, maps } );
		c.restore();
		if ( ! encoder.stdin.write( Buffer.from( canvas.data() ) ) ) await once( encoder.stdin, 'drain' );

	}

	encoder.stdin.end();
	if ( ( await once( encoder, 'close' ) )[ 0 ] !== 0 ) throw new Error( id );

}

writeFileSync( out + '/clipmaps.srt', captions );
writeFileSync( out + '/list.txt', list );
execFileSync( 'ffmpeg', [ '-v', 'error', '-y', '-f', 'concat', '-i', out + '/list.txt', '-i', out + '/clipmaps.srt',
	'-map', '0:v', '-map', '0:a', '-map', '1:s', '-c', 'copy', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng', '-movflags', '+faststart', out + '/clipmaps.mp4' ] );
