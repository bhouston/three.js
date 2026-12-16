# Writing a diagram

For whoever writes or revises a diagram of the video. The pipeline around it is in the [README](../README.md).

A diagram is the picture of one segment of `script.json`. It is a module, `diagrams/<segment id>.js` (or the `diagram` of the segment, which several segments can share), whose default export draws SVG and times it against the words of the voiceover:

```js
import { C, SAFE, group, text } from '../shared/draw.js';

export default function ( d ) {

	d.add( text( SAFE.x, 230, 'One node, 64 bytes', { id: 'head', size: 52, weight: 900 } ) );
	d.tl.show( '#head', d.cue( '64 bytes' ) );

}
```

[diagrams/recap-1.js](../diagrams/recap-1.js) is a complete one to start from, and [diagrams/_wipe.js](../diagrams/_wipe.js) with [diagrams/cov-3.js](../diagrams/cov-3.js) is one over captured clips.

## What a diagram gets

| | |
| --- | --- |
| `d.add( ...svg )` | Adds SVG strings to the frame, 1920 by 1080. Later ones are drawn over earlier ones. |
| `d.cue( phrase, shift = 0 )` | The second of the segment at which `phrase` of its voiceover starts, plus `shift`. It throws when the phrase is not in the text. |
| `d.duration` | The length of the segment in seconds. |
| `d.text`, `d.id` | The voiceover and the id of the segment. A module shared by several segments chooses what to draw by `d.id`. |
| `d.video( shot, { at, duration, in, rect } )` | A captured clip of `shots.js` under the diagram, cropped into `rect` (`[ x, y, w, h ]`). The diagram then has no ground of its own: what it draws lies over the clip. |
| `d.split( halves, { labels, first, rest, sweep, fixed } )` | The frame in two halves, each a wipe between two clips: `halves` is two of `{ title, before, after }`. The lines rest for `rest` seconds, cross in `sweep` seconds and come back, for the whole slot; a label is hidden while the line is past it. `fixed` keeps the lines at a share of a half. `compare()` of `diagrams/_wipe.js` adds the results on plates. |
| `d.tl` | The timeline: `show`, `hide`, `draw`, `count`, `highlight`, `pulse`, and GSAP's `fromTo`, `to` and `set`. See [shared/timeline.js](../shared/timeline.js). |

Times are in seconds from the start of the segment. Ids and selectors are those of the diagram alone: the edit prefixes them, so `head` in two diagrams does not clash, and `d.tl` reaches only the elements of its own diagram. Use `#id` and `.class` selectors, with descendants (`#tree .leaf`).

**Time everything with `d.cue`.** The voiceover is measured, and the script changes: a picture timed in literal seconds drifts, one timed by a phrase follows. A literal time is fine for the first second of a segment and as a `shift`.

An element is visible from the start unless a `show` targets it: `show` hides it until its time. So the timeline is the list of what appears when. `hide` and a later `show` of the same selector work.

## What to draw with

- [shared/draw.js](../shared/draw.js): `text`, `rect`, `line`, `path`, `arrow`, `circle`, `polygon`, `group`, `panel`, `code` (a block of code with a highlight bar), `strip` (a row of fields, to scale), `stat`, `tag` (a label on a plate, over a clip), `results` (numbers on plates, over a clip), the colors `C` and the free area `SAFE`.
- [shared/taa2d.js](../shared/taa2d.js): anti-aliasing in two dimensions. A scene is flat polygons over a background, in pixel units. `sample` is what one sample sees, `render` renders a small pixel grid with any sample positions per pixel (one at the centre, one jittered, many for supersampling), `haltonPoints` and `gridPoints` are the patterns, `coverage` the true answer, `blend`, `average`, `shifted`, `neighbourhood` and `clamped` are the history of TAA, and `view` draws: `image` (the pixels), `grid`, `shapes` (the true outlines) and `dot` (a sample). Draw pixels, samples and histories from it, not by hand: then what is on screen is true.

## The look

- Ground `#0d0f12`, ink `#f4f1ea`. `C.sun` (amber) is emphasis and the thing being explained. `C.sun` is also a sample and the current frame. `C.bounce` (cyan) is the history and the second thing. `C.warn` (red) is an artifact, a cost, a flaw. `C.good` (green) is a saving, the fix.
- Inter for words, JetBrains Mono (`mono: true`) for code, numbers and bits.
- Sizes at 1080p: 52 for the one heading of a scene, 40 for a subheading, 30 for labels, 24 to 26 for notes. Nothing below 22: the draft is watched at 1280 by 720.
- Stay inside `SAFE` (x 96 to 1824, y 160 to 890). The section is at the top left, the captions at the bottom and the mark at the bottom right.

## What makes a diagram good here

- **Show the data structure itself**: the pixels with their colours, the samples inside a pixel, the history buffer, the motion vectors. A viewer should be able to pause and read it off.
- **One idea on screen at a time**, appearing as it is said. Build a picture up, do not present it finished. What is no longer talked about fades or dims.
- **Before and after, side by side, drawn the same way**, so the difference is what the eye sees.
- **Broad strokes and round numbers.** "2×", "a fifth of the size", "20% faster". No decimals, no ranges, no benchmark tables, no names of GPUs, no hedging or footnotes. Counts read off a diagram's own small example (nodes visited by this ray) are fine as they are.
- **Few words.** A label is two to four words. The narration explains; the picture shows. Never repeat the caption.
- **Motion with a reason**: a sample lands, a pixel takes its colour, a frame slides into the history, a vector points back to where a surface was. No decoration.
- Fill the frame. A diagram that sits in a third of it wastes the screen.

## Looking at it

```sh
node tools/preview.js <segment> --cues "a phrase|another phrase"   # 0.6 s after each phrase starts
node tools/preview.js <segment> --at 2,6.5,11                       # or at seconds
node tools/preview.js <segment> --frames 8                          # or evenly spread
```

writes PNGs to `<output root>/preview/<segment>/shots/`. Read them. Look at every state of the diagram, including the last frame, for text that overlaps, runs out of its box or out of `SAFE`, things that appear before they are mentioned, and an empty or a crowded frame. A segment without a voiceover yet is timed by the length of its text, so the cues still work.

## Rules of HyperFrames

- No `Math.random()`, no timers, no `repeat: -1`. A frame is rendered by seeking the timeline, so the picture must depend on the time alone.
- Only values that JSON can hold go into a tween: no functions, no `onUpdate`. To count a number up, use `tl.count`.
- Text does not wrap, and nothing measures it: `textWidth` estimates. Leave room.
- Transforms on SVG are in the units of the frame: `x: 100` moves an element 100 of the 1920.
