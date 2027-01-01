<!-- The brief given to an agent that draws the diagrams of new shorts. Give it with the ids of its shorts and a few notes per short. -->

# Brief: diagrams for the rendering shorts

You are writing SVG diagram modules for 30-second vertical explainer videos ("rendering shorts") about real-time graphics. Work in `utils/rendering-shorts` of the three.js checkout.

## Read first
- `README.md` (the pipeline and the rules for a diagram)
- `tools/edit.js` (the `Diagram` class: `d.add`, `d.cue`, `d.end`, `d.duration`, `d.tl`)
- `shared/draw.js`, `shared/timeline.js`, `shared/themes.js`
- Existing diagrams as models. Read at least three, picking ones close to your topics: `depth-buffer.js` (pixel grids), `shadow-maps.js` (2D ray casting, readouts), `golden-ratio.js` (points, a computed claim that throws), `reflection.js` (vectors, attr tweens, markers), `linear-vs-srgb.js` (plots, swatches), `roughness.js`, `fresnel.js`, `pcss.js`, `halton-sequence.js`, `orthonormal-basis.js` (oblique 3D).
- `script.json`: the segment of each short you own. Its `text` is the narration, already recorded and word-timed; it is your storyboard. `style` is its theme.

## Your job
Write `diagrams/<id>.js` for each short you are given. Its default export `( d ) => { ... }` draws SVG into a 1080 x 1920 frame and times it against the narration with `d.cue( 'exact phrase from the text' )`.

## Hard rules
- Only create the files `diagrams/<your ids>.js`. Do NOT edit `script.json`, `tools/`, `shared/`, other diagrams, or anything else. Do NOT run `tools/build.js` or `tools/vo.js`. Do NOT commit. If you believe the narration is inaccurate or a shared helper is missing, say so in your final report instead of changing it.
- Stay inside `AREA` (x 90..990, y 420..1200). The cover title hides everything above about y = 580 for the first 1.8 s (keep the first frame's key content below that); captions sit at y >= 1224; the header occupies y < 340.
- The first frame (t = 0) must already show the striking payoff picture (it is the thumbnail and the hook), not an empty stage. The last ~1 s (from `d.end` to `d.duration`) must return to that same first picture so the video loops.
- Timeline pitfall: `tl.show( sel, t )` hides the element from t = 0 until t (it is a fromTo with immediate render). Use it only for things hidden at the start. For things visible at the start that later hide and come back, use `tl.to( sel, { opacity: 0 }, t )` and `tl.to( sel, { opacity: 1 }, t )`; to hide something at the start that is later revealed with `tl.to`, use `tl.set( sel, { opacity: 0 }, 0 )`. Never schedule a tween after `d.duration`. Use `attr: { ... }` tweens for SVG attributes. Only JSON values in tweens (no functions).
- `arrow()` of `draw.js` puts `cls`/`opacity` on its line only, not its head: wrap an arrow in `group( id, [ arrow( ... ) ], { cls } )` to animate it. For a line whose end is tweened, use a raw `<line>` with an inline `<marker>` as `reflection.js` does.
- Read colors from `C` (the theme) only INSIDE functions, never at module top level. `C.sun` is the thing being explained, `C.bounce` the second thing, `C.warn` a flaw or miss, `C.good` the fix or hit; also `C.ink`, `C.dim`, `C.faint`, `C.panel`, `C.edge`, `C.ground`. Data colors (a computed pixel color) may be literal. Themes differ a lot (paper is a light ground where `C.sun` is blue; blueprint has a grid): never put colored text on a similar-colored ground; put text on a `C.panel` or `C.ground` plate if it sits over a picture.
- Compute everything drawn (points, pixels, curves, rays, numbers) from the real math, and `throw` if a claim of the narration does not hold for what you computed. No `Math.random()`: use a small seeded generator (e.g. mulberry32). Name techniques as the literature does.
- 3D subjects: draw them in a simple oblique or orthographic projection that you compute (project 3D points to 2D yourself); keep them simple and readable.
- Legibility after heavy video compression on a phone: no text below size 34 (prefer 38-52), no stroke thinner than 4, dots radius >= 7, pixels/texels at least ~30 px wide. Labels are 1-4 words; never repeat the caption text. No code on screen. No tunable setting values (sample counts, blend factors, exponents) shown as if meaningful; physical constants and structural numbers are fine.
- One idea on screen at a time, built up as it is said; what is no longer discussed fades. Use the whole AREA: make the main picture large (most of the 900 px width), not a small figure in the middle.
- Code style: tabs, single quotes, spaces inside parentheses and brackets (`foo( a, [ 1, 2 ] )`), no unused imports or variables. A short comment at the top of the file says what is drawn.

## Checking your work
`node tools/preview.js <id> --at 0,3,6,...` writes 540 x 960 PNG stills to `<output root>/edit/draft/<id>/shots/at-<t>s.png`. Read the PNGs and look at them: always include t = 0, a frame for every stage, and the last frame (`duration - 0.1`; the tool prints the duration). Check for overlapping text, things outside AREA, things appearing before they are mentioned, an empty or crowded frame, and that the first and last frames match. Iterate until each short is clean. Other agents are previewing at the same time, so previews can be slow: batch several times into one call. A "StaticGuard ... font" warning is expected; ignore it.

## Final report
For each short: done / not done, anything in the narration that did not match what you could draw truthfully, and anything you had to approximate. Keep it short.

## More rules
- Draw the canonical, textbook form of each method, as the literature first describes it, not a particular engine's variant or optimisation. If you must pick between forms, pick the one the narration describes.
- GSAP pitfall: passing `svgOrigin` again in a later `tl.to` on an already-transformed group shifts it. Set it once in a `tl.set` at time 0.
- Scratch files go in a folder of your own, outside the repository: other agents work at the same time.
- Do not run ESLint: the lead runs `eslint --fix` afterwards. Just follow the code style.
