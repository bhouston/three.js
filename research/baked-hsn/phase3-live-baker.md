# Physical live scalar baker preflight

Prepared only; no GPU run has been performed for this protocol. With exclusive physical GPU access, invoke one development size/root per bounded nine-minute process:

```text
node research/baked-hsn/phase3-live-baker-supervisor.mjs CHROME PUPPETEER SIZE SEED NEW_DIRECTORY
```

The browser creates one verified physical device, first runs the trace-producing workgroup baseline, and then calls the experimental live scalar baker with the same borrowed device and one-pass configuration. A separate compute shader reads the returned texture with `textureLoad` into a GPU buffer and stages it to CPU twice; the baked texture itself keeps its intended `TEXTURE_BINDING` usage and is not given `COPY_SRC`. Both four-channel arrays must exactly match a separately generated CPU rank mask with the baseline's final phases. Before using those phases as reference, the host independently replays every baseline proposal and color against double full-image energy, acceptance, phase state, stratification and histogram checks. The live baker does not return its optimizer trace, so this compares its resulting mask and not its intermediate decisions.

The test calls the baker's idempotent `dispose()` twice and submits a sentinel buffer copy/readback to demonstrate the borrowed device remains usable. It does not use the texture after disposal. Outer scopes, device loss and uncaptured errors are checked, queue work is drained, and the actual device is destroyed by the browser harness only after validation work ends. The worker source-pins dependencies, records the Chrome executable hash, preserves completed GPU outputs if host validation fails, and logs errors; a browser failure before return may lose partial data. The supervisor bounds execution including CPU replay; after timeout or failed termination, verify GPU work and descendants are stopped.

This is one scalar dimension, frame zero, one pass, one seed and one adapter per invocation. Passing does not establish shader decisions or error status inside the readback-free baker, playback correctness, performance, FAST parity, portability, or production readiness. CPU/mock tests exercise staging, queue sequence and cleanup but cannot compile WGSL or verify real GPU execution.

## Physical observation, 2026-12-18

At 128²/development root 2, the browser-reported non-fallback NVIDIA Pascal adapter passed the one-pass live-baker check. Both `textureLoad` reads matched the independently reconstructed four-channel reference for all 16,384 pixels; after two disposal calls, the borrowed device completed the sentinel copy and readback. The separate trace-producing baseline passed the CPU full-image/per-color audit (128 proposals, 36 accepted). The live baker's own intermediate trace is unavailable, so matching its final texture does not prove every intermediate decision or status. The supervisor reported normal exit.

The worker report SHA-256 is `ade6392942f1f6e26b221185ecdc7e2469ddd95f2546d09086f3b8c86eb7940d`, and the supervisor report is `62b7767e28537b3eeeff84c1648f8bcdde9ef6f47ae170212af6b2727e064604`. Raw logs and reports are in `live-baker-preflight.zip`, SHA-256 `a6ae75017fe98ce6ef3ae7face5ea0173484df6987255dbdf9770cc464c5425b`. This single case does not demonstrate timing, playback, portability or production readiness.

The preflight teardown attempts texture disposal, queue drainage, every remaining error-scope pop, listener removal and device destruction independently, and retains work and cleanup errors in an aggregate. This cleanup change and the per-device loss-monitor change postdate the physical observation above and require a new physical preflight; the earlier hashes identify only the prior sources.
