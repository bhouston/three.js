// The scene of the shadow map diagrams: a point light over three boxes, its map, and where they are drawn.

import { C, rect } from '../shared/draw.js';
import { makeMap, view } from '../shared/shadow2d.js';

export const scene = {
	light: { x: 0, y: 5.6, r: 0 },
	boxes: [ { x0: - 5.4, y0: 1, x1: - 3.8, y1: 1.3 }, { x0: - 0.85, y0: 2.2, x1: 0.95, y1: 2.5 }, { x0: 4.6, y0: 0, x1: 5.6, y1: 1.2 } ],
	floor: [ - 7.2, 7.2 ],
};

export const map = makeMap( scene, 28, 1.25 );
export const v = view( 960, 770, 100 );

// The texels of the map on a plane far enough below the light to read them. `cell( i, opts )` is a rect over texel i.
export function mapRow( id ) {

	const row = v.mapRow( scene, map, { distance: 2.7, h: 34, id } );

	return {
		...row,
		back: rect( row.x( 0 ) - 2, row.y - row.h / 2 - 2, row.w * map.n + 4, row.h + 4, { fill: C.ground, stroke: C.faint, sw: 2, id: `${ id }-back` } ),
		cell: ( i, opts = {} ) => rect( row.x( i ), row.y - row.h / 2, row.w, row.h, opts ),
	};

}

// The floor positions of the borders of the texels, where the hard shadow can change.
export const borders = Array.from( { length: map.n + 1 }, ( _, i ) => scene.light.x + ( i / map.n * 2 - 1 ) * map.tan * scene.light.y );
