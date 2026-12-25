# Measuring the speed of the SSR denoisers

The quality of the denoisers is measured and reported in [REPORT.md](REPORT.md). Their speed is not: the machine that ran the program is a fanless laptop that throttles, and its timings are not usable. This guide is for running the speed suite on a machine that can time reliably. It takes about 20 minutes and one command.

## What the machine needs

- A hardware GPU with active cooling, on mains power. A desktop with a discrete GPU is best. No virtual machine without GPU passthrough, no CI runner, no software rasterizer (SwiftShader, llvmpipe, lavapipe).
- Google Chrome, current stable. The suite drives the installed Chrome, not a bundled one.
- Node 20 or newer, git, and internet access: the pmndrs `denoiser` package loads from jsDelivr when the page opens.
- Nothing else using the GPU for the length of the run: close other browsers, video calls, games and other agents' browser sessions.

## Steps

```
git clone https://github.com/bhouston/three.js.git
cd three.js
git checkout ssr-denoiser-research
npm ci
node test/ssr-denoisers/speed.js
```

- No build step: the examples load `build/`, and the build that is checked in matches the `src/` of this branch. Do not run `npm run build` or `npm run dev` before the run, both rewrite `build/`.
- `speed.js` prints one line per run and ends with the adapter it used. It writes `test/ssr-denoisers/results/speed.json` (every run) and `test/ssr-denoisers/results/speed.md` (the tables).
- Chrome in another place: `CHROME_PATH=/path/to/chrome node test/ssr-denoisers/speed.js`.

| Option | Default | Meaning |
| --- | --- | --- |
| `--seconds <n>` | 5 | Length of one run of one candidate |
| `--rounds <n>` | 3 | How often the list of candidates is run |
| `--size <w>x<h>` | 960x540 and 1920x1080 | Canvas size, can be given several times |
| `--scene <name>` | Floor | Scene of the lab: Floor, Staircase, Motion, Edges, Light switch, Curved gloss |
| `--format` | | Writes `speed.md` again from an existing `speed.json` |

## Checks before the numbers count

Run through these on `speed.md`. If one fails, fix the cause and run again; do not report a run that fails one.

1. **The adapter is the real GPU.** The first line of `speed.md` names it. The suite stops by itself on a software adapter. If the line shows only a vendor and an architecture, add the GPU model by hand when reporting.
2. **Spread under 3% for every candidate.** The Spread column is the largest difference between the rounds of a candidate. More means something else used the machine.
3. **No drift.** Under each table, the pipeline without a denoiser must take the same time in the first and the last round, within 3%. A last round that is slower means the machine warms up and throttles: let it cool and use `--seconds 3`, or use another machine.
4. **The GPU is the limit.** At a size where every candidate reads the same as `No denoiser`, the CPU limits the frame and that size says nothing about the denoisers. This happened at 960 x 540 on the laptop. Read the largest size at which the candidates differ, and add `--size 2560x1440` if 1920 x 1080 is still flat.
5. **The order makes sense.** `B4` is one pass and must cost less than the candidates with seven or more. When the GPU is the limit, 1920 x 1080 costs about four times 960 x 540.
6. **It repeats.** Copy `speed.md` aside, run the suite a second time and compare the two Δ columns. They must agree within the spread. Report the second run.

## What to hand back

Commit the two result files, and nothing else, to the branch of the pull request (bhouston/three.js#418):

```
git add test/ssr-denoisers/results/speed.json test/ssr-denoisers/results/speed.md
git commit -m "SSR denoisers: Add the speed measurement."
git push
```

Report with it: the GPU and its driver or OS version, which checks passed, and the answers to the three questions the report is waiting for, each at 1920 x 1080 as ms per frame with the difference:

1. What does `pmndrs A-SVGF` cost against `three.js` (the denoiser of PR #374)?
2. What do three a-trous passes save (`A-SVGF, 3 a-trous passes` against `pmndrs A-SVGF`)?
3. What does one instance of the filter cost (`pmndrs A-SVGF, coverage mode` against `pmndrs A-SVGF`, which runs a second instance on the coverage)?

Then replace the paragraph under "Cost" in REPORT.md that says the speed is not measured with the 1920 x 1080 table.

## How it measures

- One frame is the whole pipeline of `examples/webgpu_postprocessing_ssr_denoisers.html`: the scene with its prepass, the SSR trace with one ray per pixel, the denoiser and the composite, with the camera on its loop.
- For one run the page builds the pipeline with one candidate, renders 32 frames to warm up, then renders batches of four frames for the given seconds and waits for `queue.onSubmittedWorkDone()` after each batch, so only frames the GPU finished are counted. The time per frame is the seconds over the frames. No frame is timed on its own.
- Nothing waits for the display: the loop does not use `requestAnimationFrame`, and Chrome starts with `--disable-gpu-vsync --disable-frame-rate-limit`.
- The candidates run one after the other, and the whole list runs again for every round, so a machine that slows down slows all of them alike and shows up as spread and drift.
- `No denoiser` is the pipeline with the traced input shown as it is. "Δ to no denoiser" is what a denoiser costs, "Δ to three.js" what it costs more than the denoiser of PR #374.
- The pmndrs candidates run two instances, one on the radiance and one on the coverage. `coverage mode` runs one instance; its quality is worse, it is in the list for its cost only.
- Passes and bytes per pixel are what the lab's own nodes report. They are empty for three.js (2 passes, 48 bytes) and for the pmndrs package (SVGF 7 passes per instance, A-SVGF 13).
- The list of candidates and the defaults are `timing` in `program.js`; the timed loop is `time()` in the example.

## Do not

- Do not run `run.js`. It is the quality program, takes about four hours and is not needed for the speed.
- Do not add timers around single frames, and do not read the time of a frame from the page.
- Do not change the candidates between the two runs that are compared.

## If it does not start

- **`Software adapter`**: Chrome did not get the GPU. Open `chrome://gpu` in the same Chrome and look for WebGPU "Hardware accelerated". On Linux install the Vulkan drivers; if headless Chrome still falls back, run with a display and `HEADFUL=1 node test/ssr-denoisers/speed.js`.
- **A page error that names `denoiser/three`**: `cdn.jsdelivr.net` is not reachable.
- **The device is lost at a large size**: the candidates with the most history need about 200 bytes per pixel on top of the pipeline. Use a smaller `--size`.
- **`Failed to launch the browser`**: set `CHROME_PATH`.
