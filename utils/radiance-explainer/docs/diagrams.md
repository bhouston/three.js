# Writing a diagram

For whoever writes or revises a diagram of the video. The pipeline around it is in the [README](../README.md).

A diagram is the picture of one segment of `script.json`. It is a module, `diagrams/<segment id>.js` (or the `diagram` of the segment, which several segments can share), whose default export draws SVG and times it against the words of the voiceover:

```js
import { C, SAFE, group, text } from '../shared/draw.js';

export default function ( d ) {

	d.add( text( SAFE.x, 230, 'One node, 64 bytes', { id: 'head', size: 64, head: true } ) );
	d.tl.show( '#head', d.cue( '64 bytes' ) );

}
```

[diagrams/sp-3.js](../diagrams/sp-3.js) is a complete one to start from, [diagrams/rc-5.js](../diagrams/rc-5.js) is one over computed pictures of light, and [diagrams/open-2.js](../diagrams/open-2.js) is one over captured clips.

## What a diagram gets

| | |
| --- | --- |
| `d.add( ...svg )` | Adds SVG strings to the frame, 1920 by 1080. Later ones are drawn over earlier ones. |
| `d.cue( phrase, shift = 0 )` | The second of the segment at which `phrase` of its voiceover starts, plus `shift`. It throws when the phrase is not in the text. |
| `d.duration` | The length of the segment in seconds. |
| `d.text`, `d.id` | The voiceover and the id of the segment. A module shared by several segments chooses what to draw by `d.id`. |
| `d.video( shot, { at, duration, in, rect } )` | A captured clip of `shots.js` under the diagram, cropped into `rect` (`[ x, y, w, h ]`). The diagram then has no ground of its own: what it draws lies over the clip. |
| `d.wipe( before, after, { at, sweep, labels } )` | A complete wipe between two clips over the whole frame: the first alone, a line that crosses, the second alone. |
| `d.seam( at, sweep )` | The line of a wipe by itself. `reveal()` of `diagrams/_flat.js` adds it to a wipe between two drawn pictures. |
| `d.tl` | The timeline: `show`, `hide`, `draw`, `count`, `highlight`, `pulse`, and GSAP's `fromTo`, `to` and `set`. See [shared/timeline.js](../shared/timeline.js). |

Times are in seconds from the start of the segment. Ids and selectors are those of the diagram alone: the edit prefixes them, so `head` in two diagrams does not clash, and `d.tl` reaches only the elements of its own diagram. Use `#id` and `.class` selectors, with descendants (`#tree .leaf`).

**Time everything with `d.cue`.** The voiceover is measured, and the script changes: a picture timed in literal seconds drifts, one timed by a phrase follows. A literal time is fine for the first second of a segment and as a `shift`.

An element is visible from the start unless a `show` targets it: `show` hides it until its time. So the timeline is the list of what appears when. `hide` and a later `show` of the same selector work.

## What to draw with

- [shared/draw.js](../shared/draw.js): `text`, `rect`, `line`, `path`, `arrow`, `circle`, `polygon`, `group`, `panel`, `code` (a block of code with a highlight bar), `strip` (a row of fields, to scale), `stat`, `tag` (a label on a plate, over a clip), `results` (numbers on plates, over a clip), the colors `C` and the free area `SAFE`.
- [shared/flat.js](../shared/flat.js): light in two dimensions. A scene is circles and boxes, and `traced`, `cascades`, `holographic` and `sweeps` compute the light in it with rays, radiance cascades, holographic radiance cascades and radiance sweeping; `swept` is one direction of a sweep and `picture` draws a result. Draw light from it, not by hand: then what is on screen is true.
- [diagrams/_flat.js](../diagrams/_flat.js) and [diagrams/_cells.js](../diagrams/_cells.js): the scene over the whole frame, and the cells and probes that a camera in it needs.

## The look

- The blueprint theme of `utils/rendering-shorts`: a blue sheet with a grid (`BACKDROP`), light ink, shapes outlined in ink. `C.solid` is a wall or an object. `C.sun` (yellow) is emphasis and the thing being explained. `C.bounce` (cyan) is the second thing. Cascades 0 to 3 are yellow, cyan, violet and green (`HUES`). `C.warn` (red) is an artifact, a cost, a flaw. `C.good` (green) is a saving, the fix.
- DIN Condensed (`head: true`) for headings, JetBrains Mono for everything else, bold for labels and numbers. Every character of it is 0.6 of its size wide.
- The scene of `shared/flat.js` is a drawing on the sheet (`dark`) until there is light in it. In a picture of light (`full`), black is no light.
- Sizes at 1080p: 64 for the heading of a scene, 128 for a title, 30 to 36 for labels, 24 to 28 for notes. Nothing below 22: the draft is watched at 960 by 540.
- Stay inside `SAFE` (x 96 to 1824, y 160 to 890). The section is at the top left, the captions at the bottom and the mark at the bottom right.

## What makes a diagram good here

- **Show the data structure itself**: the probes, their directions, the cells of a sweep. A viewer should be able to pause and read it off.
- **One idea on screen at a time**, appearing as it is said. Build a picture up, do not present it finished. What is no longer talked about fades or dims.
- **Before and after in the same place**, with a complete wipe between them, not side by side: small differences are too hard to see.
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
