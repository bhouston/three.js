import { createCanvas, loadImage } from '@napi-rs/canvas';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { out } from './record.js';

const canvas = createCanvas( 1920, 1080 );
const c = canvas.getContext( '2d' );
const valley = await loadImage( execFileSync( 'ffmpeg', [
	'-v', 'error', '-ss', '0.8', '-i', out + '/shots/terrain.mp4', '-frames:v', '1', '-f', 'image2pipe', '-pix_fmt', 'rgb24', '-c:v', 'png', '-'
], { maxBuffer: 8000000 } ) );
c.drawImage( valley, 0, 0 );
const fade = c.createLinearGradient( 0, 0, 0, 1080 );
fade.addColorStop( 0, '#05163417' );
fade.addColorStop( 0.5, '#04112c66' );
fade.addColorStop( 1, '#04112ced' );
c.fillStyle = fade;
c.fillRect( 0, 0, 1920, 1080 );

function grid( x, size, n, color ) {

	const y = 360;
	c.fillStyle = '#061b37bc';
	c.fillRect( x - size / 2, y - size / 2, size, size );
	c.strokeStyle = color;
	c.lineWidth = 4;
	for ( let i = 0; i <= n; i ++ ) {

		const d = size * ( i / n - 0.5 );
		c.beginPath();
		c.moveTo( x + d, y - size / 2 );
		c.lineTo( x + d, y + size / 2 );
		c.moveTo( x - size / 2, y + d );
		c.lineTo( x + size / 2, y + d );
		c.stroke();

	}

}

grid( 460, 496, 22, '#ff7f70' );
for ( let i = 0; i < 5; i ++ ) grid( 1460, 496 / 2 ** i, 6, [ '#90ffae', '#68eaff', '#d4abff', '#ffe95e', '#ffffff' ][ i ] );
c.shadowColor = '#061020';
c.shadowBlur = 24;
c.fillStyle = 'white';
c.beginPath();
for ( const [ x, y ] of [[ 794, 390 ], [ 1002, 390 ], [ 1002, 309 ], [ 1142, 440 ], [ 1002, 571 ], [ 1002, 490 ], [ 794, 490 ]] ) c.lineTo( x, y );
c.fill();
c.textAlign = 'center';
c.font = 'bold 335px "DIN Condensed"';
c.fillStyle = '#ff8a7a';
c.fillText( '34 GB', 460, 949 );
c.fillStyle = '#90ffae';
c.fillText( '42 MB', 1460, 949 );
writeFileSync( out + '/thumbnail.jpg', canvas.toBuffer( 'image/jpeg', 95 ) );
