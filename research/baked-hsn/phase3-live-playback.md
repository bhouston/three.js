# Experimental live texture playback preflight

Prepared only; no GPU playback run has occurred. Once upstream experimental baker and preflight fixes are integrated, regenerate the affected inherited source manifests and repeat their physical correctness preflights before running this source-pinned case. Coordinate physical GPU access and use a new output directory:

```text
node research/baked-hsn/phase3-live-playback-supervisor.mjs CHROME PUPPETEER SIZE SEED NEW_DIRECTORY
```

The browser makes a live scalar texture, then a separate experimental WGSL pass reads it with `textureLoad`, wraps coordinates modulo N across a 2N×2N output, adds `frame * step` in unsigned 32-bit arithmetic, and extracts the high 24 bits. It tests frames 0, 1, 3, 2^32−1, and 2^32 (the last is uploaded modulo 2^32). The read pass stages its output for CPU verification; the baker texture retains `TEXTURE_BINDING` and has no `COPY_SRC` usage. The host independently audits the trace-producing one-pass workgroup baseline per proposal and color, then computes the expected value at every output pixel for all five frames using the CPU reference and the audited baseline's phases. It also checks that the borrowed device is usable after disposing the live texture.

Source hashes and Chrome executable hash are recorded. The bounded nine-minute supervisor includes GPU work and CPU replay; it preserves logs and completed raw arrays on host validation failures. Browser failures before return may lose partial outputs. Following timeout or failed termination, confirm descendant processes and GPU work have stopped. CPU tests cover tiled coordinates, frame arithmetic including u32 wrap, corrupted values and shader structure; they do not compile WGSL or test a device. This standalone WGSL sketch is not a Three.js public API, a TSL node, a performance measurement, or a FAST-quality claim. It covers one scalar dimension, one pass, development seeds and only the observed adapter. The live baker does not return an optimizer trace, so matching its mask does not prove its intermediate decisions or status values.

## Physical observation, 2026-12-18

After the lifecycle fixes, the inherited baker and live-preflight source pins were updated and the 128²/root 2 live-baker check was repeated successfully; its worker report SHA-256 is `44642d3b889b52a869322615ae2f3394aee63054f382c83ff82721fcc91788cc`. The corrected playback check then passed on a browser-reported non-fallback NVIDIA Pascal adapter. For each frame 0, 1, 3, 2³²−1 and 2³², all 65,536 output pixels over the 256² tiled domain matched the independently audited CPU reference. The borrowed device remained usable after disposal; the supervisor reported normal exit. The live baker's own intermediate trace remains unobserved.

Playback worker SHA-256: `f50920ae87f2e27935a62f9a9139451a3547a0df51ee2110d8230a0b907224fd`; supervisor SHA-256: `62b7767e28537b3eeeff84c1648f8bcdde9ef6f47ae170212af6b2727e064604`. The artifact `live-playback-preflights.zip` (SHA-256 `c38115c353fa86cfb1dec0fde9f9a3310a825d7ee2d91bcb28d46f1634535f62`) contains both revised reports and logs. This is one seed and adapter, standalone WGSL, and a correctness check, not TSL integration, quality or performance evidence.
