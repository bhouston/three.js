# The explainer pipeline

For an agent making one of the videos. Read [overview.md](overview.md) and the [README](../README.md) first. `surface-cache/` is a complete video: read its files next to this page.

Paths: **sources** are relative to `utils/gi-explainers/` in the worktree `~/Coding/.worktrees/three-gi-explainers`. **Outputs** are relative to the output root, `~/Coding/OpenSource/three.js-explainers` (override with `GI_EXPLAINERS_OUT`). Nothing a tool writes lands in the worktree.

## Commands

Run them in `utils/gi-explainers/`.

| Command | Does |
| --- | --- |
| `node tools/build.js <video> [--draft] [--force]` | Voiceover, stale clips, edit and render. Writes `<video>/out/draft.mp4` (960×540) or `final.mp4` (1920×1080). |
| `node tools/capture.js <video>/shots/<clip>.json [--draft] [--force]` | One clip, to `<video>/clips/<draft\|final>/<clip>.mp4`. |
| `node tools/still.js <page> [--shot A] [--sun noon\|el,az] [--view final] [--camera '<json>'] [--frames 120] [--draft] [--out file.png]` | One frame as a PNG, to look at a pose, a sun or a debug view. Default output: `stills/`. |
| `node tools/vo.js <video>` | Voiceover of the changed segments, and `audio/durations.json`. ElevenLabs when `ELEVENLABS_API_KEY` is set, in the environment or in `.env` of the output root, and a scratch voice from macOS `say` otherwise. |
| `node tools/edit.js <video> [--draft]` | Only writes the HyperFrames project, `<video>/edit/<draft\|final>/`. |
| `npx hyperframes check <project>` / `snapshot <project> --at 3,7.5` / `preview <project>` | Lint, stills and the Studio preview of a generated project. |

Look at what you make: extract frames with `ffmpeg -ss <t> -i out/draft.mp4 -frames:v 1 f.png` and read the PNG.

### The dev server

The pages are served by the three.js dev server, started in the root of the worktree with plain `npm run dev`. It prints its URL (the port moves when 8080 is taken); the tools read it from `.dev-url` in the output root, or from `GI_EXPLAINERS_URL`. To restart: `npm run dev` again, then `echo <url> > ~/Coding/OpenSource/three.js-explainers/.dev-url`. The server replaces `build/` with stubs that serve `src/`: leave `build/` alone while working and never commit it.

### What is cached

- A clip is captured again when its shot JSON, the resolution, or a source it loads changed: any file below `src/`, `examples/jsm/` or the page itself that differs from the base of the branch (`realtime-gi-3`). The sources of the other two methods (`lighting/surfels/`, `lighting/CardGI*`, `lighting/vxgi/`) are left out, and a commit changes nothing. Editing a shared file such as `GIExplainer.js` or `GIScenes.js` still invalidates every clip of all three videos: do not, unless there is no other way.
- A voiceover is generated again when the text or the voice of its segment changed. To use a recording, replace `audio/<segment>.wav` and leave `<segment>.key`.
- The render runs again when the generated project, a clip or a voiceover changed.

### The GPU lock

`capture.js` and `still.js` hold `.gpu-lock` in the output root while Chrome runs, and wait for each other. A lock whose process died is removed. Never start a capture any other way: two at once on this machine starve each other.

## The capture contract in the examples

`examples/jsm/lighting/GIExplainer.js` adds `window.__explainer` to the three Sponza pages:

```js
view                        // id of the view shown, one of `views`
shot                        // 'A'..'E', sets the camera
sun = 'noon'                // a sun state by name: sets elevation, azimuth and exposure
sunElevationDeg, sunAzimuthDeg, exposure
freezeGI                    // boolean: stop the GI updates, keep the last result
resetHistory()              // clear the caches, to show convergence from zero
await step( frames )        // render frames at a fixed 1/30 s; resolves when the GPU is done
setCamera( { position, target, fov, near } )
pickPixel( x, y )           // sets the uniform `pick` (a vec2 in pixels, negative when unset)
addAnchor( name, [ x, y, z ] ) // `anchors[ name ]` is then [ x, y, visible ] in 0..1 after each step
shots, suns, views, ready
```

URL parameters: `?view=`, `?shot=`, `?sun=` (a state name or `elevation,azimuth`) and `?capture=1`. Capture mode hides everything but the canvas, never starts the animation loop of the page and renders only through `step()`. Without it the pages behave as before, and the first call of `step()` stops the loop. There is no `compare`: a wipe is two clips of one shot, wiped in the edit.

The shots and the sun states are defined once, at the top of `GIExplainer.js`. The capture tool reads them from the page.

| Shot | Pose | Notes |
| --- | --- | --- |
| A | atrium, ground floor, down the long axis | sun patch on the floor at noon |
| B | close on the drapes of the ground floor | colour bleeding |
| C | upper gallery, along the colonnade | lit by bounce and sky only |
| D | straight down from y = 21 | the near plane (13.8) cuts the model open at y = 7.2. A tilted camera tilts the cut, so keep it looking straight down |
| E | under the gallery, ground floor | dark, enclosed |

| Sun | Elevation, azimuth | Exposure | Looks like |
| --- | --- | --- | --- |
| `noon` | 70°, 180° | 0.6 | sun patch on the floor |
| `afternoon` | 62°, 255° | 0.6 | sun high on one wall, floor in shade |
| `low` | 25°, 190° | 0.6 | sun only on the upper gallery of the far end wall |
| `sky` | 6°, 270° | 25 | no sun inside the atrium, blue sky light |

Azimuth is clockwise from north, and north is +X in Sponza, the direction shot A looks in. The sky model is black once the sun is below the horizon, so `sky` keeps a low sun that cannot reach into the atrium and raises the exposure.

### Adding a debug view

1. Make the page able to show it. In the surfel and card pages add a name to `views`, an entry to `outputs` (selected by `viewIndex`), or handle the name in `setView()`. In the VXGI page extend `updatePostprocessing()`.
2. Register its id in the `views` map of the `setupGIExplainer( { … } )` call at the end of `init()`: `{ 'my-view': <the value setView() takes> }`.
3. Check it: `node tools/still.js webgpu_surfels_sponza --view my-view --draft`.

A view that depends on the picked pixel reads `explainer.pick` (keep the return value of `setupGIExplainer()`), a TSL uniform. A view that needs more state than a name gets its own property on the returned object.

### Anchors

An anchor is a named 3D point whose screen position is written per frame, so a callout can follow it. List them in the shot JSON (`"anchors": { "lion": [ 12.6, 1.6, -0.3 ] }`); the clip then has a sidecar `<clip>.anchors.json`: `{ fps, frames, anchors: { lion: [ [ x, y, visible ], … ] } }`, in 0..1 from the top left. `visible` only says that the point is inside the frustum, not that nothing is in front of it. To find the coordinates of a feature, try points with `still.js` and a callout.

## Shot JSON

`<video>/shots/<clip>.json`. The name of the file is the name of the clip.

```json
{
	"page": "webgpu_surfels_sponza",
	"view": "final",
	"warmup": 180,
	"frames": 120,
	"camera": [
		{ "frame": 0, "shot": "A" },
		{ "frame": 119, "shot": "A", "position": [ -7.4, 1.8, 0 ], "ease": "inOut" }
	],
	"sun": [
		{ "frame": 0, "state": "noon" },
		{ "frame": 119, "state": "afternoon", "ease": "inOut" }
	],
	"events": [
		{ "frame": 15, "resetHistory": true },
		{ "frame": 40, "freezeGI": true },
		{ "frame": 60, "view": "irradiance" },
		{ "frame": 0, "pickPixel": [ 0.5, 0.5 ] }
	],
	"anchors": { "lion": [ 12.6, 1.6, -0.3 ] }
}
```

- `frames`: frames recorded, at 30 per second. `warmup`: frames rendered before, in the state of frame 0, so the caches are settled. Without a warm-up the clip starts from empty caches.
- `camera`: a shot name, or keyframes sorted by `frame`. A keyframe is a shot, with any of `position`, `target`, `fov` and `near` replaced. `ease` (`linear`, `in`, `out`, `inOut`) shapes the way into that keyframe.
- `sun`: a state name, or keyframes with a `state` and any of `elevation`, `azimuth` and `exposure` replaced.
- `events`: applied before their frame is rendered. `pickPixel` is in 0..1 of the frame, so a draft and a final agree.
- `rays`: `[ origin, normal ]` of the patch whose rays the `rays` view of `webgpu_surface_sponza` draws.
- For a wipe, write two shot files that differ only in `view` (see `surface-cache/shots/drapes-direct.json` and `drapes-final.json`).

## script.json

```json
{
	"title": "Pipeline sample",
	"voice": "Samantha",
	"voiceId": "JBFqnCBsd6RMkjVDRZzb",
	"rate": 185,
	"segments": [
		{
			"id": "surfels",
			"beat": 1,
			"section": "Three methods",
			"text": "Surfels cache light on small discs in world space.",
			"pad": 0.4,
			"visuals": [
				{ "type": "clip", "clip": "surfels-sun", "in": 0 },
				{ "type": "section", "text": "Cold open", "duration": 2.5 },
				{ "type": "label", "text": "Surfels", "sub": "webgpu_surfels_sponza", "at": 0.3 },
				{ "type": "callout", "text": "Bounce light", "anchor": "lion", "atWord": "light" }
			]
		}
	]
}
```

A segment is one stretch of voiceover. `id` names its audio file and prefixes the ids of its elements, `beat` is the number of the arc beat in overview.md. The segment lasts as long as its audio plus `pad` (0.4 s by default), or `duration` if that is longer (a segment without `text` needs one). Segments follow each other; nothing else sets the timing.

`voiceId` is the ElevenLabs voice (George by default) and `speed` the tempo its audio is played at (1 by default), with the pitch kept; `voice` and `rate` are those of `say`. The first segment must hold a `title`. A segment with a `section` starts a section of the agenda: a card that lists all the sections, with the earlier ones grey and this one marked, is shown for 2.5 s before it. `brand` (`ben3d.ca` by default) is the mark in the bottom right corner of the whole video.

Every visual starts at `at` seconds into the segment (0 by default) or at `atWord`, the estimated time of a word of the text, and lasts `duration` or to the end of the segment.

| `type` | Fields | Is |
| --- | --- | --- |
| `clip` | `clip`, `in`, `out` (seconds into the clip) | a captured clip, full frame, from `in` to `out` or its end. A clip shown in two parts has an `out` on the first that is the `in` of the second. A slot longer than that plays it slower, down to 0.7 of its speed; past that it goes black, and the tool warns |
| `wipe` | `left`, `right`, `labels`, `from`, `to` (0..1), `in` | two clips of one shot and a line that moves from `from` to `to` |
| `diagram` | `name` | `diagrams/<name>.html`, full frame |
| `title` | `text`, `sub`, `kicker` | a full-frame card: a small line, the title and a line below it |
| `section` | `text` | the number of the section of the agenda and the name of a topic, top left |
| `label` | `text`, `sub` | a lower third |
| `callout` | `text`, and `anchor` (follows the sidecar of the segment's clip, or of `clip`) or `point` (`[ x, y ]` in 0..1) | a ring, a leader and a note |

Captions are made from `text`: lines of about 46 characters, one at a time, timed by their share of the characters. The voiceover comes without word timings, so `atWord` and the captions are estimates that are good to a few tenths of a second.

## HyperFrames conventions

HyperFrames renders an HTML page to video by seeking paused GSAP timelines frame by frame. Its own rules are in `node_modules/hyperframes/dist/skills/hyperframes/SKILL.md` and `references/format.md`, `runtimes.md` and `captions.md` beside it: read them before writing a diagram. Do not run the skill's usage beacon (`hyperframes events`) or `hyperframes skills`; the tools set `DO_NOT_TRACK`.

- **The project is generated.** `tools/edit.js` writes `index.html` with every clip, audio, caption and overlay as a timed element with a stable id, and one main timeline. Never edit the generated project: change `script.json`, `shared/` or a diagram.
- **Sizes are in rem.** 1rem is 16 px in a final and 8 px in a draft, so one stylesheet serves both. In generated tweens `s` is the scale of a 1080p length. SVG scales by its `viewBox`.
- **The look** is `shared/explainer.css`: Inter (weights 400, 700, 900 are bundled) and JetBrains Mono, ground `#0d0f12`, ink `#f4f1ea`, amber `--sun` for direct light and emphasis, cyan `--bounce` for indirect light, red `--warn` for failures.
- **A new kind of overlay** is a function in `shared/components.js` that returns HTML and pushes its tweens; `edit.js` calls it by its `type`.
- `hyperframes check` passes without errors on a generated project. Its warnings that the root holds many timed elements, and that overlays should be sub-compositions, come with generating one flat timeline and are accepted.
- Timed elements are never tweened themselves: tween a child. An element that GSAP moves has no CSS transform.

### Writing a diagram

A diagram is a HyperFrames sub-composition, `<video>/diagrams/<name>.html`. Start from `surface-cache/diagrams/feedback.html`:

- Everything is inside `<template>`. The root is `<div id="root" data-composition-id="<name>" data-width="1920" data-height="1080">` with exactly these sizes (the tool rewrites them for a draft), and the timeline is registered as `window.__timelines[ '<name>' ]`, the same name as the file.
- Draw in an `<svg class="dg" viewBox="0 0 1920 1080">` with the classes of the stylesheet: `dg-card` (opaque ground; leave it out to draw over the clip below), `dg-line` (6), `dg-thin` (3), `dg-sun`, `dg-bounce`, `dg-fill`, `dg-dot`, `dg-text` (40), `dg-note` (30).
- Prefix every id with the name of the diagram. Time starts at 0 when the diagram appears. `cue( 'some words' )` is the time the voiceover reaches those words of the segment; the edit fails when they are not in its text. Use `fromTo`, absolute positions on the timeline, no `Math.random()`, no timers, no `repeat: -1`.
- A line that draws itself: `pathLength="1" stroke-dasharray="1"` and a tween of `strokeDashoffset` from 1 to 0.
- A diagram driven by data from the running example: capture the data (a still, or values written by a debug view), and put it into the diagram file. A diagram has no access to the page.

## Capture throughput

Frames per second of wall time while recording, on the M3 MacBook Air, measured on short sample clips. Loading and compiling a page takes 2 to 12 s per clip on top, and the warm-up frames run at 60 or more per second because they are not read back. Reading the frame back through the DevTools protocol is what limits the rate, not the GI: a 5 minute video is about 8 minutes of capture as a draft and 23 as a final.

| Page | 960×540 | 1920×1080 |
| --- | --- | --- |
| `webgpu_surfels_sponza` | 22 | 7.4 |
| `webgpu_cards_sponza` | 17 to 19 | 6.5 |
| `webgpu_vxgi_sponza` | 21 | 6.1 |

The render of the edit is quick next to the capture: about 13 s for the 21 s sample as a draft.

## Pitfalls

- **Stepping is deterministic, the GI is not bit-exact.** The camera, the sun, the frame counters and the noise seeds repeat exactly, so two clips of one shot line up to the pixel. The surfel and probe passes race on the GPU, so their noise differs from run to run.
- **Manual stepping.** `renderer.compute()` and `render()` restart the internal animation loop, which would advance `nodeFrame.frameId` on its own. `GIExplainer.js` disables it and advances the node frame itself. A page that reads the wall clock or `Math.random()` on the JS side must take its time from the argument of its `animate( timestamp )` instead.
- **Sponza and three-mesh-bvh load from the network** (GitHub and jsDelivr). Chrome's cache in `.chrome-profile` keeps them after the first load.
- **Shots C and E are dark** at the exposure of `noon`: they are the indirectly lit places. Raise `exposure` in a sun keyframe to look into them.
- **Shot D** has the camera outside the building. The VXGI clipmap and the surfel grid are centered on the camera, so their fine levels are not where the atrium is, and what the cut exposes outside the atrium is black in the surfel and card pages.
- **`direct`** is the sun alone: the GI is replaced by black, not by the environment. `no-gi` is the page's own "Beauty (no GI)", lit by the environment map.
- **`freezeGI` differs by method.** Surfels stop all their passes. Cards stop the atlas updates and keep tracing the screen probes against it. VXGI stops the accumulation and pins the clipmap; the direct light is injected again when it is released.
- **`resetHistory()` differs by method.** Surfels start from an empty pool and take a second or two. Cards clear the atlas and fill it again in well under a second. VXGI voxelizes again and has its first bounce at once, so only the further bounces build up: the change is small.
- **Exposure** belongs to the sun state. A sun keyframe between `noon` and `sky` also blends the exposure from 0.6 to 25.
- **Renders are quiet about a missing clip.** If a clip was never captured the edit shows black: run `build.js`, not `edit.js` and `hyperframes render` by hand.
- **Never commit** `build/`, `node_modules/` or anything from the output root.
