// What the diagrams share: the scene of shared/flat.js over the whole frame, wipes between its pictures, and the cascades' colors.

import { BACKDROP, C, arrow, circle, group, line, path, polygon, rect, tag, text } from '../shared/draw.js';
import { H, SCENE, W, picture, trace } from '../shared/flat.js';

export const Z = 1920 / W; // a pixel of the scene, in the frame
export const FULL = [ 0, 0, 1920, 1080 ];
export const HUES = [ C.sun, C.bounce, C.violet, C.good ]; // cascades 0 to 3

export const range = ( n, fn ) => Array.from( { length: n }, ( _, i ) => fn( i ) );
export const mixed = ( a, b, t ) => a.map( ( v, i ) => v * ( 1 - t ) + b[ i ] * t );
export const css = ( light, exposure = 1.6 ) => `rgb(${ Array.from( light, ( v ) => Math.round( 255 * ( 1 - Math.exp( - v * exposure ) ) ** ( 1 / 2.2 ) ) ).join( ',' ) })`;
export const lamp = ( light ) => css( light, 0.45 );

// The shapes of a scene, outlined.
const shapes = ( scene ) => scene.map( ( { circle: c, box: b, light } ) => {

	const opts = { fill: light ? lamp( light ) : C.solid, stroke: C.ink, sw: 5 };
	return c ? circle( c[ 0 ] * Z, c[ 1 ] * Z, c[ 2 ] * Z, opts ) : rect( b[ 0 ] * Z, b[ 1 ] * Z, ( b[ 2 ] - b[ 0 ] ) * Z, ( b[ 3 ] - b[ 1 ] ) * Z, opts );

} );

// A picture of light over the whole frame, and the scene alone as a drawing.
export const full = ( id, data, opts = {} ) => group( id, [ picture( data, FULL, opts ), shapes( opts.scene ?? SCENE ) ] );
export const dark = ( id, scene = SCENE ) => group( id, [ BACKDROP, shapes( scene ) ] );
export const label = ( words, id, opts ) => tag( 96, 176, words, { id, ...opts } );

// Many short lines as one path.
export const lines = ( list, opts ) => path( list.map( ( [ a, b, c, d ] ) => `M${ a.toFixed( 1 ) } ${ b.toFixed( 1 ) }L${ c.toFixed( 1 ) } ${ d.toFixed( 1 ) }` ).join( '' ), { sw: 2, ...opts } );

// Reveals `content` from left to right behind a white line, `sweep` seconds from `at`.
export function reveal( d, id, content, at, sweep = 1.6 ) {

	d.add( `<clipPath id="${ id }-clip">${ rect( 0, 0, 0, 1080, { id: `${ id }-edge` } ) }</clipPath>`, group( id, content, { 'clip-path': `url(#${ id }-clip)` } ) );
	d.tl.to( `#${ id }-edge`, { attr: { width: 1920 }, duration: sweep, ease: 'none' }, at );
	d.seam( at, sweep );

}

// The rays of a point of the scene in `count` directions: { x, y } of their ends in the frame and the light they bring back.
export function fan( x, y, count, scene = SCENE, shift = 0.5 ) {

	return range( count, ( i ) => {

		const a = ( i + shift ) / count * Math.PI * 2, dx = Math.cos( a ), dy = Math.sin( a );
		const edge = Math.min( dx > 0 ? ( W - x ) / dx : - x / dx, dy > 0 ? ( H - y ) / dy : - y / dy ), hit = trace( scene, x, y, dx, dy, 0, edge );
		const t = hit ? hit.t : edge;

		return { x: ( x + dx * t ) * Z, y: ( y + dy * t ) * Z, light: hit?.light ?? [ 0, 0, 0 ] };

	} );

}

export const isLit = ( light ) => light[ 0 ] + light[ 1 ] + light[ 2 ] > 0;

// The rays of a cascade around a probe: they start where those of the cascade below end.
export const ring = ( x, y, n, { directions = 4, reach = 22, factor = 4 } = {} ) => {

	const count = directions * 4 ** n, near = n === 0 ? 0 : reach * factor ** ( n - 1 ), far = reach * factor ** n;
	return range( count, ( i ) => {

		const a = ( i + 0.5 ) / count * Math.PI * 2, c = Math.cos( a ), s = Math.sin( a ); return [ x + c * near, y + s * near, x + c * far, y + s * far ];

	} );

};

export { C, arrow, circle, group, line, path, polygon, rect, tag, text };
