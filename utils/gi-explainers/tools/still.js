// Renders one frame of an example to a PNG, to look at a pose, a sun or a view.
// node tools/still.js <page> [--shot A] [--sun noon|el,az] [--view final] [--camera '{"position":…}'] [--set '{"property":value}'] [--pick x,y] [--frames 120] [--draft] [--out file.png]

import path from 'path';
import fs from 'fs';
import { encoder, openPage, out, parseArgs, readPixels, sizes, withGPULock } from './lib.js';

const { flags, args } = parseArgs();
const [ width, height ] = sizes[ flags.draft ? 'draft' : 'final' ];
const file = path.resolve( flags.out ?? path.join( out, 'stills', `${ args[ 0 ] }-${ flags.shot ?? 'camera' }-${ flags.sun ?? 'noon' }-${ flags.view ?? 'final' }.png` ) );

fs.mkdirSync( path.dirname( file ), { recursive: true } );

await withGPULock( async () => {

	const { browser, page, adapter } = await openPage( args[ 0 ], width, height, { view: flags.view ?? 'final', shot: flags.shot ?? 'A', sun: flags.sun ?? 'noon' } );

	console.log( 'Adapter:', adapter );

	await page.evaluate( async ( camera, frames, set, pick ) => {

		if ( camera !== null ) window.__explainer.setCamera( camera );
		Object.assign( window.__explainer, set );
		if ( pick !== null ) window.__explainer.pickPixel( ...pick );
		await window.__explainer.step( frames );

	}, flags.camera ? JSON.parse( flags.camera ) : null, Number( flags.frames ?? 120 ), JSON.parse( flags.set ?? '{}' ), flags.pick ? flags.pick.split( ',' ).map( ( value, i ) => value * [ width, height ][ i ] ) : null );

	const png = encoder( [ '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${ width }x${ height }`, '-i', '-', '-frames:v', '1', file ] );
	await png.write( await readPixels( page ) );
	await png.end();
	await browser.close();

	console.log( file );

} );
