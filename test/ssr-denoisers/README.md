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
