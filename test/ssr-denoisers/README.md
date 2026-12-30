# SSR denoiser research

Measures reflection denoisers on the scenes of `examples/webgpu_postprocessing_ssr_denoisers.html`. The findings are in [REPORT.md](REPORT.md), every number behind them in [results/tables.md](results/tables.md). [NOTEBOOK.md](NOTEBOOK.md) is the record of the work in the order it happened.

```
node test/ssr-denoisers/run.js --capture   # runs the program in Chrome on the GPU of this machine, about four hours
node test/ssr-denoisers/report.js          # writes results/tables.md from results/results.json
node test/ssr-denoisers/speed.js           # measures the speed, see BENCHMARK.md
```

- `run.js` skips jobs that already have a result; `--force` runs them again, `--group <name>` runs one group, `--list` prints the jobs. `--capture` writes comparison frames to `results/captures/`. It needs a hardware WebGPU adapter and stops on a software one. `CHROME_PATH` selects the browser.
- `program.js` lists the jobs: which candidates run on which scene, input, speed and seed.
- The lab candidates live in `examples/jsm/tsl/display/` (`DenoiseLabNode.js`, `FFXReflectionLabNode.js`) and `examples/jsm/misc/PmndrsDenoiserLab.js`.

## Current dev baseline

The separately measured [dev baseline tables](results/dev-baseline.md) compare the current upstream SSR denoiser with the complete candidates on the same frames. Run `node test/ssr-denoisers/run.js --group dev-baseline --force`, copy its results to `results/dev-baseline-results.json`, and run `node test/ssr-denoisers/report.js --dev-baseline` to regenerate them. The checked-in data records the NVIDIA run; do not merge results from different runs or adapters.

The original nodes are copied from upstream commit `979f509e403189f95bd73405ea404170cbf96a24`, the base of #374, with the upstream dev half-float sanitization at `88a99efe17046e89692d1fc35299628a79a994d8`. The latter uses a newer node lifecycle unavailable on this branch; the port retains the earlier lifecycle while applying the same denoising logic and example defaults. The original noise helper is included because #374 changed it.

The older feature studies and `tables.md` identify their historic comparison candidate as three.js: that means PR #374, not current dev. Those results were measured separately on an Apple M3, and their raw results were not checked in; their deltas must not be presented as deltas to dev.

To regenerate the matched cross-denoiser report tables after collecting the `dev-extended` and `dev-rest` groups, save their results as `results/dev-extended-results.json` and `results/dev-rest-results.json`, then run `node test/ssr-denoisers/report.js --dev-extended`, `node test/ssr-denoisers/report.js --dev-rest`, and `node test/ssr-denoisers/update-report.js`. The last command checks its input tables before updating `REPORT.md` and `results/tables.md` and does not need a GPU. Use results from the same run and adapter within each comparison.
