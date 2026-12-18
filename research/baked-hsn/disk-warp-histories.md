# Development disk-warp reset histories

This is a reproducible Phase 1 flat-field extension, not a Phase 2 optimizer experiment. It maps two uniform values to a uniform disk with `x = sqrt(u) cos(2πv)` and measures `x`, `x²`, and the disk cap indicator `x > 0.3`. Both HSN and FAST input values use the same 256 bin centers; the expected values are computed independently over all 65,536 equally weighted quantized input pairs, avoiding a mismatch with continuous integrals. The comparison uses 128×128 fields, periodic σ=1 Gaussian filtering, normalized EMA α=0.1 from resets, HSN development seeds 1–4 crossed with starts 0, 8, 16, 24, and the same four windows from one fixed FAST vector atlas. Full individual measurements and provenance are in `disk-warp-histories.json`.

Mean RMSE and range across the recorded windows (HSN: 16 correlated seed/start observations; FAST: 4 windows of one atlas):

| Integrand | Frames | HSN mean [range] | FAST mean [range] |
| --- | ---: | ---: | ---: |
| disk x | 1 | 0.081177 [0.079850, 0.082998] | 0.068905 [0.068468, 0.069218] |
| disk x | 2 | 0.041298 [0.040476, 0.042438] | 0.046627 [0.045706, 0.047250] |
| disk x | 4 | 0.026763 [0.026267, 0.027340] | 0.029334 [0.029238, 0.029476] |
| disk x | 8 | 0.017929 [0.017721, 0.018112] | 0.017583 [0.017325, 0.017697] |
| disk x² | 1 | 0.049676 [0.048662, 0.051104] | 0.049024 [0.048355, 0.049318] |
| disk x² | 2 | 0.038968 [0.038481, 0.039694] | 0.034626 [0.034211, 0.035110] |
| disk x² | 4 | 0.027238 [0.026826, 0.027634] | 0.024055 [0.023696, 0.024322] |
| disk x² | 8 | 0.014090 [0.013853, 0.014378] | 0.016359 [0.016161, 0.016579] |
| disk cap | 1 | 0.088221 [0.086284, 0.089428] | 0.083611 [0.083453, 0.083941] |
| disk cap | 2 | 0.057104 [0.055658, 0.057759] | 0.058630 [0.057852, 0.059302] |
| disk cap | 4 | 0.038873 [0.038172, 0.039639] | 0.039665 [0.039235, 0.040105] |
| disk cap | 8 | 0.026607 [0.026176, 0.027102] | 0.026505 [0.026397, 0.026752] |

Results depend on the integrand and history length. These descriptive ranges are not confidence intervals: windows overlap, starts are correlated, and FAST has only one atlas. They do not establish parity. Disk warping here is a flat-field proxy, not a disk-light rendering scene, GGX evaluation, or held-out result. Phase 1 still requires its complete prescribed baseline suite and gate review.

Reproduce with `python research/baked-hsn/disk_warp_histories.py HSN_CHECKOUT` and check against the committed JSON with `python research/baked-hsn/regenerate.py HSN_CHECKOUT`. The two reference tests run with `python -m unittest discover -s research/baked-hsn -p test_disk_warp_histories.py`.
