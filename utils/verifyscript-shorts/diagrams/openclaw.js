// The OpenClaw case study: https://verifyscript.org/docs/case-studies/openclaw

import { C, group, rect } from '../shared/draw.js';
import { head, mono, plate, sans, story } from '../shared/scenes.js';

// The number in formatPromptCacheHitRate of src/shared/prompt-cache-hit-rate.ts
const percent = ( rate ) => Math.floor( rate * 10_000 ) / 100;

export default function ( d ) {

	const { tl } = d, { show, pop, shake, cover, hook, grid, why, end } = story( d );

	if ( percent( 0.57 ).toFixed( 2 ) !== '56.99' || percent( 0.58 ) !== 58 ) throw new Error( 'The rate is right.' );

	cover( { bugs: 10, project: 'OpenClaw' } );
	hook( {
		title: 'WHAT IS 57 OF 100?',
		source: [ '/**', ' * @ensures implies(', ' *   rate === 0.57,', ' *   result === 57)', ' */', 'const percent = (rate) =>', '  Math.floor(rate * 10_000)', '    / 100;' ],
		rule: [ 1, 3 ], simplified: true,
		output: [ 'rate = 0.57', [ ' → 56.99', C.fn ]],
	} );

	const says = d.cue( 'It says 56.99' ), strikes = d.cue( 'Floating point strikes' );

	show( 'percent', says, { ground: C.ink, title: 'CACHE HIT RATE', label: 'formatPromptCacheHitRate' },
		head( 540, 760, `${ percent( 0.57 ).toFixed( 2 ) }%`, 340, C.fn ), group( 'real', [ sans( 540, 870, 'should be 57.00%', 56, C.paper ) ] ),
		group( 'float', [ plate( 540, 1040, '0.57 * 10000', { w: 920, h: 110, size: 60, fill: '#2b2421' } ), plate( 540, 1180, String( 0.57 * 10000 ), { w: 920, h: 130, size: 70, fill: C.red } ) ] ),
	);
	tl.show( '#real', says + 0.7 ); tl.show( '#float', strikes, { y: 30 } ); shake( '#percent', strikes );

	grid( { contracts: 250, functions: 2533 } );
	why( { proof: '✓ 2,917 tests pass', got: 'These bugs' } );

	// The finished text, and the parts that are sent on the way
	const explain = d.cue( 'Let the assistant' ), loses = d.cue( 'and the streamed' ), hole = d.cue( 'the live one' );
	const bubble = ( id, y, name, middle, fill ) => group( id, [ rect( 70, y, 940, 320, { fill: '#1b283d', rx: 40 } ), sans( 120, y + 70, name, 42, '#acbbcd', { anchor: 'start' } ), mono( 120, y + 165, 'Write', 58, C.paper, { anchor: 'start' } ), middle, mono( 120, y + 265, 'to send audio.', 58, C.paper, { anchor: 'start' } ), fill ] );

	show( 'stream', explain, { ground: C.midnight, title: 'LOST IN THE STREAM', label: 'createTextProjection' },
		bubble( 'finished', 480, 'Finished', mono( 330, 645, '[[audio_as_voice]]', 58, C.yellow, { anchor: 'start' } ), '' ),
		bubble( 'live', 860, 'Live', '', group( 'gap', [ rect( 326, 966, 640, 84, { stroke: C.fn, sw: 8, dash: '18 14', rx: 10 } ), sans( 646, 1026, 'nothing here', 46, C.fn ) ] ) ),
	);
	tl.show( '#live', loses, { y: 40 } ); pop( '#gap', hole );

	// The unit is picked before the number is rounded
	const tokens = 999960000;

	if ( ( tokens / 1e6 ).toFixed( 1 ) !== '1000.0' ) throw new Error( 'The number of tokens is right.' );

	const billion = d.cue( 'Just below a billion' ), shows = d.cue( 'it shows one thousand' );

	show( 'billion', billion, { ground: C.paper, title: 'ONE THOUSAND MILLION', label: 'formatCompactTokenCount' },
		sans( 540, 560, `${ tokens.toLocaleString( 'en-US' ) } tokens`, 62, C.ink ),
		group( 'thousand', [ plate( 540, 760, `${ ( tokens / 1e6 ).toFixed( 1 ) }m`, { w: 900, h: 280, size: 250, fill: C.red, font: head } ) ] ), group( 'b', [ head( 540, 1180, 'AKA 1.0B', 190, C.ink ) ] ),
	);
	pop( '#thousand', shows ); pop( '#b', shows + 0.8 );

	// 100 tokens of the prompt, of which 20 were written to the cache
	const send = d.cue( 'And send 100' ), written = d.cue( '20 of them' ), report = d.cue( 'and the report' ), then = d.cue( 'Then 80' );
	const sent = 100, cached = 20, answer = 10, total = 110;

	if ( sent - cached + answer === total ) throw new Error( 'The report adds up.' );

	show( 'sum', send, { ground: C.red, title: 'NEW MATH', label: 'toOpenAiChatCompletionsUsage' },
		Array.from( { length: sent }, ( _, k ) => rect( 110 + ( k % 20 ) * 43.5, 480 + Math.floor( k / 20 ) * 54, 36, 44, { fill: C.paper, rx: 5, cls: k % 20 >= 16 ? 'written' : undefined } ) ),
		group( 'reported', [ sans( 540, 850, 'prompt tokens reported', 50, C.paper ), head( 540, 1030, sent - cached, 210, C.yellow ) ] ),
		group( 'math', [ plate( 540, 1180, `${ sent - cached } + ${ answer } = ${ total }`, { w: 900, h: 210, size: 170, font: head, fill: C.ink, ink: C.yellow } ) ] ),
	);
	tl.to( '.written', { fill: C.yellow, duration: 0.15, stagger: 0.02 }, written ); tl.to( '.written', { opacity: 0.15, duration: 0.3 }, report ); tl.show( '#reported', report ); pop( '#math', then ); shake( '#sum', d.cue( 'makes 110' ) );

	end();

}
