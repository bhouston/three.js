# Equal-quantization one-value development probes

Run `python research/baked-hsn/one_value_quantized.py /path/to/houston-stratified-noise` against the pinned checkout. The sampler, atlas and original ten one-value integrands are hash-checked. HSN is quantized to 8-bit bin centers, matching FAST's native representation; original continuous-domain integrals remain the reference, so quantization bias is included. Full per-integrand MSE and individual runs are in `one-value-quantized.json`.

The four development **root** seeds 1–4 map to effective HSN dimension seeds 5, 9, 13 and 17. FAST uses one fixed atlas. No held-out roots or scenes were evaluated. The 64×64 prefix experiment averages frames 0 through N−1 without spatial filtering and pools MSE across ten integrands. At 256 frames the mean HSN RMSE across roots is 0.00275785 (range 0.00274727–0.00276805), and the fixed FAST atlas gives 0.00566802. These matched-quantization values are distinct from the original mixed-quantization historical table.

The reset experiment uses 128×128, starts 0/8/16/24, normalized EMA α=0.1, and periodic Gaussian σ=1 (truncate 4). Each cell is the mean and range of per-run pooled RMSE over ten integrands, with 16 crossed HSN root/window runs and four windows from one FAST atlas. The ranges are descriptive, not confidence intervals; windows and pixels are correlated.

| Frames after reset | HSN mean (range) | FAST mean (range) |
| ---: | ---: | ---: |
| 1 | 0.063647 (0.063091–0.064071) | 0.046121 (0.045841–0.046321) |
| 2 | 0.036757 (0.036477–0.037100) | 0.030001 (0.029887–0.030052) |
| 4 | 0.022924 (0.022527–0.023287) | 0.018446 (0.018312–0.018525) |
| 8 | 0.013139 (0.013019–0.013287) | 0.011455 (0.011433–0.011466) |

The shared square and 0.5-threshold probes match all 160 corresponding results in `reset-crossed.json` exactly on the machine used. Run `python -m unittest discover -s research/baked-hsn -p test_one_value_quantized.py` for the cross-check. These flat-field measurements do not establish scene performance, parity or Phase 1 completion.
