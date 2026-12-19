import { createHash } from 'node:crypto';
// Reviewed LF-normalized supervisor and inherited pin manifests.
export const SUPERVISOR_PINS = Object.freeze( {
 "fast-shared-supervisor.mjs": "767d92efdeb3db1cb0ee836f91e614be258b7f8cb61c2d105f6386ff7dae6626",
 "fast-shared-job.cs": "baba5364d5fac69268da8104502c078fd40ba2501001664678ba08acb77b2c76",
 "fast-shared-job.ps1": "edd9b41486d0c83d648fb5be68b4795b701fa644564c1233c687565f4226cae0",
 "fast-shared-preflight-pins.mjs": "a6c45174303ac196af0ba35ce24565afa055bf4fd2f8cb938b02be76f299fd12",
 "fast-single-budget-transport.mjs": "153b2cb5042869a32b6918454f883b7815ec4132d2da1488ff7fe88cdd3a84fc"
} );
export function verifySupervisorSource( name, source ) {
 const normalized = source.replace( /\r\n/g, '\n' );
 if ( ! Object.hasOwn( SUPERVISOR_PINS, name ) || createHash( 'sha256' ).update( normalized ).digest( 'hex' ) !== SUPERVISOR_PINS[ name ] ) throw new Error( `Unreviewed supervisor source: ${ name }` );
 return normalized;
}
