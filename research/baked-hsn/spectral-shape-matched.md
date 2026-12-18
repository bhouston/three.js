# Matched development spectral shape

`python research/baked-hsn/spectral_shape_matched.py HSN_CHECKOUT GSA_CHECKOUT STBN_ARCHIVE` uses the validated playback and exact asset/hash checks from `development_spectra.py`, including its fixed FAST temporal atlas, scalar STBN and GSA assets, and one generated 64² V&C rank mask. All six samplers are measured at 128², after identical 8-bit output quantization, at frames 0, 1, 7 and 100. HSN uses root seeds 1–4 and PCG white uses salt seeds 1–4, which are distinct namespaces. Both the scalar value field and its `u < 0.5` threshold mask are measured. FAST and the other texture baselines use a single fixed asset, so these frames are correlated and do not provide independent realizations.

For each field, subtract its mean, compute its periodic, unwindowed DFT periodogram and remove DC. Anisotropy averages `10 log10(sample variance / mean²)` across rounded integer-radius frequency rings 4–64, omitting rings with mean power ≤ 10⁻²⁰. Largest-bin fraction divides the largest non-DC periodogram bin by all non-DC power. The JSON records each individual result; it also records four-seed mean-periodogram statistics separately for HSN and white at each frame. Averaging periodograms before the nonlinear metrics changes both results, so single-field and four-seed statistics must not be compared interchangeably.

The following are descriptive means and ranges of the **individual** periodogram values across recorded seed/frame conditions, using raw scalar values. There are 16 conditions for HSN/white and four for each fixed asset; ranges are not confidence intervals.

| Sampler | Anisotropy dB, mean (range) | Largest-bin fraction %, mean (range) |
| --- | ---: | ---: |
| HSN | −0.194 (−0.383 to 0.027) | 0.0699 (0.0522–0.0884) |
| PCG white | −0.219 (−0.362 to −0.021) | 0.0574 (0.0497–0.0688) |
| FAST temporal | −0.288 (−0.409 to −0.134) | 0.0695 (0.0589–0.0891) |
| STBN scalar | −0.261 (−0.406 to −0.124) | 0.0710 (0.0629–0.0871) |
| V&C + Weyl | 8.121 (8.080–8.217) | 0.2365 (0.1802–0.2919) |
| GSA scalar | −0.134 (−0.254 to 0.000) | 0.0921 (0.0772–0.1049) |

The large V&C statistic reflects its 64² texture repeated on the 128² domain, which forces many FFT bins to zero; this is a period-sensitive metric. A single periodogram has substantial sampling variance even for isotropic white noise, so these values do not test the planned −9 dB or 0.05% guarantees and cannot be directly compared to the historical averaged-spectrum results. This probe does not establish parity or replace scene, temporal, filter or warp measurements. It accesses no held-out roots or scenes and runs no bake experiment.

`python -m unittest discover -s research/baked-hsn -p test_spectral_shape_matched.py` checks synthetic spectra, Parseval's identity, recorded condition coverage and seed namespace separation. An independent rerun exactly reproduced the JSON on this machine.
