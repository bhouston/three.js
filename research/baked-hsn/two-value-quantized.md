# Equal-quantization two-value development probes

Run `python research/baked-hsn/two_value_quantized.py /path/to/houston-stratified-noise` against the pinned checkout. The inputs and original 14 integrands are hash-checked. HSN is quantized to 8-bit bin centers; FAST is read at its native 8-bit bin centers. Both are compared with the original continuous-domain integrals, so any finite-quantization bias is included in error. The per-integrand MSE arrays and individual runs are in `two-value-quantized.json`; no candidate is selected from them.

The development split uses **root** seeds 1–4. For two values these map to effective per-dimension pairs (5,6), (9,10), (13,14), and (17,18), respectively. Effective pairs (1,2) and (3,4) are also recorded as supplementary direct-seed probes, and are not additional independent root trials. The fixed FAST atlas has no seed replications. No held-out root seeds or scenes were evaluated. The synthetic AO/GGX functions are flat-field integrands, not the held-out GGX scene.

The 64×64 per-pixel prefix experiment starts at frame 0, averages 1–1,024 frames without spatial filtering and takes the root of mean MSE over the 14 integrands. At 256 frames, HSN across the four development roots has mean grouped RMSE 0.00524192 (range 0.00522970–0.00526198); the fixed FAST atlas gives 0.00996297. This is a separate equal-quantization experiment, not a reproduction of the published mixed-quantization values.

The reset experiment uses 128×128, starts 0/8/16/24, normalized EMA α=0.1, and a periodic Gaussian σ=1 with truncate=4. The table shows the arithmetic mean and range of per-run pooled RMSE. The 16 HSN runs cross four seeds and four starts; FAST has only four windows of one atlas. Windows and pixels are correlated, and the ranges are descriptive, not confidence intervals.

| Frames after reset | HSN mean (range) | FAST mean (range) |
| ---: | ---: | ---: |
| 1 | 0.094911 (0.094093–0.095636) | 0.060706 (0.060465–0.060933) |
| 2 | 0.064090 (0.063587–0.064465) | 0.041704 (0.041514–0.041859) |
| 4 | 0.038083 (0.037841–0.038438) | 0.028179 (0.028081–0.028277) |
| 8 | 0.026404 (0.026238–0.026659) | 0.018985 (0.018895–0.019045) |

An independent cross-check against `reset-crossed.json` matches the shared box `u<0.3,v<0.6` exactly in all 80 seed/start/age combinations, using `python -m unittest discover -s research/baked-hsn -p test_two_value_quantized.py`. The pooled integrands are a particular flat-field test set; these numbers do not establish in-engine performance or statistical parity. They do not close the Phase 1 gate.
