# Matched-quantization development threshold spectra

Run `python research/baked-hsn/development_spectra.py HSN_CHECKOUT GSA_CHECKOUT STBN_ARCHIVE`. This research-only script checks the pinned HSN sampler, FAST temporal atlas, Three GSA atlas, NVIDIA STBN archive and generated V&C rank hashes. STBN is read from the external research archive without redistributing its texture; see [STBN provenance and terms](stbn-baseline.md). V&C stores 12-bit rank centers and is quantized after its float32 Weyl playback; all sampled outputs use 8-bit bin centers. GSA is scalar, and FAST is the **spatiotemporal** Gaussian-1/EMA-0.1 atlas, not FAST's spatial-only mask.

At 128² and frames 0, 1, 7 and 100, compute the mean DFT power of the 50% threshold mask in the 128 non-DC bins at radial frequencies strictly below 0.05 cycles/pixel (0.1 Nyquist). Each row is normalized by the mean low-band power of PCG white salt seeds 1–4 at the **same frame**. Use an unwindowed periodogram and report `10 log10(ratio)`; the denominator estimates white from the same finite domain. HSN root seeds 1–4 are crossed with frames; white uses its own salt seeds 1–4. FAST, STBN, GSA and V&C each have one fixed asset, with four correlated frame windows.

| Sampler | Mean dB over recorded runs | Range in dB |
| --- | ---: | ---: |
| HSN | −19.54 | −20.92 to −18.11 |
| PCG white | −0.03 | −0.93 to 1.12 |
| FAST spatiotemporal | −15.56 | −15.76 to −15.25 |
| STBN scalar | −14.88 | −15.38 to −14.09 |
| V&C plus Weyl | −16.91 | −19.26 to −15.41 |
| GSA scalar | −14.44 | −15.12 to −13.83 |

The table averages individual logarithms; it is not the log of pooled mean power. Windows and pixels are correlated, the fixed-atlas entries have no independent asset replications, and these ranges are not confidence intervals. A threshold spectrum at one threshold and four times does not characterize all warps, filters, or scene error. FAST's temporal atlas targets spatiotemporal error; these numbers do not contradict or reproduce results measured on a spatial-only FAST mask or with another normalization or band.

`python -m unittest discover -s research/baked-hsn -p test_development_spectra.py` verifies Parseval normalization for every sample and that per-frame mean white ratios equal one. No held-out root seeds or scenes, optimizer budget study, or parity claim is involved.
