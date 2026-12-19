import { instrumentFastSingleBudget } from './fast-single-budget-instrument.mjs';
import { createHash } from 'node:crypto';

export const GSA_PINS = Object.freeze( {
 'gsa-single-budget-bridge.html': '0604d4142f59f347a1fc34e28fbc0351c9727e66c64722523c2ed201e82fc38b',
 'gsa-single-budget-open.mjs': 'a746eecb543eb45d79d0e9e4a971222e758c8918050f8c9b37c192bdf9ed34da',
 'gsa-checkpoint-adapter.mjs': '68ca4807e5be88173129b3d8b8faba8eb38caf4b8162ae2dcdbbd7a2082a99a2',
 'single-budget-control.mjs': 'ab1d6b520fab8693a4c524396976d367959a18c5dd101670a9fde2aeca645e67'
} );
export const EXPECTED_FAST = 'ed833a9880e3789debdce8d6d642430f362ffac4849c6ad12db36cef4a5489ee';
export const EXPECTED_GSA = '3c709b515823540c148efbb0269ffdde2f9afb592225ba7d9c22008f704512d3';
export function normalizedPinned( name, source ) {
 const text = source.replace( /\r\n/g, '\n' );
 if ( ! Object.hasOwn( GSA_PINS, name ) || createHash( 'sha256' ).update( text ).digest( 'hex' ) !== GSA_PINS[ name ] ) throw new Error( `Unreviewed GSA source: ${ name }` );
 return text;
}
function replaceOne( source, before, after ) {
 if ( source.split( before ).length !== 2 ) throw new Error( 'Pilot instrumentation point changed.' );
 return source.replace( before, after );
}
const clock = '(() => { const ticks = [ 0, 0, 4, 8, 9 ]; let i = 0; return () => { if ( i >= ticks.length ) throw new Error( "Synthetic pilot clock exhausted." ); return ticks[ i ++ ]; }; })()';

/** Instrument immutable in-memory copies for only fixed two-step correctness checks. */
export function makePilotPages( fastSource, gsaSource ) {
 let fast = instrumentFastSingleBudget( fastSource );
 fast = replaceOne( fast, 'const approved = false;', 'const approved = true; // fixed-work pilot copy only' );
 fast = replaceOne( fast, 'const q = new URLSearchParams( location.search );\n const permitted', "const q = new URLSearchParams( location.search );\n if ( budgetMs !== 10 || q.get( 'seed' ) !== '1' || q.get( 'initializer' ) !== 'hsn' ) throw new Error( 'Pilot accepts only HSN seed 1 and synthetic budget 10.' );\n const permitted" );
 fast = replaceOne( fast, 'runSingleBudget( { budgetMs, open } )', `runSingleBudget( { budgetMs, open, now: ${ clock } } )` );
 let gsa = normalizedPinned( 'gsa-single-budget-bridge.html', gsaSource );
 gsa = replaceOne( gsa, 'const EXECUTION_ENABLED = false;', 'const EXECUTION_ENABLED = true; // fixed-work pilot copy only' );
 gsa = replaceOne( gsa, "if ( ! EXECUTION_ENABLED ) throw new Error( 'GSA budget execution is disabled pending protocol review and hardware validation.' );", "if ( ! EXECUTION_ENABLED || budgetMs !== 10 || seed !== 1 ) throw new Error( 'Pilot accepts only GSA seed 1 and synthetic budget 10.' );" );
 gsa = replaceOne( gsa, 'runSingleBudget( { budgetMs, open } )', `runSingleBudget( { budgetMs, open, now: ${ clock } } )` );
 return { fast, gsa };
}
