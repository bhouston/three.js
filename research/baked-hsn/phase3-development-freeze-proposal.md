# Phase 3 development-run freeze proposal

**Draft; not approved or enabled.** This is a proposal for producing development artifacts, not an authorization to run them, a result, or a claim of FAST parity. The worker and supervisor both reject execution while `STUDY_ENABLED` is false and the manifest hash is unset. No quality measurements or held-out inputs were used in preparing this change.

## Scope and existing evidence

The proposed matrix is 64 and 128 pixels, development seeds 1–4, 0, 1, 4 and 16 complete deterministic schedule passes, and three fresh-process repetitions (96 identities). The repetitions characterize repeatability and operational cost; seeds, not repetitions, are the independent development samples. The optimizer uses the existing scalar loss and registered schedule, f32 acceptance epsilon `f32(1e-5)`, and CPU replay tolerance `2e-6`. Both tolerances are engineering checks, not proofs of exact arithmetic. A mismatch fails the run; do not adjust tolerances after inspecting results without revising and recording the protocol.

The existing physical correctness preflight exercised only size 64, seed 1, one pass on the browser-reported non-fallback NVIDIA Pascal adapter; it recorded nine accepted moves. Its task-local report SHA-256 is `268a57113f782bc49e75b94a0d8db5c808014d57e8ac92f13fe00b12701aff8a`. This supports that specific correctness case only, not the other matrix cells, production bake time, or quality. Browser-reported vendor/architecture is not a cryptographic hardware attestation and does not establish exact GPU model.

Before committing to the full matrix, review device limits and run bounded correctness-only preflights for the largest size and pass count. A timeout, device loss, trace mismatch, invalid metadata or missing teardown is a failed observation and a stop condition, not a reason to omit a difficult cell. Record every attempt and failure. Do not proceed to a later case until the previous process tree and GPU work have stopped. The supervisor asks the OS to terminate the tree on timeout, but cannot guarantee that an escaped process dies; timeout or uncertain closure requires an external idle check.

## Freeze and execution

Review the matrix, objective, deterministic schedule, acceptance semantics, CPU oracle, hardware and fail-closed policy together. Before viewing quality outcomes, separately register the development metrics, baselines, analysis, missing-value policy and any subsequent decisions. Compare each optimized output to its matching unoptimized HSN initialization using the same quantization and evaluation; FAST and Phase 2 used different work and objectives, so this runner cannot establish same-budget parity. No Phase 5 held-out inputs are allowed here.

To make an approved freeze, set the enable flag in the reviewed source, regenerate the manifest's control-source hashes and source pins, change its status to `frozen`, and fill in a decision identifying the approved protocol and commit. Hash the exact resulting manifest bytes and set that SHA-256 in `FROZEN_MANIFEST_SHA256`. Control-source hashing normalizes line endings and replaces only this hash literal with a placeholder to avoid a self-referential hash; it includes the enable flag. Verify the final source hashes and manifest digest, and commit the complete freeze as one reviewable change. Merely setting the enable flag cannot pass the missing hash check. The checked-in JSON remains a draft and must not be presented as an approved manifest.

After a freeze, run one identity per fresh process, sequentially, with a new output directory, for example:

```text
node research/baked-hsn/phase3-development-supervisor.mjs CHROME PUPPETEER FROZEN_MANIFEST 64 1 1 1 NEW_DIRECTORY
```

The directory contains stdout/stderr, supervisor outcome and, if the worker could persist it, the raw GPU trace and final phases, source and browser metadata, and CPU replay/invariant results. The worker independently replays every move with the CPU oracle and checks whole-mask histograms and aligned strata at several integer frames. Failure after trace retrieval preserves that trace when possible. A forced termination may leave an empty or truncated worker file; retain it alongside logs and supervisor outcome. The supervisor starts exactly one worker, enforces a 240-second process deadline, and does not schedule subsequent cases. The entire worker, including replay, is within that deadline. Its report write and supervisor bookkeeping are not GPU bake measurements.

The draft pins the GPU/preflight sources and the control files, verifies immutable served source snapshots and requires browser-reported NVIDIA/Pascal, no fallback and a single device request/destruction. It does not independently attest the browser executable, driver, OS, Node, Puppeteer, GPU exclusivity, or every imported host dependency. Record their versions and executable/package hashes, repository commit and clean worktree, GPU identity, and absence of competing GPU work in the external run inventory. Source hashes do not prove the runtime's integrity.

## Interpretation and remaining work

This runner generates and validates masks; it does not calculate spectral or filter quality, establish a confidence interval, or freeze the later evaluation. Register those analyses and their baseline data before opening quality outputs. Record all cells, including negative and failed results. The worker wall clock includes startup, compilation, transfers, CPU replay and cleanup, and excludes final report serialization. In particular, zero passes skip work performed by nonzero passes; subtracting the two wall times is not a valid bake-time measurement. A separately validated timing method is needed for the sub-100 ms claim. No throughput, FAST-parity, general-device or held-out conclusion follows from these artifacts.
