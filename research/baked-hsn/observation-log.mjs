import process from 'node:process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname( fileURLToPath( import.meta.url ) );
const rows = [];
const read = path => JSON.parse( readFileSync( join( dir, path ), 'utf8' ) );
const add = ( source, condition, sampler, metric, value, decision ) => {
	if ( ! Number.isFinite( value ) ) throw new Error( `Invalid ${source} ${metric}` );
	const hypothesis = source.includes( 'bake-timer' ) ? 'Validate synthetic timer and queue completion.' : source.includes( 'noise4k' ) || metric === 'fps' ? 'Compare completed-pass throughput.' : 'Measure sampler or filter error under the stated condition.';
	rows.push( { id: `${source}:${rows.length + 1}`, source, hypothesis, condition, sampler, bake_ms: 'n/a', metric, value, delta_vs_hsn: '', delta_vs_fast: '', decision } );
};

for ( const file of [ 'reset-history.json', 'reset-crossed.json', 'scalar-thresholds.json', 'box-thresholds.json', 'scalar-spectrum.json', 'filter-histories.json' ] ) {
	const data = read( file );
	for ( const r of data.results ) {
		const condition = `seed=${r.seed ?? 'fixed atlas'}; start=${r.start}; frame=${r.frame ?? 'n/a'}; history=${r.frames ?? 'n/a'}; filter=${r.filter ?? 'default'}; integrand=${r.integrand ?? file.replace( '.json', '' )}`;
		const metric = r.rmse !== undefined ? 'rmse' : r.pooled_rmse !== undefined ? 'pooled_rmse' : 'low_frequency_db';
		add( file, condition, r.sampler, metric, r[ metric ], 'Descriptive development observation; no parity inference.' );
	}
}

const spatial = read( 'spatial-reproduction.json' );
for ( const [ sampler, r ] of Object.entries( spatial.results ) ) add( 'spatial-reproduction.json', 'historical spatial protocol; pooled realizations', sampler, 'pooled_rmse', r.pooled_rmse, 'Historical metric reproduced; quantization differs between samplers.' );
for ( const r of read( 'disk-warp-histories.json' ).results ) {
	for ( const [ integrand, value ] of Object.entries( r.rmse ) ) add( 'disk-warp-histories.json', `root seed=${r.seed ?? 'fixed atlas'}; start=${r.start}; history=${r.frames}; integrand=${integrand}`, r.sampler, 'rmse', value, 'Descriptive development observation; one fixed FAST atlas.' );

}
const quantized = read( 'two-value-quantized.json' );
for ( const [ field, ages ] of [ [ 'prefix_results', quantized.prefixes ], [ 'reset_results', quantized.reset_ages ] ] ) {
	for ( const r of quantized[ field ] ) for ( const [ index, value ] of r.pooled_rmse.entries() ) add( 'two-value-quantized.json', `${field}; root seed=${r.root_seed ?? 'none'}; pair=${r.effective_seed_pair ?? 'fixed atlas'}; start=${r.start ?? 0}; frames=${ages[ index ]}`, r.sampler, 'pooled_rmse', value, 'Descriptive development observation; one fixed FAST atlas.' );

}
for ( const r of read( 'two-value-filter-grid.json' ).results ) add( 'two-value-filter-grid.json', `root seed=${r.root_seed ?? 'fixed atlas'}; start=${r.start}; history=${r.frames}; filter=${r.filter}`, r.sampler, 'pooled_rmse', r.pooled_rmse, 'Descriptive development observation; one fixed FAST atlas.' );
const scalar = read( 'one-value-quantized.json' );
for ( const [ field, ages ] of [ [ 'prefix_results', scalar.prefixes ], [ 'reset_results', scalar.reset_ages ] ] ) {
	for ( const r of scalar[ field ] ) for ( const [ index, value ] of r.pooled_rmse.entries() ) add( 'one-value-quantized.json', `${field}; root seed=${r.root_seed ?? 'fixed atlas'}; start=${r.start ?? 0}; frames=${ages[ index ]}`, r.sampler, 'pooled_rmse', value, 'Descriptive development observation; one fixed FAST atlas.' );

}
for ( const r of read( 'spectral-shape.json' ).results ) {
	for ( const metric of [ 'peak_fraction', 'anisotropy_db' ] ) add( 'spectral-shape.json', `seed=${r.seed}; start=${r.start}; frame=${r.frame}; individual periodogram`, r.sampler, metric, r[ metric ], 'Correlated frames; not the historical ensemble protocol.' );

}
for ( const file of [ 'temporal-spectrum-reproduction.json', 'spatial-over-time-reproduction.json', 'two-value-convergence-reproduction.json' ] ) {
	const data = read( file );
	const append = ( sampler, condition, object, prefix = '' ) => {

		for ( const [ key, value ] of Object.entries( object ) ) {

			const metric = prefix ? `${prefix}/${key}` : key;
			if ( typeof value === 'number' ) add( file, condition, sampler, metric, value, 'Historical protocol; sampler quantization differs and FAST is one atlas.' );
			else append( sampler, condition, value, metric );

		}

	};
	for ( const [ sampler, values ] of Object.entries( data.historical ) ) append( sampler, 'historical protocol', values );
	for ( const [ seed, values ] of Object.entries( data.hsn_effective_development_seeds ?? data.hsn_development_seed_pairs ) ) append( 'hsn', `effective development seed(s)=${seed}`, values );

}
for ( const r of read( 'ssr-results.json' ).runs ) for ( const metric of [ 'bias', 'rmse', 'flicker' ] ) add( 'ssr-results.json', `static SSR; capture=${r.name}`, r.sampler, metric, r[ metric ], 'History offsets share scene and seed; no parity inference.' );
for ( const r of read( 'ssr-flip.json' ).results ) add( 'ssr-flip.json', `static SSR snapshot=${r.name}; LDR-FLIP`, r.sampler, 'mean_flip', r.mean_flip, 'Exploratory tone-mapped snapshots; no parity inference.' );
for ( const sub of [ 'ssr-metadata', 'noise4k', 'bake-timer-probe', 'bake-timer-probe/extended', 'bake-timer-probe/runner-validation', 'noise4k/runner-validation', 'ssr-metadata/throughput-validation' ] ) {
	for ( const name of readdirSync( join( dir, sub ) ).filter( n => n.endsWith( '.json' ) ).sort() ) {
		const file = `${sub}/${name}`, d = read( file ), r = d.result;
		if ( ! r ) continue;
		if ( sub.startsWith( 'bake-timer' ) ) {
			for ( const metric of [ 'gpuMs', 'wallMs' ] ) add( file, 'synthetic timer probe; see source scope', 'synthetic', metric, r[ metric ], 'Instrumentation only; not a baker measurement.' );
		} else if ( r.ms !== undefined ) {
			add( file, `capture=${d.job.name}; warmup=${r.warmup}; frames=${r.frames}`, d.job.query, 'capture_wall_ms', r.ms, 'Capture metadata only; not a sustained throughput measurement.' );
		} else if ( r.fps !== undefined ) {
			add( file, `completed frames=${r.frames}; seconds=${r.seconds}; ${d.job.query}`, d.job.query, 'fps', r.fps, 'Hardware throughput observation; not quality or bake time.' );
		}
	}
}
// Compare only individual observations in the same source and condition. The
// fixed FAST atlas can be compared to each HSN seed at the same start, but
// its window is not an independent seed realization.
for ( const row of rows ) {
 if ( [ 'ssr-results.json', 'ssr-flip.json' ].includes( row.source ) ) {
  const index = row.condition.match( /_r(\d+)/ )?.[ 1 ];
  for ( const sampler of [ 'hsn', 'fast' ] ) {
   const match = rows.find( other => other.source === row.source && other.metric === row.metric && other.sampler === sampler && other.condition.match( /_r(\d+)/ )?.[ 1 ] === index );
   if ( match ) row[ `delta_vs_${sampler}` ] = row.value - match.value;
  }
  continue;
 }
 if ( ! [ 'reset-history.json', 'reset-crossed.json', 'scalar-thresholds.json', 'box-thresholds.json', 'scalar-spectrum.json', 'filter-histories.json' ].includes( row.source ) ) continue;
 const same = rows.filter( other => other.source === row.source && other.metric === row.metric && other.condition === row.condition );
 const fast = same.find( other => other.sampler === 'fast' ) ?? rows.find( other => other.source === row.source && other.metric === row.metric && other.sampler === 'fast' && other.condition.replace( /seed=[^;]+/, 'seed=*' ) === row.condition.replace( /seed=[^;]+/, 'seed=*' ) );
 const hsn = same.find( other => other.sampler === 'hsn' );
 if ( hsn ) row.delta_vs_hsn = row.value - hsn.value;
 if ( fast ) row.delta_vs_fast = row.value - fast.value;
}
const columns = [ 'id', 'source', 'hypothesis', 'condition', 'sampler', 'bake_ms', 'metric', 'value', 'delta_vs_hsn', 'delta_vs_fast', 'decision' ];
const csv = v => `"${String( v).replaceAll( '"', '""' )}"`;
const output = [ columns.join( ',' ), ...rows.map( row => columns.map( c => csv( row[ c ] ) ).join( ',' ) ) ].join( '\n' ) + '\n';
const dest = process.argv[ 2 ];
if ( dest ) writeFileSync( dest, output ); else process.stdout.write( output );
