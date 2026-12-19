import { makeFastCorrectnessPage } from './fast-single-budget-preflight-page.mjs';

/** Derive a correctness page with the same monitored lifecycle for both arms. */
export function makeFastOverheadPage( source ) {
 let page = makeFastCorrectnessPage( source );
 const before = `   try {
    generator = await init( () => {} );
    if ( generator.device !== actualDevice ) throw new Error( 'Direct device binding mismatch.' );
    if ( mode === 'direct' ) for ( let i = 0; i < steps; i ++ ) await generator.advance();
    await actualDevice.queue.onSubmittedWorkDone(); output = await generator.snapshot();
    await actualDevice.queue.onSubmittedWorkDone(); await verifyDevice();
   } finally { await cleanup(); }`;
 const after = `   const open = makeFastBudgetOpen( { initialize: init, verify: verifyDevice, cleanup } );
   let registered;
   try {
    const backend = await open( value => { registered = value; } );
    if ( mode === 'direct' ) for ( let i = 0; i < steps; i ++ ) await backend.advance();
    await backend.queue.onSubmittedWorkDone(); output = await backend.snapshot();
    await backend.queue.onSubmittedWorkDone();
   } finally { if ( registered ) await registered.close(); }`;
 if ( page.split( before ).length !== 2 ) throw new Error( 'Preflight direct lifecycle changed.' );
 page = page.replace( before, after );
 const marker = 'window.__ready = true;';
 if ( page.split( marker ).length !== 2 ) throw new Error( 'Preflight entry point changed.' );
 return page.replace( marker, `const fixedWork = window.runFASTCorrectness;
window.runFASTOverhead = async mode => {
 if ( ! [ 'direct', 'controller' ].includes( mode ) ) throw new Error( 'Invalid fixed-work arm.' );
 const started = performance.now();
 const result = await fixedWork( mode, 100 );
 const elapsedMs = performance.now() - started;
 if ( ! Number.isFinite( elapsedMs ) || elapsedMs < 0 ) throw new Error( 'Invalid wall clock.' );
 return { result, elapsedMs };
};
${ marker }` );
}
