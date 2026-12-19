# Physical GPU `rgba32uint` texture round-trip preflight

This prepared correctness harness writes CPU-reference HSN uint32 words into the red channel of an `rgba32uint` storage texture with WGSL `textureStore`, then uses a separate ordered compute pass and integer `textureLoad` to copy all four channels into a readback buffer. The Node host independently reconstructs the HSN mask and checks every red word and that green, blue and alpha are zero. It covers 64²/128², development roots 1/2, and frames 0 and 4,000,000,000. The large frame is evaluated by the CPU reference before upload: this checks exact integer texture storage and fetch, **not** shader-side Weyl playback, texture tiling, a baker or optimizer.

After review and with exclusive hardware GPU access, use a new output file and the machine's actual Chrome and Puppeteer paths:

```powershell
node research/baked-hsn/phase3-texture-preflight.mjs C:\path\to\chrome.exe C:\path\to\node_modules\puppeteer C:\Users\neura\agent-swarm\213\phase3-texture-preflight.json
```

The browser rejects fallback/software adapters and creates the tested device directly from the checked adapter. It verifies shader compilation, uses separate write/read passes, awaits readback and queue completion, checks internal/out-of-memory/validation scopes plus uncaptured errors and device loss, and attempts resource and device cleanup before returning. The Node receiver requires canonical Base64, exact byte count and exact four-channel integer equality. The exclusive success report records CPU-reference source pins, raw served-source hashes before/after, both WGSL shader hashes, runner and Chrome executable hashes/version, adapter metadata and per-case readback SHA-256. Existing output is not overwritten; failures go to stderr and produce no success report.

The adapter metadata is browser-reported, not cryptographic hardware attestation. Browser/Node/Puppeteer dependencies, OS/driver provenance and late asynchronous errors remain separately scoped; an external supervisor must handle hangs and verify GPU work ends before other work. A positive result on these eight cases would not establish cross-device correctness, runtime performance, shader-side HSN arithmetic or output quality. No browser, shader compiler or GPU was run during preparation.

CPU-only tests: `node --test research/baked-hsn/phase3-texture-preflight.test.mjs research/baked-hsn/phase3-phase-reference.test.mjs`. They check shader structure, corrupt channels, case coverage, source reference and mock compilation-failure cleanup; they do not execute WGSL.

If the browser reports multiple failures, the page now serializes `AggregateError.errors` and chained causes before returning across the browser protocol. Each primary error is labeled by stage (monitor, shader compilation, pipeline creation or specific texture case), and each popped GPU error scope is named. The CLI emits the resulting nested structure in its JSON stderr. A mocked simultaneous compilation and validation failure verifies both causes survive and cleanup still runs. The earlier top-level `AggregateError` did not identify a concrete GPU cause; do not infer an unsupported format, shader defect or hardware fallback from that message alone. No GPU was rerun for this diagnostic change; the next physical run must retain stderr and use the new source hashes.
