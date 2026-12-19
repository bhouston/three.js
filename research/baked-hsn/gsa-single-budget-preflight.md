# GSA single-budget fixed-work GPU preflight

This standalone correctness check does not change either disabled Phase 2 budget bridge guard. After review and when exclusive physical GPU use is available, run from the Three.js checkout with the already prepared pinned bundle and a new output path:

```powershell
node research/baked-hsn/gsa-single-budget-preflight.mjs C:\Users\neura\agent-swarm\213\gsa-pinned-factories C:\path\to\chrome.exe C:\Users\neura\agent-swarm\213\gsa-single-budget-preflight.json
```

For development seeds 1 and 2, the page generates the pinned original GSA volume at exactly two iterations, then invokes the actual single-budget controller/GSA glue with a synthetic clock that forces exactly two iterations. It checks byte equality of all 128²×32 float32 values, device teardown, matching adapter identity, and a deliberate post-registration verification failure followed by device destruction. It transports the entire candidate volume to Node, which independently checks its length and SHA-256 against the browser result before writing the report. The report stores hashes and metadata, not volume contents. The source bundle, served inputs, browser binary and version are recorded; inputs are checked before and after. Existing output is never overwritten. Errors return nonzero and JSON on stderr, without a success report.

The clock is synthetic: elapsed values cannot be used as bake timings or as evidence of budget acceptance. This is fixed-work correctness only; it is neither a quality experiment nor a Phase 2 run. It samples two seeds and two iterations and does not prove error-scope/device-loss handling under every driver, suppression boundary behavior, physical identity beyond browser-reported metadata, transpiler/compiler authenticity, or a complete source dependency graph. Continue to retain the independent original-vs-adapter hardware equivalence test at 100 and 107 iterations. The preflight page and error injection have not been run on a GPU yet.

CPU checks: `node --test research/baked-hsn/gsa-single-budget-preflight.test.mjs research/baked-hsn/gsa-single-budget-bridge.test.mjs research/baked-hsn/gsa-single-budget-open.test.mjs`. These validate transport rejection, guards and mocked lifecycle only; they cannot validate GPU behavior.
