// A 1440p render under a 4K image, to scale: fewer than half the pixels are shaded each frame, and the rest come from history.

import fs from 'fs';
import path from 'path';
import { C, SAFE, group, rect, text } from '../shared/draw.js';
import { root } from '../tools/lib.js';
import { head } from './_up.js';

const RENDER = [ 2560, 1440 ], SHOWN = [ 3840, 2160 ], SCALE = 0.22;

// A still of the game. Credit: Rockstar Games.
const STILL = path.join( root, 'assets/gta6-vice-city-night.jpg' );

export default function ( d ) {

	const { tl } = d;
	const pixels = ( [ w, h ] ) => w * h, millions = ( size ) => ( pixels( size ) / 1e6 ).toFixed( 1 ), share = pixels( RENDER ) / pixels( SHOWN );
	const [ rw, rh ] = RENDER.map( ( v ) => v * SCALE ), [ sw, sh ] = SHOWN.map( ( v ) => v * SCALE ), top = 270, bottom = top + sh;

	d.add( head( 'In the biggest games' ) );

	// the two frames, to scale, from one corner

	d.add( group( 'shown', [
		fs.existsSync( STILL ) ? `<image href="data:image/jpeg;base64,${ fs.readFileSync( STILL ).toString( 'base64' ) }" x="${ SAFE.x }" y="${ top }" width="${ sw }" height="${ sh }" preserveAspectRatio="xMidYMid slice" />` : '',
		rect( SAFE.x, top, sw, sh, { fill: C.bounce, 'fill-opacity': 0.1, stroke: C.bounce, sw: 4, rx: 6 } ),
		text( SAFE.x + sw - 24, top + 52, 'shown', { size: 40, weight: 700, anchor: 'end', fill: C.bounce } ),
		text( SAFE.x + sw - 24, top + 98, `${ SHOWN[ 0 ] } × ${ SHOWN[ 1 ] }`, { size: 30, mono: true, anchor: 'end', fill: C.bounce } ),
	] ) );

	d.add( group( 'render', [
		rect( SAFE.x, bottom - rh, rw, rh, { fill: C.ground, 'fill-opacity': 0.55, stroke: C.sun, sw: 4, rx: 6 } ),
		text( SAFE.x + 24, bottom - 70, 'rendered', { size: 40, weight: 700, fill: C.sun } ),
		text( SAFE.x + 24, bottom - 26, `${ RENDER[ 0 ] } × ${ RENDER[ 1 ] }`, { size: 30, mono: true, fill: C.sun } ),
	] ) );

	// the game

	const side = SAFE.x + sw + 70;

	d.add( group( 'source', [
		text( side, top + 44, 'Grand Theft Auto 6', { size: 40, weight: 900 } ),
		text( side, top + 92, 'PS5 Pro · PSSR', { size: 34, weight: 700, fill: C.dim } ),
		text( side, top + 140, 'image: Rockstar Games · resolution: Digital Foundry', { size: 24, fill: C.dim } ),
	] ) );

	d.add( text( side, top + 290, `${ Math.round( share * 100 ) }%`, { id: 'share', size: 120, weight: 900, mono: true, fill: C.sun } ) );
	d.add( text( side, top + 344, 'of the pixels, each frame', { id: 'share-note', size: 30, fill: C.dim } ) );

	// the pixels of the shown image as one bar: the shaded ones, and the rest

	const y = 790, h = 64, split = SAFE.w * share;

	d.add( group( 'bar', [
		rect( SAFE.x, y, SAFE.w, h, { stroke: C.edge, sw: 3, rx: 10 } ),
		text( SAFE.right, y - 18, `${ millions( SHOWN ) } million pixels`, { size: 26, fill: C.dim, anchor: 'end' } ),
	] ) );
	d.add( group( 'shaded', [
		rect( SAFE.x, y, split, h, { id: 'shaded-bar', fill: C.sun, rx: 10 } ),
		text( SAFE.x + 24, y + 43, `shaded · ${ millions( RENDER ) } million`, { id: 'shaded-note', size: 30, weight: 700, fill: C.ground } ),
	] ) );
	d.add( group( 'rest', [
		rect( SAFE.x + split + 8, y, SAFE.w - split - 8, h, { fill: C.bounce, rx: 10 } ),
		text( SAFE.x + split + 32, y + 43, 'the rest come from history', { size: 30, weight: 700, fill: C.ground } ),
	] ) );

	// the timeline

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#source', d.cue( 'Grand Theft Auto' ), { x: 24 } );
	tl.show( '#render', d.cue( 'renders at about 1440p' ), { y: 16 } );
	tl.show( '#shown', d.cue( 'Grand Theft Auto' ), { duration: 0.6 } );

	const fewer = d.cue( 'fewer than half' );

	tl.show( '#bar', fewer - 0.4 ).show( '#shaded', fewer );
	tl.fromTo( '#shaded-bar', { attr: { width: 0 } }, { attr: { width: split }, duration: 0.8, ease: 'power2.out' }, fewer );
	tl.show( '#shaded-note', fewer + 0.5 ).show( '#share, #share-note', fewer + 0.3, { y: 12 } );
	tl.show( '#rest', d.cue( 'The rest come from history' ), { x: 24 } );

}
