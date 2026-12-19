/** Serialize AggregateError causes before crossing the browser protocol boundary. */
export function describeTextureError( error, seen = new Set() ) {
 if ( ! error || typeof error !== 'object' ) return { name: 'ThrownValue', message: String( error ) };
 if ( seen.has( error ) ) return { name: 'CircularError', message: 'Repeated error object' };
 seen.add( error );
 const result = { name: String( error.name || 'Error' ), message: String( error.message || error ), stack: typeof error.stack === 'string' ? error.stack : null };
 if ( error.cause !== undefined ) result.cause = describeTextureError( error.cause, seen );
 if ( Array.isArray( error.errors ) ) result.errors = error.errors.map( child => describeTextureError( child, seen ) );
 return result;
}
