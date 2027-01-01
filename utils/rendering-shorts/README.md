# Rendering shorts

The sources of vertical videos of 30 seconds or less, one rendering idea each, for TikTok, Instagram Reels, YouTube Shorts and X. The pipeline is that of `utils/noise-explainer`, turned to 9:16: `script.json` holds the narration, `diagrams/<short>.js` draws SVG and times it against the words of the voiceover, and `tools/edit.js` generates a [HyperFrames](https://www.npmjs.com/package/hyperframes) project from them. Nothing is timed by hand.

```sh
cd utils/rendering-shorts && npm install

node tools/build.js                       # every short: <output root>/out/<short>.mp4, 1080 × 1920, 30 fps, H.264 and AAC
node tools/build.js golden-ratio --draft  # one short at 540 × 960 and 15 fps, to <output root>/out/draft/
node tools/preview.js golden-ratio --cues "largest gap|golden ratio"   # stills of one short
```

Nothing a tool writes lands in the repository: audio, generated projects and videos go to the output root, `~/Coding/OpenSource/three.js-explainers/shorts` by default (`RENDERING_SHORTS_OUT`). It needs Node 22, `ffmpeg`, and `whisper-cli` with `ggml-base.en.bin` in `models/` beside the output root. With `ELEVENLABS_API_KEY` in `.env` of the output root or the folder above it, `tools/vo.js` records the narration; a short is recorded again only when its text changes.

## A new short

1. Add a segment to `script.json` and run `node tools/vo.js`: the audio must stay under 28 seconds.
2. Draw `diagrams/<id>.js`. [docs/diagram-brief.md](docs/diagram-brief.md) is the brief an agent is given for it, and [docs/render-brief.md](docs/render-brief.md) the one for adding three.js renders.
3. `node tools/build.js <id>` renders it, and `node tools/meta.js <id>` writes `<id>.yaml` beside the video: the titles, descriptions, tags and upload settings for YouTube, TikTok, Instagram and X.

## A short

A segment of `script.json`:

| | |
| --- | --- |
| `id` | Names its diagram, its audio and its video. |
| `category`, `title` | The cover of the first seconds, and the small header after it. `title` is the lines of the cover. |
| `style` | A theme of `shared/themes.js`: `ink`, `blueprint`, `paper`, `neon` or `dusk`. It sets the colors, the fonts and how the captions are set. |
| `text` | The narration. It opens on the question and ends on the takeaway. |
| `takeaway` | The line of the end card, over the handle (`brand`). |
| `x` | `false` for a short that is not posted to X: `tools/meta.js` leaves its X text out. |

The edit adds the cover, the header, the captions and the end card. The video lasts as long as the voiceover plus the end card, and `tools/build.js` warns when that is over 30 seconds.

## A diagram

`diagrams/<id>.js` exports a function of `d`:

| | |
| --- | --- |
| `d.add( ...svg )` | Adds SVG to the frame, 1080 by 1920. Draw with `shared/draw.js`, in the colors of `C`, which are those of the theme. |
| `d.cue( phrase, shift = 0 )` | The second at which `phrase` of the voiceover starts. |
| `d.end`, `d.duration` | When the last word ends and the end card starts, and the length of the video. |
| `d.tl` | The timeline: `show`, `hide`, `draw`, `count`, `pulse`, and GSAP's `fromTo`, `to` and `set`. |

- Stay inside `AREA` of `draw.js` (x 90 to 990, y 420 to 1200). The apps cover the top tenth, the right edge and the bottom fifth, and the captions are below the diagram. The cover hides the diagram down to y 540 for the first two seconds.
- The first frame is the payoff, not an empty stage: it is the thumbnail and the hook. The last second returns to it, so the video loops.
- Compute what is drawn (points, pixels, curves, distances), and throw when a claim of the narration does not hold for it.
- Nothing smaller than 28 in text, no stroke thinner than 4, and pixels or samples several pixels wide: the apps compress hard.
- No `Math.random()`, no timers: a frame is rendered by seeking the timeline.

## A three.js render in a short

`d.video( name, { at, duration, rect } )` shows `scenes/<name>.js` over the diagram: a three.js scene that `tools/capture.js` renders frame by frame with `WebGPURenderer` on a real GPU, to a clip with an alpha channel (`<output root>/clips/<name>.webm`). A scene exports `async function ( { THREE, renderer, width, height, theme, duration } )` and returns `{ scene, camera, update( t ), render?(), warmup? }`; everything it draws is a function of `t`. `node tools/capture.js <name> --still 1.5` writes one frame to look at. The clip is drawn over the whole diagram, so the diagram clears its rectangle while it shows.
