/** Deterministic development tile pairs and conservative periodic influence scheduling. */
const TILE = 8;

function parameters( size, radius ) {
 if ( ! Number.isSafeInteger( size ) || size < TILE || size % TILE !== 0 || ! Number.isSafeInteger( radius ) || radius < 0 ) throw new RangeError( 'Expected a positive size divisible by 8 and a nonnegative integer radius.' );
 const side = size / TILE, count = side * side;
 if ( ! Number.isSafeInteger( count ) || ! Number.isSafeInteger( size * size ) ) throw new RangeError( 'Mask too large.' );
 return { side, count };
}

function checkPair( pair, count ) {
 if ( ! Array.isArray( pair ) || pair.length !== 2 || pair.some( n => ! Number.isSafeInteger( n ) || n < 0 || n >= count ) || pair[ 0 ] === pair[ 1 ] ) throw new RangeError( 'Pair needs two distinct in-range tile indices.' );
}

function key( pair ) { return `${ Math.min( ...pair ) },${ Math.max( ...pair ) }`; }

/** Pixel output indices affected by a tile's full radius-r square footprint, with wrap. */
export function tileInfluence( size, radius, tile ) {
 const { side, count } = parameters( size, radius );
 if ( ! Number.isSafeInteger( tile ) || tile < 0 || tile >= count ) throw new RangeError( 'Tile out of range.' );
 const x = ( tile % side ) * TILE, y = Math.floor( tile / side ) * TILE;
 const result = new Set(), r = Math.min( radius, size );
 for ( let dy = -r; dy < TILE + r; dy ++ ) for ( let dx = -r; dx < TILE + r; dx ++ ) {
  const px = ( ( x + dx ) % size + size ) % size, py = ( ( y + dy ) % size + size ) % size;
  result.add( py * size + px );
 }
 return result;
}

function union( a, b ) { return new Set( [ ...a, ...b ] ); }
function intersects( a, b ) { for ( const value of a ) if ( b.has( value ) ) return true; return false; }

/** Validate all four endpoint interactions and reject duplicate pairs even across colors. */
export function validateSchedule( size, radius, colors ) {
 const { count } = parameters( size, radius );
 if ( ! Array.isArray( colors ) ) throw new TypeError( 'Expected an array of colors.' );
 const seen = new Set(), cache = new Map();
 const footprint = tile => { if ( ! cache.has( tile ) ) cache.set( tile, tileInfluence( size, radius, tile ) ); return cache.get( tile ); };
 for ( const color of colors ) {
  if ( ! Array.isArray( color ) || ! color.length ) throw new TypeError( 'Colors must be nonempty arrays.' );
  const used = new Set();
  for ( const pair of color ) {
   checkPair( pair, count );
   const id = key( pair );
   if ( seen.has( id ) ) throw new RangeError( 'Duplicate pair.' );
   seen.add( id );
   const region = union( footprint( pair[ 0 ] ), footprint( pair[ 1 ] ) );
   if ( intersects( used, region ) ) throw new RangeError( 'Conflicting periodic influence footprints.' );
   for ( const pixel of region ) used.add( pixel );
  }
 }
 return true;
}

/** Root-seeded Fisher–Yates matching followed by deterministic first-fit coloring. */
export function makeSchedule( size, radius, root ) {
 const { count } = parameters( size, radius );
 if ( count % 2 || ! Number.isInteger( root ) || root < 1 || root > 4 ) throw new RangeError( 'Expected an even tile count and development root 1–4.' );
 let state = ( root * 0x9e3779b9 ) >>> 0;
 const next = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return state >>> 0; };
 const tiles = Array.from( { length: count }, ( _, i ) => i );
 for ( let i = count - 1; i > 0; i -- ) { const j = next() % ( i + 1 ); [ tiles[ i ], tiles[ j ] ] = [ tiles[ j ], tiles[ i ] ]; }
 const colors = [], occupied = [], cache = new Map();
 const footprint = tile => { if ( ! cache.has( tile ) ) cache.set( tile, tileInfluence( size, radius, tile ) ); return cache.get( tile ); };
 for ( let i = 0; i < count; i += 2 ) {
  const pair = [ tiles[ i ], tiles[ i + 1 ] ], region = union( footprint( pair[ 0 ] ), footprint( pair[ 1 ] ) );
  let index = occupied.findIndex( other => ! intersects( other, region ) );
  if ( index < 0 ) { index = colors.length; colors.push( [] ); occupied.push( new Set() ); }
  colors[ index ].push( pair );
  for ( const pixel of region ) occupied[ index ].add( pixel );
 }
 validateSchedule( size, radius, colors );
 return colors;
}
