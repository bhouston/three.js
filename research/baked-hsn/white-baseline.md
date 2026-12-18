# PCG white development baseline

Run `python research/baked-hsn/white_baseline.py /path/to/houston-stratified-noise`. This uses the pinned reference implementation's PCG hash with salt seeds 1–4 and converts each output to an 8-bit bin center. These are white-sampler salt seeds, a separate namespace from HSN root seeds; no HSN held-out root is evaluated. The original 10 one-value and 14 two-value integrands, continuous-domain truth, 64² no-filter prefix, and 128² normalized EMA α=0.1 reset with periodic Gaussian σ=1 (truncate 4) match the HSN, FAST, STBN and GSA development measurements. No asset or scene is required.

The 256-frame prefix pooled RMSE across four seeds is 0.0246031 (range 0.0245283–0.0246769) for one value and 0.0246607 (range 0.0245275–0.0247928) for two values.

| Values | Frames after reset | Mean pooled RMSE (range over 16 seed/windows) |
| ---: | ---: | ---: |
| 1 | 1 | 0.109925 (0.108519–0.112069) |
| 1 | 2 | 0.077965 (0.076889–0.079456) |
| 1 | 4 | 0.055448 (0.054863–0.056641) |
| 1 | 8 | 0.040193 (0.039236–0.040881) |
| 2 | 1 | 0.110985 (0.110241–0.111970) |
| 2 | 2 | 0.078655 (0.077749–0.079274) |
| 2 | 4 | 0.055982 (0.055450–0.056860) |
| 2 | 8 | 0.040375 (0.039966–0.040715) |

Windows overlap in time and are not independent units; these ranges are descriptive, not 95% intervals. An independent rerun reproduced all JSON values exactly. `python -m unittest discover -s research/baked-hsn -p test_white_baseline.py` checks each one-frame 0.5 threshold against the expected white-noise Gaussian-filter variance within 8%, using the discrete periodic kernel. It is a sanity check, not proof of hash independence. The results are flat-field baselines, not scene or Phase 1 parity claims.
