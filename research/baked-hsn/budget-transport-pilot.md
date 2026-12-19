# Guarded FAST/GSA browser transport correctness pilot (prepared)

This pilot derives **in-memory copies** of the guarded FAST and GSA pages and temporarily substitutes a fixed synthetic clock and fixed test parameters in those copies. The committed study pages and driver guards remain false. The derived pages accept only budget 10, root 1, FAST HSN initialization or GSA's original cold initializer, and force exactly two optimizer iterations. The clock is synthetic and provides no duration measurement. This explicitly controlled pilot is not a Phase 2 study or a reusable guard bypass.

When GPU access is coordinated, invoke with the pinned generated GSA bundle and a new output path:

```text
node research/baked-hsn/budget-transport-pilot.mjs CHROME PUPPETEER GENERATED NEW_REPORT.json
```

The pilot verifies fixed normalized source hashes, validates the generated bundle against the earlier GSA preflight manifest and outputs, then serves immutable source snapshots. It runs each actual browser entrypoint and its production transport: FAST's extracted browser serializer shared with the guarded driver and `checkResult`, and the GSA guarded page's unmodified encoding plus `verifyTransport`. Canonical complete float32 bytes must hash to the recorded two-step FAST HSN root-1 and GSA root-1 outputs. Those hashes are specific to the recorded implementation and hardware; a mismatch fails and requires investigation, not a claim that another GPU is wrong. The report stores hashes and metadata, never noise samples or quality metrics.

Each method also runs a separate device with an injected queue-completion failure. The pilot requires the actual entrypoint to reject the failure and its witnessed device destruction call to occur. It checks explicit physical adapter metadata, rejects fallback/software devices, instruments the adapter's actual device request and destruction, and requires one adapter/device. Existing FAST and GSA monitored teardown checks remain in the actual paths. Empty device identifiers do not attest physical identity; injected failure is one error path, and late or uncaptured asynchronous errors can escape observation. The synthetic page transformation, test witness and support files have recorded observed hashes, not independently pinned trusted identities; the original and generated sources are checked against their declared pins and prior reference bundle. Browser, GPU driver and full runtime dependencies are not attested.

No GPU invocation or quality measurement has been made for this pilot. Browser-level success, failure-path and hardware checks are unverified until it runs on a physical GPU. The study guard must remain closed until the protocol and all preflight requirements are independently satisfied. CPU tests: `node --test research/baked-hsn/budget-transport-pilot.test.mjs`.
