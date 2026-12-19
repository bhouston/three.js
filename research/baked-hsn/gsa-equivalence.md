# GSA fixed-iteration hardware equivalence harness

Prepare the pinned three-gsa factories and original generator into a **new external directory**. For example on Build001, from the Three.js checkout root:

```powershell
node research/baked-hsn/prepare-gsa-factories.mjs C:\Users\neura\agent-swarm\213\three-gsa C:\Users\neura\agent-swarm\213\three.js\node_modules\typescript\lib\typescript.js C:\Users\neura\agent-swarm\213\gsa-pinned-factories-2
```

The preparer checks normalized SHA-256 of all four pinned sources from three-gsa `37cfff66b5ed62111ee1518ca8871534a5fa696b`, compiles them with the explicitly supplied TypeScript compiler, records compiler/version and output hashes, and refuses existing output. It does not run WebGPU. Transpilation is not a proof of semantic equivalence; its compiler is an input that must be reviewed and preserved. It does not verify the complete source checkout or compiler dependency graph.

Only after GPU use is permitted, close competing workloads and run (substitute the installed Chrome executable and a new report path):

```powershell
node research/baked-hsn/gsa-equivalence-runner.mjs C:\Users\neura\agent-swarm\213\gsa-pinned-factories-2 C:\path\to\chrome.exe C:\Users\neura\agent-swarm\213\gsa-equivalence.json
```

This runs the compiled original `generateGSA` and streaming adapter sequentially on the same requested physical device for seeds 1 and 2 and iteration counts 0, 1, 7, 100 and 107, using 128²×32 and one-iteration streaming batches. It drains GPU queues, closes validation scopes, compares the entire float32 volume byte-for-byte and fails rather than producing a success report on a mismatch. The report contains byte hashes, counts, adapter identity, Chrome version/binary hash, and before/after hashes of all served inputs. It is an equivalence test, not an elapsed-bake benchmark or Phase 2 quality evaluation. The current fixed cases are only a small coverage sample; they do not establish equivalence at other sizes, seeds, batch sizes, hardware, concurrent operation or after device loss. Device loss causes failure. The partial-period suppression state is intentionally different from the original generator's final post-loop suppression; only volume bytes are compared.

This test cannot prove physical identity beyond WebGPU adapter-reported metadata; it rejects reported fallback, software names and unrecognized vendor. Record the OS and driver separately. Preserve `transpile-manifest.json` and report together; runner hashes validate consistency with that manifest, not that a malicious or replaced manifest/compiler faithfully represent the pinned sources. Browser/Puppeteer dependencies and full checkout state must be separately recorded. No browser/GPU run was performed in preparation.

CPU preparation tests can be run using environment variables:

```powershell
$env:GSA_TEST_CHECKOUT='C:\Users\neura\agent-swarm\213\three-gsa'
$env:GSA_TEST_TYPESCRIPT='C:\Users\neura\agent-swarm\213\three.js\node_modules\typescript\lib\typescript.js'
node --test research/baked-hsn/test-prepare-gsa-factories.mjs research/baked-hsn/test-gsa-checkpoint-adapter.mjs
```
