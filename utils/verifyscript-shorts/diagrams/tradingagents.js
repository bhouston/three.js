// The TradingAgents case study: https://verifyscript.org/docs/case-studies/tradingagents

import { C, circle, group, line, path, rect } from '../shared/draw.js';
import { head, mono, plate, sans, stamp, story } from '../shared/scenes.js';

// src/contracts/messages.ts
const toolMarkets = ( { count } ) => count ? `${ count } open markets` : 'no open markets';

// src/compute/indicators.ts: the moving average keeps a running sum, and so the rounding errors of earlier prices
function bands( closes, n ) {

	let total = 0;
	return closes.map( ( close, i ) => {

		total += close;
		if ( i >= n ) total -= closes[ i - n ];
		if ( i < n - 1 ) return null;
		const mean = total / n, width = 2 * Math.sqrt( closes.slice( i - n + 1, i + 1 ).reduce( ( sum, value ) => sum + ( value - mean ) ** 2, 0 ) / n );
		return { mean, width, percent: width === 0 ? null : ( close - ( mean - width ) ) / ( 2 * width ) };

	} );

}

export default function ( d ) {

	const { tl } = d, { show, pop, shake, cover, hook, grid, why, end } = story( d );

	if ( toolMarkets( { count: 1 } ) !== '1 open markets' ) throw new Error( 'One market is counted right.' );

	cover( { bugs: 15, project: 'TradingAgents' } );
	hook( {
		title: 'HOW MANY MARKETS?',
		source: [ '/**', ' * @ensures implies(', ' *   count === 1,', ' *   result === "1 open market")', ' */', 'const toolMarkets = ({ count }) =>', '  (count', '    ? `${count} open markets`', '    : "no open markets");' ],
		rule: [ 1, 3 ],
		output: [ 'count = 1', [ ' → "1 open markets"', C.fn ]],
	} );

	const says = d.cue( 'It says one' ), next = d.cue( 'but the next' );

	show( 'plural', says, { ground: C.ink, title: 'ONE MARKETS', label: 'message' },
		head( 540, 760, '1 OPEN', 300, C.paper ), head( 470, 1020, 'MARKET', 250, C.paper ), group( 's', [ head( 905, 1020, 'S', 250, C.red ) ] ),
		stamp( 'small', 540, 1200, 'SMALL BUG', { size: 150 } ),
	);
	pop( '#s', says + 0.7 ); pop( '#small', d.cue( 'A small bug' ) ); tl.to( '#small', { scale: 0.3, opacity: 0, transformOrigin: '50% 50%', duration: 0.5 }, next );

	grid( { contracts: 136, functions: 3156 } );
	why( { proof: '15 found in this project', got: 'Bugs like these' } );

	// prepare() takes the first three characters off the name of a pair
	const ask = d.cue( 'Ask for the currency' ), answers = d.cue( 'and it can answer' ), refuses = d.cue( 'So it refuses' ), pair = 'fx:EURUSD';

	if ( pair.slice( 3 ) !== 'EURUSD' ) throw new Error( 'The currency is right.' );

	show( 'currency', ask, { ground: C.paper, title: 'WHAT CURRENCY?', label: 'portfolioRiskTool' },
		plate( 540, 530, [[ 'fx:', C.comment ], 'EURUSD' ], { w: 760, h: 140, size: 84 } ),
		group( 'wrong', [ sans( 540, 690, 'quoted in', 46, C.ink ), plate( 540, 790, pair.slice( 3 ), { w: 560, h: 140, size: 84, fill: C.red } ) ] ),
		group( 'should', [ sans( 540, 920, 'should be USD', 50, C.ink ) ] ),
		group( 'mix', [ plate( 300, 1080, 'EURUSD', { w: 400, h: 150, size: 70 } ), plate( 780, 1080, 'NVDA · USD', { w: 400, h: 150, size: 60 } ), head( 540, 1116, '+', 120, C.ink ) ] ),
		stamp( 'refused', 540, 1130, 'REFUSED', { size: 230, fill: C.red, ink: C.paper } ),
	);
	pop( '#wrong', answers ); tl.show( '#should', answers + 0.8 ); tl.show( '#mix', refuses, { y: 30 } ); pop( '#refused', refuses + 1.1 ); shake( '#currency', refuses + 1.1 );

	// Ten prices that rise, then 40 equal ones
	const closes = [ ...Array.from( { length: 10 }, ( _, i ) => 100 + i / 10 ), ...Array( 40 ).fill( 100 ) ], series = bands( closes, 20 ), last = series.at( - 1 );

	if ( last.percent === null || Math.abs( last.percent - 0.75 ) > 0.001 ) throw new Error( `The price is at ${ last.percent } of the bands.` );

	const stops = d.cue( 'When a price' ), errors = d.cue( 'Rounding errors' ), sits = d.cue( 'and the price sits' );
	const px = ( i ) => 90 + i * 900 / 49, py = ( value ) => 720 - ( value - 100 ) * 170, curve = ( pick ) => series.map( ( band, i ) => band && `${ px( i ).toFixed( 1 ) } ${ py( pick( band ) ).toFixed( 1 ) }` ).filter( Boolean );

	show( 'bands', stops, { ground: C.midnight, title: '75% OF NOTHING', label: 'bollinger' },
		path( `M ${ curve( ( band ) => band.mean + band.width ).join( ' L ' ) } L ${ curve( ( band ) => band.mean - band.width ).reverse().join( ' L ' ) } Z`, { fill: '#9ecbff', 'fill-opacity': 0.25, stroke: '#9ecbff', sw: 5 } ),
		path( `M ${ closes.map( ( close, i ) => `${ px( i ).toFixed( 1 ) } ${ py( close ).toFixed( 1 ) }` ).join( ' L ' ) }`, { id: 'price', stroke: C.yellow, sw: 10, draw: true } ),
		group( 'lens', [
			line( 900, 740, 800, 900, { stroke: C.paper, sw: 6 } ), line( 980, 740, 980, 900, { stroke: C.paper, sw: 6 } ), circle( 940, 720, 42, { fill: 'none', stroke: C.paper, sw: 8 } ),
			rect( 90, 900, 900, 330, { fill: '#080f1b', stroke: C.paper, sw: 8, rx: 12 } ),
			line( 120, 960, 960, 960, { stroke: '#9ecbff', sw: 8 } ), line( 120, 1170, 960, 1170, { stroke: '#9ecbff', sw: 8 } ), line( 120, 1065, 960, 1065, { stroke: '#9ecbff', sw: 5, dash: '14 14' } ),
			mono( 130, 1048, last.mean, 40, '#9ecbff', { anchor: 'start' } ),
		] ),
		group( 'sits', [ circle( 730, 1170 - last.percent * 210, 24, { fill: C.yellow } ), head( 868, 1170 - last.percent * 210 + 78, `${ Math.round( last.percent * 100 ) }%`, 120, C.yellow ) ] ),
		group( 'off', [ sans( 540, 1290, 'The average of 20 times 100', 46, C.paper ) ] ),
	);
	tl.draw( '#price', stops, { duration: 1.6 } ); tl.show( '#lens', errors, { y: 40 } ); tl.show( '#off', errors + 0.3 ); pop( '#sits', sits );

	// for ( n = 7 + 1; n !== 7; n ++ )
	const range = d.cue( 'And if the model' ), counts = d.cue( 'the program counts' ), forever = d.cue( 'Forever' );

	show( 'range', range, { ground: C.red, title: 'STILL LOOKING', label: 'citedIds' },
		plate( 540, 540, [ 'As shown ', [ '[e7-e7]', C.yellow ]], { w: 820, h: 130, size: 64 } ),
		group( 'counter', [ head( 540, 970, 8, 380, C.paper, { id: 'n' } ) ] ),
		group( 'seek', [ sans( 540, 1080, 'looking for 7', 64, C.yellow ) ] ),
		stamp( 'forever', 540, 1210, 'FOREVER.', { size: 170 } ),
	);
	tl.show( '#counter', counts, { duration: 0.2 } );
	tl.count( '#n', counts + 0.6, 8, 99999, { duration: d.cue( 'Write a contract in' ) - counts - 0.5, ease: 'power4.in' } );
	tl.show( '#seek', d.cue( 'looking for 7' ) ); pop( '#forever', forever );

	end();

}
