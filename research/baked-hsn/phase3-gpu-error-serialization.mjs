/** Serialize AggregateError and cause before crossing a browser automation boundary. */
export function serializeGpuError( error, seen = new Set(), depth = 0 ) {
 if ( depth > 8 ) return { name: 'Truncated', message: 'Error nesting exceeded limit.' };
 if ( error === null || typeof error !== 'object' ) return { name: 'ThrownValue', message: String( error ) };
 if ( seen.has( error ) ) return { name: 'Circular', message: 'Repeated error reference.' };
 seen.add( error );
 const result = { name: String( error.name || 'Error' ), message: String( error.message || error ), stack: typeof error.stack === 'string' ? error.stack : null };
 if ( error.cause !== undefined ) result.cause = serializeGpuError( error.cause, seen, depth + 1 );
 if ( Array.isArray( error.errors ) ) result.errors = error.errors.map( value => serializeGpuError( value, seen, depth + 1 ) );
 return result;
}
