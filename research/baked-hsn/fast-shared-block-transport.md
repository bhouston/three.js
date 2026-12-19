# Shared-device block event transport and fixed-work preflight

The proposed shared-device quality entry remains **disabled**. `runGuardedTransport` calls the unchanged rejecting guard. Its testable wire format serializes each accepted float32 volume once as canonical Base64; block-end summaries omit duplicate volume bytes. The independent host receiver checks registered block/arm order, physical-adapter metadata, timing and checkpoint semantics, exact snapshot length and canonical encoding, every float's finite/range property, success/failure status, and consistency of all terminal outcomes with previously persisted events. Concurrent delivery, duplicate/reordered events, malformed summaries, extra data in unattempted entries, or missing successful block-end validation fail closed. The Node sink persists event records and accepted volume bytes with hashes; a missing or failed terminal event invalidates the block. Transport and persistence occur between arms, outside the arm deadline, and can influence device cache and thermal behavior.

`fast-shared-block-preflight.mjs` is a separate correctness-only path through the same block lifecycle, wire encoder, receiver and durable sink. It creates one real adapter/device, executes three separately initialized FAST arms sequentially in the selected registered order, with a fixed step count of zero or the saved original's 100 steps (roots 1–2) / 2 steps (roots 3–4), and compares each complete volume SHA-256 plus suppression/step state to its digest-pinned original report. Its synthetic checkpoint/timing values are schema fixtures, **not measurements or quality results**. The completed result is valid only if all three original comparisons, every event, block-wide monitor and final device cleanup pass. GPU state, browser/driver binaries, event binding and the host's imports are not cryptographically attested by source hashes; adapter fields can be empty or nonunique. The preflight does not prove all failure paths, all devices or arbitrary step counts, or validate actual budget-clock behavior.

After independent review and exclusive hardware coordination, provide a fresh output path in a JSON file:

```json
{
  "chrome": "C:/path/to/chrome.exe",
  "puppeteer": "C:/path/to/node_modules/puppeteer",
  "output": "C:/path/to/new-block-preflight",
  "conditions": "GPU exclusivity, system caches and thermal conditions",
  "block": 0,
  "steps": 0,
  "timeoutMs": 480000,
  "inbox": "C:/Users/neura/agent-swarm/213/.swarm/comments.json"
}
```

Run `node research/baked-hsn/fast-shared-block-supervisor.mjs CONFIG.json` on Windows. One invocation executes exactly one correctness block; choose steps 0 or the reference-supported fixed step for its root. The supervisor verifies original, shared, controller and transport source pins and references; launches the child inside the existing suspended-start Windows Job Object helper with an external timeout; checks the inbox before, during and after the child; preserves identity, job/helper logs, event/volume files, report and outcome; and refuses to mark success without a complete child report. A pending comment is not executed; the current atomic child finishes, then the supervisor reports non-completion. If process-tree termination or GPU idleness is uncertain, stop before other GPU work. Process/driver services, late errors, output filesystem crashes, browser provenance and transient edits remain limitations; missing report/outcome is a failure, and partial files must be retained. A source-pin manifest is trusted reviewed code and cannot attest already imported modules.

Review and run representative correctness blocks for every arm position and development root before considering a frozen quality study; zero- and nonzero-step runs address different properties. Failure, timeout or missing events are results to preserve, not reasons to enable the quality guard. This preflight does not establish bake time, quality, FAST parity, cross-hardware behavior or a statistical claim. No GPU or quality run was performed during preparation.

CPU checks: `node --test research/baked-hsn/fast-shared-block-transport.test.mjs research/baked-hsn/fast-shared-supervisor.test.mjs`. They cover synthetic browser/host event round trips, invalid floats and summaries, failure with unattempted arms, persistence, source pins, guard behavior, supervisor failure and a real CPU-only Windows child/descendant timeout test.

The supervisor rejects timeouts above 540,000 ms. Every persisted event and the directory provenance include `schema: fast-shared-block-provenance-v1`, `recordType: fixed-work-synthetic-clock`, `syntheticClock: true`, and `qualityEligible: false`; the sink requires this record type explicitly. There is currently no shared-block quality importer. Any future importer must fail closed on missing or unknown provenance and reject these synthetic records. These labels do not attest authenticity.

Eight physical correctness blocks completed on the browser-reported non-fallback NVIDIA Pascal adapter: each development root at zero and its supported nonzero fixed step, with all three arm positions covered. Each block matched the pinned reference volumes and optimizer states, and the stored records are marked synthetic and ineligible for quality analysis. See `fast-shared-block-preflights-summary.json`; complete event, volume and supervisor records are preserved in the swarm artifact identified there. These fixed-work checks do not validate the real budget clock, quality, or other hardware.
