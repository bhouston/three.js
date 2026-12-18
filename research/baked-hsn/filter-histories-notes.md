# Development-only short-history filters

`filter_histories.py` extends the existing crossed reset-history experiment to a periodic Gaussian σ=2 (radius 8) and a 3×3 binomial filter. It evaluates threshold 0.3 and 0.5 and the two-value box `[0,0.3) × [0,0.6)` with analytic expectations, quantized to 8-bit bin centers. Normalized EMA starts without history; α=0.1, histories 1, 2, 4, 8. HSN seeds 1–4 are crossed with starts 0, 8, 16, 24. FAST has one deterministic atlas and four correlated start windows, not independent seeds. The source and atlas are checked against the pinned hashes. No held-out seeds or scenes are used.

The table reports the mean and observed range across HSN seed means (each averaged across starts), and separately across FAST windows. Ranges are descriptive, not confidence intervals. The sigma-1/EMA-0.1 FAST atlas was optimized for a different spatial filter; no optimized bHSN is tested. Filtering is periodic on a 128² crop and the reset EMA is normalized; results do not establish scene quality, statistical parity, a Phase 1 gate, or Phase 2 results.

For the two-value box, FAST has lower mean RMSE for all four tested ages under both filters. For the 0.5 threshold, HSN is lower at ages 2, 4 and 8 with σ=2, and at ages 2 and 8 with binomial filtering. Results depend on the probe and history; do not generalize from these three thresholds.

Run from the three.js root with the pinned HSN analysis dependencies (Python 3.12, NumPy, SciPy, Pillow):

```sh
python research/baked-hsn/filter_histories.py PATH_TO_HSN_CHECKOUT > research/baked-hsn/filter-histories.json
python research/baked-hsn/summarize_filter_histories.py research/baked-hsn/filter-histories.json > research/baked-hsn/filter-histories-table.md
python -m unittest discover -s research/baked-hsn -p test_filter_histories.py
```

The tests verify constant preservation and wraparound of the binomial impulse response, and compare σ=2 against an independently constructed periodic convolution. The raw file contains every seed/window/probe/age/filter RMSE; the table is derived from it.
