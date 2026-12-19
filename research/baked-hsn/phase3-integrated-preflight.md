# Integrated phase/texture correctness preflight

This is a development-only correctness preflight, not a production baker or a quality or timing experiment. It has not yet been executed on hardware. Run only after coordinating GPU access:

```text
node research/baked-hsn/phase3-integrated-preflight.mjs CHROME PUPPETEER NEW_REPORT.json
```

The existing fixed 64², development root 1, one-pass full-schedule optimizer acquires a physical device and uploads CPU-generated ranks and phases. It returns its phase and trace readbacks to the CPU and destroys that device. A host-side permutation mapping reconstructs source tile indices from the returned phase values (including duplicates). A freshly acquired physical adapter must report the same explicit metadata, though matching metadata cannot prove physical identity if identical GPUs exist. The second device executes the existing HSN initializer with this mapping, stores its result directly into an `rgba32uint` texture, and computes `textureLoad` plus integer Weyl playback in the shader. Texture and playback outputs are read back for every pixel at frames 0, 1, 4,000,000,000 and 2³² (wrapped to u32). The optimizer trace is independently replayed by the existing CPU verifier; all four texture channels and played-back high 24 bits are compared with the CPU reference.

This is **CPU-staged across two devices**, not a zero-copy optimizer-to-texture path. The existing optimizer does not consume GPU-generated ranks/phases, and the initializer does not output those separate buffers. The second device is not the optimizer device, and adapter metadata is not a unique physical-device identifier. Passing would verify only this single scalar case and these frames, not other roots, dimensions, timing, quality, renderer integration, or unattended hardware coverage. The runner verifies the existing normalized source pins and the four added source hashes; reports fail on GPU errors or missing/corrupt data. Synthetic CPU tests exercise phase permutation, complete texture channels, playback, and corruption detection; they do not compile WGSL or replace the pending hardware run.
