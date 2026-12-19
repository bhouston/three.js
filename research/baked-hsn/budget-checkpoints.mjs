/* global performance, structuredClone */
/**
 * Capture the latest GPU-completed state that fits each wall-clock budget.
 * This is infrastructure for a future experiment; it does not invoke an optimizer.
 * initialize and snapshot include their transfers. advance submits one batch and
 * returns its optional GPU timestamp duration in ms.
 */
export async function captureBudgets( { budgetsMs, initialize, advance, snapshot, queue, now = () => performance.now(), maxBatches = 100000, isGpuTimingAvailable = () => true } ) {

	if ( ! Array.isArray( budgetsMs ) || budgetsMs.length === 0 || budgetsMs.some( ( n, i ) => ! Number.isFinite( n ) || n < 0 || ( i > 0 && n <= budgetsMs[ i - 1 ] ) ) ) throw new RangeError( 'Budgets must be finite, nonnegative and strictly increasing.' );
	if ( ! Number.isInteger( maxBatches ) || maxBatches < 1 ) throw new RangeError( 'maxBatches must be a positive integer.' );
	const started = now();
	const checkpoints = [];
	let candidate = null;
	let gpuMs = 0;
	let gpuTimingAvailable = true;
	let batches = 0;
	const rejectShared = ( value, seen = new Set() ) => {

		if ( typeof SharedArrayBuffer !== 'undefined' && ( value instanceof SharedArrayBuffer || ( ArrayBuffer.isView( value ) && value.buffer instanceof SharedArrayBuffer ) ) ) throw new TypeError( 'Shared-backed snapshots are unsupported.' );
		if ( ! value || typeof value !== 'object' || seen.has( value ) ) return;
		if ( ArrayBuffer.isView( value ) || value instanceof ArrayBuffer ) return;
		seen.add( value );
		if ( value instanceof Map ) for ( const [ k, v ] of value ) { rejectShared( k, seen ); rejectShared( v, seen ); }
		else if ( value instanceof Set ) for ( const v of value ) rejectShared( v, seen );
		else for ( const v of Object.values( value ) ) rejectShared( v, seen );

	};
	const capture = async () => {

		await queue.onSubmittedWorkDone();
		const snapshotState = await snapshot();
		// The snapshot must await its own CPU readback; also drain work it submitted.
		await queue.onSubmittedWorkDone();
		rejectShared( snapshotState );
		const state = structuredClone( snapshotState );
		const elapsedMs = now() - started;
		if ( ! Number.isFinite( elapsedMs ) || elapsedMs < 0 ) throw new Error( 'Clock must be monotonic.' );
		return { state, elapsedMs, batches, gpuMs: gpuTimingAvailable ? gpuMs : null };

	};
	const record = ( next ) => {

		if ( candidate && next.elapsedMs < candidate.elapsedMs ) throw new Error( 'Clock must be monotonic.' );
		while ( checkpoints.length < budgetsMs.length && budgetsMs[ checkpoints.length ] <= next.elapsedMs ) {

			const budgetMs = budgetsMs[ checkpoints.length ];
			const selected = next.elapsedMs === budgetMs ? next : candidate;
			checkpoints.push( { budgetMs, result: selected && selected.elapsedMs <= budgetMs ? structuredClone( selected ) : null,
				observedAfterMs: next.elapsedMs, overshootMs: next.elapsedMs - budgetMs } );

		}

		candidate = next;

	};
	try {

		await initialize();
		gpuTimingAvailable = isGpuTimingAvailable();
		record( await capture() );
		while ( checkpoints.length < budgetsMs.length && batches < maxBatches ) {

			const duration = await advance();
			batches ++;
			if ( duration === null || duration === undefined ) gpuTimingAvailable = false;
			else if ( ! Number.isFinite( duration ) || duration < 0 ) throw new RangeError( 'GPU duration must be nonnegative or unavailable.' );
			else gpuMs += duration;
			record( await capture() );

		}

	} catch ( error ) {

		// Do not allow failed work to overlap a subsequent experiment.
		try { await queue.onSubmittedWorkDone(); } catch { /* preserve the original error */ }
		throw error;

	}

	while ( checkpoints.length < budgetsMs.length ) {

		const budgetMs = budgetsMs[ checkpoints.length ];
		checkpoints.push( { budgetMs, result: candidate.elapsedMs <= budgetMs ? structuredClone( candidate ) : null, stoppedEarly: true, observedAfterMs: null, overshootMs: null } );

	}
	return checkpoints;

}
