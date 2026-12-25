# SSR denoiser research: lab notebook

Running record of everything tried, in order. Worktree: `~/Coding/.worktrees/ssr-denoiser-research` (branch `ssr-denoiser-research`, stacked on PR #374 `ssr-denoiser-simplified` at `b1e2ea12779a`). Machine: MacBook Air M3, 24 GB, Chrome headless on Metal (adapter `apple / metal-3`, checked on every run).

## 2026-12-24

### Scope decisions (from Ben, in order received)
- Build new denoisers and temporal filters from the research program, on the PR #374 scenes. PR goes to bhouston/three.js. Legal questions set aside: not going upstream, the goal is to understand the features.
- Pull the pmndrs `denoiser` package into the comparison.
- Use sub-agents where it makes sense.
- Changes to the SSR tracer are in scope where the measurements point there.
- Compare with a port of NVIDIA's ReBLUR too. Asked whether Unity has a similar denoiser.
- Record every exploration and finding in a report.

### Sources read
- PR #374 (`RecurrentDenoiseNode`, `TemporalReprojectNode`, `SSRNode`, the animation example with its reference and metrics).
- AMD FidelityFX reflection denoiser 1.1.4, through the pmndrs WGSL port (`denoiser-ffx/src/shaders/reflections.ts`), all four passes.
- pmndrs/denoiser docs and three.js integration (two sub-agent reports, summarized below).
- NVIDIA NRD 4.18.1 (commit `8f54396`), ReBLUR shaders. A sub-agent wrote a summary with a line index (`scratchpad/reblur-specular-distilled.md`); it declined to transcribe the shaders because of NVIDIA's licence. The port is written from the cited lines directly.
- Unity HDRP `ScreenSpaceReflections.compute` and `ReflectionDenoiser.compute` (public Graphics repo, master).

### Unity answer
- HDRP SSR ("PBR Accumulation"): 5-tap BRDF-weighted neighbour reuse, then a fixed exponential blend at the same pixel, history reset by speed. No depth or normal rejection.
- HDRP ray-traced reflections have a separate denoiser (`ReflectionDenoiser.compute`): above perceptual roughness 0.5 a running average capped at 8 frames then 0.93 feedback; below it a tonemapped min/max clamp of history against two diagonal neighbours with feedback 0.91 to 0.96; history rejected by world-space distance; then a separable bilateral blur (sigma 0.9 x radius) weighted by depth, normal and roughness.
- Neither is like ReBLUR. Both go into the comparison as "HDRP-style" candidates.

### What pmndrs already learned (sub-agent report, their docs)
- Their boil came from three.js's SSR march, not the denoiser: per-frame step jitter with (i/steps)^2 spacing and a thickness gate flips the same ray between hit and miss.
- AMD's host code binds the 8x8 tile average and the sample count one frame late; fixing it gave 23.46 vs 22.17 dB and less than half the flicker on their scene.
- AMD's darkening has two causes: the exp(-0.3 luma) weight in the tile average and the prefilter's radiance weight. Light kept at roughness 0.1: 77% as shipped, 99% with both off.
- Consecutive-frame flicker ranked their filters backwards; a spacing of 8 frames did not. Darker output reads as calmer.
- Their recurrent filter lost to SVGF on SSR input by 1.3 to 1.8 dB; causes they found: anti-lag window too tight (cut history on most frames), blur radius vanishing on settled glossy pixels.
- Their numbers are mostly one scene, one run.

### pmndrs integration facts (sub-agent report, source reading only)
- npm `denoiser@2.3.0` exports `ffxReflections` and `realtimeSpecular` (`filter: 'svgf' | 'recurrent'`) from `dist/three.mjs`; loads from jsDelivr with `three/webgpu` and `three/tsl` left to the page's import map.
- Conversions needed: misses must have hit distance 0 (three.js writes 1e4); three.js's hit distance is already multiplied by the specular dominant factor; normals must be world-space signed; no output has coverage in alpha (AMD's alpha is the blue channel).
- Published default `temporalStabilityFactor` is 0.7 (repo HEAD: 0.3). AMD drops history where the prefiltered radiance is black (`keepHistoryOnBlack` avoids it).

### Rig built (`examples/webgpu_postprocessing_ssr_denoisers.html`)
- Scenes and the reference node moved to `examples/jsm/misc/SSRTestScenes.js`, shared with the PR #374 example. Two scenes added: Light switch (still view, light changes colour at 0.25 and turns off at 0.6) and Curved gloss (sphere, torus knot and normal-mapped cylinder, camera swings).
- The tracer traces the previous frame without reflections (as in #374), so the denoiser input and the reference do not depend on any denoiser. All candidates therefore run in lockstep on identical input in one page; this replaces recording to disk.
- The reference of every frame is cached on the GPU (half float, one target per pose), so later runs, seeds and candidate batches reuse it. Second run of the same scene: 2.3 s instead of 5.8 s for 48 frames.
- The reference is two independent halves (different per-pixel offsets). Their difference gives the reference's own noise per 8x8 block, per frame: the noise floor, the noise of its gradient, and the noise of its frame-to-frame change.
- Metrics per frame and candidate, all on display-compressed colour x/(1+x):
  - `rmse`, and its exact split by block scale: `fine` (within 2x2), `mid` (2 to 8 px), `blotch` (8 to 32 px), `large` (over 32 px). The four squared add up to rmse squared.
  - `flicker`: RMS change of the error between consecutive frames, minus the reference's own change.
  - `boil`: RMS change of the 8x8 block error over 8 frames.
  - `fireflies`: pixels more than 0.3 (display) brighter than the brightest reference pixel around them, per million.
  - `brightness`, `coverage`: ratio to the reference.
  - `sharpness`: slope of the signal's gradient along the reference's gradient, with the reference's gradient noise removed from the denominator. 1 is as sharp as the reference.
  - `trail`: error where the reference changed by more than 5% within the last 4 to 32 frames.
  - `contact`: error where this frame's ray ended within 0.15 units.
  - Everything is also reported per roughness bin (edges 0.05, 0.15, 0.3, 0.5, 1), so the Floor's roughness ramp gives a number per roughness without changing the scene.
- Cards (inputs with a known answer): constant, clean (the reference as input), known noise (half the rays miss, 1 sample), firefly (one bright pixel per 64 px on one frame).

### Rig bugs found and fixed (worth knowing for any similar harness)
1. Five RGBA32F attachments need `requiredLimits.maxColorAttachmentBytesPerSample` (default 32).
2. Rendering candidates into viewports of one target: `autoClear` wiped all but the last. Symptom: the first candidate read all zeros.
3. **TSL merges texture nodes that hold the same texture when the material first builds.** Reference, previous reference and the four trail references all pointed at the still frame on frame 0, so they became one binding: the trail metric read 0 and flicker was computed against the wrong frame. Fix: `node.mergeable = false` on every texture node whose value is swapped later.
4. Sharpness measured against a noisy reference reads low (input measured 0.55 at 64 rays). The reference's gradient noise inflates the denominator. With the split-half correction the input reads 0.93.
5. Consecutive-frame flicker in motion is dominated by the reference's own noise unless that is subtracted (floor 17 at 64 rays against a denoised flicker of 9).

### First numbers (Floor, production SSR, 64-ray reference, x1000, noise floor removed)
| Candidate | rmse still | rmse moving | flicker moving | boil moving | brightness | sharpness |
| --- | --- | --- | --- | --- | --- | --- |
| Input (ray reuse on) | 64.7 | 66.1 | 89.8 | 19.6 | 0.96 | 0.93 |
| three.js (PR #374) | 13.3 | 15.1 | 13.0 | 7.0 | 0.96 | 0.56 |
- Input flicker is sqrt(2) x its rmse, as independent frames must give: the rig is self-consistent.
- Two runs of the same job agree to the second decimal for the input and to about 0.1 for the three.js denoiser, whose blur rotation follows the renderer's frame id.

### Full-length check of the rig (Floor, 64 still + 120 loop frames, 256-ray reference)
- First run 68 s (the reference is rendered), repeat 8 s (reference cached). Repeat gives the same numbers: input identical, three.js denoiser within 0.01 except fireflies (0.30 vs 0.35 per Mpx).
- Reference noise floor at 256 rays: 7.8 (x1000, display compressed), against 16.8 at 64 rays. Subtracted from the error bands in every table.
- Input with ray reuse off ("ideal rays"): rmse 103 against 65 with reuse, fireflies 13,900 per Mpx against 340, brightness 1.00 against 0.96. **Ray reuse in the tracer costs 4% of the light and removes 97% of the fireflies.** The three.js denoiser ends at the same still error from either input (13.1 vs 13.3).

### New base for the lab denoisers (`examples/jsm/tsl/display/DenoiseLabNode.js`)
- A pass runner (ordered full screen passes, ping-pong history per pass, deterministic frame counter, reset by clearing), one compact guide buffer per frame (world normal octahedral, view depth, roughness; previous frame kept), and the shared reprojection: surface motion, per-texel rejection by plane distance (1% of depth) and normal (dot > 0.9), and the virtual point for a flat reflector from the mean hit distance of the 3x3 hits.
- All four new families use the same inputs and the same candidate interface in the page: `temporal` (base ladder), `ffx` (AMD ladder), `reblur` (NVIDIA port), `hdrp` (Unity style), `pmndrs` (npm package).

### Cards (Floor geometry, 960x540)
| Card | Candidate | Result |
| --- | --- | --- |
| Constant | raw, base B1 to B4 | exact (rmse 0.00), moving 0.03 |
| Constant | three.js (PR #374) | rmse 2.0 still, 1.5 moving: not exact on a flat grey input |
| Clean (reference as input) | base B4 | exact while still; moving rmse 14.9, sharpness 0.80 |
| Clean | three.js | still rmse 5.7, sharpness 0.69: blurs a clean input |
| Known noise (half the rays miss) | base B4 | brightness 0.99, rmse 39 at 32 frames |
| Known noise | three.js | **brightness 1.04, coverage 1.04**: 4% too bright; moving rmse 40 against 15 for the plain base |
| Firefly | base B4, three.js | no firefly left after the frame it appears in |
- Bug found: the clean card needs the reference of each pose before the run; the page now renders it in a first hidden run.
- The sharpness correction does not apply to the clean card (its input shares the reference's noise): it reads 1.77 for the exact input there.

### Base ladder, first look (Floor, 32 still + 48 loop frames, 64-ray reference, x1000)
| Rung | rmse still | rmse moving | flicker moving | sharpness moving | trail | contact moving |
| --- | --- | --- | --- | --- | --- | --- |
| B0 raw | 64.6 | 67.7 | 91.9 | 0.94 | 94.3 | 64.1 |
| B1 same pixel | 17.0 | 38.9 | 20.1 | 0.16 | 110.6 | 103.6 |
| B2 surface motion | 17.0 | 25.8 | 18.0 | 0.36 | 55.0 | 70.8 |
| B3 rejection | 17.0 | 22.9 | 10.9 | 0.80 | 39.3 | 26.6 |
| B4 virtual point | 17.0 | 20.6 | 11.5 | 0.74 | 47.7 | 28.7 |
| three.js (PR #374) | 13.3 | 16.2 | 13.4 | 0.57 | 36.2 | 45.8 |
- B1 without motion leaves 526 fireflies per Mpx while moving (smeared highlights brighter than anything in the reference) and brightness 0.90.
- B2 without rejection reads brightness 1.04 while moving.
- Plain accumulation over 32 frames is at 17.0 while still, with sharpness 0.98; the three.js denoiser buys 13.3 with sharpness 0.57.

### AMD ladder, first look (`FFXReflectionLabNode.js`)
Implemented from the FidelityFX 1.1.4 maths (read through the pmndrs WGSL port): A1 pick hit or surface history by normal and roughness and drop surface history far from the 9x9 mean, A2 3x3 search and 2x2 rebuild, A3 8x8 tile average with luminance weights, A4 temporal variance, A5 15-tap prefilter, A6 clip of history to 9x9 statistics widened by the tile average, A7 pull of new samples to the tile average. The 9x9 statistics are two separable passes (the original uses compute shared memory). Sub-switches: statistics of the previous frame (`lateStatistics`), `varianceBlend`, `radianceWeights`, `stabilityFactor`, `dropBlack`.

Two published behaviours turned out to be destructive on the cards, so the ladder runs without them and a `published` preset adds them back:
- **Black samples drop the history** (the resolve's early-out): on the known-noise card half the samples are black, and without the prefilter in front brightness falls to **0.09**. With the prefilter black samples are rare and it reads 0.97.
- **Statistics one frame late** (sample count and tile average of the previous frame, not reprojected): on the constant card in motion the error goes from 0.06 to 8.1, because a pixel whose history was just rejected still gets the old sample count and blends toward an empty history.

| Rung (Floor, x1000) | rmse still | rmse moving | brightness still | sharpness still | contact still | flicker moving |
| --- | --- | --- | --- | --- | --- | --- |
| B5 | 17.0 | 19.7 | 0.96 | 0.97 | 12.3 | 11.5 |
| A1 pick | 17.0 | 23.2 | 0.96 | 0.97 | 12.3 | 20.1 |
| A2 search | 17.0 | 22.0 | 0.96 | 0.97 | 12.3 | 16.5 |
| A4 (+ tile, variance) | 17.0 | 22.0 | 0.96 | 0.97 | 12.3 | 16.5 |
| A5 prefilter | 15.6 | 24.4 | **0.89** | 0.88 | 10.2 | 12.2 |
| A6 clip | 17.1 | 22.9 | 0.87 | **0.70** | **39.3** | 13.4 |
| A7 pull | 17.2 | 23.3 | 0.87 | 0.62 | 47.6 | 14.1 |
| published | 20.5 | 27.0 | **0.81** | 0.65 | 48.7 | 15.5 |
| three.js (PR #374) | 13.3 | 16.2 | 0.96 | 0.56 | 49.7 | 13.4 |
- Known-noise card: A5 0.98, A7 0.97, published 0.92 of the light. Constant card: A7 leaves rmse 1.3, published 1.9 (4.8 moving).
- A1 alone makes the moving case worse (rmse 19.7 to 23.2, flicker 11.5 to 20.1): its normal test (dot > 0.9999) almost never accepts the hit history on these normal-mapped floors, and the surface history is dropped whenever it is far from the noisy local mean.

### Correction: Unity does have a ReBLUR-style denoiser
- The earlier answer was wrong for current HDRP master. `HDRenderPipeline.RaytracingReflection.cs:752` calls `GetReBlurDenoiser().DenoiseIndirectSpecular(...)`; the shaders are `ReBlur_PreBlur`, `_TemporalAccumulation`, `_MipGeneration`, `_HistoryFix`, `_Blur`, `_PostBlur`, `_TemporalStabilization` (about 1,800 lines with `ReblurDenoiser.cs`; saved to `scratchpad/ext/unity-reblur/`). It is Unity's own implementation of the design, not NRD.
- The older `HDReflectionDenoiser.DenoiseRTR` (temporal clip + bilateral blur) is still in the repository but has no caller on master.
- Both go into the comparison: `hdrp` mode `raytraced` (the older one) and mode `reblur` (port in progress), next to mode `ssr`.

### Unity HDRP-style filters (`HDRPReflectionLabNode.js`, sub-agent)
- `ssr` (SSR "PBR Accumulation", `ScreenSpaceReflections.compute:691-843`): blend with the same pixel of the previous frame, `lerp(previous, current, lerp(0.0263, 1, rejection))`, rejection = `saturate(speed * 128 / (0.5 * 0.2) * speedRejection)` from the motion of the surface and of the hit. No reprojection, no depth or normal test. The slider value 0.75 means a history weight of 0.974 (`2^(-7 * factor)`), not 0.75. The tracer side of that mode (BRDF-weighted neighbour reuse) is left out, the input already has three.js's ray reuse.
- `raytraced` (`ReflectionDenoiser.compute`): bilinear history at the surface motion, rejected by world distance; roughness > 0.5 blends at n/(n+1) then 0.93; roughness <= 0.5 clips the history in tonemapped space to the two diagonal input taps with feedback 0.91 to 0.96; then a separable bilateral blur (sigma 0.9 x radius).
- Simplifications: hit pixel estimated along the mirror direction (HDRP stores it); the roughness-to-radius texture replaced by a fit (RMS error 0.036); alpha treated as a fourth colour channel.
- Source oddity kept as written: `ReflectionDenoiser.compute:158` has `sampleCount = max(sampleCount + 1.0, 8.0)`, so the rough path does one 50% blend and then jumps to 0.93 feedback.

| Scene (x1000, 32 still + 48 moving frames) | Candidate | rmse still | rmse moving | brightness still | sharpness moving | trail |
| --- | --- | --- | --- | --- | --- | --- |
| Floor | Input | 64.6 | 67.7 | 0.96 | 0.94 | 94.3 |
| Floor | HDRP SSR | 39.6 | 67.2 | 0.96 | 0.93 | 94.1 |
| Floor | HDRP RT | 18.5 | 19.6 | 0.91 | 0.44 | 48.0 |
| Floor | three.js | 13.3 | 16.2 | 0.96 | 0.57 | 36.2 |
| Motion | Input | 58.1 | 56.2 | 1.00 | 0.76 | 83.7 |
| Motion | HDRP SSR | 35.9 | 59.0 | 0.99 | 0.63 | 152.6 |
| Motion | HDRP RT | 14.2 | 19.3 | 0.93 | 0.60 | 54.5 |
| Motion | three.js | 9.2 | 28.8 | 0.99 | 0.62 | 88.8 |
| Light switch | Input | 61.7 | 62.6 | 1.00 | 0.97 | 43.2 |
| Light switch | HDRP SSR | 36.1 | 55.1 | 1.00 | 0.98 | 121.8 |
| Light switch | HDRP RT | 19.5 | 20.5 | 0.95 | 0.90 | 7.4 |
| Light switch | three.js | 8.0 | 46.8 | 0.99 | 0.61 | 115.0 |
- HDRP SSR turns itself off under camera motion (moving Floor equals the raw input): its speed rejection is complete at about 1.5 px per frame.
- HDRP SSR ghosts when the camera is still and something else moves (Motion: brightness 1.10, 1,960 fireflies per Mpx, trail 153) and lags a light change as much as three.js (trail 122 vs 115).
- HDRP RT loses 5 to 9% of the light on SSR input (attributed to the clip to two neighbours in tonemapped space; not confirmed by ablation) but responds fastest by far: Light switch trail 7.4 against 115 for three.js, and it beats three.js on moving Motion (19.3 vs 28.8).
- **three.js (PR #374) is weak exactly where light or objects change: Light switch moving rmse 46.8, Motion moving 28.8.**
- Finding from the sub-agent: a blend factor that depends on per-pixel hit data biases the mean. On the known-noise card, adding target speed only for hits reads brightness 1.06.

### Rig: results as sums, and the bias / variance split
- The page now keeps sums per frame and one `summarize()` turns them into numbers per window: `cold` (frames 1 to 8 after a reset), `still` (last quarter of the still frames) and `moving` (the loop). RMS numbers average squares over frames; the reference's noise is removed once per window.
- Bug fixed on the way: the flicker correction subtracted the reference's change noise during the still frames too, where the reference does not change.
- Variance of a denoiser's output: half the mean squared difference between two seeds at the same frame (last still frame; three frames along the loop). First check on Floor at 64 rays (x1000, squared values add): input error 66.4 = variance 65.4 + floor 16.8 squared-summed, so the raw input has no measurable bias, as it should. Base B4: error 22.7, variance 13.9. AMD A7: variance 4.4. three.js: variance 5.0, the rest of its 21.5 is bias and reference floor.
- Each lab node reports its memory (bytes per pixel of all its targets) and its pass count: base B4 64 B and 1 pass, AMD A7 176 B and 8 passes.

### pmndrs `denoiser` 2.3.0 as candidates (`examples/jsm/misc/PmndrsDenoiserLab.js`, sub-agent)
- Loaded from jsDelivr through the page's import map. Algorithms: `ffx` (their WGSL port of AMD's denoiser), `svgf`, `asvgf` (SVGF with anti-lag) and `recurrent` (their ReBLUR-style filter, not an NRD port).
- Conversions: a miss becomes hit distance 0; hits are divided by the dominant factor; normals handed over in view space with `normalSpace: 'view'`; roughness as an expression of `metalRough.g` (the texture node itself would be read as metalness from `.r`); `motionZ = -velocity.z` for the realtime filters.
- No pmndrs output carries coverage, so by default a second instance of the same denoiser runs on the coverage channel (`coverage: 'channel'`). The package's own coverage mode (`coverage: 'mode'`) is better on the known-noise card in motion (rmse 6.9 vs 9.5) but worse on real input (SVGF Floor moving 19.1 vs 12.0, Motion moving 25.7 vs 21.4), so channel stays the default. **Any timing of the pmndrs candidates includes two instances.**
- Published defaults differ from AMD as shipped: `preserveEnergy` true, `currentFrameStatistics` true, `f16Rounding` 'nearest', `temporalStabilityFactor` 0.7, `keepHistoryOnBlack` false. "AMD as is" is `{ preserveEnergy: false, currentFrameStatistics: false, f16Rounding: 'store' }`.

| Floor, production SSR (x1000; 32 still + 48 moving frames, 64-ray reference) | rmse still | rmse moving | flicker moving | boil moving | brightness still | sharpness still | trail |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Input | 64.6 | 67.7 | 91.9 | 20.0 | 0.96 | 0.93 | 94.3 |
| pmndrs FFX | 17.7 | 24.0 | 15.6 | 9.4 | 0.86 | 0.72 | 49.3 |
| pmndrs SVGF | **10.1** | **12.0** | 8.8 | 6.4 | 0.95 | **0.89** | 25.1 |
| pmndrs A-SVGF | 10.4 | 11.7 | 9.0 | 6.4 | 0.95 | 0.89 | 24.1 |
| pmndrs recurrent | 13.6 | 16.4 | 14.8 | 8.6 | 0.94 | 0.67 | 40.8 |
| three.js (PR #374) | 13.3 | 16.2 | 13.4 | 7.6 | 0.96 | 0.57 | 36.1 |

| Motion, production SSR | rmse still | rmse moving | boil moving | trail |
| --- | --- | --- | --- | --- |
| pmndrs FFX | 12.5 | 19.6 | 20.0 | 48.4 |
| pmndrs SVGF | 7.0 | 21.4 | 28.4 | 65.9 |
| pmndrs A-SVGF | 7.4 | **9.4** | 8.3 | 23.4 |
| pmndrs recurrent | 9.4 | 14.7 | 15.7 | 37.9 |
| three.js (PR #374) | 9.1 | 29.3 | 36.7 | 89.2 |

- **SVGF beats the three.js denoiser on Floor on every number at once**, including sharpness (0.89 vs 0.57). With anti-lag it also handles the moving objects (Motion moving 9.4 vs 29.3 for three.js).
- **Anti-lag is what handles moving objects**: SVGF without it has rmse 21.4 and trail 66 on Motion; with it 9.4 and 23.
- pmndrs FFX loses light on real SSR input even with `preserveEnergy` on (0.86 against 0.96 for the input). `keepHistoryOnBlack: true` recovers most of it (0.92; Motion 0.96). AMD as is: 0.82.
- pmndrs FFX on the constant card: rmse 1.2 (largest in the mirror bin, 3.9); the other three are exact. On the known-noise card FFX defaults read 1.02, AMD as is 0.93, SVGF/A-SVGF/recurrent 1.00.
- FFX's hit reprojection barely fires on these scenes: `dominantFactor: 'keep'` changes rmse by 0.03. Same observation as rung A1 in the ladder.
- Rebuilding the page moves the input's rmse by about 0.05, so differences under roughly 0.1 across separate sessions are not real.
- Match check so far: my AMD `published` preset on Floor reads rmse 20.5 / 27.0 and brightness 0.81 / 0.79; pmndrs FFX "as AMD" reads brightness 0.82 / 0.80. To be confirmed in the full run with both side by side.

### Input bias check (Floor, still, 1024-frame running mean of the raw input against a 1024-ray reference; floor 3.6)
Brightness of the long mean per roughness bin (up to 0.05 / 0.15 / 0.3 / 0.5 / 1):
| Input | <= 0.05 | <= 0.15 | <= 0.3 | <= 0.5 | <= 1 | rmse of the mean |
| --- | --- | --- | --- | --- | --- | --- |
| Ideal rays (no reuse), float history | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 4.5 |
| Production SSR (ray reuse), float history | 1.000 | 0.999 | 0.995 | **0.974** | **0.935** | 7.6 |
| Ideal rays, half-float history | 0.890 | 0.891 | 0.871 | 0.866 | 0.863 | 11.5 |
| Production SSR, half-float history | 0.890 | 0.889 | 0.871 | 0.845 | 0.807 | 14.1 |
- **The tracer without ray reuse is unbiased** against its own many-ray reference (as it must be), so the rig's reference and input agree.
- **Ray reuse loses light as roughness grows: 2.6% at roughness 0.3 to 0.5 and 6.5% above 0.5.** That bias (rmse 7.6 on Floor, almost all of it at scales over 32 px) is a floor no denoiser can get under with the production input.
- **Half-float history rounds down on this GPU** (Apple Metal). A 32-frame history is 1% dark (0.990 vs 0.999); a 1024-frame mean is 11 to 13% dark. Float history has no loss. Every denoiser with a half-float feedback loop pays this, and the loss grows with history length.

### The reference did not match the production input (affects every earlier number with "Production SSR")
- PR #374's reference is traced without ray reuse, its input with ray reuse. The two estimate different things: a single ray returns plain radiance along a direction sampled from the visible normals; ray reuse returns `sum(w L) / sum(w)` with `w = BRDF cos / pdf` (Fresnel and shadowing over masking), over 5 rays of which 4 come from neighbours. The "light lost by ray reuse" in the bias check is mostly this difference in what is estimated, plus the bias of a ratio of 5 samples.
- A denoiser cannot remove that difference and should not be charged for it. **The lab's reference now uses ray reuse whenever the input does** (job option `reference: 'matched'`, the default; `'ideal'` keeps the old pairing for the tracer bias table).
- Check with the matched reference (Floor, still, 1024-ray reference, floor 1.8): the raw input reads brightness 1.000 in every roughness bin, and its 512-frame float mean has rmse 4.0 with 0.24 in the large band. So input and reference now agree.
- Earlier tables in this notebook used the ideal reference; their production-input numbers carry about 7.6 of tracer bias (squared-summed) and brightness about 0.96 for an energy-preserving filter. Rankings on the ideal-rays input and on the cards are unaffected.

| Floor, still, matched reference (x1000) | rmse | fine | large | brightness | sharpness |
| --- | --- | --- | --- | --- | --- |
| Input | 63.9 | 52.2 | 12.0 | 1.00 | 0.96 |
| 512-frame mean, float | 4.0 | 3.3 | 0.2 | 1.00 | 1.00 |
| 32 frames at the same pixel, float | 9.7 | 8.2 | 0.6 | 1.00 | 1.00 |
| 32 frames at the same pixel, half float | 9.8 | 8.2 | 1.1 | 0.99 | 0.99 |
| three.js (PR #374) | 12.1 | 8.0 | 2.1 | 0.99 | 0.51 |
- **With the camera still, the three.js denoiser is worse than plain 32-frame accumulation on every number** (rmse 12.1 vs 9.7, sharpness 0.51 vs 1.00). Its fine noise is the same (8.0 vs 8.2), so its blur removes almost no noise there but halves the sharpness and adds mid and blotch-scale error (7.8 vs 4.9, 3.9 vs 1.9).

### Tracer experiments: lab support and first numbers
- Jobs take `tracer: { rays, adaptive, thickness, quality, binaryRefine, mirrorBias }`. `rays > 1` traces that many independent SSR nodes per frame and averages them (`RayBudgetLabNode` in `DenoiseLabNode.js`); with `adaptive` the extra rays are used only where the previous frame does not show the surface (the base's surface reprojection fails) and in the first 4 frames after a reset. The lab traces all rays and selects, so it measures quality, not the saving; a production version would skip the trace. A `raymask` candidate shows where the extra rays go.
- Motion scene, production SSR, matched reference (64 rays, 32 still + 48 loop frames, x1000):

| Tracer | Input rmse | B4 cold | B4 still | B4 moving | three.js cold | three.js still | three.js moving |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 ray | 58.0 | 30.5 | 13.1 | 38.2 | 13.4 | 7.6 | 29.1 |
| 2 rays | 44.4 | 22.6 | 9.0 | 37.2 | 9.8 | 6.7 | 27.5 |
| 4 rays where history is missing | 58.0 | 19.7 | 12.5 | 37.9 | 9.0 | 7.5 | 29.0 |
- Extra rays where history is missing cost 0.35% more rays in the loop of this scene (50% during the 8 cold frames) and take a third off the error of the first frames (three.js 13.4 -> 9.0), more than doubling every ray does (9.8). They do nothing for the moving window (29.1 -> 29.0): the error there is trail and boil behind the moving objects (blotch 10.3, boil 36.9), which is stale history, not missing history. So "more rays where history is missing" is a start-up and cut fix, and the moving objects need a history *rejection* fix.
- Thickness 0.3 instead of 0.12 raises the input noise (rmse 58 -> 63, fireflies 870 -> 1330 per Mpx) against its own matched reference. Whether it is more *correct* cannot be read from this rig: the reference uses the same march. Judging hit/miss correctness needs a reference that does not march the depth buffer (a path tracer); recorded as a limit.

### Runner, program and tables
- `node test/ssr-denoisers/run.js [--group name] [--force] [--list]` serves the repository, opens the lab page in the system Chrome (Metal), refuses software adapters, and runs the jobs of `test/ssr-denoisers/program.js` into `results/results.json`. Jobs that already have a result are skipped, so a stopped run resumes.
- `node test/ssr-denoisers/report.js` turns the results into `results/tables.md`: averages over scenes with a Δ column, per-scene tables with counts of scenes better and worse than the baseline by more than the seed spread, per-roughness tables, the noise / bias split, the tracer tables.
- Program groups: `cards`, `ladder`, `amd-without`, `reblur-without`, `complete` (production SSR and ideal rays), `seeds` (seeds 1 to 7 on Floor, Motion, Staircase), `speed` (0.25x and 4x), `pmndrs` (package variants), `tracer-bias`, `tracer-rays`.
- The lab page can return PNG captures of chosen frames (`capture: [frames]` in a job) of the reference, the input and every candidate.
- The PR #374 example (`webgpu_postprocessing_ssr_animation.html`) now imports its scenes and reference from `examples/jsm/misc/SSRTestScenes.js`; checked in Chrome on Metal that it still loads and renders.

### Half float history on Apple GPUs
- Half float render target writes round down on Metal. Every accumulation step loses up to one step of the half float, and the loss adds up with the history length: 32 frames read 1% dark, a 512-frame mean 7% dark (the float mean reads 1.00). Three ways out, to be measured in `tracer-bias`: float history (twice the memory of that target), a short history (already the case at 32 frames), or adding a random fraction of the half float step before the write (`dither` option of the base's temporal pass, 3 lines).

### Unity HDRP's own ReBlur, ported (sub-agent report)
`hdrpReflectionLab( inputs, { mode: 'reblur' } )`, class `HDRPReblurLabNode` in `HDRPReflectionLabNode.js`, written from the HDRP master sources (`ReBlur_*.compute`, `ReblurDenoiser.cs`). The `'ssr'` and `'raytraced'` modes are bit-identical to before.

Passes in Unity's order: pre-blur (8 Poisson taps, 20 px x roughness curve x hit-distance attenuation) -> temporal accumulation (surface motion only, one point-loaded texel, world-distance validation, frames = min(curve(roughness, NoV, parallax), history + 1, 32)) -> three depth-aware mips -> history fix (below 4 frames, 3x3 taps in a mip chosen by frames and roughness) -> blur (world-space disk of 0.04 units; its output is the history) -> temporal stabilization (TAA-style variance clip in YCoCg, box 1.5 sigma + anti-flicker, no blend toward the current frame) -> post-blur (15 px x (1 - frames/32), output only).

How it differs from NVIDIA's ReBLUR, read from the sources:
- Order: NVIDIA feeds back the post-blur and stabilizes last; Unity feeds back the blur, stabilizes, then post-blurs the output.
- **No virtual-point reprojection.** `ReBlur_TemporalAccumulation.compute:116-158` computes a virtual UV, then reads the history at the surface coordinate and never writes the result.
- One point-loaded history texel: no bilinear or Catmull-Rom, no per-tap occlusion test.
- History length is a closed-form curve, about 32 x roughness frames when still (roughness 0.1 gives 2 frames).
- No fast history, no anti-lag, no firefly limit, no hit-distance weights (hit distance only scales the radius), no lobe-based normal weight.
- Radii are fixed pixel constants that do not scale with resolution.

Options (Unity defaults): `denoiserRadius 0.75`, `antiFlickeringStrength 1`, `historyValidity 1`, `maxAccumulatedFrames 32`, `historyFixFrames 4`, `mipCount 4`, `preBlurRadius 20`, `blurRadius 0.04`, `postBlurRadius 15`, `minSmoothness 0` (HDRP ships 0.9), `missDistance 50`.

Validation (960x540, matched reference, 64 rays, 32 still + 48 moving frames; x1000):

| Scene | Window | Candidate | rmse | boil | brightness | sharpness | trail | contact |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Floor | still | Unity RT denoiser | 16.0 | 3.7 | 0.94 | 0.75 | | 24.9 |
| | | three.js | 11.4 | 2.1 | 0.99 | 0.56 | | 52.0 |
| | | Unity ReBlur | 18.8 | 0.7 | 1.00 | 0.34 | | 83.2 |
| Floor | moving | Unity RT denoiser | 18.1 | 9.1 | 0.97 | 0.47 | 42.3 | 64.5 |
| | | three.js | 14.4 | 7.3 | 0.99 | 0.59 | 31.5 | 45.9 |
| | | Unity ReBlur | 26.4 | 13.7 | 1.05 | 0.24 | 62.4 | 93.8 |
| Motion | moving | Unity RT denoiser | 18.8 | 18.6 | 0.94 | 0.79 | 48.2 | 22.3 |
| | | three.js | 29.1 | 36.9 | 0.99 | 0.77 | 89.0 | 30.9 |
| | | Unity ReBlur | 32.5 | 39.5 | 1.00 | 0.59 | 98.7 | 33.7 |
| Curved gloss | moving | Unity RT denoiser | 23.3 | 17.8 | 0.90 | 0.52 | 37.4 | 17.8 |
| | | three.js | 23.6 | 23.1 | 0.96 | 0.70 | 36.6 | 22.5 |
| | | Unity ReBlur | 44.9 | 44.1 | 1.05 | 0.37 | 67.4 | 45.1 |
| Light switch | moving | Unity RT denoiser | 19.5 | 12.2 | 0.94 | 0.92 | 40.1 | 15.5 |
| | | three.js | 63.1 | 50.0 | 1.00 | 0.62 | 314.1 | 40.1 |
| | | Unity ReBlur | 48.5 | 43.6 | 1.02 | 0.81 | 230.5 | 25.9 |

Findings:
- **Calmest when still, softest overall.** Still boil 0.6 to 0.8, the lowest of all candidates. Floor sharpness 0.34 and contact error 83, worse than the raw input's 65. The pixel radii are large at 540p because they do not scale with resolution.
- **Worst or close to worst in motion** on Floor, Motion and Curved gloss: surface-motion-only, point-sampled history gives trails and +5% brightness.
- Floor ablation (rmse still / moving): default 18.8 / 26.4; no pre-blur 16.4 / 25.2; no post-blur 18.8 / 26.6; no blur 19.3 / 28.9; anti-flicker 0 18.2 / 24.5; no history fix 18.7 / 26.4; no history at all 21.0 / 22.0. **Its temporal passes buy 2 when still and cost 4 in motion.**
- Known-noise card reads brightness 1.015 (over the 1% target, same on 4 seeds). Cause found by ablation: the pre-blur's radius comes from the centre pixel's own single-sample hit distance, so pixels whose ray hit get a small radius and keep more of themselves. `preBlurRadius: 0` or a miss distance equal to a hit's gives 1.003. **Lesson for any hit-distance-driven radius: derive it from a filtered hit distance, not the pixel's own sample.**
- **Half float on Metal again:** without compensation the constant card read rmse 0.94 still, 1.35 moving (one half float step low per write); the port multiplies each colour write by (1 + 2^-12) and reads 0. three.js's own denoiser reads 2.0 on that card for the same reason.
- Rig notes: the same candidate in a different job file differs at about 1e-7 (shader evaluation order); two runs died with "Target closed" / navigation timeout when the machine was loaded and passed on retry.

### NVIDIA ReBLUR, ported (sub-agent report)
`reblurLab( inputs, { rung } )` in `ReblurLabNode.js` (1,363 lines), written against NRD 4.18.1's specular ReBLUR shaders with a switch per feature. Runs on Metal for every rung, deterministic to the printed digits over three runs.

| Rung | Flag | What it is |
| --- | --- | --- |
| B5 | | the shared base (motion, rejection, virtual point, 30 frames; no roughness-shortened history, so it equals base B4) |
| N1 | `blur` | 8-tap screen-space disc after accumulation, radius from the frame count, plane weight and a fixed normal weight (own definition, NRD has no such stage) |
| N2 | `feedback` | the blurred result becomes the history |
| N3 | `lobe` | world-space kernel on the specular lobe basis with skew, NRD's normal and roughness weights |
| N4 | `hitDistance` | NRD's hit distance compression; radius and weights from hit distance |
| N5 | `historyFix` | 5x5 at stride 14 for history younger than 3 frames |
| N6 | `prePass` | screen-space pre-blur (radius 50 px clamped by the lobe), minimum hit distance for tracking |
| N7 | `temporal: 'nrd'` | NRD's temporal accumulation: surface and virtual history with confidence from parallax, curvature, previous-previous position, normal and roughness; Catmull-Rom history |
| N8 | `postBlur` | the same filter again at radius x 2, its result is the history |
| N9 | `fastHistory` | a 6-frame history, the main history is clamped to its 5x5 statistics |
| N10 | `fireflySuppressor`, `antiFirefly` | limit on new samples in accumulation; 9x9 ring clamp in the history fix |
| N11 | `stabilization` | luma-based temporal stabilization with anti-lag, up to 63 frames |

Settings are NRD's defaults. Port-only options: `normalAngle`, `catmullRom`, `contactWeight`, `trackMisses`, `lumaScalesAlpha`, `prePassOnlyForMotion`.

Left out or simplified: material IDs, checkerboard, tiles, strand material, history-confidence input, SH and occlusion modes; the quad-neighbour minimum of the blur radius; hit distance and fast history use bilinear fetches (colour and stabilized luma use Catmull-Rom); internal data stored as floats; coverage follows luma changes (NRD has no coverage channel).

Cards: constant exact for every rung (still and moving). Known noise brightness 0.99 for B5 to N5, **0.93 to 0.94 from N6 on**. Firefly card: N11 0.08 residual vs three.js 1.35.

Floor, production SSR, matched reference (32 still + 48 moving frames, 64 rays, x1000):

| Rung | Still rmse | Δ | fine | flicker | brightness | sharpness | Moving rmse | Δ | boil | sharpness | trail |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B5 | 14.1 | | 11.4 | 2.7 | 0.99 | 1.00 | 19.0 | | 11.9 | 0.78 | 44.3 |
| N1 | 7.4 | -6.7 | 4.5 | 6.2 | 1.00 | 0.92 | 18.7 | -0.3 | 11.8 | 0.76 | 44.4 |
| N2 | 16.0 | +8.7 | 3.9 | 1.6 | 1.00 | 0.78 | 22.2 | +3.5 | 12.7 | 0.71 | 49.0 |
| N3 | 12.7 | -3.3 | 3.0 | 1.6 | 0.99 | 0.86 | 20.5 | -1.7 | 12.2 | 0.74 | 47.8 |
| N4 | 9.7 | -3.0 | 3.0 | 2.6 | 0.99 | 0.88 | 18.8 | -1.7 | 11.6 | 0.76 | 44.4 |
| N5 | 9.9 | +0.2 | 3.0 | 2.6 | 0.98 | 0.88 | 18.8 | -0.1 | 11.6 | 0.76 | 44.2 |
| N6 | 12.8 | +3.0 | 3.1 | 1.8 | 0.96 | 0.85 | 20.6 | +1.8 | 12.3 | 0.74 | 47.3 |
| N7 | 11.8 | -1.0 | 3.4 | 1.5 | 0.96 | 0.88 | 20.0 | -0.6 | 10.3 | 0.75 | 44.4 |
| N8 | 13.5 | +1.7 | 3.7 | 1.6 | 0.96 | 0.86 | 20.7 | +0.7 | 10.5 | 0.74 | 45.3 |
| N9 | 12.9 | -0.6 | 3.7 | 1.6 | 0.96 | 0.85 | 18.7 | -2.1 | 9.6 | 0.69 | 41.8 |
| N10 | 13.3 | +0.4 | 4.4 | 1.6 | 0.96 | 0.77 | 18.5 | -0.2 | 9.5 | 0.63 | 41.5 |
| N11 | 14.6 | +1.3 | 4.5 | 0.6 | 0.96 | 0.74 | 20.9 | +2.5 | 10.6 | 0.65 | 46.0 |
| three.js | 11.5 | | 7.4 | 2.9 | 0.99 | 0.56 | 14.4 | | 7.3 | 0.59 | 31.5 |

Other scenes: N7 on Curved gloss moving 60.4 -> 33.0 (brightness 1.14 -> 1.02, fireflies 739 -> 9): **the virtual-motion confidence is the large win on curved reflectors**, where the base's virtual-point reprojection goes wrong. N9 cuts Motion moving 36.3 -> 32.9 (trail 110 -> 99).

Full preset with one feature changed (rmse; Floor still / Floor moving / Motion still / Curved moving): N11 14.6 / 20.9 / 13.4 / 34.2; pre-pass only for motion 11.1 / 19.0 / 10.4 / 34.2; no pre-pass 11.1 / 19.3 / 10.4 / 32.8; no post-blur 13.1 / 20.3 / 10.5 / 33.1; no fast history 15.0 / 21.6 / 13.8 / 35.7; base temporal 15.6 / 21.9 / 14.1 / 49.7; bilinear history: same rmse, Floor moving sharpness 0.65 -> 0.51.

Findings:
- **NRD's pre-pass loses light on SSR input** (3 to 4% on Floor, 6 to 7% on the known-noise card). Measured alone on the card: 0.94, 0.98 without the contact weight, 1.00 at radius 5. Cause: misses are black with a very long hit distance; hit pixels accept miss taps but miss pixels reject hit taps. The port's tap loop matches the source line for line. NRD has a setting to use the pre-pass only for motion estimation, which recovers both light and 3.5 rmse.
- **N2 alone over-blurs** (recursive blur with a fixed kernel): still rmse doubles on every scene; N3 and N4 (lobe and hit distance bounds) are what make feedback usable. So N2 is never a standalone feature.
- **N5 barely moves anything in these runs**: it only acts on history younger than 3 frames; the cold window and the disocclusions are where to look for it.
- **N8 (post-blur) adds blur without lowering error** on all three scenes.
- **N10's anti-firefly dims small bright detail** (Floor sharpness 0.85 -> 0.77, contact 17 -> 28).
- **N11 buys calm** (still flicker 1.6 -> 0.6) for sharpness and about 1.3 rmse.
- **The virtual-motion confidence is noisy on SSR input**: on Floor in motion 20% of pixels have confidence 0 in a salt-and-pepper pattern, so the choice of history flips per pixel; fine noise in motion rises 5.0 -> 7.8 at N7.
- Half float: the recursive passes multiply their writes by (1 + 2^-12) to cancel Metal's rounding down (constant card 1 to 3 without, 0 with).
- Possible rig issue to check: the reference is black in the bottom 3 rows of Floor at frame 60 while every denoiser is bright there.
- Page limit: more than 14 candidates in one job exceeds 16 sampled textures in the page's display shader.

### Checked: "reference black in the bottom rows" is scene content, not a rig fault
- Captured frames 55 to 61 of Floor in motion. The reference and the input both show a 2-row bright band at rows 534-535 on frame 59 and a 3-row black band at rows 537-539 on frame 60; frames before and after are normal there. It is a tile joint of the floor's normal map sweeping out of the bottom of the image at about 3 rows per frame: its reflection flips between a bright backdrop and a miss as the normal tilts.
- Every temporal filter shows the previous frame's band where the reference is now black, for one frame. That is a true error of surface-motion reprojection on normal-mapped detail (the reflection of a tilted normal does not move with the surface), and it is charged to the denoisers correctly.

### Transplants built and smoke-tested
- `frameClip` in `ReblurLabNode.js`: AMD's idea in ReBLUR's place for the fast history. The accumulated colour is clipped to mean ± 0.98 sigma of the 9x9 statistics of the current (pre-blurred) frame.
- `historyFix` in `FFXReflectionLabNode.js`: ReBLUR's idea in AMD. History younger than 3 frames is rebuilt from a 5x5 neighbourhood at a stride of up to 14 px (same plane, normal, roughness; settled taps count more), and that result is the history.
- First run (Motion scene, 32 still + 48 moving frames, 64 rays, x1000):

| Candidate | cold rmse | still rmse | moving rmse | moving boil | moving trail | still sharpness |
| --- | --- | --- | --- | --- | --- | --- |
| AMD A7 | 13.0 | 10.5 | 17.6 | 19.5 | 44.8 | 0.78 |
| AMD A7 + ReBLUR history fix | 12.8 | 10.5 | 18.0 | 20.2 | 46.6 | 0.78 |
| ReBLUR N11 | 17.6 | 13.4 | 34.3 | 42.2 | 102.4 | 0.93 |
| ReBLUR N11 - fast history | 17.8 | 13.8 | 34.8 | 42.4 | 103.6 | 0.92 |
| ReBLUR N11 - fast history + AMD clip | 16.8 | 12.9 | **21.0** | 24.3 | 56.2 | 0.90 |
- **The clip to the current frame's statistics is what removes the trail of a moving object's reflection** (34.3 -> 21.0, trail 102 -> 56). ReBLUR's own fast history and anti-lag barely act here (34.8 without them). The history fix does nothing for AMD, whose tile average already fills young history.

### Half float rounding made uniform across candidates
- The two ReBLUR ports multiply recursive half float writes by (1 + 2^-12), which turns Metal's rounding down into about rounding to nearest. The base ladder and the AMD ladder now do the same (`roundHalf` in `DenoiseLabNode.js`; `rounding: 'down'` restores the raw behaviour), so no candidate is charged for the platform.
- Size of the effect at 32 frames of history is small: base B4 on Floor still, brightness 0.99 rounded down vs 1.00 to nearest, rmse 10.57 vs 10.59.
- `RecurrentDenoiseNode` got an opt-in `storeScale` uniform for the same fix. It does not explain three.js's 2.0 error on the constant card (1.9 with the fix): that error comes from its filter, not from rounding.
- The first partial run (before this change) is kept in the scratchpad as `results-run1.json`; the program was restarted from an empty results file so that every number comes from the same code.

### Preliminary AMD take-one-out (first partial run, mean of six scenes, x1000; to be replaced by the final tables)
- Without the clip (A6) the moving rmse is 58 against about 22 with it, trail 125 vs 45, fireflies 4977 vs about 50 per Mpx: **the clip carries AMD in motion.**
- Without the tile average (A3) the moving rmse *improves* to 16.4 and trail to 27.7. The tile average widens the clip box (range includes |mean - tile average|) and so lets more stale history through.
- Without the prefilter (A5): still 9.9 (better than 11.2), moving 30.0 (worse than 22): a trade.
- Without radiance weights: still 8.4 (from 11.2), brightness 0.95 (from 0.93): the radiance weights cost light and accuracy.
- Statistics one frame late (as the published host binds them): moving 30.1 vs 21.5, cold 16.5 vs 14.0. Dropping history on black: still 13.6 vs 11.2.
- Tighter clip (stability 0.3): moving 18.3 but still 15.1 and sharpness 0.51; looser (1.0): moving 29.1.
- The ray-reuse estimator's offset against rays without reuse shows on Floor only (brightness 0.96); the other scenes read 1.00.

### Speed measurement added
- `window.lab.time( { scene, input, candidate, seconds } )` builds the pipeline with one candidate, renders batches of 4 frames and waits for `queue.onSubmittedWorkDone()` after each, so only frames the GPU completed are counted and the display rate does not matter. `run.js --time` runs every candidate for 3 s in 3 interleaved rounds at 960x540 and 1920x1080; `report.js` prints frames per second, ms per frame and the Δ to the pipeline without a denoiser.

### Looking for the feature behind pmndrs A-SVGF's lead in motion
First mixes (64 rays, 32 still + 48 moving frames, rmse x1000, still / moving):

| Candidate | Floor | Motion | Curved gloss | Light switch |
| --- | --- | --- | --- | --- |
| three.js | 11.4 / 14.4 | 7.6 / 29.1 | 9.7 / 23.6 | 7.2 / 63.1 |
| pmndrs SVGF | 6.6 / 9.4 | 5.0 / 20.8 | 7.8 / 23.3 | 3.6 / 29.8 |
| pmndrs A-SVGF | 6.9 / 8.7 | 5.4 / 8.0 | 8.6 / 13.2 | 4.1 / 4.5 |
| B4 + one blur of the output (ReBLUR N1) | 7.4 / 18.8 | 6.6 / 36.5 | 9.4 / 60.7 | 5.8 / 63.0 |
| + clip to frame statistics, output only | 8.4 / 16.5 | 6.9 / 22.8 | 9.5 / 32.5 | 6.1 / 22.2 |
| + clip, clipped result is the history | 11.1 / 17.2 | 9.4 / 20.6 | 12.1 / 28.5 | 8.4 / 17.9 |
| + clip of history + NVIDIA accumulation | 11.1 / 16.5 | 9.4 / 20.3 | 12.1 / 20.5 | 8.4 / 18.0 |
- **A-SVGF is the only candidate that is good in every column.** Its difference to SVGF is one feature: the history is shortened where the mean of the frame around a pixel departs from the mean of its history by more than the noise (a temporal gradient estimated from the signal). Light switch 29.8 -> 4.5, Motion 20.8 -> 8.0, for 0.3 to 0.8 more error when still.
- **Plain accumulation plus one blur of the output is already better than three.js when still** on all four scenes (7.4 vs 11.4 on Floor) and keeps sharpness 0.92 against 0.56. Everything it lacks is in motion.
- **The clip costs light when it feeds the history**: brightness 0.93 to 0.94 when still (the box around the frame's local mean cuts bright detail and cannot cut below zero), and 3 to 4 rmse. Applied to the output only it costs 1%, but then the outdated history stays underneath.

Built the anti-lag into the shared temporal pass (`antiLag` option) to check that it is the feature:
- Version 1: mean of the frame (9x9 Gaussian) against the same blur of the previous output at the history's position, per channel; threshold `antiLagSigma` x the analytic noise of the two means; the excess over the level shortens the history as A-SVGF does. It reacts (Light switch 63.0 -> 14.1 at 2 sigma, Motion 36.5 -> 15.1, Curved 60.7 -> 21.4) but **fires on noise when nothing moves**: still error doubles (Floor 7.4 -> 15.9 at 2 sigma, 12.9 at 3 sigma). The analytic noise is too small because ray reuse makes neighbouring pixels share rays and the input is heavy-tailed. pmndrs report the same history of their first version (sigma 4.5x too small, histories capped near 13 frames).
- Version 2 (failed, removed): threshold from the noise of that difference measured over time per pixel. No false alarms (Floor still 7.5 at 3 sigma) and **no detection either** (Light switch 62.1, Motion 34.5): the measured noise of a 9x9 mean of this input is close to the size of the signal itself.
- Version 3: luminance instead of per-channel, analytic floor at 4 to 12 sigma: Motion and Curved gloss react (Motion 36.5 -> 18.1 at 4 sigma) for 10 to 20% more still error, but **Light switch is not detected at all** (59.2): the light's change is mostly a change of colour. Per channel is required.
- Kept: version 1, per channel, default 4 sigma. It goes into the program as a rung of its own (`mix` group) at 3, 4 and 6 sigma. The package's working version needs more than this sketch: a gradient per 3x3 stratum, reconstruction over a wide kernel with the variance tracked through it, a robust term and a persistence term.

### Full program run (175 jobs, about two hours; `results/tables.md`)
All 960x540, 64 still + 120 loop frames, 256-ray matched reference, x1000. Mean of the six scenes unless said.

Seeds: the largest relative spread of rmse over 8 seeds is 0.8% (pmndrs A-SVGF, still). Differences above 1% of a value are real as far as the tracer's noise goes.

Complete denoisers (cold / still / moving rmse, still sharpness, still brightness, trail):
- three.js 13.5 / 9.9 / 27.6, 0.61, 0.99, 72.9
- AMD A7 14.0 / 11.0 / 23.1, 0.79, 0.94, 46.3; AMD published 20.2 / 13.8 / 30.9, 0.81, 0.91, 66.1
- NVIDIA ReBLUR 22.9 / 12.7 / 34.8, 0.90, 0.97, 86.8
- pmndrs FFX 13.7 / 11.0 / 24.9, 0.86, 0.94; SVGF 6.8 / 5.3 / 21.3, 0.96, 0.99, 51.1; **A-SVGF 7.0 / 5.8 / 9.5, 0.95, 0.99, 16.3**; recurrent 9.6 / 8.8 / 13.4, 0.86, 0.99, 26.6
- Unity SSR accumulation 55.1 / 17.3 / 61.0; Unity RT denoiser 15.5 / 16.1 / 18.6, 0.80, 0.95; Unity ReBlur 19.5 / 17.1 / 40.1, 0.59, 1.01
- Plain accumulation B4: 29.6 / 9.2 / 46.7, 1.00, 1.00.
- A-SVGF is better than three.js on all six scenes in cold, still and moving. three.js when still (9.9) is worse than plain accumulation (9.2) at sharpness 0.61.
- My AMD `published` preset and pmndrs "FFX as AMD" agree: moving 29.5 vs 29.6 on Floor/Motion/Edges, brightness 0.89 vs 0.90. The two independent ports match.

Ladder verdicts from the rung tables and the take-one-out tables:
- B2 surface motion (moving 71.2 -> 55.6), B3 rejection (-3.1, moving sharpness 0.57 -> 0.79): help everywhere. B4 virtual point: -5.8 (Edges 71.8 -> 41.9) but Curved gloss gets worse (62.3 -> 66.2). B5 shorter history on glossy: -0.9 moving, +0.1 still: too small to matter, and no effect inside AMD.
- A1 pick: +12.5 moving as a rung; removing it from A7 improves moving by 1.7. A2 search: no effect as a rung, removing it improves by 0.4. A3 and A4 change nothing as rungs (nothing reads them until A5/A6).
- A3 tile average: removing it from A7 takes moving from 23.1 to 16.3 on all six scenes (trail 46 -> 28) for +0.4 still. It widens the clip box.
- A4 variance: removing it improves still by 0.8 and moving by 1.8.
- A5 prefilter: removing it costs cold +5.4 and moving +6.9, gains still -1.3 and sharpness +0.06.
- A6 clip: removing it takes moving from 23.1 to 58.4 and fireflies from 49 to 5,107 per Mpx.
- A7 pull: removing it improves still by 0.3, sharpness by 0.06, contact error 17.9 -> 14.6.
- AMD checks: late statistics +7.0 moving on all six scenes, cold +2.5, fireflies 49 -> 227. Variance blend swapped: still -1.5 (six scenes), moving +1.4. No radiance weights: still -2.8 (six scenes), brightness 0.94 -> 0.96. Drop black: still +2.4, brightness -0.03.
- A3 x A6: with the clip off, removing the tile average improves still by 2.9 (10.5 -> 7.6); with the clip on, removing it costs 0.4. The clip hides what the tile average costs when still.
- N1 output blur: still -3.6 on six scenes, cold -13.5, sharpness -0.06. N2 feedback: still +9.9; removing it from N11: still -4.0, cold -6.3. N3 lobe kernel -2.8, N4 hit distance -4.5 (removing it from N11: +6.8, contact 19.7 -> 31.3). N5 history fix: cold +2.1 as a rung; removing it from N11 improves cold by 2.5. N6 pre-blur: still +3.5, brightness -0.02; removing it: -3.4. N7 confidence: moving -7.8 (Edges 40.0 -> 23.8, Curved gloss 64.3 -> 37.1), still -1.9. N8 post-blur: still +2.5, cold +4.6. N9 fast history: moving -5.8 on six scenes, fireflies 1,646 -> 440. N10 firefly limit: no change. N11 stabilization: still +1.0, moving +2.5.
- N9 x N10: removing either from N11 changes moving by under 1; removing both costs 4.5 and fireflies go 511 -> 1,435. Each covers for the other.
- N2 x N11: removing both: still -4.0, moving -3.7; the sum of the single removals is -5.0 and -3.2, so no hidden interaction.
- N6 x B4: the virtual point is worth the same with and without the pre-blur (moving +5.9 vs +5.8 when removed).
- Best ReBLUR subset found: N11 without pre-blur and post-blur: still 6.6 (from 12.7), cold 17.0 (from 22.9), moving 33.3.
- Transplants: AMD's clip in ReBLUR in place of the fast history: moving 34.8 -> 22.1 on six scenes, trail 86.8 -> 42.5, fireflies 9. ReBLUR's history fix in AMD: cold +0.9, moving +0.9: no use.
- NRD's anti-lag (in stabilization) does not react on Light switch (N11 moving 59.3): it compares the stabilized luma with the 3x3 range of the already accumulated signal, and both lag together.

Other tables:
- Speed of motion (Floor, Motion, Edges): the order holds at 0.25x, 1x and 4x. A-SVGF 6.8 / 9.2 / 10.4, three.js 15.0 / 20.5 / 23.8, plain accumulation 20.2 / 32.2 / 41.0.
- Ideal rays (no ray reuse; input rmse 102.5 against 57.7): three.js 11.5 still, SVGF 6.5, A-SVGF 6.4; AMD collapses (33.2 still, brightness 0.83), so do pmndrs FFX (25.0, 0.87) and Unity RT (41.7, 0.85). The filters with radiance-weighted prefilters or tonemapped clips depend on the tracer's ray reuse.
- Noise / bias: every candidate's moving error is nearly all bias (three.js 19.7 of 21.3, A-SVGF 7.7 of 9.1). When still, three.js is 11.7 bias and 3.9 noise; SVGF 4.7 and 3.8.
- Floor per roughness, still: three.js is best on the mirror end (8.7) and SVGF on the rough end (3.9 above 0.5); AMD is worst on the mirror (19.2, sharpness 0.43); Unity RT 37.0 there.
- pmndrs coverage handling: the package's own coverage mode is worse on real input (A-SVGF moving 22.6 against 9.2 with a second instance on the coverage channel).
- Rays: 2 rays everywhere take the input from 57.7 to 43.5 but the denoised moving error barely moves (three.js 29.3 -> 28.1, SVGF 21.5 -> 21.2). Four rays where history is missing: cold 12.7 -> 8.6 for three.js with under 1% extra rays in the loop.
- Half float: 32 frames rounded down read 0.99, 512 frames 0.93; to nearest 0.98 at 512; dithered 1.00 at both. three.js with the store scale: 0.99 -> 0.99 (still large-scale error 2.0 -> 1.8).

### Bug in the noise / bias table: the input was counted twice
- The raw input is a candidate in both batches of a seed job. Its second copy was compared with the first of the same seed (difference 0), which halved its reported noise (41.2 against an error of 58.1). `report.js` now takes the input from the first batch only: noise 60.7, bias 0.0. No other candidate was affected (each is in one batch).
- Per job the input's seed-pair variance is 6% above its squared error (ratio 0.94 on Floor and Motion, 0.85 on Staircase), so the noise estimate reads a few percent high. Likely cause: the seeds shift the index of a Weyl sequence, so two seeds are slightly anti-correlated rather than independent.

### three.js settings and mixes (second pass, six scenes pending for two of them)
- `strength` (how fast the blur shrinks with history) barely matters: 0.725 -> 0 changes still by -0.1 and cold by +0.9. `radius 10` instead of 30: cold +4.7. So the blur's size is not what costs the sharpness; the recursion is: with 8 frames of history sharpness goes 0.61 -> 0.75.
- `restingClamp 0.25` (clamp where nothing moves, the value the node uses without an external history): moving 28.9 -> 18.5 on the four scenes done, Light switch 55.5 -> 15.0, fireflies 485 -> 3, for still +1.5 and brightness 0.99 -> 0.95.
- Plain accumulation + one output blur (2 passes, 72 B/px): cold 15.1, still 5.3, sharpness 0.94: the same still error as pmndrs SVGF. Its moving error is 50.4.
- Anti-lag sketch on top: moving 14.7 but still 9.1 (false alarms). Clip of the output only: still 5.9, moving 23.0.

## Final pass (Dec 24, evening): SVGF features, FAST noise, speed

**Runner stall.** 20:03 to 20:10 the runner's Chrome sat at 0% CPU (another session's Chrome started at 20:04, probably a lost device). SIGTERM to my own runner pid; the retry loop resumed. Results unaffected.

**SVGF features** (pmndrs options, six scenes, Δ to SVGF 6.8 / 5.3 / 21.3 cold / still / moving). Defaults are 5 a-trous passes, 3x3, blend 0.2 without anti-lag and 0.1 with.
- 1 pass: +7.6 / +5.5 / +1.9, six scenes worse. 3 passes: +0.9 / +0.4 / +0.1.
- No luminance edge stop (sigma 1e4): still +8.2, blotch 3.0 to 9.1, contact 7.3 to 22.2, sharpness 0.96 to 0.88. This is the feature.
- 5x5 kernel: nothing. Variance of the mean: still +0.9.
- 32 frames: still -1.3 (6/0), moving +14.0, trail +42.2, fireflies 177 to 1,832.
- A-SVGF: 7.0 / 5.8 / 9.5. Plain anti-lag 7.0 / 5.9 / 9.3 (robust variant makes no difference). Luminance only: moving 12.6, Light switch 19.5 against 3.9.
- A-SVGF, 32 frames: identical to the fourth digit (still rmse 0.005363011 against 0.005362812 on Motion). The option reaches the filter (the SVGF row changes), so the anti-lag never lets the history pass 10 frames: blend = max(alpha, 1/n), mixed toward 1 by lambda, and n = min(n, 1/blend).
- A-SVGF, noise floor 4: 6.8 / 5.0 / 9.7, still better on 6/6, still flicker 3.2 to 1.9, moving worse on 5/6 by under 1. Best row of the program.
- Added after: `A-SVGF, 3 a-trous passes` and `..., noise floor 4` (label `cheap`), because cost is the open question.

**FAST blue noise** (#35244's `fastNoise` and its two atlases against Hashed Weyl; Floor, Motion, Edges, Light switch). Input 57.7 to 57.0 on all four scenes, blotch 12.5 to 11.9, brightness 1.00. After a denoiser 0 to 0.4: A-SVGF -0.2 still and moving, AMD -0.2, three.js -0.4 cold and 0 after, ReBLUR +0.2. Spatial against spatio-temporal: no winner; the spatio-temporal one leads only in B4 still (-0.3 against -0.1). Verdict: drop.

**Speed.** `--time` ran on the laptop (3 rounds of 3 s at two sizes). At 960x540 every lab-node candidate read the same 0.7 ms as the pipeline without a denoiser, so the CPU was the limit there. A second look at three sizes was not monotonic and the repeat of the first size was 50% slower: the machine throttles. Ben: no performance tests on this machine; check a suite into the PR for an agent on another computer. Done: timing moved out of `run.js` and `report.js` into `speed.js` (own result files `speed.json`, `speed.md`), guide in `BENCHMARK.md`, laptop numbers removed from `results.json`, the report's Cost section says the speed is not measured and gives passes, bytes and lines instead.

**Captures.** `run.js --capture` writes `results/captures/<scene>/<frame> <candidate>.png`. First look (Motion 124, Light switch 100, Curved gloss 124, Floor 63): the eye agrees with the tables. three.js still shows the old color on Light switch six frames after the change, loses the water normal map on Floor and is grainy on Curved gloss. A-SVGF is clean but shows faint colored specks in dark, low-coverage floor (bottom left of Light switch and Motion): to be said in the report.

**Cheaper A-SVGF** (six scenes, cold / still / moving). 3 a-trous passes: 7.9 / 6.3 / 10.0. 3 passes with noise floor 4: 7.7 / 5.2 / 10.0, ahead of three.js on every scene in all three windows. Against the best row (5 passes, floor 4: 6.8 / 5.0 / 9.7) that is +0.9 / +0.2 / +0.3 for two passes fewer per instance.

**Images.** Contact sheets in `images/` (Motion 124, Light switch 100, Curved gloss 124, Floor 63), flip books of the same crops on the pull request. A first set of sheets cut from the animated WebP showed black specks: frames of an animated WebP store only the pixels that changed, so a single extracted frame is not the image. The sheets are cut from the captures. FAST noise by eye on Floor (raw frame and 32 frames of accumulation): the three patterns cannot be told apart, none bands.

**Ray budget of the originals** (question from Ben; from memory of their docs and source, not re-checked): all are built around at most one ray per pixel per frame. Frostbite and PR #374 reuse neighbours' rays; AMD SSSR traces one ray per 2x2 quad by default and adds rays by temporal variance; ReBLUR and the pmndrs package are denoisers only; HDRP's SSR accumulation and ray-traced reflections trace one ray and reuse nothing.

## Ray reuse under each denoiser (Dec 24, late)

Ben switched the lab's defaults to `Ideal rays` and `A-SVGF, noise floor 4` and said it looked best. The existing numbers could not answer that: each input had been compared with its own reference, and the reuse reference carries the bias of reuse. New group `reuse`: both inputs through the same denoiser, both against the reference without reuse, six scenes (cold / still / moving, reuse then no reuse).
- Input 58.0 / 58.0 / 56.0 against 102.5 / 102.5 / 99.4.
- three.js 14.6 / 11.3 / 28.7 against 20.4 / 11.5 / 32.2: needs the reuse.
- AMD 15.6 / 13.1 / 24.4 against 29.2 / 33.2 / 42.5: cannot do without it.
- A-SVGF 9.0 / 8.0 / 11.5 against 7.8 / 6.4 / 11.2. Noise floor 4: 8.8 / 7.4 / 11.7 against 7.7 / 6.0 / 12.1. 3 passes, floor 4: 9.6 / 7.6 / 12.0 against 8.6 / 5.9 / 12.2. Still better without reuse on 6/6 scenes for all three; moving a draw.
The eye was right. Recommendation changed: ray reuse is conditional, it goes when the denoiser becomes SVGF. The lab's Denoiser menu now lists the candidates and the page reads its settings from the URL.
