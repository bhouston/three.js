// Runs in the example page. Keep two batches in flight, then drain both
// before counting the frames or changing implementations.
export async function measure() {

	const { renderer, camera, pool, animate, params } = window.snapshot;
	const { queue, adapterInfo } = renderer.backend.device;
	if ( adapterInfo.vendor !== 'apple' || adapterInfo.isFallbackAdapter ) throw new Error( 'Expected Apple GPU' );

	// PassNode runs once per Three.js frame, independently of render() calls.
	renderer.frameAutoUpdate = false;
	if ( pool.renderTarget.width !== 4096 || pool.capacity !== 1024 ) throw new Error( 'Expected a 1K-page pool' );

	async function run( duration ) {

		await queue.onSubmittedWorkDone();
		const initialFrame = renderer.info.frame;
		const start = performance.now();
		let pending = Promise.resolve(), frames = 0;
		do {

			for ( let i = 0; i < 8; i ++ ) {

				renderer.updateFrame();
				animate();

			}

			const batch = queue.onSubmittedWorkDone();
			await pending;
			pending = batch;
			frames += 8;

		} while ( performance.now() - start < duration );

		await pending;
		const elapsed = performance.now() - start;
		if ( renderer.info.frame - initialFrame !== frames || renderer.info.render.triangles < 1000 ) throw new Error( 'Incomplete scene render' );
		return { frames, elapsed, ms: elapsed / frames, triangles: renderer.info.render.triangles };

	}

	await run( 2500 );
	const timing = await run( 5000 );
	return {
		method: params.method, eye: camera.position.toArray(), scale: params.resolutionScale,
		...timing, pages: pool.stats, memory: renderer.info.memory
	};

}
