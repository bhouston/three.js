import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import { out, loadScript } from './tools/lib.js';
import { depth } from './depth.js';
import { cascade } from './cascade.js';
import { scale } from './scale.js';
import { diagram, label, ease } from './virtual.js';

const preview = process.argv.includes( '--preview' );
const script = loadScript(), fps = 30;
const ground = '#0d0f12', ink = '#f4f1ea', gold = '#ffb84d', cyan = '#5ad1e6';
const canvas = createCanvas( 1920, 1080 ), c = canvas.getContext( '2d' );
const dest = out + '/out', frames = out + '/frames';
for ( const dir of [ dest, frames, out + '/preview' ] ) fs.mkdirSync( dir, { recursive: true } );

for ( const weight of [ 400, 700, 800 ] ) GlobalFonts.registerFromPath( 'node_modules/@fontsource/inter/files/inter-latin-' + weight + '-normal.woff', 'Inter' );
GlobalFonts.registerFromPath( 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff', 'MonoFilm' );

const still = { helper: await loadImage( out + '/city/helper.png' ) };
for ( const name of [ 'single', 'cascaded', 'virtual', 'wide', 'pages', 'level', 'pool', 'tipCascaded', 'tipVirtual', 'timing' ] ) still[ name ] = await loadImage( out + '/city/' + name + '.jpg' );
for ( const clip of [ 'state', 'move' ] ) {

	const file = out + '/city/' + clip + '.mp4';
	if ( ! fs.existsSync( frames + '/' + clip + '0.jpg' ) || fs.statSync( file ).mtimeMs > fs.statSync( frames + '/' + clip + '0.jpg' ).mtimeMs ) {

		execFileSync( 'ffmpeg', [ '-y', '-v', 'error', '-i', file, '-q:v', '2', '-start_number', '0', frames + '/' + clip + '%d.jpg' ] );

	}

}

function rect( x, y, w, h, color ) {

	c.fillStyle = color;
	c.fillRect( x, y, w, h );

}

function tag( text, x, y, color = ink, size = 35 ) {

	c.font = '700 ' + size + 'px Inter';
	const width = c.measureText( text ).width + 48;
	rect( x, y, width, size + 34, '#0d0f12ef' );
	label( c, text, x + 24, y + size + 4, size, color );

}

function shot( image, z = 1, x = 0, y = 0 ) {

	c.drawImage( image, x - 960 * ( z - 1 ), y - 540 * ( z - 1 ), 1920 * z, 1080 * z );

}

function wipe( a, b, amount, zoom = 1 ) {

	shot( still[ a ], zoom );
	c.save();
	c.beginPath();
	c.rect( 0, 0, 1920 * amount, 1080 );
	c.clip();
	shot( still[ b ], zoom );
	c.restore();
	if ( amount > 0 && amount < 1 ) rect( 1920 * amount - 2, 0, 5, 1080, gold );

}

const chapters = [ 'How shadows work', 'The resolution problem', 'Cascaded shadow maps', 'Virtual shadow maps', 'Inside three.js' ];
const sequence = [ 0, 0, 1, 1, 1, 2, 2, 3, 0, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 0 ];
const cards = { scale: 2, slices: 3, history: 4, debug: 5 }; // a silent agenda card before the first segment of a chapter
const CARD = 45;

// The table of contents: chapters before `current` are dimmed, `current` is gold.
function agenda( current ) {

	rect( 0, 0, 1920, 1080, ground );
	label( c, script.title, 560, 232, 34, gold );
	chapters.forEach( ( title, i ) => {

		const y = 372 + i * 116, now = i + 1 === current;
		c.globalAlpha = i + 1 < current ? 0.35 : 1;
		rect( 560, y - 46, 64, 64, now ? gold : '#303842' );
		label( c, i + 1, 592, y, 36, now ? ground : ink, 'center' );
		label( c, title, 660, y, 46, now ? gold : ink );

	} );
	c.globalAlpha = 1;

}

function mark() {

	rect( 1640, 940, 211, 72, '#0d0f12ef' );
	rect( 1661, 952, 3, 46, gold );
	c.font = '400 26px MonoFilm';
	c.textAlign = 'left';
	c.fillStyle = ink;
	c.fillText( script.brand, 1680, 985 );

}

const seconds = n => ( n / fps ).toFixed( 6 );
const stamp = s => new Date( Math.round( 1000 * s ) ).toISOString().slice( 11, 23 ).replace( '.', ',' );
const pcm = [], subs = [];
let total = 0;

function captions( text, words, duration, offset ) {

	const pieces = [];
	const breaks = [
		'that question', 'from the light,', 'the distance to', 'farther away', 'stored in the map,',
		'digital picture,', 'a whole city,', 'the sidewalk,', 'small patch,', 'same number of samples',
		'half as wide', 'whole squares,', 'spend that space', 'at Cornell', 'of Technology',
		'brought a version', 'in anywhere,', 'detailed tiles', 'three.js example,', 'called pages,',
		'the sun’s map,', 'outside the camera view', 'a slot', 'the page table', 'read the distance,',
		'our street,', 'levels of detail', 'nearby,', 'page is drawn,', 'As we get closer,', 'renderer requests',
		'camera still,', 'shadow changes,', 'on the left', 'virtual shadow maps by default', 'crisper shadows', 'memory cost,',
		'fix that,', 'one railing,', 'this three.js scene', 'maps work', 'maps overlap', 'camera distance', 'Basic filter,', 'four cascades,', 'virtual page pool', 'five street lamps,', 'page tracking,', 'street lamps share'
	];
	let start = 0;
	for ( let i = 0; i < words.length; i ++ ) {

		const end = words[ i + 1 ]?.[ 0 ] ?? text.length;
		const phrase = text.slice( words[ start ][ 0 ], end ).trim();
		if ( i + 1 < words.length && ! /[.?!]$/.test( phrase ) && ! breaks.some( part => phrase.endsWith( part ) ) ) continue;
		const time = words[ start ][ 1 ], stop = words[ i + 1 ]?.[ 1 ] ?? duration;
		pieces.push( { time, stop, phrase } );
		subs.push( [ subs.length + 1, stamp( offset + time ) + ' --> ' + stamp( offset + stop ), phrase, '' ].join( '\n' ) );
		start = i + 1;

	}

	return pieces;

}

const encoder = preview ? null : spawn( 'ffmpeg', [ '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1920x1080', '-r', '30', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', dest + '/picture.mp4' ], { stdio: [ 'pipe', 'inherit', 'inherit' ] } );

for ( const [ index, { id, text } ] of script.segments.entries() ) {

	const base = out + '/audio/' + id;
	const { duration, words } = JSON.parse( fs.readFileSync( base + '.words.json' ) );
	const lead = 0.12;
	const length = Math.ceil( ( lead + duration + ( id === 'end' ? 1.7 : 0.43 ) ) * fps );
	const chapter = sequence[ index ];
	if ( cards[ id ] ) {

		agenda( cards[ id ] );
		mark();
		if ( preview ) fs.writeFileSync( out + '/preview/' + String( index * 10000 - 1 ).padStart( 6, '0' ) + '.jpg', canvas.toBuffer( 'image/jpeg', 86 ) );
		else for ( let frame = 0; frame < CARD; frame ++ ) if ( ! encoder.stdin.write( Buffer.from( canvas.data() ) ) ) await once( encoder.stdin, 'drain' );
		pcm.push( Buffer.alloc( CARD * 3200 ) );
		total += CARD;

	}

	const lines = captions( text, words, duration, total / fps + lead );
	console.log( id, seconds( total ) );
	const raw = execFileSync( 'ffmpeg', [ '-v', 'error', '-i', base + '.wav', '-f', 's16le', '-ac', '1', '-ar', '48000', '-' ], { maxBuffer: 1e7 } );
	const audio = Buffer.alloc( length * 3200 );
	raw.copy( audio, Math.round( lead * 48000 ) * 2 );
	pcm.push( audio );
	total += length;
	for ( let frame = 0; frame < length; frame ++ ) {

		const s = frame / fps - lead, t = Math.min( 1, Math.max( 0, s / duration ) );
		if ( preview && ! [ 0.05, 0.45, 0.92 ].some( p => Math.round( length * p ) === frame ) ) continue;
		const cue = ( word, span = 0.52 ) => {

			const at = text.indexOf( word );
			if ( at < 0 ) throw new Error( word );
			return ease( ( s - words.findLast( ( [ a ] ) => a <= at )[ 1 ] ) / span );

		};

		rect( 0, 0, 1920, 1080, ground );
		c.save();
		if ( id === 'open' ) {

			if ( cue( 'Virtual', 0.03 ) < 1 ) {

				shot( await loadImage( frames + '/move' + Math.min( 209, frame ) + '.jpg' ) );
				tag( 'Virtual Shadow Maps', 96, 82, gold, 72 );
				tag( 'three.js   /   WebGPU', 96, 188, ink, 34 );

			} else {

				const amount = cue( 'and with', 1 );
				wipe( 'single', 'virtual', amount, 1.23 );
				if ( amount > 0.24 ) tag( 'Virtual shadow map', 96, 82, gold );
				if ( amount < 0.78 ) tag( 'Single shadow map', 1440, 82, cyan );

			}

		} else if ( id === 'road' ) agenda( 0 );
		else if ( id === 'imagine' ) shot( still.wide, 1 + 0.08 * ease( t ) );
		else if ( id === 'ray' || id === 'map' ) depth( c, t, Number( id === 'map' ) );
		else if ( id === 'scale' ) scale( c, t );
		else if ( id === 'slices' || id === 'waste' ) cascade( c, t, Number( id === 'waste' ) );
		else if ( id === 'single' ) {

			shot( still.single, 1 + 0.23 * ease( t ) );
			tag( 'Single map    4K × 4K', 96, 178, gold );

		} else if ( id === 'helper' ) {

			c.drawImage( still.helper, 192, 36, 1536, 864 );
			c.globalAlpha = 1 - cue( 'Now', 0.8 );
			rect( 960, 125, 768, 688, ground );

		} else if ( id === 'four' ) {

			wipe( 'single', 'cascaded', ease( ( s - 0.6 ) / 2.6 ), 1.23 );
			tag( '4 cascades    2K × 2K each', 96, 178, cyan );
			if ( t > 0.46 ) tag( '4 × (2K × 2K)   =   4K × 4K', 96, 250 );

		} else if ( id === 'debug' ) {

			wipe( 'wide', 'pages', ease( ( s - 0.4 ) / 1.3 ) );
			c.globalAlpha = ease( ( s - 5 ) / 1.4 );
			shot( still.level );
			c.globalAlpha = 1;
			tag( s < 5.7 ? 'Page boundaries' : 'Sunlight    /    Color by level', 96, 178, cyan );

		} else if ( id === 'cache' ) {

			shot( still.pool );
			tag( '4K × 4K atlas    /    1K pages', 96, 178, gold );

		} else if ( id === 'travel' ) {

			shot( await loadImage( frames + '/travel' + frame + '.jpg' ) );
			tag( 'Coarse', 96, 178, '#d296ff' );
			tag( 'Fine', 278, 178, '#57caff' );
			tag( 'Redrawn', 415, 178, gold );

		} else if ( id === 'moving' ) {

			shot( await loadImage( frames + '/state' + Math.min( frame, 269 ) + '.jpg' ) );
			tag( 'Cached', 96, 178, '#7adc6c' );
			tag( 'Redrawn', 280, 178, '#ff6b5e' );
			tag( 'Coarser fallback', 495, 178, '#92baff' );

		} else if ( id === 'compare' ) {

			const amount = cue( 'Now switch', 1.55 );
			const glide = Math.max( 0, frame - 34 );
			const roof = glide < 72 ? await loadImage( frames + '/spire' + glide + '.jpg' ) : still.tipCascaded;
			for ( const x of [ 0, 960 ] ) {

				c.drawImage( x ? roof : still.cascaded, 480, 0, 960, 1080, x, 0, 960, 1080 );
				if ( amount > 0 ) {

					const width = 960 * amount;
					c.drawImage( x ? still.tipVirtual : still.virtual, 480, 0, width, 1080, x, 0, width, 1080 );
					if ( amount < 1 ) rect( x + width - 2, 0, 5, 1080, gold );

				}

			}

			rect( 956, 0, 8, 1080, ground );
			if ( amount < 0.85 ) tag( '4 cascades', 1538, 65, cyan );
			if ( amount > 0.15 ) tag( 'Virtual shadows', 96, 178, gold );

		} else if ( id === 'timing' ) {

			shot( still.timing );
			rect( 96, 420, 1080, 448, '#0d0f12f2' );
			label( c, 'Frame time', 144, 506, 54 );
			label( c, 'Basic filter   /   Stationary camera', 1128, 504, 30, ink, 'right' );
			label( c, 'Apple M3     •     1080p     •     TAAU at 100% scale', 144, 565, 32, '#bdc6ce' );
			for ( let i = 0; i < 2; i ++ ) {

				const value = i ? '4.15' : '4.66';
				const color = i ? gold : cyan;
				const y = 672 + i * 104;
				const reveal = cue( value, 0.48 );
				label( c, i ? 'Virtual' : '4 cascades', 144, y, 38 );
				rect( 409, y - 32, 514, 32, '#303842' );
				rect( 409, y - 32, Number( value ) * 100 * reveal, 32, color );
				c.globalAlpha = reveal;
				label( c, value + ' ms', 1128, y, 40, color, 'right' );
				c.globalAlpha = 1;

			}

		} else if ( id === 'memory' ) {

			label( c, 'Shadow memory', 96, 232, 54 );
			label( c, 'Sun + 5 street lamps', 1824, 232, 36, ink, 'right' );
			const base = cue( 'four cascades', 0.9 );
			const lamps = cue( 'five street', 0.7 );
			const extras = cue( 'Including', 0.7 );
			for ( let i = 0; i < 2; i ++ ) {

				const y = 360 + i * 252;
				const color = i ? gold : cyan;
				const added = i ? extras : lamps;
				label( c, i ? 'Virtual' : 'Cascaded', 96, y, 42, color );
				rect( 96, y + 34, 64 * 15 * base, 84, color );
				c.globalAlpha = base;
				label( c, i ? '4K × 4K atlas   /   64 MB' : '4 sun maps   /   64 MB', 576, y + 90, 36, ground, 'center' );
				c.globalAlpha = added;
				rect( 1056, y + 34, ( i ? 16 : 20 ) * 15, 84, '#b388ff' );
				if ( i ) rect( 1296, y + 34, 4.25 * 15, 84, '#7adc6c' );
				label( c, i ? '16 MB cache' : '20 MB lamps', i ? 1176 : 1206, y + 88, 29, ground, 'center' );
				if ( i ) label( c, 'Page tracking   4.25 MB', 1358, y + 164, 28, '#7adc6c', 'right' );
				label( c, i ? '≈ 88 MB' : '84 MB', 1824, y + 99, 56, color, 'right' );
				c.globalAlpha = 1;

			}

			label( c, 'Estimated allocations excluding the depth and normal prepass', 96, 860, 29, '#bdc6ce' );

		} else if ( id === 'end' ) {

			shot( await loadImage( frames + '/end' + frame + '.jpg' ) );
			tag( 'Virtual Shadow Maps', 96, 76, gold, 52 );

		} else diagram( c, id, t, cue );
		c.restore();

		if ( chapter ) {

			const title = chapters[ chapter - 1 ];
			c.font = '700 34px Inter';
			rect( 84, 55, c.measureText( title ).width + 126, 82, ground );
			rect( 96, 68, 56, 56, gold );
			label( c, chapter, 124, 109, 34, ground, 'center' );
			label( c, title, 171, 109, 34 );

		}

		const line = lines.find( l => s >= l.time && s < l.stop );
		if ( line ) {

			c.font = '700 40px Inter';
			const width = c.measureText( line.phrase ).width + 60;
			if ( width > 1350 ) throw new Error( line.phrase );
			rect( 960 - width / 2, 923, width, 82, '#0d0f12ef' );
			label( c, line.phrase, 960, 978, 40, ink, 'center' );

		}

		mark();
		if ( id === 'end' && s > duration ) rect( 0, 0, 1920, 1080, 'rgba(13,15,18,' + ease( ( s - duration - 0.45 ) / 1.15 ) + ')' );
		if ( preview ) fs.writeFileSync( out + '/preview/' + String( index * 10000 + frame ).padStart( 6, '0' ) + '.jpg', canvas.toBuffer( 'image/jpeg', 86 ) );
		else if ( ! encoder.stdin.write( Buffer.from( canvas.data() ) ) ) await once( encoder.stdin, 'drain' );

	}

}

fs.writeFileSync( dest + '/virtual-shadow-maps-v16.srt', subs.join( '\n' ) );
fs.writeFileSync( dest + '/voice.pcm', Buffer.concat( pcm ) );
if ( encoder ) {

	encoder.stdin.end();
	if ( ( await once( encoder, 'close' ) )[ 0 ] ) throw new Error( 'Encoding failed' );
	execFileSync( 'ffmpeg', [ '-y', '-v', 'error', '-i', dest + '/picture.mp4', '-f', 's16le', '-ar', '48000', '-ac', '1', '-i', dest + '/voice.pcm', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=9', '-ar', '48000', '-c:a', 'aac', '-b:a', '160k', '-c:v', 'copy', '-movflags', '+faststart', dest + '/virtual-shadow-maps-v16.mp4' ] );

}
