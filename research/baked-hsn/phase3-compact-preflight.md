# Compact traversal physical correctness preflight

This harness is prepared against the status-preserving decoder but has **not** run on a GPU. Coordinate access and run separate experiments for both sizes, for example:

```text
node research/baked-hsn/phase3-compact-preflight-supervisor.mjs CHROME PUPPETEER 64 1 NEW_DIRECTORY
node research/baked-hsn/phase3-compact-preflight-supervisor.mjs CHROME PUPPETEER 128 1 ANOTHER_NEW_DIRECTORY
```

Each experiment is externally bounded to nine minutes including startup and CPU replay; after timeout verify GPU and descendant processes are stopped. A single physical device runs the serial, snapshot-color and compact implementations sequentially from the same CPU-generated initial state, with one pass and `Math.fround(2e-6)` epsilon. Their wrappers drain queues, preserve detailed shader/validation errors, use WebGPU error scopes and clean buffers; a shared facade defers device destruction until all three runs finish. The worker checks the entire decoded trace including status, f32 delta bits, affected count and strict acceptance, along with every final phase word. The existing independent CPU oracle replays serial versus color and serial versus compact. It records complete raw traces, physical adapter information, source/Chrome hashes, and counts of accepted moves, overlapping and toroidally wrapped footprints, accepted overlapping/wrapped moves, and deltas near epsilon. A zero count means that case is not covered by that execution; it is not a failure of trace equality or evidence about the missing case. Sizes and roots not executed remain unverified.

The compact lists are host-generated, sorted, deduplicated and validated by CPU tests; the WGSL shader checks buffer ranges and each pixel's bounds but trusts list order and uniqueness. CPU tests compare all scheduled development-root pairs at both sizes with the original full-scan predicate and exercise three-way status, trace and phase corruption. Source-level equal summation order does not guarantee equal GPU f32 results; exact GPU trace comparison is the decisive test. This preflight does not measure speed or quality and does not establish correctness on other hardware, seeds, or threshold-boundary scenarios.

The 64²/root-1 case passed on a browser-reported non-fallback NVIDIA Pascal adapter: all 32 status-bearing trace rows and final phases matched across the serial, color and compact paths, and CPU replays passed. It contained 13 accepted moves, including one overlapping and ten wrapped footprint cases; one delta was within 2e-7 of the acceptance boundary. See `phase3-compact-preflight-64-1.json` and its supervisor record. The single case does not establish universal numerical equivalence.

The 128²/root-2 case also passed on the reported non-fallback NVIDIA Pascal adapter: all 128 status-bearing trace rows and final phases matched, with 36 accepted moves, including three overlapping and twelve wrapped cases; one delta was within 2e-7 of the boundary. Both CPU replays passed. See `phase3-compact-preflight-128-2.json` and its supervisor record. These two one-pass cases do not establish multi-pass or cross-device equivalence.
