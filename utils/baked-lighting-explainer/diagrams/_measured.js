// The numbers of tools/measure.js, as the diagrams show them.

import fs from 'fs';

const rooms = JSON.parse( fs.readFileSync( new URL( '../measurements.json', import.meta.url ), 'utf8' ) );

export const room = ( name ) => rooms.find( ( room ) => room.scene === name );

// megabytes with one decimal, or kilobytes below a tenth of one
export const size = ( megabytes ) => megabytes < 0.1 ? `${ Math.round( megabytes * 1024 ) } KB` : `${ megabytes.toFixed( 1 ) } MB`;

// milliseconds per frame, from frames per second
export const frame = ( fps ) => ( 1000 / fps ).toFixed( 1 );
