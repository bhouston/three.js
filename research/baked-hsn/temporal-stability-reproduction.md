# Historical temporal stability reproduction

`python research/baked-hsn/temporal_stability_reproduction.py HSN_CHECKOUT` reproduces the original temporal D stability cells for HSN, PCG white and FAST, across one, two and four values. The script checks the pinned sampler, original method, integrand, FAST atlas and archived `D.json` hashes, then compares every calculated per-integrand and grouped cell against the archive. On this machine all compared cells match exactly. Other samplers, EMA α=.05/.2, other blur filters and box-history cells are outside this particular reproduction.

The historical calculation starts with 144² samples for frames 0–255, applies an α=0.1 EMA initialized from the first error, measures frames 128–255 and crops to the center 128². It measures the unfiltered field and a Gaussian σ=1 filter with truncate 3 and nearest boundary, retaining the original float32 intermediates. Total is RMS error; flicker is RMS consecutive-frame difference; fixed is RMS of the per-pixel time-mean error. Group cells combine per-integrand RMS values in quadrature. HSN uses historical root 0, PCG uses salt 0 and FAST one fixed atlas. HSN/PCG output uses 24 bits while FAST uses 8-bit bin centers. These are historical development inputs, not held-out HSN roots 5–8.

For Gaussian σ=1, pooled over all integrands:

| Values | Sampler | Total RMSE | Flicker | Fixed |
| ---: | --- | ---: | ---: | ---: |
| 1 | HSN | 0.006888 | 0.006647 | 0.000947 |
| 1 | PCG white | 0.025354 | 0.011320 | 0.009230 |
| 1 | FAST | 0.006809 | 0.004827 | 0.002014 |
| 2 | HSN | 0.014246 | 0.009860 | 0.002142 |
| 2 | PCG white | 0.025565 | 0.011416 | 0.009455 |
| 2 | FAST | 0.011449 | 0.006290 | 0.003712 |
| 4 | HSN | 0.017056 | 0.011676 | 0.004257 |
| 4 | PCG white | 0.029507 | 0.013196 | 0.010951 |
| 4 | FAST | 0.018368 | 0.008494 | 0.006928 |

These are one historical HSN root, one white salt and one fixed FAST atlas, with mixed precision; frames and pixels are not independent realizations. They are not matched-precision confidence intervals, short-reset results, in-engine flicker, or a parity claim. `python -m unittest discover -s research/baked-hsn -p test_temporal_stability_reproduction.py` verifies recorded coverage, nonnegative flicker, fixed versus total and RMS aggregation. The main script performs the full archive comparison when recomputed.
