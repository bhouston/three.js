/** Proposed development-only study identities; no execution or GPU access. */
const ARMS = Object.freeze( [ 'stratified', 'white', 'hsn' ] );
const BUDGETS = Object.freeze( [ 10, 30, 100, 1000 ] );
export function proposedSharedDeviceSchedule() {
 const blocks = [];
 for ( let root = 1; root <= 4; root ++ ) for ( let repetition = 0; repetition < 3; repetition ++ ) for ( let b = 0; b < BUDGETS.length; b ++ ) {
  const shift = ( root - 1 + repetition + b ) % ARMS.length;
  blocks.push( { block: blocks.length, root, repetition, budgetMs: BUDGETS[ b ], arms: ARMS.map( ( _, i ) => ARMS[ ( i + shift ) % ARMS.length ] ) } );
 }
 return blocks;
}
/** Prevent accidental execution while protocol and hardware preflights are unresolved. */
export function assertSharedDeviceStudyEnabled() {
 throw new Error( 'Proposed shared-device study is not frozen or enabled.' );
}
