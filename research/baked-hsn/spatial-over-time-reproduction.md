# Historical spatial quality over time reproduction

This development-only check reproduces the HSN, PCG white and FAST rows in the archived temporal analysis section F. Run:

```sh
python research/baked-hsn/spatial_over_time_reproduction.py /path/to/houston-stratified-noise
```

The script checks hashes of the original sampler, FAST spatiotemporal atlas and archived raw results. It uses a 128×128 grid. The original mean-removed, Hann-windowed spectrum measures the power share at radial frequencies below 1/8 cycles/pixel, separately for the raw scalar value and an average of thresholds 0.1, 0.3 and 0.5. Frame indices are 0, 1, 7, 100 and 1,000,000. It also measures low-frequency share and RMS for residuals after averaging 4, 16 and 64 frames, horizontal-neighbour wrapped drift and consecutive 0.3-threshold mask correlation. All 54 values across the three rows match the historical raw JSON with maximum absolute error 5.6×10⁻¹⁷.

For HSN effective development seeds 1–4, the mean threshold-mask low-frequency power share at frame 0 is 0.0103323 (range 0.0097220–0.0110530), and at frame 1,000,000 it is 0.0101945 (range 0.0090055–0.0112423). The mean 4-frame residual RMS is 0.146916 (range 0.146694–0.147041); at 64 frames it is 0.0118575 (range 0.0118551–0.0118602). These ranges describe the four seeds; they are not confidence intervals, and the spatially overlapping sequences are not independent scenes. Full per-seed values are in the JSON.

The historical HSN call's root seed 0 maps to effective dimension seed 1; the seeded extension uses only effective seeds 1–4. PCG uses the historical salt 0, and FAST is a single deterministic atlas. The original samplers have different quantization and playback, so these historical results are not a same-quantization parity comparison. The Hann window and 1/8-cycles/pixel cutoff differ from the proposed Tier A <0.1-Nyquist metric. The residual RMS uses box averaging, not EMA after arbitrary resets. Reproducing these metrics does not establish scene quality or close the Phase 1 gate.
