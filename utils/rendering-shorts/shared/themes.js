// The five looks of the shorts. A theme is the colors of `C` in draw.js, the fonts, how the captions are set
// (`plate`: a phrase on a plate, `karaoke`: a phrase whose words light up as they are said, `pop`: two or three
// words at a time), and optionally a `backdrop` (SVG under the diagram).

const SANS = '\'Inter\', \'Helvetica Neue\', sans-serif', MONO = '\'JetBrains Mono\', Menlo, monospace';

const grid = ( stroke ) => Array.from( { length: 32 }, ( _, i ) => `<path d="M ${ i * 60 } 0 V 1920 M 0 ${ i * 60 } H 1080" stroke="${ stroke }" stroke-width="${ i % 3 === 0 ? 3 : 1.5 }" />` ).join( '' );

export const THEMES = {

	// the look of the long explainers
	ink: {
		ground: '#0d0f12', panel: '#161a20', edge: '#2b323b', ink: '#f4f1ea', dim: '#9aa3ad', faint: '#5b636c',
		sun: '#ffb84d', bounce: '#5ad1e6', warn: '#ff6b5e', good: '#7adc6c',
		font: SANS, head: SANS, mono: MONO, captions: 'plate', capBg: 'rgb( 13 15 18 / 82% )', capFg: '#f4f1ea',
	},

	// a technical drawing
	blueprint: {
		ground: '#0c2d52', panel: '#123a66', edge: '#2f5f93', ink: '#eef6ff', dim: '#9dc0e6', faint: '#4f7fb3',
		sun: '#ffd84d', bounce: '#7fe7ff', warn: '#ff8a7a', good: '#8df0a0',
		font: 'Menlo, monospace', head: '\'DIN Condensed\', \'DIN Alternate\', sans-serif', mono: 'Menlo, monospace', captions: 'karaoke',
		backdrop: grid( '#123a66' ),
	},

	// print: a light ground with a grey grid, and a serif
	paper: {
		ground: '#f4efe4', panel: '#e9e2d3', edge: '#cfc6b3', ink: '#1d1b18', dim: '#6a645a', faint: '#a59d8e',
		sun: '#1f5fd0', bounce: '#0f8a80', warn: '#d9432b', good: '#2c8f52',
		font: 'Charter, Georgia, serif', head: 'Charter, Georgia, serif', mono: 'Menlo, monospace', captions: 'plate', capBg: '#1d1b18', capFg: '#f4efe4',
		backdrop: grid( '#e3ddd0' ),
	},

	// an arcade screen
	neon: {
		ground: '#08060f', panel: '#15102a', edge: '#352a5c', ink: '#ffffff', dim: '#b3a8d9', faint: '#5c4f8a',
		sun: '#ff3ea5', bounce: '#29e6ff', warn: '#ffd23e', good: '#b6ff3b',
		font: 'Futura, \'Avenir Next\', sans-serif', head: 'Futura, \'Avenir Next\', sans-serif', mono: 'Menlo, monospace', captions: 'pop',
	},

	// a night sky: indigo, a warm light, captions on a light plate
	dusk: {
		ground: '#12182b', panel: '#1c2440', edge: '#34406b', ink: '#f3f1ea', dim: '#aab3cf', faint: '#5a678f',
		sun: '#ffc24b', bounce: '#6fc3ff', warn: '#ff7a6b', good: '#6fe0a2',
		font: '\'Avenir Next\', \'Helvetica Neue\', sans-serif', head: '\'Avenir Next\', \'Helvetica Neue\', sans-serif', mono: 'Menlo, monospace', captions: 'plate', capBg: '#f3f1ea', capFg: '#12182b',
		backdrop: '<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2547" /><stop offset="1" stop-color="#0c1020" /></linearGradient></defs><rect width="1080" height="1920" fill="url(#sky)" />',
	},

};
