// Writes the tables of the SSR denoiser research program from results/results.json to results/tables.md:
// node test/ssr-denoisers/report.js [directory of another results.json]

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { jobs } from './program.js';

const devBaseline = process.argv[ 2 ] === '--dev-baseline';
const devExtended = process.argv[ 2 ] === '--dev-extended';
const devRest = process.argv[ 2 ] === '--dev-rest';
const directory = process.argv[ 2 ] && ! devBaseline && ! devExtended && ! devRest ? pathToFileURL( path.resolve( process.argv[ 2 ] ) + path.sep ) : new URL( './results/', import.meta.url );
const file = JSON.parse( fs.readFileSync( new URL( devBaseline ? 'dev-baseline-results.json' : devExtended ? 'dev-extended-results.json' : devRest ? 'dev-rest-results.json' : 'results.json', directory ) ) );
const results = file.jobs;

const SCENES = [ 'Floor', 'Staircase', 'Motion', 'Edges', 'Light switch', 'Curved gloss' ];
const BINS = [ '0 - 0.05', '0.05 - 0.15', '0.15 - 0.3', '0.3 - 0.5', '0.5 - 1' ];

// errors are of display values in 0 to 1 and printed times 1000
const ERRORS = [ 'rmse', 'fine', 'mid', 'blotch', 'large', 'flicker', 'boil', 'trail', 'contact', 'floor' ];

const mean = ( values ) => values.reduce( ( sum, value ) => sum + value, 0 ) / values.length;
const deviation = ( values ) => Math.sqrt( mean( values.map( ( value ) => ( value - mean( values ) ) ** 2 ) ) * values.length / Math.max( 1, values.length - 1 ) );

// every measured candidate of the selected jobs, with its job
function select( filter ) {

	const list = [];

	for ( const sourceJob of jobs ) {

		if ( devRest && sourceJob.group !== 'dev-rest' ) continue;
		const job = devRest ? { ...sourceJob, group: sourceJob.comparisonGroup } : sourceJob;
		const result = results[ job.id ];

		if ( result === undefined || filter( job ) === false ) continue;

		for ( const candidate of result.candidates ) {

			if ( job.candidates.some( ( entry ) => entry.name === candidate.name ) ) list.push( { job, candidate: devRest && candidate.name === 'three.js' ? { ...candidate, name: 'three.js (PR #374)' } : candidate } );

		}

	}

	return list;

}

// the value of a column for one candidate: 'still.rmse', 'moving.bins.3.rmse' (a roughness bin), 'memory'
function read( candidate, column ) {

	const path = column.split( '.' );
	const metric = path[ path.length - 1 ];
	let value = candidate;

	if ( path[ 1 ] === 'bins' ) value = candidate.bins[ path[ 0 ] ][ path[ 2 ] ] ?? {};
	else if ( path.length === 2 ) value = candidate[ path[ 0 ] ] ?? {};

	value = value[ metric ];

	if ( value === undefined || value === null || Number.isNaN( value ) ) return null;

	return ERRORS.includes( metric ) ? value * 1000 : value;

}

const digits = ( column ) => /brightness|sharpness|coverage/.test( column ) ? 2 : /fireflies|memory|passes/.test( column ) ? 0 : 1;

function format( value, column, signed = false ) {

	if ( value === null || value === undefined || Number.isNaN( value ) ) return '';

	const text = value.toFixed( digits( column ) );

	return signed && value > 0 ? '+' + text : text;

}

// The mean of each column over the entries of a name. Columns ending in ' Δ' are the difference to the baseline row:
// the row before ('previous') or the row of a name.
function table( title, entries, names, columns, { baseline = null, labels = {}, note = '' } = {} ) {

	const rows = [];

	for ( const name of names ) {

		const own = entries.filter( ( entry ) => entry.candidate.name === name );

		if ( own.length === 0 ) continue;

		const row = { name, count: own.length };

		for ( const column of columns ) {

			const values = own.map( ( entry ) => read( entry.candidate, column ) ).filter( ( value ) => value !== null );

			row[ column ] = values.length > 0 ? mean( values ) : null;

		}

		rows.push( row );

	}

	if ( rows.length === 0 ) return '';

	const header = [ 'Candidate' ];
	const lines = rows.map( ( row ) => [ row.name ] );

	for ( const column of columns ) {

		const label = labels[ column ] ?? column.replace( /\./g, ' ' );
		const withDelta = baseline !== null && /rmse|sharpness|brightness|flicker|trail|boil/.test( column ) && ! /bins/.test( column );

		header.push( label );

		if ( withDelta ) header.push( 'Δ' );

		rows.forEach( ( row, i ) => {

			lines[ i ].push( format( row[ column ], column ) );

			if ( withDelta === false ) return;

			const reference = baseline === 'previous' ? rows[ i - 1 ] : rows.find( ( other ) => other.name === baseline );
			const delta = reference !== undefined && reference !== row && row[ column ] !== null && reference[ column ] !== null ? row[ column ] - reference[ column ] : null;

			lines[ i ].push( format( delta, column, true ) );

		} );

	}

	const text = [ header, header.map( () => '---' ), ...lines ].map( ( cells ) => `| ${ cells.join( ' | ' ) } |` ).join( '\n' );

	return `### ${ title }\n\n${ note ? note + '\n\n' : '' }${ text }\n\n`;

}

// one metric of every candidate per scene, and its mean
function byScene( title, entries, names, column, { scenes = SCENES, baseline = null, note = '' } = {} ) {

	const header = [ 'Candidate', ...scenes, 'Mean' ];

	if ( baseline !== null ) header.push( 'Δ', 'Scenes better', 'Scenes worse' );

	const values = ( name ) => scenes.map( ( scene ) => {

		const own = entries.filter( ( entry ) => entry.candidate.name === name && entry.job.scene === scene ).map( ( entry ) => read( entry.candidate, column ) ).filter( ( value ) => value !== null );

		return own.length > 0 ? mean( own ) : null;

	} );

	const present = names.filter( ( name ) => values( name ).some( ( value ) => value !== null ) );
	const lines = [];

	present.forEach( ( name, i ) => {

		const own = values( name );
		const cells = [ name, ...own.map( ( value ) => format( value, column ) ), format( mean( own.filter( ( value ) => value !== null ) ), column ) ];

		if ( baseline !== null ) {

			const referenceName = baseline === 'previous' ? present[ i - 1 ] : baseline;
			const reference = referenceName !== undefined && referenceName !== name ? values( referenceName ) : null;

			if ( reference === null ) {

				cells.push( '', '', '' );

			} else {

				// a scene counts when the difference is above the spread over seeds
				const pairs = own.map( ( value, j ) => [ value, reference[ j ] ] ).filter( ( [ a, b ] ) => a !== null && b !== null );
				const lower = pairs.filter( ( [ a, b ] ) => a < b * ( 1 - SPREAD ) ).length;
				const higher = pairs.filter( ( [ a, b ] ) => a > b * ( 1 + SPREAD ) ).length;
				const lowerIsBetter = ! /sharpness/.test( column );

				cells.push( format( mean( pairs.map( ( [ a, b ] ) => a - b ) ), column, true ), /brightness/.test( column ) ? '' : lowerIsBetter ? lower : higher, /brightness/.test( column ) ? '' : lowerIsBetter ? higher : lower );

			}

		}

		lines.push( cells );

	} );

	if ( lines.length === 0 ) return '';

	const text = [ header, header.map( () => '---' ), ...lines ].map( ( cells ) => `| ${ cells.join( ' | ' ) } |` ).join( '\n' );

	return `### ${ title }\n\n${ note ? note + '\n\n' : '' }${ text }\n\n`;

}

const names = ( entries ) => {

	const list = [ ...new Set( entries.map( ( entry ) => entry.candidate.name ) ) ];
	return [ ...list.filter( ( name ) => name === 'three.js dev' || name.startsWith( 'three.js dev, ' ) ), ...list.filter( ( name ) => name !== 'three.js dev' && ! name.startsWith( 'three.js dev, ' ) ) ];

};

let SPREAD = 0.02;

if ( devRest ) {

	const expected = jobs.filter( ( job ) => job.group === 'dev-rest' );
	if ( expected.length === 0 || expected.some( ( job ) => ! results[ job.id ] || job.candidates.some( ( candidate ) => ! results[ job.id ].candidates.some( ( result ) => result.name === candidate.name ) ) ) ) throw new Error( 'The dev-rest measurements are incomplete.' );

}

if ( devBaseline ) {

	const entries = select( ( job ) => job.group === 'dev-baseline' ).map( ( entry ) => entry.candidate.name === 'three.js' ? { ...entry, candidate: { ...entry.candidate, name: 'three.js (PR #374)' } } : entry );
	const scenes = new Set( entries.filter( ( entry ) => entry.candidate.name === 'three.js dev' ).map( ( entry ) => entry.job.scene ) );
	if ( scenes.size !== SCENES.length ) throw new Error( 'The dev baseline needs results for all six scenes.' );
	const list = [ 'three.js dev', ...names( entries ).filter( ( name ) => name !== 'three.js dev' ) ];
	const quality = [ 'cold.rmse', 'still.rmse', 'still.brightness', 'still.sharpness', 'moving.rmse', 'moving.flicker', 'moving.trail', 'moving.fireflies' ];
	let baselineOutput = '# Current dev baseline: complete denoisers\n\nProduction SSR, 960 x 540, matched 256-ray reference, one seed per scene. Hardware: NVIDIA RTX 3060 Ti. Errors are display-space RMSE times 1000; Δ is relative to three.js dev. Scene comparisons use a 2% threshold, not a measured seed spread for this run.\n\n';
	baselineOutput += table( 'Mean of six scenes, Δ to three.js dev', entries, list, quality, { baseline: 'three.js dev' } );
	for ( const column of [ 'cold.rmse', 'still.rmse', 'moving.rmse', 'still.sharpness', 'still.brightness', 'moving.flicker', 'moving.trail' ] ) baselineOutput += byScene( column + ' per scene', entries, list, column, { baseline: 'three.js dev' } );
	for ( const window of [ 'still', 'moving' ] ) {

		const floor = entries.filter( ( entry ) => entry.job.scene === 'Floor' );
		for ( const metric of [ 'rmse', 'sharpness' ] ) baselineOutput += table( `Floor, ${ window } ${ metric } per roughness`, floor, list, BINS.map( ( bin, i ) => `${ window }.bins.${ i }.${ metric }` ), { labels: Object.fromEntries( BINS.map( ( bin, i ) => [ `${ window }.bins.${ i }.${ metric }`, bin ] ) ) } );

	}

	fs.writeFileSync( new URL( 'dev-baseline.md', directory ), baselineOutput );
	process.exit( 0 );

}

if ( devExtended ) {

	let extendedOutput = '# Extended comparisons against current dev\n\nEach table uses measurements from the same run and input configuration. Δ is relative to three.js dev; scene comparisons use a 2% threshold.\n\n';
	const quality = [ 'cold.rmse', 'still.rmse', 'still.brightness', 'still.sharpness', 'moving.rmse', 'moving.flicker', 'moving.trail', 'moving.fireflies' ];
	const groups = [
		{ id: 'complete', title: 'Ideal rays', filter: ( job ) => job.input === 'Ideal rays', scenes: SCENES },
		{ id: 'finalists', title: 'Finalists at 1920 x 1080', filter: () => true, scenes: [ 'Floor', 'Motion', 'Light switch', 'Curved gloss' ] },
		...[ 0.25, 1, 4 ].map( ( speed ) => ( { id: 'speed', title: `Motion speed ${ speed }`, filter: ( job ) => job.speed === speed, scenes: [ 'Floor', 'Motion', 'Edges' ] } ) ),
		{ id: 'mix', title: 'Mixes', filter: () => true, scenes: SCENES }
	];

	for ( const group of groups ) {

		const entries = select( ( job ) => job.group === 'dev-extended' && job.comparisonGroup === group.id && group.filter( job ) ).map( ( entry ) => entry.candidate.name === 'three.js' ? { ...entry, candidate: { ...entry.candidate, name: 'three.js (PR #374)' } } : entry );
		if ( entries.length === 0 ) continue;
		const list = [ 'three.js dev', ...names( entries ).filter( ( name ) => name !== 'three.js dev' ) ];
		for ( const name of list ) {

			const actual = new Set( entries.filter( ( entry ) => entry.candidate.name === name ).map( ( entry ) => entry.job.scene ) );
			if ( actual.size !== group.scenes.length || group.scenes.some( ( scene ) => ! actual.has( scene ) ) ) throw new Error( `${ group.title }: incomplete scenes for ${ name }` );

		}

		extendedOutput += `## ${ group.title }\n\n`;
		extendedOutput += table( 'Mean, Δ to three.js dev', entries, list, quality, { baseline: 'three.js dev' } );
		for ( const column of [ 'still.rmse', 'moving.rmse' ] ) extendedOutput += byScene( `${ column } per scene`, entries, list, column, { baseline: 'three.js dev', scenes: group.scenes } );

	}

	fs.writeFileSync( new URL( 'dev-extended.md', directory ), extendedOutput );
	process.exit( 0 );

}

let output = '# SSR denoiser research: historical tables\n\nThese tables use PR #374 as the candidate named “three.js”; they do not use current dev as the baseline. See [current dev baseline tables](dev-baseline.md) for the new complete-denoiser comparison.\n\nGenerated by `node test/ssr-denoisers/report.js` from `results/results.json`. Errors are of display values (x / (1 + x)) times 1000; cold is frames 1 to 8 after a reset, still the last quarter of the still frames, moving the camera or object loop. Δ is the difference to the row named in the title.\n\n';

// the spread over seeds decides which differences count

const seeded = select( ( job ) => job.group === 'seeds' || ( job.group === 'complete' && job.input === 'Production SSR' && [ 'Floor', 'Motion', 'Staircase' ].includes( job.scene ) ) );
{

	const lines = [];
	const spreads = [];

	for ( const name of names( seeded ) ) {

		if ( name === 'Input' ) continue;

		const cells = [ name ];

		for ( const window of [ 'still', 'moving' ] ) {

			const relative = [];

			for ( const scene of [ 'Floor', 'Motion', 'Staircase' ] ) {

				const values = seeded.filter( ( entry ) => entry.candidate.name === name && entry.job.scene === scene ).map( ( entry ) => read( entry.candidate, window + '.rmse' ) );

				if ( values.length < 3 ) continue;

				cells.push( `${ mean( values ).toFixed( 1 ) } ± ${ deviation( values ).toFixed( 2 ) }` );
				relative.push( deviation( values ) / mean( values ) );

			}

			if ( relative.length > 0 ) {

				cells.push( ( mean( relative ) * 100 ).toFixed( 1 ) + '%' );
				spreads.push( mean( relative ) );

			}

		}

		if ( cells.length > 1 ) lines.push( cells );

	}

	if ( lines.length > 0 ) {

		SPREAD = Math.max( ...spreads );

		const header = [ 'Candidate', 'Floor still', 'Motion still', 'Staircase still', 'Spread', 'Floor moving', 'Motion moving', 'Staircase moving', 'Spread' ];

		output += `## Spread over seeds\n\nrmse as mean ± standard deviation over 8 seeds of the tracer's noise. The largest relative spread, ${ ( SPREAD * 100 ).toFixed( 1 ) }%, is the threshold for "better" and "worse" in the per-scene tables.\n\n`;
		output += [ header, header.map( () => '---' ), ...lines ].map( ( cells ) => `| ${ cells.join( ' | ' ) } |` ).join( '\n' ) + '\n\n';

	}

	// error = bias + variance: the variance is half the mean squared difference of two seeds at the same frame

	const split = [];

	for ( const name of names( seeded ) ) {

		const cells = [ name ];

		for ( const window of [ 'still', 'moving' ] ) {

			let squared = 0, noise = 0, pixels = 0, pair = 0, pairPixels = 0;

			// the input is in both batches of a seed, and its second copy is compared with the first of the same seed

			for ( const { candidate } of seeded.filter( ( entry ) => entry.candidate.name === name && entry.candidate.checkpoints?.[ window ]?.pair && ( name !== 'Input' || entry.job.id.endsWith( '/0' ) ) ) ) {

				const checkpoint = candidate.checkpoints[ window ];

				squared += checkpoint.error.squared; noise += checkpoint.error.noise; pixels += checkpoint.error.pixels;
				pair += checkpoint.pair.squared; pairPixels += checkpoint.pair.pixels;

			}

			if ( pairPixels === 0 ) continue;

			const error = Math.max( 0, ( squared - noise ) / pixels );
			const variance = pair / pairPixels / 2;

			cells.push( ( Math.sqrt( error ) * 1000 ).toFixed( 1 ), ( Math.sqrt( variance ) * 1000 ).toFixed( 1 ), ( Math.sqrt( Math.max( 0, error - variance ) ) * 1000 ).toFixed( 1 ) );

		}

		if ( cells.length > 1 ) split.push( cells );

	}

	if ( split.length > 0 ) {

		const header = [ 'Candidate', 'Still error', 'Still noise', 'Still bias', 'Moving error', 'Moving noise', 'Moving bias' ];

		output += '### Error split into noise and bias\n\nOver Floor, Motion and Staircase at the last still frame and three frames of the loop. Noise is what changes with the seed, bias is what stays (blur, lag, lost light, ghosting). Squares add: error² = noise² + bias². The input has no denoiser bias; differences between its estimated noise and error indicate estimator uncertainty.\n\n';
		output += [ header, header.map( () => '---' ), ...split ].map( ( cells ) => `| ${ cells.join( ' | ' ) } |` ).join( '\n' ) + '\n\n';

	}

}

// cards

output += '## Cards\n\n';

for ( const input of [ 'Card: constant', 'Card: clean', 'Card: known noise', 'Card: firefly' ] ) {

	const entries = select( ( job ) => job.group === 'cards' && job.input === input );

	output += table( input, entries, names( entries ), [ 'still.rmse', 'moving.rmse', 'still.brightness', 'moving.brightness', 'still.sharpness', 'still.fireflies', 'moving.fireflies' ] );

}

// ladders

const quality = [ 'cold.rmse', 'still.rmse', 'still.fine', 'still.blotch', 'still.flicker', 'still.brightness', 'still.sharpness', 'moving.rmse', 'moving.flicker', 'moving.boil', 'moving.trail', 'moving.sharpness', 'still.contact', 'moving.fireflies' ];
const cost = [ 'memory', 'passes' ];

output += '## Ladders\n\nEach rung adds one feature to the rung above it. Mean of the six scenes, production SSR input, matched reference.\n\n';

{

	const entries = select( ( job ) => job.group === 'ladder' );
	const ladders = { 'Shared base': [ 'Input', 'B1', 'B2', 'B3', 'B4', 'B5' ], 'AMD': [ 'B5', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7' ] };

	for ( const [ title, list ] of Object.entries( ladders ) ) {

		output += table( `${ title }: Δ to the rung before`, entries, list, [ ...quality, ...cost ], { baseline: 'previous' } );
		output += byScene( `${ title }: still rmse per scene`, entries, list, 'still.rmse', { baseline: 'previous' } );
		output += byScene( `${ title }: moving rmse per scene`, entries, list, 'moving.rmse', { baseline: 'previous' } );
		output += byScene( `${ title }: still sharpness per scene`, entries, list, 'still.sharpness', { baseline: 'previous' } );

	}

	output += table( 'three.js (PR #374) on the same runs', entries, [ 'three.js' ], [ ...quality, ...cost ] );

}

// take one out

{

	const baseline = 'AMD (ladder A7)';

	const entries = [ ...select( ( job ) => job.group === 'amd-without' ), ...select( ( job ) => job.group === 'complete' && job.input === 'Production SSR' ).filter( ( entry ) => entry.candidate.name === baseline ) ];
	const list = [ baseline, ...names( entries ).filter( ( name ) => name !== baseline && name !== 'Input' ) ];

	if ( entries.length > 6 ) {

		output += '## AMD: one feature out, pairs and switches\n\n';
		output += table( 'Δ to the complete denoiser, mean of the six scenes', entries, list, quality, { baseline } );
		output += byScene( 'Still rmse per scene', entries, list, 'still.rmse', { baseline } );
		output += byScene( 'Moving rmse per scene', entries, list, 'moving.rmse', { baseline } );

	}

}

// Complete comparisons are generated separately from matched current-dev measurements.

output += '## Complete denoisers\n\nSee [current dev baseline tables](dev-baseline.md) and [extended comparisons](dev-extended.md). Historical tables without a matching dev run are omitted.\n\n';

// three.js settings

{

	const entries = select( ( job ) => job.group === 'threejs' );

	if ( entries.length > 0 ) output += '## three.js (PR #374) settings\n\n' + table( 'Mean of the six scenes, Δ to the settings of the PR', entries, names( entries ), quality, { baseline: 'three.js' } ) + byScene( 'Still rmse per scene', entries, names( entries ), 'still.rmse', { baseline: 'three.js' } ) + byScene( 'Moving rmse per scene', entries, names( entries ), 'moving.rmse', { baseline: 'three.js' } );

}

// Mixes are generated separately from matched current-dev measurements.

output += '## Mixes\n\nSee [extended comparisons](dev-extended.md).\n\n';

// SVGF features

{

	const entries = [ ...select( ( job ) => job.group === 'svgf' ), ...select( ( job ) => job.group === 'complete' && job.input === 'Production SSR' ).filter( ( entry ) => [ 'pmndrs SVGF', 'pmndrs A-SVGF' ].includes( entry.candidate.name ) ) ];
	const list = [ 'pmndrs SVGF', ...names( entries ).filter( ( name ) => name.startsWith( 'SVGF' ) ), 'pmndrs A-SVGF', ...names( entries ).filter( ( name ) => name.startsWith( 'A-SVGF' ) ) ];

	if ( entries.length > 12 ) output += '## SVGF features\n\nThe SVGF filter of the pmndrs package with one option changed.\n\n' + table( 'Mean of the six scenes, Δ to pmndrs SVGF', entries, list, quality, { baseline: 'pmndrs SVGF' } ) + byScene( 'Still rmse per scene', entries, list, 'still.rmse', { baseline: 'pmndrs SVGF' } ) + byScene( 'Moving rmse per scene', entries, list, 'moving.rmse', { baseline: 'pmndrs SVGF' } );

}

// the tracer

output += '## Tracer\n\n';

for ( const [ reference, input, title ] of [[ 'ideal', 'Production SSR', 'Production SSR (ray reuse) against rays without reuse' ], [ 'ideal', 'Ideal rays', 'Rays without reuse against their own reference' ], [ 'matched', 'Production SSR', 'Production SSR against its matched reference' ]] ) {

	const entries = select( ( job ) => job.group === 'tracer-bias' && job.reference === reference && job.input === input );
	const columns = [ 'still.rmse', 'still.large', 'still.brightness', ...BINS.map( ( bin, i ) => `still.bins.${ i }.brightness` ), 'still.sharpness' ];

	output += table( `${ title }: mean of the six scenes, still`, entries, names( entries ), columns, { labels: Object.fromEntries( BINS.map( ( bin, i ) => [ `still.bins.${ i }.brightness`, `brightness ${ bin }` ] ) ) } );
	output += byScene( `${ title }: brightness per scene`, entries, names( entries ), 'still.brightness' );

}

{

	const scenes = [ 'Floor', 'Motion', 'Edges', 'Light switch' ];
	const columns = [ 'cold.rmse', 'still.rmse', 'moving.rmse', 'moving.flicker', 'moving.trail' ];

	for ( const input of [ 'Production SSR', 'Ideal rays' ] ) {

		const one = select( ( job ) => ( job.group === 'complete' || job.group === 'ladder' ) && job.input === input && scenes.includes( job.scene ) ).map( ( entry ) => ( { ...entry, job: { ...entry.job, label: '1 ray' } } ) );
		const more = select( ( job ) => job.group === 'tracer-rays' && job.input === input );
		const entries = [ ...one, ...more ].filter( ( entry ) => [ 'Input', 'three.js', 'three.js (PR #374)', 'three.js dev', 'B4', 'AMD (ladder A7)', 'pmndrs SVGF' ].includes( entry.candidate.name ) ).map( ( entry ) => ( { ...entry, candidate: { ...entry.candidate, name: `${ entry.candidate.name }, ${ entry.job.label }` } } ) );

		output += table( `${ input }: rays per pixel, mean of ${ scenes.join( ', ' ) }`, entries, names( entries ), columns );

	}

	const mask = select( ( job ) => job.group === 'tracer-rays' && job.tracer?.adaptive === true ).filter( ( entry ) => entry.candidate.name === 'Extra rays' );

	if ( mask.length > 0 ) {

		output += '### Share of pixels that get the extra rays\n\n| Scene | Cold | Still | Moving |\n| --- | --- | --- | --- |\n';

		for ( const { job, candidate } of mask ) output += `| ${ job.scene } | ${ [ 'cold', 'still', 'moving' ].map( ( window ) => ( candidate[ window ].level * 100 ).toFixed( 2 ) + '%' ).join( ' | ' ) } |\n`;

		output += '\n';

	}

}

// the noise of the tracer

{

	const entries = select( ( job ) => job.group === 'tracer-noise' );
	const list = names( entries );
	const columns = [ 'cold.rmse', 'still.rmse', 'still.fine', 'still.blotch', 'still.brightness', 'moving.rmse', 'moving.flicker', 'moving.boil', 'moving.fireflies' ];

	if ( entries.length > 0 ) {

		output += '### Noise of the tracer: mean of Floor, Motion, Edges, Light switch, Δ to Hierarchical Hashed Weyl\n\n';

		for ( const name of list ) {

			const own = entries.filter( ( entry ) => entry.candidate.name === name ).map( ( entry ) => ( { ...entry, candidate: { ...entry.candidate, name: entry.job.label } } ) );

			output += table( name, own, [ 'Hashed Weyl', 'FAST spatial', 'FAST spatio-temporal' ], columns, { baseline: 'Hashed Weyl' } ).replace( '### ', '#### ' );

		}

	}

}

// ray reuse under each denoiser

{

	const entries = select( ( job ) => job.group === 'reuse' );
	const columns = [ 'cold.rmse', 'still.rmse', 'still.fine', 'still.blotch', 'still.brightness', 'still.sharpness', 'moving.rmse', 'moving.flicker', 'moving.trail', 'moving.sharpness', 'moving.fireflies' ];

	if ( entries.length > 0 ) {

		output += '### Ray reuse under each denoiser: mean of the six scenes against the reference without reuse, Δ to ray reuse\n\n';

		for ( const name of names( entries ) ) {

			const own = entries.filter( ( entry ) => entry.candidate.name === name ).map( ( entry ) => ( { ...entry, candidate: { ...entry.candidate, name: entry.job.label } } ) );

			output += table( name, own, [ 'Ray reuse', 'No reuse' ], columns, { baseline: 'Ray reuse' } ).replace( '### ', '#### ' );
			output += byScene( `${ name }: still rmse per scene`, own, [ 'Ray reuse', 'No reuse' ], 'still.rmse', { baseline: 'Ray reuse' } ).replace( '### ', '#### ' );
			output += byScene( `${ name }: moving rmse per scene`, own, [ 'Ray reuse', 'No reuse' ], 'moving.rmse', { baseline: 'Ray reuse' } ).replace( '### ', '#### ' );

		}

	}

}

if ( devRest ) {

	const section = ( start, end ) => {

		const from = output.indexOf( start );
		const to = end ? output.indexOf( end, from ) : output.length;
		if ( from < 0 || to < 0 ) throw new Error( `Missing expected section ${ start }` );
		return output.slice( from, to );

	};

	const comparison = ( group, title, labels, scenes ) => {

		const entries = select( ( job ) => job.group === group );
		const rows = [];
		const columns = [ 'cold.rmse', 'still.rmse', 'moving.rmse' ];
		for ( const name of names( entries ) ) {

			const cells = [ name ];
			for ( const column of columns ) {

				const values = labels.map( ( label ) => {

					const own = entries.filter( ( entry ) => entry.candidate.name === name && entry.job.label === label );
					const found = new Set( own.map( ( entry ) => entry.job.scene ) );
					if ( found.size !== scenes.length || scenes.some( ( scene ) => ! found.has( scene ) ) ) throw new Error( `${ title }: incomplete scenes for ${ name }, ${ label }` );
					const metrics = own.map( ( entry ) => read( entry.candidate, column ) ).filter( ( value ) => value !== null );
					if ( metrics.length !== own.length ) throw new Error( `${ title }: missing ${ column } for ${ name }, ${ label }` );
					return mean( metrics );

				} );
				cells.push( format( values[ 0 ], column ) );
				for ( const value of values.slice( 1 ) ) cells.push( format( value - values[ 0 ], column, true ) );

			}

			rows.push( cells );

		}

		const header = [ 'Candidate', ...columns.flatMap( ( column ) => [ `${ column } (${ labels[ 0 ] })`, ...labels.slice( 1 ).map( ( label ) => `Δ ${ label }` ) ] ) ];
		return `### ${ title }\n\nMean of ${ scenes.join( ', ' ) }. Each Δ is relative to ${ labels[ 0 ] } for the same candidate.\n\n` + [ header, header.map( () => '---' ), ...rows ].map( ( cells ) => `| ${ cells.join( ' | ' ) } |` ).join( '\n' ) + '\n\n';

	};

	const summary = '## Compact tracer comparisons\n\n' + comparison( 'tracer-noise', 'FAST noise', [ 'Hashed Weyl', 'FAST spatial', 'FAST spatio-temporal' ], [ 'Floor', 'Motion', 'Edges', 'Light switch' ] ) + comparison( 'reuse', 'Ray reuse', [ 'Ray reuse', 'No reuse' ], SCENES );

	output = '# Matched current-dev comparison studies\n\nThese matched runs use the lab tracer and a common reference on NVIDIA RTX 3060 Ti. The configuration and scene subsets are identified in each section. Within-denoiser Δ columns compare the tracer intervention named in the table to that denoiser’s own original input; they do not imply an across-denoiser baseline. Errors are display-space RMSE times 1000.\n\n' + summary + section( '## Spread over seeds', '## Ladders' ) + section( '## Tracer', null );

}

const outputName = devRest ? 'dev-rest.md' : 'tables.md';
fs.writeFileSync( new URL( outputName, directory ), output );

console.log( `${ outputName }: ${ output.split( '\n' ).length } lines` );
