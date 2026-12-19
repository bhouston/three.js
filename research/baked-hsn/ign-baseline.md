# Animated IGN development baseline

Run `python research/baked-hsn/ign_baseline.py /path/to/houston-stratified-noise`. The script hash-checks the pinned HSN temporal sampler and integrands. The reference implementation uses animated IGN at pixel centers, advancing both coordinates by `frame × 5.588238` in float32. It has one deterministic sequence and no per-run seed. This is the continuously animated version, not the older 64-frame cyclic VXGI variant.

The historical implementation also supplies a second value by adding the fixed spatial offset `(5.588238, 3.14159)` before evaluating IGN. These are correlated values of one deterministic pattern, not independent IGN dimensions. The two-value result is included as a diagnostic of that exact historical construction, not a recommendation to use it as an independent 2D sampler. Before output quantization, all 24 one- and two-value per-integrand N=256 errors match the pinned historical table within 6.94×10⁻¹⁸ absolute error; the script enforces 1e-12.

The reported suite then quantizes both outputs to 8-bit bin centers and applies the same original flat-field integrands, continuous truth, 64² prefix and 128² periodic Gaussian σ=1 normalized-EMA reset protocol used for HSN, FAST and the other baselines. One-value and two-value pooled RMSE at N=256 are 0.00394596 and 0.131106 respectively; the persistent two-value error is consistent with the documented channel correlation.

| Values | Frames after reset | Mean pooled RMSE (range over four windows) |
| ---: | ---: | ---: |
| 1 | 1 | 0.036514 (0.036429–0.036587) |
| 1 | 2 | 0.024912 (0.024864–0.024968) |
| 1 | 4 | 0.012639 (0.012600–0.012725) |
| 1 | 8 | 0.008070 (0.008050–0.008102) |
| 2 | 1 | 0.135609 (0.135573–0.135675) |
| 2 | 2 | 0.133064 (0.133035–0.133099) |
| 2 | 4 | 0.131600 (0.131584–0.131617) |
| 2 | 8 | 0.131269 (0.131236–0.131293) |

An independent rerun reproduced the output exactly. Four windows from one sequence are correlated; the ranges are descriptive, not confidence intervals. Flat-field synthetic AO/GGX probes do not access the held-out scenes. These results do not establish in-engine performance, statistical parity or Phase 1 completion.
