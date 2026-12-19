# Workgroup versus compact fixed-work timing pilot

Prepared only; no GPU timing experiment has been run for this protocol. After coordinating GPU access, invoke one size/root per supervised nine-minute experiment with the corresponding passing workgroup correctness worker JSON:

```text
node research/baked-hsn/phase3-workgroup-timing-supervisor.mjs CHROME PUPPETEER SIZE SEED CORRECTNESS_REPORT NEW_DIRECTORY
```

The worker checks all source pins, exact Chrome executable hash, identity and physical adapter metadata, then independently replays both evidence traces against the per-color CPU oracle before timing. It subsequently acquires a single physical device and requires matching adapter metadata; identical adapters can share metadata and are not uniquely identified across processes. Each invocation runs one complete deterministic pass with identical initial data and includes its setup, CPU planning, compilation (potentially cached), uploads, GPU work, readback, validation against its own evidence trace and teardown. The device queue is drained before and after every call. One untimed compact and one untimed workgroup warmup precede measured order **compact, workgroup, workgroup, compact**. Each returned trace must match the evidence within the registered 2e-6 delta tolerance, with exactly matching decisions, affected counts and final phases. Any mismatch fails the run rather than being omitted.

Times are whole fixed-work wall intervals; the preceding drain, browser startup and device creation are excluded. This is not a per-frame rendering benchmark or cold-bake timing, and cannot substantiate a sub-100 ms startup or FAST parity claim. Two measurements per arm are descriptive and lack independent-trial intervals. Source pins do not capture compiler, driver, thermal state or dynamic libraries. The nine-minute bound includes both expensive CPU correctness replays; timeout and partial failures retain supervisor logs, but timing samples are reported only after complete validation. After timeout or failed termination, confirm GPU work and descendants are stopped. CPU/mock tests cover order, queue/timer boundaries, evidence gate and result comparison, not hardware performance, device lifetime or GPU timing. No quality metrics are observed.

## Observations, 2026-12-18

Two sequential experiments ran at 128², one each for development roots 1 and 2, on a browser-reported non-fallback NVIDIA Pascal adapter. Before the root 1 timing pilot, its own one-pass preflight passed: 128 moves, 35 accepted, exact decisions and phases, and maximum delta difference 6.73e-11; two candidates lay within 2e-7 of the threshold. Root 2 used the previously documented preflight. Worker report hashes are `7404df0acac3da44c93efa8ab01de07c8796b6b8c3fe5f32b61b5b94a92619e1` (root 1 preflight), `c67178aed0aa4ebb77bd32d8212c837a9f1169433495d706a67a1bd274d643e1` (root 1 timing) and `35728844b8bc2ca28656f30f8a9542c209d00128f4c9bbbe092c011df1662c26` (root 2 timing). Each timing worker completed and its supervisor reported normal exit.

| Root | Compact fixed-work wall ms | Workgroup fixed-work wall ms |
| --- | --- | --- |
| 1 | 1460.7, 1457.0 | 124.3, 145.3 |
| 2 | 1465.3, 1458.7 | 124.1, 122.1 |

Each arm was warmed, executed in compact/workgroup/workgroup/compact order, drained around every invocation, and compared against its audited evidence trace. The improvement is large but is only a descriptive one-pass fixed-work observation with two repetitions per root on a single adapter; it is not the full bake, production shader, quality comparison, 100 ms target, a cross-device result, or a statistical interval. Device startup is excluded; setup, uploads, readback and validation are included. The GPU texture materialization path is still missing. The artifact `workgroup-timing-pilots.zip` (SHA-256 `b1e01bf9cf4b6f0cbf0722fa73c4db7dcc84470d43fb7ff7623a895ca9a62fe7`) preserves the raw reports and logs; root 2 correctness evidence is in `workgroup-preflights.zip`.
