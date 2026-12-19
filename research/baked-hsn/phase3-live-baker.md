# Physical live scalar baker preflight

Prepared only; no GPU run has been performed for this protocol. With exclusive physical GPU access, invoke one development size/root per bounded nine-minute process:

```text
node research/baked-hsn/phase3-live-baker-supervisor.mjs CHROME PUPPETEER SIZE SEED NEW_DIRECTORY
```

The browser creates one verified physical device, first runs the trace-producing workgroup baseline, and then calls the experimental live scalar baker with the same borrowed device and one-pass configuration. A separate compute shader reads the returned texture with `textureLoad` into a GPU buffer and stages it to CPU twice; the baked texture itself keeps its intended `TEXTURE_BINDING` usage and is not given `COPY_SRC`. Both four-channel arrays must exactly match a separately generated CPU rank mask with the baseline's final phases. Before using those phases as reference, the host independently replays every baseline proposal and color against double full-image energy, acceptance, phase state, stratification and histogram checks. The live baker does not return its optimizer trace, so this compares its resulting mask and not its intermediate decisions.

The test calls the baker's idempotent `dispose()` twice and submits a sentinel buffer copy/readback to demonstrate the borrowed device remains usable. It does not use the texture after disposal. Outer scopes, device loss and uncaptured errors are checked, queue work is drained, and the actual device is destroyed by the browser harness only after validation work ends. The worker source-pins dependencies, records the Chrome executable hash, preserves completed GPU outputs if host validation fails, and logs errors; a browser failure before return may lose partial data. The supervisor bounds execution including CPU replay; after timeout or failed termination, verify GPU work and descendants are stopped.

This is one scalar dimension, frame zero, one pass, one seed and one adapter per invocation. Passing does not establish shader decisions or error status inside the readback-free baker, playback correctness, performance, FAST parity, portability, or production readiness. CPU/mock tests exercise staging, queue sequence and cleanup but cannot compile WGSL or verify real GPU execution.
