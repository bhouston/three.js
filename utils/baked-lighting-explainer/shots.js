// The shots of page/scene.html, which runs examples/webgpu_lightmap_baking.html. A shot is the query of the page
// (the scene and the parameters it is baked with), the frames to record at 30 per second, and tracks: the state
// of a frame, each one value or keyframes { frame, value, ease }. See page/driver.js for the query and the state.
// Shots that are wiped against each other share their camera and differ only in what is switched on.

import { kitchen } from './shots/kitchen.js';
import { kitchenWalk } from './shots/kitchen-walk.js';
import { rooms } from './shots/rooms.js';

export * from './shots/kitchen.js';
export * from './shots/kitchen-walk.js';
export * from './shots/rooms.js';

export const shots = { ...kitchen, ...kitchenWalk, ...rooms };
