# Pinned FAST generator comparison

`fast-original-equivalence.mjs` fetches the original generator source from the pinned Three.js commit with `git-dedup`, serves it on localhost, and compares it with the checkpoint adapter. It makes two guarded, exact-match source insertions: a physical NVIDIA adapter check and capture of the original suppression state, swap rate and PRNG state at each original batch boundary. The original GPU kernels, initialization and optimization loop remain unchanged. The adapter uses batch size 100, and both run in fresh pages with identical parameters. The browser closes and the server stops after the check. Run from the repository root:

```
node research/baked-hsn/fast-original-equivalence.mjs CHROME_PATH PUPPETEER_MODULE_PATH
```

The recorded `fast-original-equivalence.json` uses Chrome 159 on an NVIDIA Pascal GPU with fallback disabled. For development seeds 1 and 2, the float32 volume SHA-256 and suppression state match at 100, 200 and 300 iterations (suppression 4, 2 and 1 respectively), on an 8×8×2 volume. Each endpoint is a separate fresh run. This directly compares the adapter to the original, but does not compare the intermediate swap totals or PRNG state against adapter internals, prove equivalence at other sizes or parameters, detect every uncaptured GPU device error, or establish portability across GPUs. A separate test compares adapter batch sizes 1 and 100. This is a correctness check, not a quality or performance experiment; Phase 1 remains open.

The same command accepts optional `32 4` arguments for the larger 32×32×4 correctness case; `fast-original-equivalence-32.json` records that run. It exercises the source's 32×2 workgroup layout and multiple spatial workgroups, whereas 8×8×2 exercises the 8×8 layout and one spatial workgroup. Both development seeds again match on float32 output hashes and suppression at each of 100, 200 and 300 iterations. It remains smaller than the intended 128×128×32 production volume and uses only one physical GPU.

## Full-volume correctness jobs

The same harness now accepts `128 32 SEED ITERATIONS`, where `SEED` is 1 or 2 and `ITERATIONS` is 100, 200 or 300. For example:

```text
node research/baked-hsn/fast-original-equivalence.mjs CHROME_PATH PUPPETEER_MODULE_PATH 128 32 1 100
```

The full-size path requires an explicit single seed and endpoint, allowing each original/adapter pair to be run and recorded separately. It compares one freshly initialized pinned original and one freshly initialized checkpoint adapter sequentially, checks hardware metadata, suppression and exact SHA-256 of the 128×128×32 float32 byte volume, checks its expected length, and shuts down each page, browser and server. Adapter data is transported in base64 chunks whose non-final size is divisible by three, avoiding expansion to an array of millions of JSON numbers. The parser rejects held-out seeds, malformed values and noncanonical full-size combinations. `node --test research/baked-hsn/fast-equivalence-case.test.mjs` checks case selection without a GPU.

On Chrome 159 and a physical NVIDIA Pascal adapter, the original and adapter output hashes and suppression matched at all six full-volume endpoints (development seeds 1 and 2, each at 100, 200 and 300 iterations). The six `fast-original-equivalence-128-s*-i*.json` files record the hardware metadata, hashes and original traces. This establishes endpoint equivalence only for these cases and this GPU. Each requested endpoint starts from scratch; elapsed time is hardware-dependent and no sub-10-minute guarantee follows. Original and adapter outputs are checked at completed 100-iteration boundaries only. The original trace records swaps and PRNG state but adapter internal counters are not yet compared to them; intermediate iterations, original GPU error scopes, device-loss handling, cross-device portability, alternative initializers, common playback and objective and snapshot budget overhead remain open. This check is neither an optimizer-quality nor same-budget Phase 2 experiment.
