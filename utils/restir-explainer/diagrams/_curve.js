// The light along the floor as curves, over the floor itself.

import fs from 'fs';
import { C, line, path, rect, text } from '../shared/draw.js';
import { BLOCK, PIXELS, covered, pixelX, reference } from '../shared/flat.js';

// written by node shared/flat.js --curves
export const curves = JSON.parse( fs.readFileSync( new URL( '../shared/curves.json', import.meta.url ), 'utf8' ) );

const BASE = 830, SCALE = 130;

export const truth = Array.from( { length: PIXELS }, ( _, i ) => covered( i ) ? null : reference( pixelX( i ) ) );

export const curve = ( list, opts ) => {

	let pen = 'M';

	return path( list.map( ( value, i ) => {

		if ( truth[ i ] === null ) {

			pen = 'M'; return '';

		}

		const part = `${ pen } ${ pixelX( i ).toFixed( 1 ) } ${ ( BASE - value * SCALE ).toFixed( 1 ) }`;
		pen = 'L';
		return part;

	} ).join( ' ' ), { sw: 6, ...opts } );

};

export const axes = () => [
	line( 150, BASE, 1770, BASE, { stroke: C.dim, sw: 3 } ),
	rect( BLOCK.x0, BASE - 60, BLOCK.x1 - BLOCK.x0, 60, { fill: '#39424d' } ),
	text( 150, BASE + 44, 'along the floor', { size: 28, fill: C.dim } ),
	text( 1770, BASE + 44, 'foot of the sunlit wall', { size: 28, fill: C.dim, anchor: 'end' } ),
];
