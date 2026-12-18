# Historical X4 HSN versus hash-phase subset

`python research/baked-hsn/temporal_x4_reproduction.py HSN_CHECKOUT` reproduces the HSN and “A. Hash + R_d” rows of historical temporal X4 for one, two and four values. It verifies hashes of the pinned original sampler, analysis, X4 code, integrands and `X4.json`, invokes the original `short_history` and `per_pixel` functions, and checks every selected number against the archive. All 138 selected cells match exactly on Build001. Other X4 sampler rows are not reproduced here.

HSN uses the original root 0; the hash-phase construction uses unseeded PCG offsets `d+7001`. The temporal steps are the original golden, R2 or R4 steps according to dimension, and both methods produce 24-bit values. No held-out HSN roots or scenes are evaluated. One-value results pool the seven threshold integrands; two- and four-value results pool all 14 and 19 integrands respectively. Their absolute numbers are therefore different error functionals and should not be compared across dimensionality.

The historical protocol computes 64² per-pixel unfiltered prefixes at lengths 16/64/256, and 144² input filtered/cropped to 128² for five frame windows starting 3/44/85/126/167. The temporal filters are box lengths 1/4/8/16 and EMA α=.1 measured at frames 128–255, with no spatial filter, 3×3 box, Gaussian σ=1 or Gaussian σ=2. Each dimension/phase has 20 history and three prefix cells. Selected results:

| Values | Phase | Prefix RMSE at 256 | EMA RMSE, Gaussian σ=1 |
| ---: | --- | ---: | ---: |
| 1 | HSN | 0.002851 | 0.007568 |
| 1 | Hash + R_d | 0.002862 | 0.011051 |
| 2 | HSN | 0.005179 | 0.014246 |
| 2 | Hash + R_d | 0.005181 | 0.014230 |
| 4 | HSN | 0.011129 | 0.017056 |
| 4 | Hash + R_d | 0.011036 | 0.017634 |

These are fixed-seed historical results, not independent optimizer or scene realizations. Their differences vary by dimension and metric and do not establish FAST parity or characterize a new baker. `python -m unittest discover -s research/baked-hsn -p test_temporal_x4_reproduction.py` checks archived comparison status and case coverage. JSON contains no timings. No Phase 2 experiment is run.
