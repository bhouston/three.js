# SSR denoiser research for three.js

December 24, 2026. Branch `ssr-denoiser-research`, stacked on PR #374 (`ssr-denoiser-simplified`).

The current baseline is the SSR denoiser from mrdoob/three.js dev (commit `88a99efe17046e89692d1fc35299628a79a994d8`), configured as in its stochastic SSR example. The lab compares it on identical traced frames with the #374 candidate and other complete denoisers, against a 256-ray reference. [Current baseline tables](results/dev-baseline.md) contain the per-scene results and the recorded measurements are reproducible.

The feature study is historical and was measured on Apple M3; its references to “three.js” and feature-isolation deltas refer to PR #374. Its raw results were not committed. The complete-denoiser comparison tables below use the newer, matched NVIDIA measurements against current dev.

## Current baseline comparison

Mean of six scenes, 960 x 540, one seed per scene, on NVIDIA RTX 3060 Ti. Error is display-space RMSE times 1000; brightness and sharpness are relative to the 256-ray reference. See the [tables](results/dev-baseline.md) for all candidates and per-scene values.

| Metric | three.js dev | three.js (PR #374) | pmndrs A-SVGF | A-SVGF Δ to dev |
| --- | --- | --- | --- | --- |
| Error, first 8 frames | 21.5 | 13.5 | 6.9 | -14.6 |
| Error, still | 18.5 | 9.9 | 5.8 | -12.7 |
| Error, moving | 26.9 | 27.7 | 9.5 | -17.4 |
| Sharpness, still | 0.61 | 0.61 | 0.95 | +0.34 |
| Brightness, still | 0.88 | 0.99 | 0.99 | +0.12 |
| Trail behind changes | 51.5 | 73.0 | 16.3 | -35.2 |
| Fireflies per million pixels, moving | 2 | 337 | 0 | -2 |

These comparisons use the example's default settings and a common lab tracer, not the complete upstream example pipeline. They do not measure runtime performance; see [BENCHMARK.md](BENCHMARK.md).

## Historical feature study against PR #374

Unless identified as a current-dev comparison, the following feature-study recommendations and numbers are from the original study of #374 and have not been re-evaluated against current dev.

Separate changes, safest first:

| # | Change | Evidence | Verdict |
| --- | --- | --- | --- |
| 1 | Trace the example's reference with the same ray reuse as its input | PR #374's reference and input differ by 4% of the light on Floor before any denoiser runs | Safe, test only |
| 2 | Round half-float history writes to nearest (`storeScale`) | Metal rounds down: 1% of the light lost at 32 frames of history, 7% at 512 | Safe, one multiply |
| 3 | Four rays in the first frames and on newly revealed pixels | First-frame error 12.7 to 8.6 for under 1% more rays in motion | Safe |
| 4 | Clamp history where nothing moves (`restingClamp` 0.25) | Moving error 27.6 to 19.4, five scenes better and none worse, fireflies 336 to 6; costs 1.1 when still and 4% of the light | Trade, a stopgap for PR #374 |
| 5 | Replace the recurrent blur with SVGF and anti-lag | The table above | The recommendation |

Ray reuse in the tracer stays for as long as the denoiser is #374's, and goes with change 5: under A-SVGF the rays without reuse are closer to the true reflection when still on all six scenes (7.4 to 6.0) and within 0.4 in motion, and the tracer loses a pass and a target ([Ray reuse under each denoiser](#ray-reuse-under-each-denoiser)). The example now opens with that configuration.

AMD's clip to the current frame's statistics did the most to reduce stale history. Its tile average, outlier pull, hit-or-surface pick and radiance weights each made the result worse on SSR input ([Feature cards](#feature-cards)).

## What was built

| Piece | File | What it is |
| --- | --- | --- |
| Lab page | `examples/webgpu_postprocessing_ssr_denoisers.html` | Traces a scene once per frame and hands the same frame to every candidate; measures each against the reference on the GPU |
| Scenes | `examples/jsm/misc/SSRTestScenes.js` | The four scenes of PR #374 plus Light switch and Curved gloss, shared with the PR #374 example |
| Shared base | `examples/jsm/tsl/display/DenoiseLabNode.js` | Pass runner, guide buffer, reprojection (surface motion, rejection, virtual point), the base rungs B1 to B5, the anti-lag sketch, the ray budget node |
| AMD | `examples/jsm/tsl/display/FFXReflectionLabNode.js` | FidelityFX reflection denoiser 1.1.4 as rungs A1 to A7 with a switch per published behavior |
| pmndrs | `examples/jsm/misc/PmndrsDenoiserLab.js` | The `denoiser` npm package 2.3.0 (FFX port, SVGF, A-SVGF, recurrent) behind the lab's interface |
| Program | `test/ssr-denoisers/` | `program.js` lists the jobs, `run.js` runs them in Chrome on the GPU, `report.js` writes the tables |

Two files of PR #374 gained an opt-in setting each: `RecurrentDenoiseNode.storeScale` (half-float rounding) and `TemporalReprojectNode.restingClamp` (history clamp where nothing moves). Their defaults keep the PR's behavior.

## How it was measured

### One page, every denoiser on the same frames

The lab page renders a scene, traces its reflections once per frame, and hands the same traced frame to every candidate. The tracer reads the previous frame *without* reflections, so its output does not depend on any denoiser and all candidates run side by side on identical input. A job is 64 frames with everything still, then one loop of the scene's motion (120 frames). Frame counters are internal, so a rerun reproduces every number to the printed digits for every candidate except three.js's own (`RecurrentDenoiseNode` rotates its kernel with the renderer's frame id; its numbers repeat to about 0.01).

All runs are 960 x 540 on an Apple M3 (`apple / metal-3`, checked on every run; the runner stops on a software adapter). The finalists ran again at 1920 x 1080.

### Inputs

| Input | What the denoiser receives |
| --- | --- |
| Production SSR | `SSRNode` as in PR #374: one stochastic GGX ray per pixel, resolved with ray reuse over 5 pixels |
| Ideal rays | The same tracer with ray reuse off: one independent ray per pixel |
| Card: constant | The same color everywhere, every ray hits. Any change is an error of the denoiser |
| Card: clean | The reference itself. Any change is blur, lag or lost light |
| Card: known noise | Half the rays miss at random, one sample. The answer is known exactly |
| Card: firefly | A clean frame with one very bright pixel per 64 px, on one frame |

### Reference

The reference of every frame is the same tracer with 256 rays per pixel (1024 for the bias tables), rendered as two independent halves. Half the mean squared difference of the halves is the reference's own noise: it is removed from every error figure. For the production input the reference is traced with ray reuse too (see [The tracer](#the-tracer) for why that matters).

### Scenes

| Scene | What moves | What it tests |
| --- | --- | --- |
| Floor | Camera moves in and out | A floor whose roughness goes from mirror to rough across the image: every figure is also reported per roughness |
| Staircase | Camera circles a little | Depth steps, reflections that appear and disappear at their edges |
| Motion | A glowing knot orbits, camera still | Reflections of a moving object on a still floor, with one very small, very bright light as a firefly source |
| Edges | Camera slides sideways | A thin panel standing on a glossy floor: silhouettes, disocclusion, contact reflections |
| Light switch | Nothing: a light changes color, then turns off | Lag with no motion to detect it by |
| Curved gloss | Camera orbits | Curved and normal-mapped glossy surfaces |

### Figures

All errors are on display values, x / (1 + x), times 1000, averaged over three windows: **cold** (frames 1 to 8 after a reset), **still** (the last quarter of the still frames) and **moving** (the loop).

| Figure | Meaning | Good |
| --- | --- | --- |
| rmse | Root mean squared error against the reference, reference noise removed | low |
| fine, blotch | The part of that error within 2 x 2 pixels, and the part at 8 to 32 pixels | low |
| flicker | How much the error changes from one frame to the next | low |
| boil | How much the error of 8 x 8 blocks changes over 8 frames: slow crawling that flicker misses | low |
| fireflies | Pixels far brighter than anything near them in the reference, per million pixels | 0 |
| brightness | Total light relative to the reference | 1 |
| sharpness | How much of the reference's detail survives (slope of the output's gradient on the reference's gradient) | 1 |
| trail | Error where the reference changed within the last 4 to 32 frames: ghosting and lag | low |
| contact | Error where the ray ended within 0.15 units: reflections next to the object that casts them | low |
| memory, passes | Bytes per pixel of all render targets, and full-screen passes per frame | low |

There is no combined score. A difference counts only when it is larger than the spread over seeds, holds on at least two scenes, and the images agree.

### What counts as a real difference

Eight seeds of the tracer's noise on Floor, Motion and Staircase move the rmse of any candidate by at most 0.8% of its value (pmndrs A-SVGF when still; 0.1% for every candidate in motion). The per-scene tables count a scene as better or worse only above that. Rebuilding the page between sessions moves the input's rmse by about 0.05, so across separate runs differences under 0.1 are not read.

## Checks of the rig

- **The raw input has no bias.** Its 512-frame mean in float precision ends at rmse 3.4 with brightness 1.00 in every roughness bin, and the noise measured from two seeds accounts for its whole error.
- **Constant card.** The base from B3 on and the three pmndrs realtime filters return the input exactly. three.js's denoiser leaves an error of 2.1, AMD 0.8 (1.1 as published).
- **Deterministic.** Two runs of a job agree to the printed digits (three.js's own within 0.01).
- **Two independent ports of AMD's denoiser agree.** The lab's `published` preset and the pmndrs port set to AMD's behavior read 29.5 and 29.6 moving rmse on Floor, Motion and Edges, and brightness 0.89 and 0.90.
- **Five rig bugs were found and fixed** before any number was kept; they are listed in [The record](#the-record) because any similar harness will meet them.

## The tracer

How much of the problem is the tracer's own noise, and can the tracer help?

### PR #374's reference does not match its input

The example of PR #374 traces its reference without ray reuse and its input with it. Those estimate different things. One ray returns the radiance along a sampled direction. Ray reuse returns `sum(w L) / sum(w)` over five rays with `w = BRDF cos / pdf`, a ratio estimator that also weights by Fresnel and shadowing. On Floor the two differ by 4% of the light (brightness 0.96, growing with roughness to 0.935 above roughness 0.5); on the other five scenes they agree to 1%.

A denoiser cannot remove that difference and should not be charged for it. The lab's reference uses ray reuse whenever the input does. With that, the input reads brightness 1.00 in every roughness bin on every scene.

### Ray reuse is worth more than a second ray

| Input (mean of six scenes) | rmse | Fireflies per Mpx |
| --- | --- | --- |
| One ray, no reuse | 102.5 | 8,705 |
| One ray with ray reuse (PR #374) | 57.7 | 855 |
| Two rays with ray reuse | 43.5 | |

Some denoisers depend on it. Without ray reuse AMD's still error goes from 11.0 to 33.2 and its brightness from 0.94 to 0.83, the pmndrs FFX port from 11.0 to 25.0. three.js (9.9 to 11.5) and SVGF (5.3 to 6.5) barely notice.

### More rays do not fix motion

| Mean of Floor, Motion, Edges, Light switch | Cold | Δ | Still | Δ | Moving | Δ |
| --- | --- | --- | --- | --- | --- | --- |
| three.js, 1 ray | 12.7 | | 8.4 | | 29.3 | |
| three.js, 2 rays | 9.3 | -3.4 | 7.9 | -0.5 | 28.1 | -1.2 |
| three.js, 4 rays where history is missing | 8.6 | -4.1 | 8.4 | 0.0 | 29.2 | -0.1 |
| pmndrs SVGF, 1 ray | 5.8 | | 4.5 | | 21.5 | |
| pmndrs SVGF, 2 rays | 4.6 | -1.2 | 3.7 | -0.8 | 21.2 | -0.3 |
| pmndrs SVGF, 4 rays where history is missing | 4.3 | -1.5 | 4.5 | 0.0 | 21.5 | 0.0 |

"Where history is missing" traces four rays in the first frames after a reset and on pixels the previous frame did not show. That is 37.5% more rays over the first eight frames and under 1% while moving (0.38% on Floor, 0.90% on Edges). It beats doubling every ray in the first frames and does nothing afterwards.

The moving error does not respond to rays at all, because it is not noise. Splitting each candidate's error with two seeds shows that in motion nearly all of it is bias (stale history, blur, lost light):

| Mean of Floor, Motion, Staircase | Still error | Still noise | Still bias | Moving error | Moving noise | Moving bias |
| --- | --- | --- | --- | --- | --- | --- |
| Input | 58.1 | 60.7 | 0.0 | 57.5 | 60.0 | 0.0 |
| three.js | 12.3 | 3.9 | 11.7 | 21.3 | 8.2 | 19.7 |
| AMD | 11.9 | 3.3 | 11.5 | 23.3 | 4.9 | 22.8 |
| pmndrs SVGF | 6.0 | 3.8 | 4.7 | 14.7 | 3.9 | 14.2 |
| pmndrs A-SVGF | 6.4 | 4.2 | 4.8 | 9.1 | 4.8 | 7.7 |
| Plain 32-frame accumulation | 9.6 | 10.4 | 0.0 | 33.5 | 8.5 | 32.4 |

Squares add: error² = noise² + bias². The noise estimate reads about 4% high (the input, which has no bias, shows 60.7 against an error of 58.1), so a bias of 0.0 means "none measurable". three.js's still error is 11.7 bias against 3.9 noise: it is not a noisy image, it is a blurred one.

### FAST blue noise in place of Hashed Weyl

The tracer takes its random numbers from `sampleNoise( uv, index )`, by default the texture-free Hierarchical Hashed Weyl sequence. `fastNoise()` and the two FAST textures of the closed upstream PR mrdoob/three.js#35244 (128 x 128 x 32 values, optimized for a Gaussian blur of sigma 1 and an exponential average of 0.1; one in space only, one in space and time) were put in its place. The reference keeps Hashed Weyl.

| Mean of Floor, Motion, Edges, Light switch | Cold, Hashed Weyl | Δ spatial | Δ spatio-temporal | Still, Hashed Weyl | Δ spatial | Δ spatio-temporal | Moving, Hashed Weyl | Δ spatial | Δ spatio-temporal |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Input | 57.7 | -0.6 | -0.7 | 57.7 | -0.7 | -0.7 | 57.1 | -0.6 | -0.7 |
| three.js | 12.7 | -0.4 | -0.2 | 8.4 | 0.0 | 0.0 | 29.3 | 0.0 | 0.0 |
| B4 (accumulation only) | 29.0 | +0.2 | -0.1 | 8.8 | -0.1 | -0.3 | 44.1 | 0.0 | 0.0 |
| AMD | 12.1 | -0.2 | -0.2 | 9.4 | -0.2 | -0.2 | 19.2 | -0.1 | -0.1 |
| pmndrs SVGF | 5.8 | -0.2 | -0.1 | 4.5 | -0.1 | -0.1 | 21.5 | -0.1 | 0.0 |
| pmndrs A-SVGF | 6.0 | -0.3 | -0.2 | 4.8 | -0.2 | -0.2 | 7.9 | -0.2 | -0.1 |

- **It helps, a little.** The input's error falls by 1% on all four scenes and its blotch band, the part a blur cannot remove, by 5% (12.5 to 11.9). Brightness stays 1.00: the textures are unbiased here.
- **After a denoiser the gain is 0 to 0.4.** A-SVGF gains 0.2 when still and in motion (4% of its error, above the seed spread on three of the four scenes), AMD 0.2, three.js 0.4 in the first frames and nothing after. The differences between denoisers are 4 to 18.
- **Neither texture wins.** The spatio-temporal one is ahead only where nothing filters in space (B4 when still, -0.3 against -0.1), which is what it is built for.
- **Why so little:** after any of these denoisers the remaining error is bias, not noise (the table above), and a better-shaped noise does not change what a filter blurs or what a history drags along.
- **By eye** the three patterns cannot be told apart, in the raw frame or after 32 frames of accumulation, and none of them bands (captures of Floor, `results/captures/Floor, FAST *`).
- **Verdict: drop for SSR.** The gain is real but does not pay for a 3 MB texture and a fetch per ray against a few lines of arithmetic. It agrees with the upstream choice of Hashed Weyl (#35429).

### Ray reuse under each denoiser

Ray reuse halves the error of the input, but it estimates a slightly different quantity than one ray does, so a denoiser on reused rays can match the reuse reference and still be further from the true reflection. Here both inputs go through the same denoiser and both are compared with the reference without reuse.

| Mean of six scenes, against the reference without reuse | Cold, reuse | No reuse | Δ | Still, reuse | No reuse | Δ | Moving, reuse | No reuse | Δ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Input | 58.0 | 102.5 | +44.5 | 58.0 | 102.5 | +44.5 | 56.0 | 99.4 | +43.4 |
| three.js (PR #374) | 14.6 | 20.4 | +5.8 | 11.3 | 11.5 | +0.2 | 28.7 | 32.2 | +3.5 |
| AMD | 15.6 | 29.2 | +13.6 | 13.1 | 33.2 | +20.1 | 24.4 | 42.5 | +18.1 |
| pmndrs A-SVGF | 9.0 | 7.8 | -1.2 | 8.0 | 6.4 | -1.6 | 11.5 | 11.2 | -0.3 |
| A-SVGF, noise floor 4 | 8.8 | 7.7 | -1.1 | 7.4 | 6.0 | -1.4 | 11.7 | 12.1 | +0.4 |
| A-SVGF, 3 a-trous passes, noise floor 4 | 9.6 | 8.6 | -1.0 | 7.6 | 5.9 | -1.8 | 12.0 | 12.2 | +0.2 |

- **Which input is better depends on the denoiser.** PR #374's denoiser needs the reuse (first frames +5.8 and motion +3.5 without it), AMD's cannot do without it, and A-SVGF is better without it: when still on all six scenes for all three settings, in the first frames by about 1, and the same in motion within 0.4 (two to three scenes each way).
- **Why:** SVGF removes the noise in space by itself, so the reuse buys it nothing, and what the reuse leaves behind is its own bias. Against the true reflection the reused input keeps that bias through every filter; sharpness is 0.90 with reuse and 0.92 without.
- **The cheaper setting holds without reuse too:** three a-trous passes read 8.6 / 5.9 / 12.2, level with five passes when still.
- This was found by eye first: the lab's default was switched to rays without reuse and A-SVGF because it looked best, and the measurement followed.

### Half-float history rounds down on Apple GPUs

Writes to a half-float target round toward zero on Metal. Each accumulation step loses up to one step, and the loss adds up with the history length:

| Same-pixel accumulation, mean of six scenes, brightness | 32 frames | 512 frames |
| --- | --- | --- |
| Float history | 1.00 | 1.00 |
| Half float as the platform rounds | 0.99 | 0.93 |
| Half float, written value x (1 + 2^-12) | 1.00 | 0.98 |
| Half float, random fraction of a step added | 1.00 | 1.00 |

Every lab candidate multiplies its recursive writes by (1 + 2^-12), so none is charged for the platform. `RecurrentDenoiseNode.storeScale` does the same for three.js when set (brightness 0.98 to 0.99 against rays without reuse; large-scale error 2.0 to 1.8).

### Not answered by this rig

A larger `thickness` (0.3 instead of 0.12) raises the input's noise (rmse 58 to 63, fireflies 870 to 1,330 per Mpx). Whether it is more correct cannot be read here: the reference marches the same depth buffer. Judging hit and miss correctness needs a reference that does not (a path tracer).

## The shared base (B1 to B5)

Plain temporal accumulation, one feature at a time. Mean of six scenes.

| Rung | Adds | Still rmse | Δ | Moving rmse | Δ | Moving sharpness | Δ | Scenes better / worse (moving) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B0 | The raw input | 57.7 | | 55.7 | | 0.97 | | |
| B1 | Mean with the same pixel of the last 32 frames | 9.3 | -48.5 | 71.2 | +15.6 | 0.43 | -0.54 | 2 / 4 |
| B2 | History read where the surface was | 9.3 | 0.0 | 55.6 | -15.6 | 0.57 | +0.14 | 4 / 0 |
| B3 | History rejected on depth or normal mismatch | 9.3 | 0.0 | 52.5 | -3.1 | 0.79 | +0.22 | 5 / 0 |
| B4 | History read where the reflected point was (virtual point) | 9.2 | 0.0 | 46.7 | -5.8 | 0.78 | -0.01 | 3 / 1 |
| B5 | Shorter history on glossy surfaces | 9.3 | +0.1 | 45.8 | -0.9 | 0.78 | +0.01 | 3 / 0 |

- B2 and B3 help everywhere and cost nothing.
- B4 is large where the reflector is flat (Edges 71.8 to 41.9, Floor 23.8 to 19.8) and wrong on curved ones (Curved gloss 62.3 to 66.2).
- B5 is too small to justify a setting, and inside AMD's denoiser removing it changes nothing (+0.1).
- **Plain accumulation at 9.2 is already better than three.js's denoiser when still (9.9)**, at sharpness 1.00 against 0.61. Everything plain accumulation lacks is in the first frames (29.6) and in motion.

## AMD FidelityFX (A1 to A7)

Built on B5. The ladder runs without two published behaviors that the cards showed to be destructive (below); `AMD published` adds them back.

| Rung | Adds | Still rmse | Δ | Brightness | Δ | Sharpness | Δ | Moving rmse | Δ | Fireflies per Mpx |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B5 | | 9.3 | | 1.00 | | 1.00 | | 45.8 | | 2,351 |
| A1 | Pick surface or hit-point history | 9.2 | -0.1 | 0.99 | -0.01 | 0.99 | 0.00 | 58.3 | +12.5 | 5,519 |
| A2 | 3 x 3 search, 2 x 2 rebuild | 9.2 | 0.0 | 0.99 | 0.00 | 0.99 | 0.00 | 58.2 | -0.1 | 5,492 |
| A3 | 8 x 8 luminance-weighted tile average | 9.2 | 0.0 | 0.99 | 0.00 | 0.99 | 0.00 | 58.2 | 0.0 | 5,492 |
| A4 | Temporal variance | 9.2 | 0.0 | 0.99 | 0.00 | 0.99 | 0.00 | 58.2 | 0.0 | 5,492 |
| A5 | 15-sample prefilter | 10.0 | +0.8 | 0.95 | -0.04 | 0.92 | -0.07 | 58.1 | -0.1 | 5,103 |
| A6 | Clip history to 9 x 9 statistics | 10.7 | +0.8 | 0.94 | -0.01 | 0.85 | -0.07 | 22.8 | -35.3 | 50 |
| A7 | Pull outliers to the tile average | 11.0 | +0.3 | 0.94 | 0.00 | 0.79 | -0.06 | 23.1 | +0.3 | 49 |

A3 and A4 change nothing as rungs because nothing reads them until A5 and A6. Taking one feature out of the complete denoiser shows what each is worth there:

| A7 without | Cold | Δ | Still | Δ | Sharpness | Δ | Moving | Δ | Trail | Δ | Scenes better / worse (moving) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| (complete) | 14.0 | | 11.0 | | 0.79 | | 23.1 | | 46.3 | | |
| A1 pick | 14.0 | 0.0 | 11.0 | 0.0 | 0.79 | 0.00 | 21.5 | -1.7 | 44.7 | -1.6 | 3 / 1 |
| A2 search | 14.0 | 0.0 | 11.0 | 0.0 | 0.79 | 0.00 | 22.8 | -0.4 | 45.1 | -1.2 | 4 / 0 |
| A3 tile average | 13.4 | -0.6 | 11.5 | +0.4 | 0.76 | -0.03 | 16.3 | -6.8 | 27.7 | -18.6 | 6 / 0 |
| A4 variance | 13.1 | -0.9 | 10.2 | -0.8 | 0.76 | -0.03 | 21.4 | -1.8 | 43.7 | -2.6 | 6 / 0 |
| A5 prefilter | 19.3 | +5.4 | 9.8 | -1.3 | 0.85 | +0.06 | 30.0 | +6.9 | 60.9 | +14.6 | 0 / 6 |
| A6 clip | 13.8 | -0.1 | 10.5 | -0.5 | 0.81 | +0.02 | 58.4 | +35.3 | 125.4 | +79.1 | 0 / 6 |
| A7 pull | 14.5 | +0.5 | 10.7 | -0.3 | 0.85 | +0.06 | 22.8 | -0.3 | 45.4 | -0.9 | 4 / 0 |
| B5 short history | 14.0 | 0.0 | 11.1 | 0.0 | 0.79 | 0.00 | 23.3 | +0.1 | 46.6 | +0.3 | 0 / 2 |

- **The clip (A6) is AMD's denoiser.** It takes the moving error from 58 to 23 on all six scenes and the fireflies from 5,107 to 49 per Mpx.
- **The tile average (A3) hurts where it is used.** It widens the clip box, so more stale history passes: without it the moving error drops from 23.1 to 16.3 on all six scenes. It also hides its own cost: with the clip off, removing the tile average improves the still error by 2.9 (10.5 to 7.6); with the clip on the same removal costs 0.4.
- **A1 and A2 make things worse on this input.** A1's normal test (dot above 0.9999) almost never accepts the hit-point history on normal-mapped floors.
- **The prefilter (A5) is a trade**: it buys the first frames (-5.4) and motion (-6.9) for 1.3 of still error, 0.06 of sharpness and 4% of the light.
- **The pull (A7) costs sharpness and contact reflections** (contact error 14.6 to 17.9) for 0.5 in the first frames.

### The three AMD checks

| Check | Result (complete denoiser, mean of six scenes) |
| --- | --- |
| Statistics one frame late (sample count and tile average of the previous frame, as the published host binds them) | Harmful: moving +7.0 on all six scenes, cold +2.5, moving flicker +4.6, fireflies 49 to 227 per Mpx. A pixel whose history was just rejected still gets the old sample count |
| Variance blend reversed | A trade: still -1.5 on all six scenes, moving +1.4 (four scenes worse). The published direction favors motion |
| Darkening from the prefilter's radiance weights | Confirmed: without them brightness 0.94 to 0.96 and still error -2.8 on all six scenes, moving -0.6 |

A fourth published behavior is as costly: the resolve drops the history where the new sample is black. On SSR every miss is black. Still error +2.4 on all six scenes, brightness 0.94 to 0.91; on the known-noise card without the prefilter in front, brightness falls to 0.09.

Other settings: the clip's width (`temporalStabilityFactor`) at 0.3 instead of 0.7 gives moving 18.3 for still 15.1 and sharpness 0.51; at 1.0 moving 29.1.

## pmndrs `denoiser`

Matched production SSR, 960 x 540, mean of six scenes on NVIDIA RTX 3060 Ti. Δ is relative to three.js dev.

| Candidate | cold rmse | Δ | still rmse | Δ | still brightness | Δ | still sharpness | Δ | moving rmse | Δ | moving flicker | Δ | moving trail | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 21.5 |  | 18.5 |  | 0.88 |  | 0.61 |  | 26.9 |  | 13.5 |  | 51.5 |  | 2 |
| pmndrs FFX | 13.7 | -7.8 | 11.0 | -7.4 | 0.94 | +0.07 | 0.86 | +0.25 | 24.9 | -2.0 | 15.2 | +1.7 | 49.1 | -2.4 | 78 |
| pmndrs SVGF | 6.8 | -14.8 | 5.3 | -13.1 | 0.99 | +0.12 | 0.96 | +0.35 | 21.3 | -5.6 | 11.7 | -1.9 | 51.1 | -0.3 | 178 |
| pmndrs A-SVGF | 6.9 | -14.6 | 5.8 | -12.7 | 0.99 | +0.12 | 0.95 | +0.34 | 9.5 | -17.4 | 8.0 | -5.6 | 16.3 | -35.2 | 0 |
| pmndrs recurrent | 9.6 | -11.9 | 8.9 | -9.6 | 0.99 | +0.11 | 0.86 | +0.25 | 13.6 | -13.3 | 12.6 | -0.9 | 27.1 | -24.4 | 0 |

- The realtime filters have no coverage output. The lab runs a second instance on the coverage channel, which measured better on real input than the package's own coverage mode (A-SVGF moving 9.2 against 22.6 on Floor, Motion and Edges). The speed suite times both instances.
- Their FFX defaults already fix AMD's late statistics and rounding; set back to AMD's behavior it matches the lab's `AMD published`.

### What makes SVGF work

The filter ran with one option changed at a time. Its defaults: five a-trous passes with a 3 x 3 kernel, and a history blend of 0.2 (about 5 frames) without anti-lag and 0.1 with it.

| Mean of six scenes | Cold | Δ | Still | Δ | Sharpness | Moving | Δ | Trail | Fireflies per Mpx |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SVGF | 6.8 |  | 5.3 |  | 0.96 | 21.3 |  | 51.1 | 177 |
| 1 a-trous pass | 14.3 | +7.6 | 10.8 | +5.5 | 0.98 | 23.2 | +1.9 | 52.1 | 177 |
| 3 a-trous passes | 7.6 | +0.9 | 5.7 | +0.4 | 0.96 | 21.4 | +0.1 | 51.0 | 178 |
| No luminance edge stop | 13.8 | +7.1 | 13.5 | +8.2 | 0.88 | 24.6 | +3.3 | 55.7 | 171 |
| 5 x 5 kernel | 6.9 | +0.1 | 5.3 | 0.0 | 0.96 | 21.2 | 0.0 | 51.0 | 177 |
| Variance of the mean | 7.7 | +1.0 | 6.2 | +0.9 | 0.98 | 21.3 | +0.1 | 51.0 | 178 |
| 32 frames of history | 6.7 | 0.0 | 4.1 | -1.3 | 0.95 | 35.2 | +14.0 | 93.4 | 1,832 |
| A-SVGF (anti-lag) | 7.0 | +0.2 | 5.8 | +0.4 | 0.95 | 9.5 | -11.8 | 16.3 | 0 |
| A-SVGF, plain anti-lag | 7.0 | +0.2 | 5.9 | +0.6 | 0.95 | 9.3 | -12.0 | 15.9 | 0 |
| A-SVGF, anti-lag on luminance only | 6.9 | +0.1 | 5.6 | +0.3 | 0.95 | 12.6 | -8.6 | 29.9 | 0 |
| A-SVGF, noise floor 4 | 6.8 | 0.0 | 5.0 | -0.3 | 0.96 | 9.7 | -11.6 | 16.9 | 0 |
| A-SVGF, 32 frames of history | 7.0 | +0.2 | 5.8 | +0.4 | 0.95 | 9.5 | -11.8 | 16.3 | 0 |
| A-SVGF, 3 a-trous passes | 7.9 | +1.1 | 6.3 | +1.0 | 0.95 | 10.0 | -11.3 | 16.5 | 0 |
| A-SVGF, 3 a-trous passes, noise floor 4 | 7.7 | +0.9 | 5.2 | -0.1 | 0.96 | 10.0 | -11.3 | 17.0 | 0 |

- **The variance-guided luminance edge stop is the feature.** Without it the same five passes smear: still error 5.3 to 13.5 on all six scenes, blotches 3.0 to 9.1, contact error 7.3 to 22.2, sharpness 0.96 to 0.88. The stop compares a neighbor's luminance with the pixel's own in units of the pixel's measured standard deviation, so the kernel is wide where the pixel is noisy and closes as it converges. three.js's recurrent blur sizes its kernel from roughness, hit distance and history length, not from measured noise.
- **Depth of the spatial filter.** One pass doubles the still error. Three passes are within 0.4 of five, and the 5 x 5 kernel changes nothing: three passes of nine taps is the cheap configuration.
- **The history is short on purpose.** 32 frames in place of 5 lowers the still error by 1.3 and raises the moving error by 14.0 and the fireflies tenfold. SVGF removes noise in space and uses time to estimate variance and to steady the result, which is why its moving error starts at 21 where 32-frame accumulation (B4) starts at 47.
- **Anti-lag is the second feature.** Moving error 21.3 to 9.5 on all six scenes for 0.4 when still. It needs chroma: Light switch changes the light's color and reads 19.5 with luminance only, 3.9 with chroma. The package's robust variant does not differ measurably from the plain one.
- **With anti-lag on, the history settings do nothing** (32 frames: the same to the fourth digit). The blend weight is the larger of the setting and one over the history length, so identical results mean the anti-lag never lets the history pass ten frames: at its default noise floor of 1 it reacts to the input's own noise. A floor of 4 lets resting pixels accumulate: still error 5.8 to 5.0 on all six scenes, still flicker 3.2 to 1.9, moving +0.2 (five scenes worse by under 1, Light switch better). That setting, 6.8 cold, 5.0 still and 9.7 moving, is the best result of the program.
- **The cheaper configuration holds.** Three a-trous passes with the noise floor at 4 reads 7.7 cold, 5.2 still and 10.0 moving: two passes fewer per instance for 0.9 in the first frames, 0.2 when still and 0.3 in motion against the best row, and ahead of PR #374 on every scene in all three windows.

## three.js (PR #374)

| Mean of six scenes | Cold | Still | Sharpness | Brightness | Moving | Trail | Fireflies per Mpx |
| --- | --- | --- | --- | --- | --- | --- | --- |
| three.js (PR #374) | 13.5 | 9.9 | 0.61 | 0.99 | 27.6 | 72.9 | 336 |

Three things stand out.

**It blurs more than it denoises.** When still it is worse than plain accumulation (9.9 against 9.2) with sharpness 0.61. Its fine noise is close to plain accumulation's (6.0 against 7.6); what it adds is error at 8 to 32 pixels (3.3 against 2.0) and a contact error of 36.7 against 6.6. On the clean card (the reference as input) it returns sharpness 0.46 and an error of 13.0.

**It does not react when nothing moves on screen.** `TemporalReprojectNode` scales its history clamp by the surface's screen motion. Used with the denoiser's history (`setHistoryTexture`), the clamp is zero where the surface is still. A light that changes, or the reflection of a moving object on a still floor, is never clamped: Light switch moving 55.5 (A-SVGF 3.9), Motion 27.3 (A-SVGF 7.8).

**Its constant-card error (2.1) and the known-noise card (brightness 1.04 still, moving error 48.6 against 13.0 for plain accumulation)** show it is not exactly energy preserving on sparse input.

### Its settings

Mean of six scenes, Δ to the settings of the PR.

| Setting changed | Cold | Δ | Still | Δ | Sharpness | Δ | Brightness | Δ | Moving | Δ | Trail | Δ | Fireflies per Mpx | Scenes better / worse (moving) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| (PR #374) | 13.5 | | 9.9 | | 0.61 | | 0.99 | | 27.6 | | 72.9 | | 336 | |
| Blur `strength` 0.25 | 14.1 | +0.6 | 9.8 | -0.1 | 0.62 | +0.02 | 0.99 | 0.00 | 27.7 | +0.1 | 72.9 | 0.0 | 336 | 0 / 1 |
| Blur `strength` 0 | 14.4 | +0.8 | 9.7 | -0.1 | 0.63 | +0.02 | 0.99 | 0.00 | 27.7 | +0.1 | 72.9 | 0.0 | 336 | 0 / 2 |
| Blur `radius` 10 | 18.0 | +4.5 | 10.1 | +0.2 | 0.60 | 0.00 | 0.99 | 0.00 | 28.2 | +0.5 | 73.4 | +0.5 | 337 | 1 / 3 |
| `clampIntensity` 1 | 13.5 | 0.0 | 9.9 | 0.0 | 0.61 | 0.00 | 0.99 | 0.00 | 26.6 | -1.1 | 70.7 | -2.2 | 336 | 3 / 1 |
| `clampIntensity` 0 | 13.5 | 0.0 | 9.9 | 0.0 | 0.61 | 0.00 | 0.99 | 0.00 | 33.2 | +5.6 | 79.9 | +7.1 | 410 | 0 / 4 |
| `flickerSuppression` 0 | 13.5 | 0.0 | 9.9 | 0.0 | 0.61 | 0.00 | 0.99 | 0.00 | 26.4 | -1.2 | 70.7 | -2.2 | 346 | 4 / 0 |
| No hit point reprojection | 13.5 | 0.0 | 9.9 | 0.0 | 0.61 | 0.00 | 0.99 | 0.00 | 27.9 | +0.2 | 73.2 | +0.3 | 335 | 0 / 4 |
| `maxFrames` 8 | 13.5 | 0.0 | 9.8 | -0.1 | 0.76 | +0.15 | 0.99 | 0.00 | 23.6 | -4.0 | 60.3 | -12.6 | 300 | 6 / 0 |
| `restingClamp` 0.25 | 14.0 | +0.5 | 11.0 | +1.1 | 0.67 | +0.06 | 0.95 | -0.04 | 19.4 | -8.2 | 38.7 | -34.2 | 6 | 5 / 0 |
| `restingClamp` 1 | 15.7 | +2.2 | 13.7 | +3.9 | 0.72 | +0.11 | 0.93 | -0.06 | 17.8 | -9.8 | 29.7 | -43.2 | 5 | 5 / 1 |
| `restingClamp` 1 and `clampIntensity` 1 | 19.1 | +5.6 | 19.1 | +9.2 | 0.77 | +0.17 | 0.91 | -0.08 | 20.5 | -7.1 | 32.7 | -40.2 | 21 | 5 / 1 |

- **The blur's settings are not what costs the sharpness.** `strength` (how fast the blur shrinks as history grows) from 0.725 to 0 moves nothing by more than 0.1 except the first frames. The recursion is the cost: each frame blurs the already blurred history. With 8 frames of history instead of 32, sharpness goes from 0.61 to 0.76, the moving error falls on all six scenes, and the still error does not rise. The price is still flicker (2.0 to 5.7).
- **`restingClamp` 0.25 is the cheapest fix for the two worst scenes.** It is the clamp the node already applies without an external history. Light switch 55.5 to 15.0, Motion 27.3 to 22.5, fireflies 336 to 6 per Mpx, five scenes better and none worse in motion. It costs 1.1 when still and 4% of the light, because the clamp box around a noisy frame cuts bright samples and cannot cut below zero.
- `flickerSuppression` 0 is better in motion on four scenes and worse on none (-1.2), for 0.9 more moving flicker.
- Hit point reprojection is worth 0.2.

## Complete denoisers compared

Production SSR at 960 x 540, mean of six scenes, one seed per scene on NVIDIA RTX 3060 Ti. Δ is relative to the current mrdoob/three.js dev denoiser. Scene better/worse counts use a 2% threshold, not a measured seed spread. See [the full tables](results/dev-baseline.md) for all metrics and scenes.

### Mean of six scenes, Δ to three.js dev

| Candidate | cold rmse | Δ | still rmse | Δ | still brightness | Δ | still sharpness | Δ | moving rmse | Δ | moving flicker | Δ | moving trail | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 21.5 |  | 18.5 |  | 0.88 |  | 0.61 |  | 26.9 |  | 13.5 |  | 51.5 |  | 2 |
| Input | 57.7 | +36.1 | 57.7 | +39.2 | 1.00 | +0.12 | 0.97 | +0.36 | 55.6 | +28.7 | 76.6 | +63.0 | 77.9 | +26.4 | 851 |
| three.js (PR #374) | 13.5 | -8.0 | 9.9 | -8.6 | 0.99 | +0.11 | 0.61 | -0.00 | 27.7 | +0.8 | 15.7 | +2.1 | 73.0 | +21.6 | 337 |
| AMD (ladder A7) | 14.0 | -7.5 | 11.0 | -7.4 | 0.94 | +0.06 | 0.79 | +0.18 | 23.1 | -3.8 | 13.8 | +0.3 | 46.3 | -5.1 | 53 |
| AMD published | 20.2 | -1.3 | 13.8 | -4.7 | 0.91 | +0.03 | 0.81 | +0.20 | 30.9 | +4.0 | 18.7 | +5.2 | 66.1 | +14.6 | 219 |
| pmndrs FFX | 13.7 | -7.8 | 11.0 | -7.4 | 0.94 | +0.07 | 0.86 | +0.25 | 24.9 | -2.0 | 15.2 | +1.7 | 49.1 | -2.4 | 78 |
| pmndrs SVGF | 6.8 | -14.8 | 5.3 | -13.1 | 0.99 | +0.12 | 0.96 | +0.35 | 21.3 | -5.6 | 11.7 | -1.9 | 51.1 | -0.3 | 178 |
| pmndrs A-SVGF | 6.9 | -14.6 | 5.8 | -12.7 | 0.99 | +0.12 | 0.95 | +0.34 | 9.5 | -17.4 | 8.0 | -5.6 | 16.3 | -35.2 | 0 |
| pmndrs recurrent | 9.6 | -11.9 | 8.9 | -9.6 | 0.99 | +0.11 | 0.86 | +0.25 | 13.6 | -13.3 | 12.6 | -0.9 | 27.1 | -24.4 | 0 |

### moving.rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 24.7 | 26.0 | 27.8 | 27.0 | 21.0 | 34.7 | 26.9 |  |  |  |
| Input | 67.7 | 47.0 | 55.3 | 49.6 | 55.8 | 58.3 | 55.6 | +28.7 | 0 | 6 |
| three.js (PR #374) | 15.2 | 23.0 | 27.4 | 19.0 | 55.6 | 25.9 | 27.7 | +0.8 | 4 | 1 |
| AMD (ladder A7) | 20.6 | 30.2 | 17.7 | 21.7 | 16.6 | 32.0 | 23.1 | -3.8 | 5 | 1 |
| AMD published | 24.5 | 30.7 | 25.5 | 38.5 | 28.2 | 37.9 | 30.9 | +4.0 | 1 | 4 |
| pmndrs FFX | 21.9 | 34.0 | 19.1 | 22.4 | 19.4 | 32.4 | 24.9 | -2.0 | 5 | 1 |
| pmndrs SVGF | 9.4 | 15.6 | 19.4 | 26.6 | 30.7 | 25.9 | 21.3 | -5.6 | 4 | 1 |
| pmndrs A-SVGF | 8.7 | 11.4 | 7.8 | 10.9 | 3.9 | 14.0 | 9.5 | -17.4 | 6 | 0 |
| pmndrs recurrent | 14.9 | 16.5 | 13.2 | 9.3 | 9.6 | 17.9 | 13.6 | -13.3 | 6 | 0 |

### still.rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 21.2 | 20.1 | 16.7 | 12.0 | 17.1 | 23.6 | 18.5 |  |  |  |
| Input | 63.9 | 52.0 | 58.1 | 47.1 | 61.6 | 63.3 | 57.7 | +39.2 | 0 | 6 |
| three.js (PR #374) | 11.7 | 15.4 | 7.8 | 6.5 | 7.5 | 10.1 | 9.9 | -8.6 | 6 | 0 |
| AMD (ladder A7) | 13.7 | 11.7 | 10.2 | 4.3 | 9.4 | 16.9 | 11.0 | -7.4 | 6 | 0 |
| AMD published | 17.1 | 13.3 | 13.9 | 6.4 | 13.5 | 18.6 | 13.8 | -4.7 | 6 | 0 |
| pmndrs FFX | 14.7 | 12.0 | 11.1 | 5.9 | 11.0 | 11.5 | 11.0 | -7.4 | 6 | 0 |
| pmndrs SVGF | 6.5 | 6.5 | 4.8 | 3.0 | 3.6 | 7.7 | 5.3 | -13.1 | 6 | 0 |
| pmndrs A-SVGF | 6.8 | 7.0 | 5.3 | 2.9 | 4.2 | 8.5 | 5.8 | -12.7 | 6 | 0 |
| pmndrs recurrent | 11.0 | 9.8 | 7.7 | 5.6 | 7.8 | 11.6 | 8.9 | -9.6 | 6 | 0 |

### Floor, still rmse per roughness

| Candidate | 0 - 0.05 | 0.05 - 0.15 | 0.15 - 0.3 | 0.3 - 0.5 | 0.5 - 1 |
| --- | --- | --- | --- | --- | --- |
| three.js dev | 22.1 | 17.5 | 21.7 | 23.5 | 20.8 |
| Input | 72.5 | 67.0 | 66.1 | 77.3 | 59.0 |
| three.js (PR #374) | 8.7 | 10.8 | 13.0 | 14.1 | 11.1 |
| AMD (ladder A7) | 19.1 | 15.0 | 14.8 | 14.8 | 12.8 |
| AMD published | 19.0 | 14.9 | 15.7 | 16.6 | 17.5 |
| pmndrs FFX | 15.8 | 13.2 | 13.2 | 12.7 | 15.5 |
| pmndrs SVGF | 10.0 | 9.8 | 9.4 | 10.0 | 3.8 |
| pmndrs A-SVGF | 9.9 | 10.0 | 9.8 | 10.3 | 4.2 |
| pmndrs recurrent | 14.3 | 14.1 | 13.1 | 13.9 | 9.2 |

### Floor, still sharpness per roughness

| Candidate | 0 - 0.05 | 0.05 - 0.15 | 0.15 - 0.3 | 0.3 - 0.5 | 0.5 - 1 |
| --- | --- | --- | --- | --- | --- |
| three.js dev | 0.41 | 0.49 | 0.39 | 0.52 | 0.34 |
| Input | 0.84 | 0.88 | 0.97 | 0.97 | 0.96 |
| three.js (PR #374) | 0.74 | 0.59 | 0.48 | 0.56 | 0.48 |
| AMD (ladder A7) | 0.43 | 0.50 | 0.55 | 0.74 | 0.67 |
| AMD published | 0.44 | 0.53 | 0.57 | 0.76 | 0.71 |
| pmndrs FFX | 0.49 | 0.56 | 0.62 | 0.84 | 0.79 |
| pmndrs SVGF | 0.91 | 0.79 | 0.86 | 0.89 | 0.98 |
| pmndrs A-SVGF | 0.91 | 0.78 | 0.86 | 0.88 | 0.98 |
| pmndrs recurrent | 0.88 | 0.71 | 0.72 | 0.71 | 0.65 |

### Speed of the motion

Moving RMSE, mean of Floor, Motion and Edges. The loop is replayed at each speed using matched inputs and references.

| Candidate | 0.25x | 1x | 4x |
| --- | --- | --- | --- |
| three.js dev | 21.8 | 26.5 | 30.5 |
| Input | 56.8 | 57.6 | 57.4 |
| three.js (PR #374) | 14.9 | 20.5 | 23.8 |
| AMD (ladder A7) | 16.8 | 20.0 | 25.3 |
| AMD published | 21.4 | 29.5 | 41.1 |
| pmndrs FFX | 17.5 | 21.1 | 26.3 |
| pmndrs SVGF | 9.7 | 18.5 | 21.9 |
| pmndrs A-SVGF | 6.8 | 9.2 | 10.4 |
| pmndrs recurrent | 10.2 | 12.5 | 15.6 |
| B4 | 20.2 | 32.3 | 41.0 |

### At 1920 x 1080

Mean of Floor, Motion, Light switch and Curved gloss. Δ is relative to three.js dev. See [the extended tables](results/dev-extended.md) for per-scene results.

| Candidate | cold rmse | Δ | still rmse | Δ | still brightness | Δ | still sharpness | Δ | moving rmse | Δ | moving flicker | Δ | moving trail | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 23.6 |  | 17.9 |  | 0.86 |  | 0.63 |  | 25.6 |  | 12.5 |  | 55.5 |  | 1 |
| Input | 61.0 | +37.5 | 61.0 | +43.2 | 1.00 | +0.14 | 0.97 | +0.34 | 58.8 | +33.2 | 80.8 | +68.4 | 84.1 | +28.6 | 977 |
| three.js (PR #374) | 13.2 | -10.3 | 7.7 | -10.2 | 0.99 | +0.13 | 0.56 | -0.08 | 29.7 | +4.1 | 15.9 | +3.5 | 91.3 | +35.8 | 493 |
| three.js, resting clamp 1 | 15.5 | -8.0 | 13.4 | -4.5 | 0.92 | +0.06 | 0.69 | +0.06 | 16.5 | -9.1 | 14.6 | +2.1 | 29.1 | -26.4 | 3 |
| AMD (ladder A7) | 12.8 | -10.8 | 11.3 | -6.5 | 0.92 | +0.07 | 0.79 | +0.16 | 19.4 | -6.2 | 12.6 | +0.1 | 43.0 | -12.5 | 0 |
| pmndrs SVGF | 5.7 | -17.8 | 4.3 | -13.5 | 0.99 | +0.14 | 0.94 | +0.31 | 20.8 | -4.7 | 11.8 | -0.7 | 60.7 | +5.3 | 257 |
| pmndrs A-SVGF | 5.9 | -17.7 | 4.7 | -13.1 | 0.99 | +0.13 | 0.94 | +0.31 | 7.2 | -18.4 | 6.5 | -6.0 | 13.4 | -42.1 | 0 |
| pmndrs recurrent | 7.4 | -16.2 | 6.7 | -11.2 | 0.99 | +0.13 | 0.86 | +0.23 | 12.2 | -13.4 | 10.4 | -2.0 | 27.7 | -27.8 | 1 |
| B4 | 32.1 | +8.6 | 10.0 | -7.9 | 1.00 | +0.14 | 1.00 | +0.37 | 50.3 | +24.7 | 18.1 | +5.7 | 140.5 | +85.0 | 3208 |

## By eye

Each animation cycles through the reference, the input and six denoised results. The lab captures the reflection buffer at 960 x 540. These crops are shown at 3× for two seconds per frame.

**Motion, a moving knot over a glossy floor, last frame of the loop.** PR #374 leaves a grainy halo where the knot uncovers the wall and the floor, with and without the resting clamp. SVGF without anti-lag smears it. A-SVGF is the only one with a clean edge.

![Motion](images/motion.webp)

**Light switch, six frames after the light changes color.** PR #374 still shows the old color, SVGF is halfway. The resting clamp, AMD and A-SVGF have the new one. A-SVGF's weakness shows in the dark floor below the reflection: faint colored blotches where few rays hit.

![Light switch](images/light-switch.webp)

**Curved gloss, spheres over a rough floor, last frame of the loop.** PR #374 is grainy and AMD streaks. Both SVGF variants keep the shapes, with soft vertical blotches in the roughest part. The blotch errors are 4.0 for SVGF and 4.5 for A-SVGF.

![Curved gloss](images/curved-gloss.webp)

**Floor, a normal-mapped floor, camera at rest after 64 frames.** PR #374 softens the ripples (sharpness 0.52 on this scene, against 0.92 for SVGF). SVGF and A-SVGF keep them.

![Floor](images/floor.webp)

## Anti-lag on plain accumulation

Adding the per-channel anti-lag test to B4 cuts moving error from 46.7 to 20.4 across six scenes, but still error rises from 9.2 to 17.2. The test compares two local means against an analytic noise estimate. It discards useful history even when nothing moves. The pmndrs A-SVGF implementation reaches 9.5 in motion and 5.8 at rest.

## AMD tile average and clipping

With clipping off, removing the tile average improves still error by 2.9. With clipping on, removing the tile average improves moving error by 6.8.

## Feature cards

Verdicts: **Safe** improves without making anything else worse beyond the seed spread. **Conditional** helps only with another feature or on some content. **Trade** buys one thing with another. **Drop** made things worse or did nothing on SSR input. Numbers are means of six scenes; "in" is the rung's step, "out" is its removal from the complete denoiser.

| Feature | What it improves | What it costs | Verdict |
| --- | --- | --- | --- |
| B1 same-pixel accumulation | Still 57.7 to 9.3 | Moving 55.7 to 71.2, sharpness 0.43 until B2 and B3 | Conditional (needs B2, B3) |
| B2 surface motion | Moving -15.6, four scenes | Nothing | Safe |
| B3 depth and normal rejection | Moving -3.1, sharpness +0.22, five scenes | Nothing | Safe |
| B4 virtual point | Moving -5.8; Edges -29.9 | Curved gloss +3.9 | Conditional (flat reflectors) |
| B5 shorter history on glossy | Moving -0.9 | Still +0.1; no effect in AMD | Drop |
| A1 pick surface or hit history | Nothing | Moving +12.5 in, -1.7 out | Drop |
| A2 3 x 3 search, 2 x 2 rebuild | Nothing | Moving -0.4 out | Drop |
| A3 8 x 8 tile average | Still -0.4, fireflies 2 to 49 the wrong way | Moving +6.8, trail +18.6 (out: all six scenes better) | Drop |
| A4 temporal variance | Nothing | Still +0.8, moving +1.8 | Drop |
| A5 prefilter | Cold -5.4, moving -6.9 | Still +1.3, sharpness -0.06, 4% of the light | Trade |
| A5's radiance weights | Nothing | Still +2.8, 2% of the light | Drop |
| A6 clip to frame statistics | Moving -35.3, fireflies 5,107 to 49 | Still +0.5, sharpness -0.02 | Trade (the one to take from AMD) |
| A7 pull to tile average | Cold -0.5 | Sharpness -0.06, contact +3.3 | Drop |
| AMD: late statistics | Nothing | Moving +7.0, cold +2.5 | Drop |
| AMD: drop history on black | Nothing | Still +2.4, 3% of the light | Drop |
| Ray reuse in the tracer | Input rmse 102.5 to 57.7, fireflies -90%; PR #374 cold -5.8, moving -3.5; AMD cannot do without it | Under A-SVGF: still +1.4 on six scenes and cold +1.1 against the true reflection; a pass and a target | Conditional (with PR #374's or AMD's denoiser, not with SVGF) |
| Extra rays where history is missing | Cold -4.1 (three.js) | Under 1% more rays in motion, 37.5% in the first 8 frames | Safe |
| Half-float writes rounded to nearest | 1% of the light at 32 frames, 5% at 512 | One multiply | Safe |
| three.js: history of 8 frames instead of 32 | Moving -4.0, six scenes; sharpness +0.15 | Still flicker 2.0 to 5.7 | Trade |
| three.js: clamp history where nothing moves (`restingClamp` 0.25) | Moving -8.2, five scenes; trail -34.2; fireflies 336 to 6 | Still +1.1, 4% of the light | Trade |
| three.js: flicker suppression | Nothing | Moving +1.2, four scenes | Drop |
| SVGF: variance-guided luminance edge stop | Still -8.2, six scenes; blotches 9.1 to 3.0; contact 22.2 to 7.3 | Nothing | Safe (what makes SVGF work) |
| SVGF: five a-trous passes instead of one | Still -5.5, cold -7.6, six scenes | Passes; three are within 0.4 of five | Safe (three are enough) |
| SVGF: 5 x 5 kernel | Nothing | 25 taps for 9 | Drop |
| SVGF: variance of the mean | Sharpness +0.02 | Still +0.9, five scenes | Drop |
| SVGF: 32 frames of history instead of 5 | Still -1.3, six scenes | Moving +14.0, trail +42.2, fireflies 177 to 1,832; no effect with anti-lag | Drop |
| A-SVGF: anti-lag from the temporal gradient | Moving -11.8, six scenes; trail -34.8; fireflies 177 to 0 | Still +0.4, five scenes | Safe |
| A-SVGF: anti-lag on chroma as well as luminance | Moving -3.1; Light switch 19.5 to 3.9 | Still +0.2 | Safe |
| A-SVGF: robust anti-lag | Still -0.1 | Moving +0.2 | Drop |
| A-SVGF: anti-lag noise floor 4 instead of 1 | Still -0.8, six scenes; still flicker 3.2 to 1.9 | Moving +0.2, five scenes | Trade (worth taking) |
| A-SVGF: three a-trous passes instead of five, with noise floor 4 | Two passes per instance | Cold +0.9, still +0.2, moving +0.3 against five passes | Trade (take it if the speed run says the passes matter) |
| FAST blue noise textures in the tracer | Input -0.7 (1%); A-SVGF -0.2 still and moving | A 3 MB texture and a fetch per ray | Drop |

## Cost

**The speed is not measured yet.** The program ran on a fanless laptop that throttles under load, and its timings are not usable. The speed suite is checked in for a machine that can time: one command, `node test/ssr-denoisers/speed.js`, described in [BENCHMARK.md](BENCHMARK.md). It writes `results/speed.md`.

What does not depend on the machine:

| Candidate | Passes per frame | History and intermediate targets, bytes per pixel | Code, lines |
| --- | --- | --- | --- |
| three.js dev | not measured | not measured | not measured |
| three.js (PR #374) | 2 | 48 | 1,680 (`TemporalReprojectNode.js`, `RecurrentDenoiseNode.js`) |
| B4 (accumulation only) | 1 | 64 | part of `DenoiseLabNode.js` (900) |
| AMD | 8 | 176 | 432 (`FFXReflectionLabNode.js`) |
| pmndrs SVGF | 7 per instance | not reported | 2,616 (`svgf.ts` and its shaders) |
| pmndrs A-SVGF | 13 per instance | not reported | the same |

- **Cost is the open question of the recommendation.** A-SVGF runs 13 passes where PR #374 runs 2, and the lab runs it twice, once for the radiance and once for the coverage. Until the suite has run, the recommendation holds for quality only.
- The features table says where the passes can go: three a-trous passes with the noise floor at 4 are within 0.2 of the best row when still, and the coverage can ride in the alpha of one instance if the filter learns to weight it (the package's own coverage mode measured worse). The suite times both: `A-SVGF, 3 a-trous passes` and `pmndrs A-SVGF, coverage mode`.
- The lab's byte counts use float targets where the originals pack; they are upper bounds.

## The record

Everything that was tried, including what failed. The lab notebook, in the order things happened, is [NOTEBOOK.md](NOTEBOOK.md).

### Rig bugs worth knowing

1. Five RGBA32F attachments need `requiredLimits.maxColorAttachmentBytesPerSample`.
2. Rendering candidates into viewports of one target: `autoClear` wiped all but the last.
3. TSL merges texture nodes that hold the same texture when the material first builds. Reference, previous reference and the trail references all pointed at the still frame on frame 0 and became one binding. Fix: `node.mergeable = false` on every texture node whose value is swapped later.
4. Sharpness against a noisy reference reads low (the input read 0.55 at 64 rays); the reference's gradient noise has to be removed from the denominator.
5. Flicker in motion is dominated by the reference's own noise unless that is subtracted, and must not be subtracted in the still window.
6. More than 14 candidates in one job exceed 16 sampled textures in the page's display shader; jobs run in batches of ten.
7. The clean card needs the reference of every pose before the run.

### Things that looked wrong and were not

- "The reference is black in the bottom rows of Floor at frame 60." Captures of frames 55 to 61 show a tile joint of the floor's normal map sweeping out of the image: the input and the reference both show it. Every temporal filter shows the previous frame's band for one frame, which is a true error of surface-motion reprojection on normal-mapped detail.

### Smaller findings

- A blend factor that depends on per-pixel hit data biases the mean: adding speed only for pixels that hit reads brightness 1.06 on the known-noise card.
- The runner dies now and then with "Target closed" when the machine is loaded, and once stalled with an idle browser; it resumes where it stopped.

## Limits

- **Tier 3 held-out scenes were not run.** All findings are on the six scenes the candidates were also debugged on.
- The rig measures reflections before compositing. It does not measure the effect of a subsequent TRAA pass.
- **Rung A8** (skip mirror and very rough surfaces, more rays where variance is high) was not built as a rung. The nearest measurement is "extra rays where history is missing".
- **Hit and miss correctness of the march** needs a reference that does not march the depth buffer.
- **One machine, no speed.** Every quality number is from one GPU (Apple M3, Metal). The speed is not measured: [Cost](#cost).
- **The ports use each denoiser's default settings**, apart from the settings named in the tables. "Tuned" comparisons were limited to the variants listed.
- The SVGF and A-SVGF results are for the pmndrs package as a whole; its features were switched through its options, not rebuilt in the lab.

## Reproduce

```
node test/ssr-denoisers/run.js --capture   # all jobs and the report's images, about four hours; resumes if stopped
node test/ssr-denoisers/report.js          # results/tables.md
node test/ssr-denoisers/speed.js           # the speed, on a machine that can time: BENCHMARK.md
```
