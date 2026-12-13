// The upscalers, as they are named: different names over one structure of jitter, motion vectors and history.

import { C, SAFE, arrow, group, panel, rect, text } from '../shared/draw.js';
import { chip, head } from './_up.js';

const PARTS = [[ 'jitter', C.sun ], [ 'motion vectors', C.violet ], [ 'history', C.bounce ]];

export default function ( d ) {

	const { tl } = d;

	// a card: a year (or none), a name, its maker and a note, and the three parts it shares as pips
	const card = ( id, x, y, w, { year, name, by, note, color = C.dim } ) => group( id, [
		panel( x, y, w, 190 ),
		year ? text( x + w - 28, y + 54, year, { size: 34, weight: 900, mono: true, anchor: 'end', fill: C.sun } ) : '',
		text( x + 28, y + 58, name, { size: 40, weight: 900 } ),
		text( x + 28, y + 100, by, { size: 26, fill: C.dim } ),
		text( x + 28, y + 156, note, { size: 26, weight: 700, fill: color } ),
		PARTS.map( ( [ , fill ], i ) => rect( x + w - 28 - ( 3 - i ) * 26 + 6, y + 138, 20, 20, { fill, rx: 5, cls: 'pip' } ) ),
	] );

	d.add( head( 'Temporal upscalers' ) );

	let cx = SAFE.right;

	d.add( group( 'parts', PARTS.toReversed().map( ( [ label, color ] ) => {

		const svg = chip( cx, 180, label, { color, anchor: 'end', cls: 'part' } );
		cx -= label.length * 30 * 0.53 + 56 + 20;
		return svg;

	} ) ) );

	const top = 290, low = 520, half = 800, quarter = ( SAFE.w - 3 * 24 ) / 4, col = ( i ) => SAFE.x + i * ( quarter + 24 );

	d.add( card( 'ue4', SAFE.x, top, half, { year: '2018', name: 'Unreal Engine 4', by: 'Epic Games', note: 'temporal upsampling' } ) );
	d.add( arrow( SAFE.x + half + 24, top + 95, SAFE.right - half - 24, top + 95, { id: 'then', stroke: C.dim, sw: 4, head: 18 } ) );
	d.add( card( 'ue5', SAFE.right - half, top, half, { name: 'Unreal Engine 5', by: 'Epic Games', note: 'Temporal Super Resolution · TSR' } ) );

	d.add( card( 'dlss', col( 0 ), low, quarter, { year: '2020', name: 'DLSS 2', by: 'NVIDIA', note: 'a neural network', color: C.good } ) );
	d.add( text( col( 0 ) + 28, low + 226, 'reconstructs fine detail', { id: 'trust', size: 24, fill: C.good } ) );
	d.add( card( 'fsr', col( 1 ), low, quarter, { name: 'FSR 2', by: 'AMD', note: 'no machine learning' } ) );
	d.add( card( 'xess', col( 2 ), low, quarter, { name: 'XeSS', by: 'Intel', note: 'learned', color: C.good } ) );
	d.add( card( 'pssr', col( 3 ), low, quarter, { name: 'PSSR', by: 'Sony', note: 'learned', color: C.good } ) );

	d.add( text( SAFE.right, 872, [ 'Temporal ', [ 'upscaling', C.sun ]], { id: 'all', size: 76, weight: 900, anchor: 'end' } ) );

	// the timeline

	tl.show( '#head', 0.3, { x: - 24 } ).show( '#parts', 0.3 );

	tl.show( '#ue4', d.cue( 'Unreal Engine 4' ), { y: 16 } );
	tl.show( '#then', d.cue( 'Unreal Engine 5', - 0.2 ) ).show( '#ue5', d.cue( 'Unreal Engine 5' ), { y: 16 } );
	tl.show( '#dlss', d.cue( 'In 2020' ), { y: 16 } );

	// the three parts, as they are named
	[ 'jitter,', 'motion vectors and', 'and history' ].forEach( ( phrase, i ) => tl.pulse( `#parts g:nth-child(${ 3 - i })`, d.cue( phrase ), { amount: 1.15, duration: 0.45 } ) );

	tl.show( '#trust', d.cue( 'a neural network' ), { y: - 8 } );
	tl.show( '#fsr', d.cue( 'AMD\'s FSR 2' ), { y: 16 } );
	tl.show( '#xess', d.cue( 'Intel\'s XeSS' ), { y: 16 } );
	tl.show( '#pssr', d.cue( 'Sony\'s PSSR' ), { y: 16 } );

	const all = d.cue( 'They share a goal' );

	tl.show( '#all', all, { x: 24 } ).pulse( '#parts', all, { amount: 1.05 } );

}
