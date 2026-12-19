# Phase 3 HSN initializer WebGPU preflight (prepared)

This is a correctness-only physical-GPU preflight for the CPU phase reference. It has **not been run on a GPU**. One invocation uses one development case and writes a new JSON report, including failed runs:

```text
node research/baked-hsn/phase3-hsn-gpu-preflight.mjs CHROME PUPPETEER 128 1 4000000000 golden selected NEW_REPORT.json
```

Sizes are 64 or 128; seeds are 1–4; frame indices are 0, 1, 4,000,000,000, 2³²−1 or 2³²; steps are `golden` or `r4-0` through `r4-3`; swaps are `none` or `selected`. Run cases sequentially with a fresh report path and physical GPU. The selected case exchanges five deterministic pairs of whole tile phases; `none` verifies the original initializer. Each shader invocation independently computes the u32 hierarchical rank and phase hash; a permutation table selects which original tile phase is used. It writes u32 values to a storage buffer, which is read back once. Every returned word is compared to the corresponding CPU reference value, including correct u32 frame wrapping. The output report includes the case, matching-buffer hash, adapter metadata, browser and checked LF-normalized source hashes, but no mask bytes or quality metrics.

The page checks explicit vendor, architecture, device, description and fallback status, rejects known software implementations, captures WebGPU error scopes and uncaptured errors, drains the queue, unmaps and destroys buffers, and destroys the device. The GPU device is the one requested from the checked adapter. Empty or nonunique device metadata does not attest a unique physical GPU; events after cleanup can be missed. Source pins detect persistent source changes and the served modules are in-memory snapshots; they do not attest the browser, driver, already loaded Node modules, all runtime dependencies or transient edits. A completed report is only evidence for its particular case and device. The preflight tests integer storage-buffer output; it does not yet validate `rgba32uint` texture creation, sampling or renderer integration.

CPU-only tests include an independent WGSL-equivalent arithmetic model over both sizes, all development seeds, supported frame indices and steps, and both phase permutations; they also cover input validation, source pins and mocked device teardown/error handling. Run `node --test research/baked-hsn/phase3-hsn-gpu-preflight.test.mjs`. These do not compile WGSL or establish GPU behavior. No quality result, runtime performance, held-out input or optimizer is involved.
