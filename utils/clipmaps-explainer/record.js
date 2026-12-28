import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';

export const out = process.env.OUT || process.env.HOME + '/Coding/OpenSource/three.js-explainers/clipmaps-v2';
export const fps = 30;
mkdirSync( out + '/shots', { recursive: true } );

export async function record( name, seconds, render ) {

	const input = [ '-f', 'image2pipe', '-vcodec', 'mjpeg' ];
	const process = spawn( 'ffmpeg', [ '-v', 'error', '-y', ...input, '-r', String( fps ), '-i', '-',
		'-c:v', 'libx264', '-crf', '15', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', out + '/shots/' + name + '.mp4' ], { stdio: [ 'pipe', 'inherit', 'inherit' ] } );

	try {

		for ( let i = 0; i < seconds * fps; i ++ ) {

			if ( i % 60 === 0 ) console.log( name, i, '/', seconds * fps );
			const frame = await render( i / ( seconds * fps - 1 ), i );
			if ( ! process.stdin.write( frame ) ) await once( process.stdin, 'drain' );

		}

	} finally {

		process.stdin.end();

	}

	if ( ( await once( process, 'close' ) )[ 0 ] !== 0 ) throw new Error( name );

}
