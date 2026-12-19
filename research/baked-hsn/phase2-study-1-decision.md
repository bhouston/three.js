# Phase 2 saved-study analysis and gate decision — 2026-12-19 UTC

**Decision: the 100 ms same-budget warm-start gate is inconclusive.** All 144 invocations at 10, 30 and 100 ms missed their acceptance deadline, so none produced a valid quality result at those budgets. At 1,000 ms, all 48 invocations were accepted and the HSN-initialized FAST arm had lower descriptive scalar threshold error than the stratified and white FAST arms at every reported root and age. This is evidence of a warm-start advantage at the 1 s budget on this machine and under this policy, not a sub-100 ms result, FAST parity claim or evidence that a cold FAST pivot is appropriate. Do not backdate late snapshots or infer quality for them. Continue the research by investigating the startup/checkpoint bottleneck and preregistering any revised control or budget before further measurements; preserve this negative/inconclusive gate.

## Coverage and timings

The orchestrator reports 192 planned and attempted jobs, and the saved identity/outcome files match the frozen 192-entry schedule. Importers validated **48 accepted, 144 late, 0 generic null, 0 failed and 0 missing**. For each of stratified, white, HSN and the separate GSA method, all 12 jobs per budget at 10, 30 and 100 ms were late, and all 12 at 1,000 ms were accepted. All 144 late jobs crossed on the initial step-0 snapshot; no quality result is assigned. Reported acceptance time ranges across all arms were 378.5–551.8 ms (10 ms budget), 354.1–530.1 ms (30 ms), 297.2–575.3 ms (100 ms), and 801.3–823.2 ms (1,000 ms). These are browser device-bake clock observations, not browser startup or download times. The 1,000 ms accepted snapshots crossed after 12–26 optimizer steps across methods; equal deadlines do not imply equal work.

For the accepted 1,000 ms runs, the following values are means of the three accepted timing repetitions per root, after averaging each run's pooled seven-threshold RMSE over the four reset starts. The displayed range is across the four development roots, not a confidence interval. The full per-run cells, spectra, timing, individual root comparisons, raw IDs and missingness are in `phase2-study-1-analysis.json`.

| Arm | Age 1 root mean range | Age 2 | Age 4 | Age 8 |
| --- | ---: | ---: | ---: | ---: |
| HSN-initialized FAST | 0.065390–0.066089 | 0.040270–0.040508 | 0.025217–0.025419 | 0.015496–0.015683 |
| Stratified FAST | 0.080422–0.083471 | 0.054875–0.056869 | 0.036792–0.038244 | 0.024868–0.025955 |
| White FAST | 0.081574–0.084109 | 0.055650–0.057713 | 0.037265–0.038771 | 0.025255–0.026290 |
| GSA, separate method | 0.081411–0.082739 | 0.055187–0.056623 | 0.036421–0.037536 | 0.023835–0.024671 |

HSN-minus-stratified root mean differences ranged from −0.017382 to −0.014337 at age 1 and −0.010458 to −0.009247 at age 8; HSN-minus-white differences ranged from −0.018718 to −0.015691 and −0.010607 to −0.009658 respectively. These are descriptive matched-label differences; three timing repetitions are not independent noise roots. GSA differs in objective, initialization and moves and always ran after the FAST treatments in each repetition; its comparison cannot isolate initialization and is exposed to order effects. The fixed FAST atlas and related windows are not independent optimizer realizations. Four development roots, one reported GPU class and one registered filter/integrand family cannot support a parity or broad generalization claim.

## Validation, reconstruction and limitation

Run from the repository root on this machine, with a new output path:

```powershell
$env:PYTHONDONTWRITEBYTECODE='1'
C:/Users/neura/agent-swarm/213/tools/hsn-venv/Scripts/python.exe research/baked-hsn/phase2_study_analyze.py C:/Users/neura/agent-swarm/213/phase2-frozen-manifest.json C:/Users/neura/agent-swarm/213/three.js/research/baked-hsn C:/Users/neura/agent-swarm/213/hsn C:/Users/neura/agent-swarm/213/phase2-study-1 C:/Users/neura/agent-swarm/213/phase2-study-analysis.json
```

The command verifies frozen local source hashes, schedule and complete study summary, checks each scheduled identity and stream/driver hashes, and calls the actual FAST and GSA importers, scalar evaluator and aggregator. Raw study directories, including all `000`–`191` identity, outcome, driver and log files, are preserved in `C:/Users/neura/agent-swarm/213/phase2-study-1`; each aggregate row retains its index and identity/outcome hashes. The frozen manifest SHA-256 is `62facd94543a3284d3e99a0660f6b8be9f2ba99b1f6c73aa5cf729d443da9284`. Two independent executions on the saved inputs produced identical analysis SHA-256 `0f6d13e411aa97eb9015d06f36078f592f39fa422f26dff3b90c0f8d46320fe0`. The isolated checkout's protocol decision file differs in raw line endings; the source directory passed above is the actual frozen checkout and its complete recorded raw inventory matches.

The first importer attempt failed with `Runner source inventory differs`: the frozen `fastImportExpected.expected_runner_hashes` omits `fast-single-budget-browser.mjs`, although every FAST record includes it. The same module's exact raw SHA-256 is separately pinned in the frozen `localRawSha256` and matches the frozen source and each run. The analysis uses a **derived importer expectation** that adds that already-pinned browser hash; it does not change the frozen manifest or weaken equality for any recorded hash. This manifest-schema correction and the original failed check are retained here; it should be corrected in a future manifest generator before another study.

The conditions record fresh sequential Chrome processes, no concurrent GPU workload, uncontrolled OS/driver caches, no dedicated warmup and possible CPU agent work. Adapter metadata reports NVIDIA Pascal with empty device/description fields. Hash and metadata checks do not prove complete dynamic dependency provenance, capture-to-source binding, exclusive GPU use or unique physical-device identity. The initial-volume checks were fixed-work preflights, not per-invocation initial-volume hashes. These observations do not satisfy the original Phase 1 gate, complete Tier A/B/C evaluation, establish held-out performance, or implement bHSN. No GPU or new quality run was performed during this analysis.
