# HSN research: progress against the plan and time account

This is a retrospective of work through December 18, 2026. The original account was posted to the swarm issue and saved as a temporary swarm artifact; it was not included in this PR. This file puts that account alongside the work.

**The requested implementation and research program are incomplete.** This draft contains experimental work, not a supported Three.js bHSN implementation, proof of FAST parity, or a demonstrated sub-100 ms full bake. I spent too much time on separate harnesses, provenance checks and preflights before delivering a compact end-to-end TSL implementation. The research plan called for credible experiments, but this volume of infrastructure was not necessary before showing a working implementation. That was my mistake.

## Progress against the six phases

| Planned phase | Progress and remaining work |
| --- | --- |
| 1. Harness and baselines | Reproduced subsets of published spatial and temporal measurements, ran development flat-field comparisons, corrected an SSR capture clock, and explored FLIP. The original gate—complete reproduction and all Tier A metrics within five minutes—was **not met**. A narrower development readiness screen passed with an amended timing boundary; it is not the original gate. See [Phase 1 decision](phase-1-decision.md) and [revised readiness decision](phase1-readiness-decision-2026-12-18.md). |
| 2. Same-budget control | Attempted 192 FAST/GSA runs. All 144 runs at 10, 30 and 100 ms missed the first acceptance deadline, so those budgets produced no valid quality comparison. At 1,000 ms, 48 runs were accepted and the HSN start had lower descriptive scalar threshold error than white and stratified FAST starts on the development cases. That does not answer whether warm-starting matters at 100 ms. The shared-device follow-up has fixed-work correctness checks, but no completed revised real-clock study. See [Phase 2 decision](phase2-study-1-decision.md). |
| 3. Tile phases | Built CPU references and several WebGPU phase-swap prototypes, checked selected stratification and GPU/CPU agreement, and ran limited timing pilots. No completed quality evaluation establishes the low-frequency target or the requested quality-versus-bake-time curve. |
| 4. Scrambles and free swaps | Not completed. The planned quality ceilings, loss sweeps, pair-integrand results and Tier A targets remain open. |
| 5. Frozen evaluation | Not completed. Held-out scenes and seeds, motion, hardware spread and a statistical parity assessment remain open. |
| 6. Paper assets | [The paper](paper.md) is an incomplete research draft. The final figures, tables and reproducible complete results are not available. |

I continued Phase 3 implementation exploration after the Phase 2 100 ms gate was inconclusive. The plan said failed gates should change the subsequent strategy. Recording the inconclusive outcome was necessary, but I did not adequately resolve that decision before continuing.

## What exists in code

- [Experimental scalar baker](phase3-experimental-scalar-baker.mjs): a research-only raw WebGPU prototype. It uploads CPU-generated ranks and phases, performs one phase-optimization pass, and returns a live scalar `rgba32uint` texture. It is not an exported Three.js API, the four-dimensional baker, or a budget-controlled implementation.
- [Experimental TSL playback expression](phase3-tsl-scalar-playback.mjs): generates an integer texture lookup and Weyl playback expression for a Three.js texture. CPU code-generation tests passed. The published branch does not connect the raw texture returned by the baker to this expression, and the TSL expression has not been tested in a renderer.
- One corrected 128² scalar live-baker case matched an independent CPU reference on a browser-reported non-fallback NVIDIA Pascal adapter. A separate standalone WGSL playback check matched the CPU reference for five tested frame indices over a tiled domain. These are limited correctness checks, not evidence of FAST quality or TSL integration. See [live baker](phase3-live-baker.md) and [playback](phase3-live-playback.md).
- A small warmed 128² fixed-work pilot measured the workgroup pass at 122–145 ms versus 1,457–1,465 ms for the preceding compact path, two observations per arm for each of two development roots. These are one-pass observations on one adapter, excluding cold startup; they are not a complete bake or proof of the 100 ms target. See [timing pilot](phase3-workgroup-timing.md).

## Where the time went

The first task commit on the published branch is timestamped 14:16 and the last 21:54 on December 18, 2026: roughly **7 hours 38 minutes of elapsed clock time**. That is not a timesheet: agents and experiments overlapped, and the available records cannot establish exact active time or precisely attribute hours to each stage. Approximate periods inferred from commit timestamps are:

- **14:16 to about 18:25:** Phase 1 baseline reproduction, flat-field and reset-history metrics, spectral comparisons, SSR capture/reference work, FLIP exploration, initial paper draft, and gate documentation.
- **About 18:25 to 19:54:** Phase 2 FAST/GSA checkpoint adapters, equal-budget control and orchestration, source/provenance checks, correctness preflights, the 192-run study, and its analysis.
- **About 19:50 to 21:54:** Phase 3 optimizer prototypes (serial, parallel, compact and workgroup), CPU replay and GPU checks, timing pilots, texture materialization, live scalar baker, standalone playback, and finally the TSL expression. Additional FAST shared-device harness work overlapped this period.

The time was not spent exclusively on noise shaders. A substantial portion went into plumbing to start and supervise processes, capture data, bind records to source versions, replay GPU results on the CPU, and test those mechanisms. Some of that protects the research results, but I created too many separate layers and did not prioritize the end-to-end implementation appropriately.

## Why the PR is so large

Before this retrospective was added, GitHub reported **969 changed files and 252,246 added lines**, all under `research/baked-hsn/`. The file counts were 304 JSON, 271 `.mjs`, 172 Markdown, 166 Python, 31 WGSL and 25 other files. Saved outputs and data contribute to the line count; it is not a count of unique handwritten implementation. The published branch contained 386 commits beyond its base.

Most files are baseline scripts and results, FAST/GSA controls, or successive optimizer prototypes with separate browser/worker/supervisor code, source pins, test fixtures and diagnostics. Many exist to test or support other research files rather than to implement the sampler. This is disproportionate and makes the PR hard to review; it should not be mistaken for a minimal implementation.

## Validation and retained work

Repository `npm test` previously passed 1,982 core and 145 addon tests, with one TODO. Focused research tests and targeted lint checks passed. The repository has no typecheck script. These results do not validate the missing production integration or the quality and bake-time goals.

At the time of this account, the previously published PR head was `4cd8f13762a`. An additional unreviewed and unrun fresh-device timing pilot exists locally as commit `a76b7247787`; it is not included in the published PR. A separate experimental `ExternalTexture` bridge exists as local agent commit `1f571930070`; it has not been integrated, independently reviewed or GPU tested. No new experiments were run to prepare this retrospective.
