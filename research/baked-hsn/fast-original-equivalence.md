# Pinned FAST generator comparison

`fast-original-equivalence.mjs` fetches the original generator source from the pinned Three.js commit with `git-dedup`, serves it on localhost, and compares it with the checkpoint adapter. It makes two guarded, exact-match source insertions: a physical NVIDIA adapter check and capture of the original suppression state, swap rate and PRNG state at each original batch boundary. The original GPU kernels, initialization and optimization loop remain unchanged. The adapter uses batch size 100, and both run in fresh pages with identical parameters. The browser closes and the server stops after the check. Run from the repository root:

```
node research/baked-hsn/fast-original-equivalence.mjs CHROME_PATH PUPPETEER_MODULE_PATH
```

The recorded `fast-original-equivalence.json` uses Chrome 159 on an NVIDIA Pascal GPU with fallback disabled. For development seeds 1 and 2, the float32 volume SHA-256 and suppression state match at 100, 200 and 300 iterations (suppression 4, 2 and 1 respectively), on an 8×8×2 volume. Each endpoint is a separate fresh run. This directly compares the adapter to the original, but does not compare the intermediate swap totals or PRNG state against adapter internals, prove equivalence at other sizes or parameters, detect every uncaptured GPU device error, or establish portability across GPUs. A separate test compares adapter batch sizes 1 and 100. This is a correctness check, not a quality or performance experiment; Phase 1 remains open.
