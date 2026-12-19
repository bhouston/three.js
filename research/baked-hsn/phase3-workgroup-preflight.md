# Workgroup reduction physical correctness preflight

Prepared only; no GPU execution or quality measurement has been performed for this revision. The workgroup optimizer is an experimental wrapper with device-limit checks and is not imported by any quality runner. To run one separately bounded development case after coordinating GPU access:

```text
node research/baked-hsn/phase3-workgroup-preflight-supervisor.mjs CHROME PUPPETEER 64 1 NEW_DIRECTORY
```

The supervisor bounds the worker to nine minutes and preserves logs and failure status. The worker pins source files, creates one verified non-fallback physical device, runs the compact and workgroup full one-pass schedules sequentially with independent initialization, drains GPU work and tears down. It retains both returned raw traces and final phases if post-run checks fail. An optimizer or device failure before return may prevent its partial trace from being recovered; logs and nested browser errors remain available. After a timeout or teardown failure, verify all descendants and GPU work are stopped before another run.

For every candidate the GPU deltas need only agree within the engineering tolerance 2e-6, but status, affected count and strict-threshold acceptance must agree; final phase words must match. Each complete trace is independently replayed against the double CPU oracle, including local versus full-image energy for each proposal, per-color full energy at 1e-12, final state, circular stratification and histogram checks. The audit also requires each accepted move to be non-increasing. A decision disagreement near epsilon is still a failure. The report retains the nearest threshold distance and count within 2e-7. CPU synthetic boundary tests are not GPU boundary injection; a zero near-boundary count is a coverage gap.

This is one size/root/pass per invocation and does not verify every schedule, multiple passes, invalid GPU inputs or other hardware. The `2e-6` tolerance is a preflight criterion, not a proof of a safe threshold or parity. Neither this protocol nor a successful preflight authorizes use in a frozen quality study or establishes performance. CPU tests do not compile WGSL or exercise actual barriers or device errors.

## Physical correctness observations, 2026-12-18

Two sequential one-pass preflights completed on a browser-reported non-fallback NVIDIA Pascal adapter (device and description unavailable). These are correctness-only observations, not quality or timing measurements. The compact and 64-lane workgroup paths had identical decisions and final phases, with independent CPU full-image and per-color audits passing:

| Size / development root | Moves | Accepted | Maximum absolute delta difference | Candidates within 2e-7 of threshold |
| --- | ---: | ---: | ---: | ---: |
| 64 / 1 | 32 | 13 | 1.93e-10 | 1 |
| 128 / 2 | 128 | 36 | 6.37e-11 | 1 |

Supervisor and worker SHA-256 hashes, respectively: 64/root 1 `2202f5511b5a27c5d39fa7682e117bbee12de87efc284e319b41974bbb531b6f`, `eb5323d825b37015d0e0cf70bf1b546e37326884dd1cd3e04ac955bffb2048e5`; 128/root 2 `62b7767e28537b3eeeff84c1648f8bcdde9ef6f47ae170212af6b2727e064604`, `7af90bb6b8ddfd25f7cfec121633a6348ae7f13abc3bd4de3cdbb5aa3a622602`. The swarm artifact `workgroup-preflights.zip` has SHA-256 `c498e2ebf686926f5cf30d2db8f3d453a82d4ae07830870480e562fa14fcef8a` and retains both reports and logs. The original pin manifests remain in the worker reports. One pass on one adapter does not establish behavior across repeated passes, all seeds, other GPUs, or invalid inputs.
