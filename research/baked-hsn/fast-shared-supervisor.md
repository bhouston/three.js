# Shared-device fixed-work preflight supervisor

This Windows-only supervisor runs the 24 reviewed identities sequentially: three initializers, roots 1–4, and each root's zero-step plus its available original fixed-work step (100 for roots 1–2; 2 for roots 3–4). Each row is bound to an explicit LF-normalized digest and exact reference filename. Before launching any child, it verifies the original and shared source manifests, the supervisor, helper sources and all reference files. Source-pin manifests are trusted as reviewed code; already-imported host modules, transient edits after checks, browser and driver binaries, and dynamic dependencies are not attested.

Use only after review and coordinated exclusive GPU access. Create a new JSON configuration file with absolute paths and a new, nonexistent output directory, for example:

```json
{
  "chrome": "C:/path/to/chrome.exe",
  "puppeteer": "C:/path/to/node_modules/puppeteer",
  "output": "C:/path/to/new-preflight-results",
  "conditions": "GPU exclusivity and cache conditions",
  "timeoutMs": 480000,
  "inbox": "C:/Users/neura/agent-swarm/213/.swarm/comments.json"
}
```

Run `node research/baked-hsn/fast-shared-supervisor.mjs CONFIG.json` from the repository root. Set a timeout between 1,000 and 900,000 ms; it bounds the preflight process, not Chrome launch alone. The helper is additionally bounded by that limit plus 30 seconds for PowerShell setup and teardown. Each case creates a Windows Job Object with kill-on-close, creates the preflight process suspended, assigns it to the job **before resuming it**, and refuses to proceed on assignment failure. On timeout it terminates the job; on normal process exit it terminates any remaining descendants. It waits up to five seconds for the job's active-process count to reach zero. The supervisor never starts the next case on timeout, helper or process failure, invalid result, inbox error or pending comment. If the outer helper itself times out, it is killed; the non-inheritable job handle closes and requests tree termination, but the supervisor reports failure and does not assert cleanup was verified. A browser/driver may use system services or leave submitted GPU work outside the process tree; independently confirm hardware is idle before other work.

The supervisor writes an exclusive schedule and one directory per attempted case, with identity, process spec, child stdout/stderr, helper stdout/stderr, raw preflight report when produced, job result and outcome. It independently checks the reported identity, reference digest, adapter vendor/architecture and both output hashes and optimizer states against the reviewed reference. `summary.json` explicitly retains all 24 identities including failed and unattempted cases. Pending swarm comments are checked before each case and every 30 seconds during a case; the current case finishes before stopping. Missing inbox is allowed; malformed/unreadable inbox stops the run. A process crash or output filesystem failure may prevent the final summary; existing per-case files remain evidence and must not be assumed complete. The controller must inspect the summary and preserve all artifacts; do not start another GPU job if process cleanup is uncertain.

The supervisor is a correctness-only transport: it neither enables nor runs the shared-device quality study, and its execution time is not a performance measurement. Physical-GPU execution has not been performed during preparation. CPU tests, including a real Windows child/descendant timeout test, are `node --test research/baked-hsn/fast-shared-supervisor.test.mjs`.

The recorded physical matrix completed all 24 identities without failure on a browser-reported non-fallback NVIDIA Pascal adapter; `fast-shared-matrix-summary.json` preserves the reviewed identities and per-case report hashes. Both sessions in every case matched the respective saved original full-volume hash and optimizer state. The full per-case reports, logs and supervisor records are preserved in swarm artifact `fast-shared-matrix.zip` (SHA-256 `862e1e4cfc72b88bb9b620a0d8384b5e0c070220656eef4066be814fc326c988`). The matrix used the helper sources at commit `2095e1800d6`; caches and thermal state were uncontrolled. It does not validate changed seeds/order within a single device block, all device errors, prolonged resource use, timing, or quality.
