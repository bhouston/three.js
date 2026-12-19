# Expanded full-schedule correctness preflight

This separate fixed-work harness tests size 128, development seed 2, and either zero or four full passes with the golden step, f32 acceptance margin `1e-5` and CPU/GPU delta tolerance `2e-6`. Zero passes verifies the uploaded initial phases survive an exact GPU readback; four passes checks repeated schedule ordering against independent CPU replay. Run only after coordinating exclusive physical GPU access, with an external process-tree timeout and a new report path:

```text
node research/baked-hsn/phase3-expanded-preflight.mjs CHROME PUPPETEER 0 NEW_ZERO.json
node research/baked-hsn/phase3-expanded-preflight.mjs CHROME PUPPETEER 4 NEW_FOUR.json
node research/baked-hsn/phase3-expanded-preflight-replay.mjs NEW_FOUR.json
```

The checked-in `phase3-expanded-zero-results.json` and `phase3-expanded-four-results.json` passed on a browser-reported non-fallback NVIDIA Pascal adapter. The zero-pass phase readback was exact; the four-pass trace contained 512 moves, of which five were accepted, and passed CPU replay and the checked invariants. Successful reports retain full schedule configuration, raw trace and final phase words and their hashes, enabling later replay. The browser reports adapter metadata; empty identifiers cannot uniquely attest hardware. Source pins and runner/checker hashes do not attest browser, driver or all host dependencies. Save the source revision and environment separately. The CPU mask initializer is uploaded; these checks do not exercise GPU initialization, texture output or shader-side playback. The long serial four-pass workload may encounter a watchdog or timeout; failure must be recorded and must not be treated as a quality result. This is correctness-only, with no runtime or quality claim. Late asynchronous errors can escape observation after teardown; see `phase3-full-preflight.md` for inherited lifecycle and numerical limitations.

CPU tests: `node --test research/baked-hsn/phase3-expanded-preflight.test.mjs`.
