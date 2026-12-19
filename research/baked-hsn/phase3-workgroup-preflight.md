# Workgroup reduction physical correctness preflight

Prepared only; no GPU execution or quality measurement has been performed for this revision. The workgroup optimizer is an experimental wrapper with device-limit checks and is not imported by any quality runner. To run one separately bounded development case after coordinating GPU access:

```text
node research/baked-hsn/phase3-workgroup-preflight-supervisor.mjs CHROME PUPPETEER 64 1 NEW_DIRECTORY
```

The supervisor bounds the worker to nine minutes and preserves logs and failure status. The worker pins source files, creates one verified non-fallback physical device, runs the compact and workgroup full one-pass schedules sequentially with independent initialization, drains GPU work and tears down. It retains both returned raw traces and final phases if post-run checks fail. An optimizer or device failure before return may prevent its partial trace from being recovered; logs and nested browser errors remain available. After a timeout or teardown failure, verify all descendants and GPU work are stopped before another run.

For every candidate the GPU deltas need only agree within the engineering tolerance 2e-6, but status, affected count and strict-threshold acceptance must agree; final phase words must match. Each complete trace is independently replayed against the double CPU oracle, including local versus full-image energy for each proposal, per-color full energy at 1e-12, final state, circular stratification and histogram checks. The audit also requires each accepted move to be non-increasing. A decision disagreement near epsilon is still a failure. The report retains the nearest threshold distance and count within 2e-7. CPU synthetic boundary tests are not GPU boundary injection; a zero near-boundary count is a coverage gap.

This is one size/root/pass per invocation and does not verify every schedule, multiple passes, invalid GPU inputs or other hardware. The `2e-6` tolerance is a preflight criterion, not a proof of a safe threshold or parity. Neither this protocol nor a successful preflight authorizes use in a frozen quality study or establishes performance. CPU tests do not compile WGSL or exercise actual barriers or device errors.
