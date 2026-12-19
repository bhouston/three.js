# FAST spatial historical D2 reproduction

Run `python research/baked-hsn/fast_spatial_d2.py /path/to/houston-stratified-noise`. The script checks the SHA-256 of the original FAST spatial atlas and reproduces **only** its historical D2 row. Source selection follows the pinned HSN `analysis/spatial/run_all.py` and `analysis/spatial/noises.py`: the scalar B channel, left 128 columns, slices 0, 4, 8, 12, 16, 20, 24 and 28, decoded at 8-bit bin centers. All eight slices belong to the same fixed atlas; none is an HSN or white-noise seed.

The script averages their 128² periodograms before calculating peaks or radial anisotropy. Anisotropy uses the sample variance divided by squared mean within rounded integer-radius rings, in dB, for rings 4–64, measured on the raw value field. The threshold peaks use `u < 0.5`; the final peak uses a Hann window. The 128²-crop peak equals the native peak because FAST's native period is already 128². All seven numeric fields plus FFT size match the archived raw FAST D2 row to relative tolerance 1e-12.

| Metric | Reproduced value |
| --- | ---: |
| FFT size | 128 |
| Peak fraction, values | 0.000232063 |
| Peak fraction, threshold mask | 0.000219677 |
| Peak fraction, 128² mask crop | 0.000219677 |
| Peak fraction, 128² mask crop with Hann | 0.000259537 |
| Anisotropy mean / median / max, dB | −9.10834 / −9.02600 / −7.24265 |

`python -m unittest discover -s research/baked-hsn -p test_fast_spatial_d2.py` independently checks Parseval normalization and invariance under a 90° rotation on synthetic fields. This is a periodogram ensemble of slices from one atlas, not eight independent atlas realizations or a confidence interval. It does not evaluate the spatiotemporal FAST atlas, held-out HSN or PCG seeds, scene performance, or parity. The per-row numbers are historical mixed-protocol reference values; they should not be substituted for the new matched-quantization short-history experiment.
