// A label over a clip with a line from its plate to the thing it names, at ( tx, ty ).

import { C, circle, group, line, tag, textWidth } from '../shared/draw.js';

export function pin( id, x, y, label, tx, ty, opts = {} ) {

	const w = textWidth( label, 30 ) + 56, left = opts.anchor === 'end' ? x - w : x, color = opts.fill ?? C.ink;
	const sx = Math.min( Math.max( tx, left ), left + w ), sy = Math.min( Math.max( ty, y ), y + 56 );

	return group( id, [ line( sx, sy, tx, ty, { stroke: color, sw: 3 } ), circle( tx, ty, 7, { fill: color } ), tag( x, y, label, opts ) ] );

}
