/** Fixed development jobs; arbitrary query strings cannot be injected. */
export function candidateJob( selector ) {

	const samplers = { hsn: 'default', fast: 'h' };
	if ( ! Object.hasOwn( samplers, selector ) ) throw new Error( 'Candidate must be hsn or fast' );
	return { name: `candidate_${ selector }`, query: `noise=${ samplers[ selector ] }`, warmup: 128, frames: 256 };

}
