<!-- The brief given to an agent that adds three.js renders to existing shorts. Give it with the ids of its shorts and an idea per short. -->

# Adding real three.js renders to existing shorts

First read docs/diagram-brief.md (all of its rules still apply) and README.md. Work only in
utils/rendering-shorts of the three.js checkout. Commit nothing.

Goal: each of your shorts already has a finished diagram (diagrams/<id>.js). Add one or more short inserts of a REAL
3D render made with three.js (WebGPURenderer), so that viewers see the actual effect, not only a diagram. The diagram
stays; the render is introduced briefly (roughly 2 to 6 s per insert, as much as the narration allows) at the moment
the effect is named or explained, ideally as a transition with the feature off then on, or a parameter sweeping.
If it fits, also make the render part of the first frame (the hook / thumbnail) and of the matching last frame.

## How it works (already built, do not change tools/, page/ or shared/)
- `scenes/<name>.js` is a browser ES module: `export default async function ( { THREE, renderer, width, height, theme, duration } )`
  returning `{ scene, camera, update( t ), render?( t ), warmup? }`. See scenes/roughness.js for a working example.
  - Every `pass()` of a post-processing chain needs `{ samples: 0 }`: the renderer of the page is antialiased.
  - A feature at exactly zero is compiled out of a material: use a tiny value for its "off" state.
  - `THREE` is three/webgpu from this checkout's src/. Import TSL from 'three/tsl', addons from 'three/addons/…'.
    Assets are served from the checkout root: '/examples/textures/…', '/examples/models/…', '/examples/materialx/…'.
  - The canvas is transparent (alpha), `width` by `height` pixels. Keep the background transparent whenever you can so the
    render sits on the theme's backdrop. `theme` is the theme object of shared/themes.js (ground, panel, ink, dim, sun,
    bounce, warn, good, …): take object and light colours from it so the render matches the short.
  - `update( t )` gets the clip time in seconds from 0 to `duration`. Everything must be a pure function of t:
    no Date, no performance.now, no unseeded Math.random, no requestAnimationFrame, no OrbitControls damping.
  - Rendering must be synchronous: default is `renderer.render( scene, camera )`. For post-processing return
    `render()` that calls `pipeline.render()` synchronously. Load every asset (await) inside the default function.
  - `warmup` = frames rendered at the first time before recording (default 8; raise for temporal effects).
    Frames are stepped one by one in order, so temporal effects accumulate naturally.
  - A post-processing chain that cannot keep alpha may be opaque: then clear to `theme.ground` and/or draw a
    panel/frame in the diagram behind the clip so it looks deliberate.
- In the diagram: `d.video( '<scene name>', { at, duration, rect: [ x, y, width, height ] } )` (frame coordinates, 1080 x 1920
  space, even integers, inside AREA). It fades in/out by itself (no fade when at = 0 or when it ends with the video).
  The clip is drawn OVER the whole diagram SVG and under the cover/header/captions. So nothing of the diagram can be drawn
  on top of a clip: hide or move the diagram parts under the rect while the clip is visible, and put labels beside/below it.
  Each d.video call needs its own scene name. To show the same scene twice, add a one-line module:
  `export { default } from './other.js';`
- Check a scene quickly: `node tools/capture.js <scene> --size 900x600 --seconds 4 --theme <style of the short> --still 1.5`
  writes a PNG to <output root>/clips/stills/. Look at it (Read the PNG).
- Check the short: `node tools/preview.js <id> --at t1,t2,…` (captures the clips itself, then stills). Look at them.
  Do not run tools/build.js; the lead renders.

## Quality
- A real GPU is required; the tool refuses software adapters. Never work around that.
- The render must read at phone size: the object large in the clip, strong clear lighting, the effect unmistakable
  (exaggerate parameters within what is physically meaningful). Smooth motion (slow turn of object or environment).
- Use the real three.js feature (MeshPhysicalNodeMaterial properties, TSL nodes, the addon nodes used by the matching
  examples/webgpu_*.html, MaterialX files in examples/materialx via MaterialXLoader if convenient). Read the matching example
  first and reuse its setup. If this checkout has no built-in for the effect, write a small TSL node material implementing the
  canonical model and say so in your report.
- Do not change the narration, script.json, or cue phrases. Keep the diagram's computed checks. Keep the loop (first frame = last second).
- No tunable numbers shown as if meaningful; labels at size >= 28; "on/off"-style labels beside the clip are welcome.
- Other agents are capturing at the same time on this laptop: captures can be slow; keep clips short and batch previews.
- Scratch files go in a folder of your own, outside the repository.
- Do not run eslint. Follow three.js code style (tabs, spaces inside parentheses, single quotes).

## Report
Per short: scene files added, where the inserts sit (seconds and cue), what the render shows, anything approximated
or not built in, anything that did not work.
