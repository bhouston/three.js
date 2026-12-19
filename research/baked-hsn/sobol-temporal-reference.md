# Independent scrambled Sobol temporal reference

The pinned local HSN and three-gsa sources do not implement the Ahmed–Wonka hierarchical pixel ordering or the Belcour–Heitz screen-space sampler. Reproducing either as a proper baseline requires identifying an authoritative implementation and version, license and redistribution terms, dimension/seed mapping, spatial domain, quantization and playback; validating its output against reference vectors; and fitting its actual delivery and setup costs into the common harness. A generic Sobol sequence is not a substitute for either screen-space method. No result here claims otherwise.

The local HSN reference does contain `sobol_bound`, an independently scrambled Sobol sequence per pixel, used as a temporal reference in its archived `AB.json`. Run `python research/baked-hsn/sobol_temporal_reference.py HSN_CHECKOUT`. The script checks the pinned source, integrand and archived JSON hashes, then calls that original function with 1,024 pixels, 1,024 frames, dimensions 1 and 2, and its default scramble seed `1234 + pixel_index`. These are SciPy scramble seeds, not HSN root seeds; no held-out HSN roots or scenes are evaluated. This is a CPU reference with separately randomized per-pixel sequences, not a practical zero-download implementation or a mathematical lower bound on error.

Each historical result uses the float32 representation of SciPy's LMS-plus-digital-shift scrambled Sobol points. A second result maps the same samples to 8-bit bin centers, to make output precision match the development baselines. Both use the same 10/14 historical integrands, exact same continuous-domain truth as the HSN suite, no spatial filter and powers-of-two prefixes through 1,024. Their values are computed from one deterministic collection of 1,024 pixel scramblings; these are not independent scene or optimizer runs. The HSN 64² baseline uses 4,096 pixels and different randomization, so numerical differences are descriptive and unpaired.

| Dimensions | Precision | Pooled RMSE at 256 | Pooled RMSE at 1,024 |
| ---: | --- | ---: | ---: |
| 1 | historical float32 | 0.001074 | 0.000238 |
| 1 | 8-bit bin centers | 0.000923 | 0.000923 |
| 2 | historical float32 | 0.005501 | 0.001861 |
| 2 | 8-bit bin centers | 0.005549 | 0.002011 |

With SciPy 1.18.1 and NumPy recorded in the JSON, the unquantized per-integrand N=64 and N=256 RMSEs reproduce the pinned archive to maximum absolute error 8.68×10⁻¹⁹; a second execution reproduced the complete JSON exactly. Quantization can alter long-prefix convergence materially, particularly for the one-value thresholds. It does not imply worse scene quality or characterize spatial blue noise. This reference has no animation/reset spatial-filter measurement and supplies no Ahmed–Wonka, Belcour–Heitz or FAST-parity result. Tests: `python -m unittest discover -s research/baked-hsn -p test_sobol_temporal_reference.py`.
