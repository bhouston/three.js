/* global performance, structuredClone */
/**
 * Capture the latest GPU-completed state that fits each wall-clock budget.
 * This is infrastructure for a future experiment; it does not invoke an optimizer.
 * initialize and snapshot must include their own transfers. advance submits exactly
 * one batch, and returns optional GPU timestamp duration for that batch in ms.
 */
export async function captureBudgets( { budgetsMs, initialize, advance, snapshot, queue, now = () => performance.now(), maxBatches = 100000 } ) {

	if ( ! Array.isArray( budgetsMs ) || budgetsMs.length === 0 || budgetsMs.some( ( n, i ) => ! Number.isFinite( n ) || n < 0 || ( i > 0 && n <= budgetsMs[ i - 1 ] ) ) ) throw new RangeError( 'Budgets must be finite, nonnegative and strictly increasing.' );
	if ( ! Number.isInteger( maxBatches ) || maxBatches < 1 ) throw new RangeError( 'maxBatches must be a positive integer.' );
	const started = now();
	const checkpoints = [];
	let candidate = null;
	let gpuMs = 0;
	let gpuTimingAvailable = true;
	let batches = 0;
	const capture = async () => {

		// The queue drain is explicit even if the adapter's readback also waits.
		await queue.onSubmittedWorkDone();
		const state = structuredClone( await snapshot() );
		const elapsedMs = now() - started;
		if ( ! Number.isFinite( elapsedMs ) || elapsedMs < 0 ) throw new Error( 'Clock must be monotonic.' );
		return { state, elapsedMs, batches, gpuMs: gpuTimingAvailable ? gpuMs : null };

	};
	const finishCrossed = ( elapsedMs ) => {

		while ( checkpoints.length < budgetsMs.length && budgetsMs[ checkpoints.length ] < elapsedMs ) {

			const budgetMs = budgetsMs[ checkpoints.length ];
			checkpoints.push( { budgetMs, result: candidate && candidate.elapsedMs <= budgetMs ? structuredClone( candidate ) : null } );

		}

	};
	await initialize();
	let next = await capture();
	finishCrossed( next.elapsedMs );
	candidate = next;
	while ( checkpoints.length < budgetsMs.length && batches < maxBatches ) {

		const duration = await advance();
		batches ++;
		if ( duration === null || duration === undefined ) gpuTimingAvailable = false;
		else if ( ! Number.isFinite( duration ) || duration < 0 ) throw new RangeError( 'GPU duration must be nonnegative or unavailable.' );
		else gpuMs += duration;
		next = await capture();
		if ( next.elapsedMs < candidate.elapsedMs ) throw new Error( 'Clock must be monotonic.' );
		finishCrossed( next.elapsedMs );
		candidate = next;

	}
	// A batch limit is not a time-budget crossing; retain that distinction.
	while ( checkpoints.length < budgetsMs.length ) {

		const budgetMs = budgetsMs[ checkpoints.length ];
		checkpoints.push( { budgetMs, result: candidate.elapsedMs <= budgetMs ? structuredClone( candidate ) : null, stoppedEarly: true } );

	}
	return checkpoints;

}
