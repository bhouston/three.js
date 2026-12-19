# Integrated workgroup optimizer texture correctness preflight

Prepared only; no GPU execution or timing is claimed. Coordinate device access before running one development size/root case under the nine-minute supervisor:

```text
node research/baked-hsn/phase3-workgroup-texture-supervisor.mjs CHROME PUPPETEER SIZE SEED NEW_DIRECTORY
```

The textured experiment runs one full workgroup phase-swap pass, then in the **same GPU command stream** reads the optimizer's existing rank and final phase storage buffers and writes `(rank + phase) mod 2^32` into the red channel of an `rgba32uint` texture; other channels are zero. It uses a distinct compute pass after the color passes, with no CPU phase readback or re-upload between optimization and materialization. Initialization still uploads CPU-generated ranks and phases. This is a GPU-resident handoff, not an end-to-end zero-copy pipeline: the preflight copies the completed texture to a GPU staging buffer, maps it to CPU memory, and serializes its words for independent validation. The texture is destroyed on return; no reusable runtime texture API is provided. Only scalar dimension and frame zero are covered.

The worker separately runs the existing workgroup optimizer, checks decisions and exact final phase agreement with tolerance for deltas, and independently replays each trace using full CPU energy checks per proposal and color. Once phase state passes that audit, a separately generated CPU rank/phase reference checks every RGBA word, including zero channels. Source files and the Chrome executable are hashed; the browser rejects software adapters, drains GPU work, checks error scopes/device loss and cleans up. The supervisor preserves logs and bounds all work, including the expensive dual CPU energy replays; after timeout or failed termination, verify GPU work and descendants are stopped. Raw returned outputs are retained if later comparison fails; GPU errors before return may prevent partial readback recovery.

This establishes neither runtime speed nor zero-download delivery, production lifecycle, shader-side Weyl playback, multiple dimensions, multi-pass correctness or FAST-quality parity. Actual shader compilation, texture support, GPU ordering and cleanup are unverified until a physical run. CPU tests validate all-channel comparison, swapped-phase reference, command sequencing and mock cleanup; they do not execute WGSL.

## Physical observation, 2026-12-18

One 128² development root 2 case completed on a browser-reported non-fallback NVIDIA Pascal adapter. Both the integrated path and the separate workgroup trace passed independent full-image/per-color CPU audits, with identical decisions and phases over 128 moves (36 accepted). Every one of the 16,384 RGBA texels matched the CPU reconstruction, including zero channels. The supervisor exited normally. This is frame-zero scalar correctness only, not a timing, quality, playback, multi-pass or production-lifetime result.

The worker report SHA-256 is `9aa7cd1a5beff00c497bac1809c722119cc20623fcb6aafd431fefebd8ce2b3e` and the supervisor report is `62b7767e28537b3eeeff84c1648f8bcdde9ef6f47ae170212af6b2727e064604`. The artifact `workgroup-texture-preflight.zip` has SHA-256 `c91e99229efca54d112f8ca50804a9ebebbf34f98902abf90e19ca16c51dbea8` and contains the raw report and logs. The CPU initializer upload and validation readback remain as described above.
