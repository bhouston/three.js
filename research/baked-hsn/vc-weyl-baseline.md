# Void-and-cluster + Weyl development baseline

Run `python research/baked-hsn/vc_weyl_baseline.py /path/to/houston-stratified-noise` against the pinned reference checkout. This uses that repository's MIT-licensed `analysis/temporal/noises.py` V&C implementation (copyright Ben Houston, 2026) and original integrands; both source files are hash-checked. It creates the 64×64 mask in memory with the historical seed 1, σ=1.5 toroidal void-and-cluster algorithm, verifies it is a permutation and checks its recorded rank-array SHA-256. It does not rely on the reference checkout's unverified cache or download or redistribute any texture. The baseline's root texture seed 1 is a development seed.

The original baseline stores the 4,096 ranks as 12-bit rank centers. One value uses its golden Weyl playback; two values use its R2 Weyl playback with the original fixed spatial offsets. These historical reference playback functions use float32 arithmetic. To match the output representation of the HSN/FAST flat-field runs, the resulting values are quantized to 8-bit bin centers **after** playback. Thus the sampler is output-quantized identically, but this result does not measure an 8-bit storage texture or integer Weyl playback. The 64² mask tiles twice per axis in the 128² reset domain, and is one deterministic mask, not four independent realizations.

The flat-field integrands, 64² no-filter prefixes, 128² normalized EMA α=0.1 reset windows, 8-bit output, 1/2/4/8-frame ages, periodic Gaussian σ=1 truncate 4, and starts 0/8/16/24 match `one-value-quantized.json` and `two-value-quantized.json`. The 256-frame grouped prefix RMSE is 0.00276184 for the ten one-value integrands and 0.00527359 for the 14 two-value integrands.

| Values | Frames after reset | Mean pooled RMSE (range over four windows) |
| ---: | ---: | ---: |
| 1 | 1 | 0.044174 (0.033693–0.050989) |
| 1 | 2 | 0.029994 (0.027278–0.032240) |
| 1 | 4 | 0.020309 (0.019513–0.020988) |
| 1 | 8 | 0.012675 (0.012595–0.012808) |
| 2 | 1 | 0.082304 (0.079566–0.083838) |
| 2 | 2 | 0.056796 (0.055761–0.057210) |
| 2 | 4 | 0.034444 (0.034061–0.034676) |
| 2 | 8 | 0.022837 (0.022761–0.023047) |

The values are descriptive ranges over correlated windows of one mask, not confidence intervals. Synthetic AO and GGX are flat-field integrands; the held-out scenes and root seeds 5–8 were not evaluated. An independent rerun reproduced every JSON value exactly. These results do not establish real-time storage cost, engine parity or Phase 1 completion.
