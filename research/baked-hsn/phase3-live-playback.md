# Experimental live texture playback preflight

Prepared only; no GPU playback run has occurred. Once upstream experimental baker and preflight fixes are integrated, regenerate the affected inherited source manifests and repeat their physical correctness preflights before running this source-pinned case. Coordinate physical GPU access and use a new output directory:

```text
node research/baked-hsn/phase3-live-playback-supervisor.mjs CHROME PUPPETEER SIZE SEED NEW_DIRECTORY
```

The browser makes a live scalar texture, then a separate experimental WGSL pass reads it with `textureLoad`, wraps coordinates modulo N across a 2N×2N output, adds `frame * step` in unsigned 32-bit arithmetic, and extracts the high 24 bits. It tests frames 0, 1, 3, 2^32−1, and 2^32 (the last is uploaded modulo 2^32). The read pass stages its output for CPU verification; the baker texture retains `TEXTURE_BINDING` and has no `COPY_SRC` usage. The host independently audits the trace-producing one-pass workgroup baseline per proposal and color, then computes the expected value at every output pixel for all five frames using the CPU reference and the audited baseline's phases. It also checks that the borrowed device is usable after disposing the live texture.

Source hashes and Chrome executable hash are recorded. The bounded nine-minute supervisor includes GPU work and CPU replay; it preserves logs and completed raw arrays on host validation failures. Browser failures before return may lose partial outputs. Following timeout or failed termination, confirm descendant processes and GPU work have stopped. CPU tests cover tiled coordinates, frame arithmetic including u32 wrap, corrupted values and shader structure; they do not compile WGSL or test a device. This standalone WGSL sketch is not a Three.js public API, a TSL node, a performance measurement, or a FAST-quality claim. It covers one scalar dimension, one pass, development seeds and only the observed adapter. The live baker does not return an optimizer trace, so matching its mask does not prove its intermediate decisions or status values.
