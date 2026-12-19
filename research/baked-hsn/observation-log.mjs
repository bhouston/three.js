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
	for ( const metric of [ 'peak_fraction', 'anisotropy_db' ] ) add( 'spectral-shape.json', `paired HSN root seed=${r.seed}; start=${r.start}; frame=${r.frame}; individual periodogram`, r.sampler, metric, r[ metric ], 'Paired seed labels the HSN run, not an independently seeded FAST atlas; correlated frames; not the historical ensemble protocol.' );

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
// Additional matched-quantization development baselines. Each row references
// the source JSON; fixed-asset windows are correlated, not independent seeds.
const recordSeries = ( file, sampler, condition, values, frames, decision ) => {
 if ( values.length !== frames.length ) throw new Error( `Frame count mismatch in ${file}` );
 for ( const [ index, value ] of values.entries() ) add( file, `${condition}; frames=${frames[ index ]}`, sampler, 'pooled_rmse', value, decision );
};
const white = read( 'white-baseline.json' );
for ( const [ dimensions, seeds ] of Object.entries( white.results ) ) for ( const seed of seeds ) {
 const label = `dimensions=${dimensions}; white salt seed=${seed.seed}`;
 const decision = 'PCG salt seeds are a distinct namespace from HSN root seeds; reset windows overlap.';
 recordSeries( 'white-baseline.json', 'white', `${label}; prefix; no spatial filter`, seed.prefix.pooled_rmse, white.prefixes, decision );
 for ( const window of seed.reset ) recordSeries( 'white-baseline.json', 'white', `${label}; reset start=${window.start}; EMA and Gaussian`, window.pooled_rmse, white.reset_ages, decision );
}
const gsa = read( 'gsa-baseline.json' );
for ( const [ field, ages ] of [ [ 'prefix_results', gsa.prefixes ], [ 'reset_results', gsa.reset_ages ] ] ) for ( const entry of gsa[ field ] ) {
 recordSeries( 'gsa-baseline.json', 'gsa', `dimensions=1; fixed seed-1 scalar atlas; ${field}; start=${entry.start ?? 0}`, entry.pooled_rmse, ages, 'One fixed GSA atlas; correlated windows; not a bake-time experiment.' );
}
for ( const [ file, sampler, provenance ] of [
 [ 'stbn-baseline.json', 'stbn', 'one fixed atlas per dimension; external archive' ],
 [ 'vc-weyl-baseline.json', 'vc_weyl', 'one fixed seed-1 rank mask with Weyl playback' ]
] ) {
 const data = read( file );
 for ( const [ dimensions, runs ] of Object.entries( data.results ) ) {
  recordSeries( file, sampler, `dimensions=${dimensions}; ${provenance}; prefix; no spatial filter`, runs.prefix.pooled_rmse, data.prefixes, 'One fixed asset; windows are correlated; no parity inference.' );
  for ( const window of runs.reset ) recordSeries( file, sampler, `dimensions=${dimensions}; ${provenance}; reset start=${window.start}; EMA and Gaussian`, window.pooled_rmse, data.reset_ages, 'One fixed asset; windows are correlated; no parity inference.' );
 }
}
// Development-only baselines and diagnostics. New sources intentionally do not
// receive inferred cross-source or cross-sampler deltas.
const ign = read( 'ign-baseline.json' );
for ( const [ dimensions, run ] of Object.entries( ign.results ) ) {
 const decision = 'One deterministic IGN sequence; correlated windows; fixed-offset second component is correlated, not an independent dimension.';
 recordSeries( 'ign-baseline.json', 'ign', `dimensions=${dimensions}; deterministic sequence; prefix; no spatial filter`, run.prefix.pooled_rmse, ign.prefixes, decision );
 for ( const window of run.reset ) recordSeries( 'ign-baseline.json', 'ign', `dimensions=${dimensions}; deterministic sequence; reset start=${window.start}; EMA and Gaussian`, window.pooled_rmse, ign.reset_ages, decision );
}
const cprks = read( 'cprks-baseline.json' );
for ( const [ dimensions, seeds ] of Object.entries( cprks.results ) ) for ( const seed of seeds ) {
 const label = `dimensions=${dimensions}; PCG-offset Weyl seed=${seed.seed}`;
 const decision = 'PCG-offset Weyl seeds are a distinct namespace from HSN root and white salt seeds; reset windows overlap.';
 recordSeries( 'cprks-baseline.json', 'pcg_offset_weyl', `${label}; prefix; no spatial filter`, seed.prefix.pooled_rmse, cprks.prefixes, decision );
 for ( const window of seed.reset ) recordSeries( 'cprks-baseline.json', 'pcg_offset_weyl', `${label}; reset start=${window.start}; EMA and Gaussian`, window.pooled_rmse, cprks.reset_ages, decision );
}
for ( const entry of read( 'edge-filter-baseline.json' ).results ) {
 const seed = entry.sampler === 'hsn' ? `HSN root seed=${entry.seed}` : 'fixed FAST atlas';
 const condition = `${seed}; thresholds=${entry.thresholds.join( '/' )}; reset start=${entry.start}; age=${entry.age}; filter=${entry.filter}; fixed clean guide`;
 for ( const metric of [ 'rmse', 'edge_rmse', 'interior_rmse' ] ) add( 'edge-filter-baseline.json', condition, entry.sampler, metric, entry[ metric ], 'Synthetic clean guide; correlated windows; distinct filter widths; no parity inference.' );
}
const matchedShape = read( 'spectral-shape-matched.json' );
for ( const [ group, entries ] of [ [ 'individual periodogram', matchedShape.results ], [ 'four-seed mean periodogram', matchedShape.seed_ensembles ] ] ) for ( const entry of entries ) {
 const seed = group === 'individual periodogram' ? entry.sampler === 'hsn' ? `HSN root seed=${entry.seed}` : entry.sampler === 'white' ? `PCG salt seed=${entry.seed}` : 'fixed asset' : `seed count=${entry.seed_count}`;
 const condition = `${group}; ${seed}; frame=${entry.frame}; field=${entry.field}; 128x128; 8-bit bin centers`;
 for ( const metric of [ 'anisotropy_db', 'largest_bin_fraction' ] ) add( 'spectral-shape-matched.json', condition, entry.sampler, metric, entry[ metric ], 'dB and fraction, respectively; correlated frames; individual and mean periodograms use different nonlinear statistics.' );
}
for ( const entry of read( 'pair-dependence.json' ).results ) {
 const seed = entry.sampler === 'hsn' ? `HSN root seed=${entry.seed}` : entry.sampler === 'white' ? `PCG salt seed=${entry.seed}` : 'fixed FAST atlas';
 const condition = `${seed}; scope=${entry.scope}; frame=${entry.frame}; 8x8 joint bins`;
 const metrics = entry.scope === 'spatial' ? [ 'pearson_r', 'joint_uniform_chi2_per_dof' ] : [ 'mean_abs_pearson_r', 'mean_joint_uniform_chi2_per_dof', 'max_abs_pearson_r' ];
 for ( const metric of metrics ) add( 'pair-dependence.json', condition, entry.sampler, metric, entry[ metric ], 'Dimensionless diagnostic; chi-square tests joint uniformity, not independence conditional on margins; correlated atlas views.' );
}
const developmentSpectra = read( 'development-spectra.json' );
for ( const entry of developmentSpectra.results ) {
 const seed = entry.sampler === 'hsn' ? `HSN root seed=${entry.seed}` : entry.sampler === 'white' ? `PCG salt seed=${entry.seed}` : 'fixed asset';
 const condition = `${seed}; frame=${entry.frame}; 128x128; threshold=0.5; 8-bit bin centers; low frequency <0.05 cycles/pixel`;
 for ( const metric of [ 'threshold_fraction', 'low_mean_power', 'non_dc_mean_power', 'white_reference_low_mean_power', 'low_power_ratio_to_white', 'low_power_db_to_white' ] ) {
  add( 'development-spectra.json', condition, entry.sampler, metric, entry[ metric ], 'White normalization uses four PCG salt seeds at this frame; frames and fixed textures are not independent.' );
 }
}
const spectrumEnsemble = read( 'spectral-ensemble-dev.json' );
for ( const [ sampler, measures ] of Object.entries( spectrumEnsemble.results ) ) for ( const [ metric, value ] of Object.entries( measures ) ) {
 add( 'spectral-ensemble-dev.json', 'four-periodogram historical D2 formulas; HSN/PCG 256 and FAST 128; sampler precision differs', sampler, metric, value, 'Descriptive four-input ensemble; FAST uses one spatial atlas; not the published eight-realization statistic.' );
}
for ( const item of spectrumEnsemble.hsn_histogram_8bit ) for ( const metric of [ 'min_count', 'max_count' ] ) {
 add( 'spectral-ensemble-dev.json', `historical spatial HSN seed=${item.seed}; frame=0; 256x256; 256 bins`, 'hsn', metric, item[ metric ], 'Spatial sampler seed is a distinct namespace; local strata do not imply an exact 8-bit global histogram.' );
}
for ( const [ sampler, measures ] of Object.entries( read( 'spectral-shape.json' ).ensemble ) ) for ( const [ metric, value ] of Object.entries( measures ) ) {
 add( 'spectral-shape.json', 'mean periodogram of 32 correlated development frames; 8-bit bin centers', sampler, metric, value, 'Correlated frames; not 32 independent realizations or the historical ensemble protocol.' );
}
// Retain every actual study invocation, including late outcomes without invented quality.
for ( const run of read( 'phase2-study-1-analysis.json' ).runs ) {
 const condition = `study index=${run.raw_study_identity.index}; root=${run.root}; budget_ms=${run.budget_ms}; repetition=${run.repetition}; status=${run.status}`;
 const note = 'Device acceptance wall time in ms; late outputs have no quality result; repetitions are not independent roots; GSA is a separate method.';
 add( 'phase2-study-1-analysis.json', condition, run.arm, 'acceptance_ms', run.acceptance_ms, note );
 if ( run.status === 'accepted' ) for ( const [ age, rmse ] of Object.entries( run.mean_rmse_over_starts ) ) add( 'phase2-study-1-analysis.json', condition, run.arm, `start_mean_rmse_age_${age}`, rmse, note );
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
