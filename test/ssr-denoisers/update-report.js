// Update the report's cross-denoiser tables from the matched measurement reports.
// Generate dev-extended.md and dev-rest.md with report.js before running this script.
import fs from 'node:fs';

const directory = new URL( './', import.meta.url );
const read = ( path ) => fs.readFileSync( new URL( path, directory ), 'utf8' ).replace( /\r\n/g, '\n' );
const baseline = read( 'results/dev-baseline.md' );
const extended = read( 'results/dev-extended.md' );
const rest = read( 'results/dev-rest.md' );
let report = read( 'REPORT.md' );

function section( text, heading ) {

	const match = /^(#{1,6}) /.exec( heading );
	if ( ! match ) throw new Error( `Invalid heading: ${ heading }` );
	const lines = text.split( '\n' );
	const start = lines.indexOf( heading );
	if ( start < 0 ) throw new Error( `Missing section: ${ heading }` );
	let end = start + 1;
	while ( end < lines.length && ! new RegExp( `^#{1,${ match[ 1 ].length }} ` ).test( lines[ end ] ) ) end ++;
	return lines.slice( start, end ).join( '\n' );

}

function table( text, heading, { prefix = false } = {} ) {

	const lines = section( text, heading ).split( '\n' );
	const start = lines.findIndex( ( line ) => line.startsWith( '| ' ) );
	if ( start < 0 ) throw new Error( `Missing table: ${ heading }` );
	let end = start;
	while ( end < lines.length && lines[ end ].startsWith( '| ' ) ) end ++;
	const cells = lines.slice( start, end ).map( ( line ) => line.slice( 1, - 1 ).split( '|' ).map( ( cell ) => cell.trim() ) );
	if ( cells.length < 4 || ( prefix ? ! cells[ 2 ][ 0 ].startsWith( 'three.js dev, ' ) : cells[ 2 ][ 0 ] !== 'three.js dev' ) || cells.some( ( row ) => row.length !== cells[ 0 ].length ) ) throw new Error( `Invalid or missing dev-first comparison: ${ heading }` );
	return { text: lines.slice( start, end ).join( '\n' ), cells };

}

function replaceBetween( text, start, end, replacement ) {

	const from = text.indexOf( start + '\n' );
	const to = text.indexOf( end + '\n', from + 1 );
	if ( from < 0 || to < 0 ) throw new Error( `Missing report boundaries: ${ start }, ${ end }` );
	return text.slice( 0, from ) + replacement.trimEnd() + '\n\n' + text.slice( to );

}

const motion = [ '0.25', '1', '4' ].map( ( speed ) => {

	const group = section( extended, `## Motion speed ${ speed }` );
	const result = table( group, '### Mean, Δ to three.js dev' );
	const column = result.cells[ 0 ].indexOf( 'moving rmse' );
	if ( column < 0 ) throw new Error( `Missing moving rmse at speed ${ speed }` );
	return new Map( result.cells.slice( 2 ).map( ( row ) => [ row[ 0 ], row[ column ] ] ) );

} );
const candidates = [ ...motion[ 0 ].keys() ];
if ( candidates[ 0 ] !== 'three.js dev' || motion.some( ( values ) => values.size !== candidates.length || candidates.some( ( name ) => ! values.has( name ) || values.get( name ) === '' || ! Number.isFinite( Number( values.get( name ) ) ) ) ) ) throw new Error( 'Motion speed tables have different candidates or missing values.' );
const speedTable = [ '| Candidate | 0.25x | 1x | 4x |', '| --- | --- | --- | --- |', ...candidates.map( ( name ) => `| ${ name } | ${ motion.map( ( values ) => values.get( name ) ).join( ' | ' ) } |` ) ].join( '\n' );
const finalists = table( section( extended, '## Finalists at 1920 x 1080' ), '### Mean, Δ to three.js dev' ).text;
const comparison = table( baseline, '### Mean of six scenes, Δ to three.js dev' );
const comparisonNames = [ 'three.js dev', 'pmndrs FFX', 'pmndrs SVGF', 'pmndrs A-SVGF', 'pmndrs recurrent' ];
const comparisonRows = comparisonNames.map( ( name ) => {

	const rows = comparison.cells.slice( 2 ).filter( ( row ) => row[ 0 ] === name );
	if ( rows.length !== 1 ) throw new Error( `Missing or duplicate baseline candidate: ${ name }` );
	return rows[ 0 ];

} );
const pmndrsTable = [ ...comparison.cells.slice( 0, 2 ), ...comparisonRows ].map( ( row ) => `| ${ row.join( ' | ' ) } |` ).join( '\n' );
const pmndrsSection = section( report, '## pmndrs `denoiser`' );
const oldTableStart = pmndrsSection.indexOf( '| ' );
if ( oldTableStart < 0 ) throw new Error( 'Missing pmndrs comparison table.' );
const oldTableEnd = pmndrsSection.indexOf( '\n\n', oldTableStart );
if ( oldTableEnd < 0 ) throw new Error( 'Missing end of pmndrs comparison table.' );
const provenance = 'Matched production SSR, 960 x 540, mean of six scenes on NVIDIA RTX 3060 Ti. Δ is relative to three.js dev.';
let pmndrsPrefix = pmndrsSection.slice( 0, oldTableStart );
if ( ! pmndrsPrefix.includes( provenance ) ) pmndrsPrefix += provenance + '\n\n';
report = report.replace( pmndrsSection, pmndrsPrefix + pmndrsTable + pmndrsSection.slice( oldTableEnd ) );

const rays = table( rest, '### Production SSR: rays per pixel, mean of Floor, Motion, Edges, Light switch', { prefix: true } );
// A ray-count table has several dev rows; require its first row to be the dev 1-ray control.
if ( ! rays.cells.some( ( row ) => row[ 0 ] === 'three.js dev, 1 ray' ) ) throw new Error( 'Missing the dev 1-ray control.' );
function requireCandidates( result, heading, required ) {

	const names = result.cells.slice( 2 ).map( ( row ) => row[ 0 ] );
	if ( new Set( names ).size !== names.length || required.some( ( name ) => ! names.includes( name ) ) ) throw new Error( `Incomplete candidates in ${ heading }` );
	if ( result.cells.slice( 2 ).some( ( row ) => row.slice( 1 ).some( ( cell ) => cell === '' || ! Number.isFinite( Number( cell ) ) ) ) ) throw new Error( `Missing numeric values in ${ heading }` );

}

requireCandidates( rays, 'ray counts', [ 'three.js dev, 1 ray', 'three.js dev, 2 rays', 'three.js dev, 4 rays where history is missing' ] );
const noiseResult = table( rest, '### Error split into noise and bias' );
const fastResult = table( rest, '### FAST noise' );
const reuseResult = table( rest, '### Ray reuse' );
for ( const [ result, heading ] of [[ noiseResult, 'noise and bias' ], [ fastResult, 'FAST noise' ], [ reuseResult, 'ray reuse' ]] ) requireCandidates( result, heading, [ 'three.js dev', 'three.js (PR #374)', 'AMD (ladder A7)', 'pmndrs A-SVGF' ] );
const noise = noiseResult.text;
const fast = fastResult.text;
const reuse = reuseResult.text;
const tracer = `### More rays per pixel

Production SSR, mean of Floor, Motion, Edges and Light switch, on the same frames. Errors are display-space RMSE times 1000. The 4-ray adaptive configuration traces extra rays where history is missing.

${ rays.text }

### Noise and bias

Eight seeds on Floor, Motion and Staircase. Noise is the component that changes between seeds; bias is estimated from the remaining squared error. The input has no denoiser bias and indicates estimator uncertainty.

${ noise }

### FAST blue noise in place of Hashed Weyl

Mean of Floor, Motion, Edges and Light switch. The reference keeps Hashed Weyl. Each Δ compares a FAST texture with Hashed Weyl under the same denoiser.

${ fast }

### Ray reuse under each denoiser

Mean of six scenes against the reference without reuse. Each Δ compares no reuse with reuse under the same denoiser.

${ reuse }

The full results, including scene values and more metrics, are in [the matched tracer tables](results/dev-rest.md).`;
const tracerHeading = report.includes( '### More rays per pixel\n' ) ? '### More rays per pixel' : '### More rays do not fix motion';
report = replaceBetween( report, tracerHeading, '### Half-float history rounds down on Apple GPUs', tracer );
const resolution = `### Speed of the motion

Moving RMSE, mean of Floor, Motion and Edges. The loop is replayed at each speed using matched inputs and references.

${ speedTable }

### At 1920 x 1080

Mean of Floor, Motion, Light switch and Curved gloss. Δ is relative to three.js dev. See [the extended tables](results/dev-extended.md) for per-scene results.

${ finalists }`;
report = replaceBetween( report, '### Speed of the motion', '## By eye', resolution );

// Preserve feature-isolation sections while replacing matched multi-approach studies.
let historical = read( 'results/tables.md' );
historical = historical.replace( 'These tables use PR #374 as the candidate named “three.js”; they do not use current dev as the baseline. See [current dev baseline tables](dev-baseline.md) for the new complete-denoiser comparison.', 'The seed, card and tracer studies below use matched current-dev measurements. Historical feature-isolation tables refer to PR #374. See [current dev baseline tables](dev-baseline.md) for the complete-denoiser comparison.' );
const studies = section( rest, '## Spread over seeds' ).trimEnd() + '\n\n' + section( rest, '## Cards' ).trimEnd();
historical = replaceBetween( historical, '## Spread over seeds', '## Ladders', studies );
const tracerStart = historical.indexOf( '## Tracer\n' );
if ( tracerStart < 0 ) throw new Error( 'Missing tracer section in historical tables.' );
historical = historical.slice( 0, tracerStart ) + section( rest, '## Tracer' ).trimEnd() + '\n';

// Write only after all source tables and report boundaries have been validated.
fs.writeFileSync( new URL( 'REPORT.md', directory ), report );
fs.writeFileSync( new URL( 'results/tables.md', directory ), historical );
console.log( 'Updated report and matched multi-approach studies.' );
