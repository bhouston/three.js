# Measuring the speed of VXGI on the voxel clipmap

The pull requests bhouston/three.js#420 (VXGI on a voxel clipmap) and bhouston/three.js#421 (continuous bounces and environment lighting) have no performance numbers: the machine they were written on is a fanless laptop that throttles, and its timings are not usable. This guide is for running the speed suite on a machine that can time reliably. It takes about 15 minutes and one command.

## What the machine needs

- A hardware GPU with active cooling, on mains power. A desktop with a discrete GPU is best. No virtual machine without GPU passthrough, no CI runner, no software rasterizer (SwiftShader, llvmpipe, lavapipe).
- Google Chrome, current stable. The suite drives the installed Chrome, not a bundled one.
- Node 20 or newer, git, and internet access: the Sponza model loads from the Khronos glTF sample assets on GitHub.
- Nothing else using the GPU for the length of the run: close other browsers, video calls, games and other agents' browser sessions.

## Steps

```
git clone https://github.com/bhouston/three.js.git
cd three.js
git checkout vxgi-clipmap-speed
npm ci
node test/vxgi/speed.js
```

- No build step and no other checkout: the suite serves every candidate from its git commit, including the `build/` that is committed there. Uncommitted changes are not measured.
- `speed.js` prints one line per run and ends with the adapter it used. It writes `test/vxgi/results/speed.json` (every run) and `test/vxgi/results/speed.md` (the tables).
- Chrome in another place: `CHROME_PATH=/path/to/chrome node test/vxgi/speed.js`.

| Option | Default | Meaning |
| --- | --- | --- |
| `--seconds <n>` | 5 | Length of one run of one candidate |
| `--rounds <n>` | 3 | How often the list of candidates is run |
| `--size <w>x<h>` | 1920x1080 | Canvas size |

## What is compared

| Candidate | Commit | What it is |
| --- | --- | --- |
| dev | `0fe7e6bb9102` | VXGI on one grid that covers the scene, the base of #420 |
| Clipmap (#420) | `fa4f13cb2071` | VXGI on the voxel clipmap |
| Fixed bounces (#421) | `HEAD` | #421 with `continuous` off and no environment, which should match the clipmap |
| Continuous bounces (#421) | `HEAD` | One bounce per frame, no environment |
| Continuous bounces and sky (#421) | `HEAD` | The Sponza example as it ships, with the sky as environment |

`HEAD` is this branch, which is #421 plus the suite. The commits are the `candidates` at the top of `speed.js`: when #420 or #421 get new commits, rebase this branch on #421 and update the commit of #420 there.

Each candidate runs the examples `webgpu_vxgi` (Cornell box) and `webgpu_vxgi_sponza` in these scenarios:

- **Still**: nothing changes. dev and the fixed bounces only trace the cones of the screen, continuous bounces also trace a bounce in every frame.
- **Moving light**: the light moves in every frame, so dev and the fixed bounces light the voxels and solve all bounces again in every frame.
- **Moving camera** (Sponza): the camera moves up to 4 cm per frame along the nave, so the clipmap voxelizes the slabs that enter its levels. The grid of dev does not depend on the camera.

## Checks before the numbers count

Run through these on `speed.md`. If one fails, fix the cause and run again; do not report a run that fails one.

1. **The adapter is the real GPU.** The first line of `speed.md` names it. The suite stops by itself on a software adapter. If the line shows only a vendor and an architecture, add the GPU model by hand when reporting.
2. **Spread under 3% for every candidate.** The Spread column is the largest difference between the rounds of a candidate. More means something else used the machine.
3. **No drift.** Under each table, dev must take the same time in the first and the last round, within 3%. A last round that is slower means the machine warms up and throttles: let it cool and use `--seconds 3`, or use another machine.
4. **The controls agree.** `Fixed bounces (#421)` and `Clipmap (#420)` run the same work and must agree within the spread in every table.
5. **It repeats.** Copy `speed.md` aside, run the suite a second time and compare the two Δ columns. They must agree within the spread. Report the second run.

## What to hand back

Commit the two result files, and nothing else, to this branch:

```
git add test/vxgi/results/speed.json test/vxgi/results/speed.md
git commit -m "VXGI: Add the speed measurement."
git push
```

Report with it: the GPU and its driver or OS version, which checks passed, and the answers to these questions, each as ms per frame with the difference:

1. What does the clipmap cost against dev when nothing moves, and when the light moves (`Clipmap (#420)` against `dev`, both examples)?
2. What does a moving camera cost on the clipmap (Sponza, `Moving camera` against `Still` for `Clipmap (#420)`)?
3. What do continuous bounces cost when nothing moves, and what do they save when the light or the camera moves (`Continuous bounces (#421)` against `Fixed bounces (#421)`)?
4. What does the sky cost (`Continuous bounces and sky (#421)` against `Continuous bounces (#421)`)?

## How it measures

- One frame is the whole `animate()` of the example: the clipmap update, the VXGI volume update, the pre-pass, the cone tracing, the scene and TRAA.
- For one run the page renders 32 frames to warm up, then renders batches of four frames for the given seconds and waits for `queue.onSubmittedWorkDone()` after each batch, so only frames the GPU finished are counted. The time per frame is the seconds over the frames. No frame is timed on its own.
- Nothing waits for the display: the suite replaces the animation loop of the example, and Chrome starts with `--disable-gpu-vsync --disable-frame-rate-limit`.
- The candidates run one after the other, each in a new page, and the whole list runs again for every round, so a machine that slows down slows all of them alike and shows up as spread and drift.
- The movement is a function of the frame index, so every candidate sees the same path however fast it renders.

## Do not

- Do not add timers around single frames, and do not read the time of a frame from the page.
- Do not change the candidates between the two runs that are compared.

## If it does not start

- **`Software adapter`**: Chrome did not get the GPU. Open `chrome://gpu` in the same Chrome and look for WebGPU "Hardware accelerated". On Linux install the Vulkan drivers; if headless Chrome still falls back, run with a display and `HEADFUL=1 node test/vxgi/speed.js`.
- **The Sponza runs wait forever**: `raw.githubusercontent.com` is not reachable.
- **`Failed to launch the browser`**: set `CHROME_PATH`.
