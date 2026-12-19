# PCG-offset Weyl (CPRKS family) development baseline

`python research/baked-hsn/cprks_baseline.py HSN_CHECKOUT` evaluates the seedable `hashRd` construction from the pinned MIT-licensed HSN reference, commit `2eaaf62332f1f8c8abe7c9c39ca74f821dfeaa45`. The source calls it **Hash + R_d**; it does not itself use the acronym CPRKS. It uses a per-pixel PCG phase and per-dimension integer Weyl step, which is the proposed Cranley–Patterson-rotated rank-1/Weyl family. This correspondence describes the construction and is not a claim that every sampler called CPRKS is identical. The pinned `analysis/temporal/extras.py` uses the unseeded version; the pinned `src/noise/rd.js` provides an additional seed term. The four seedable cases here are an extension of that historical unseeded comparison, not a reproduction of its aggregate table.

For dimension `d`, the phase is `pcg(x ^ pcg(y ^ pcg(d + 7001 + 97 * seed)))`. Time advances modulo 2³² using the golden step for one value and independent R2 steps for two values. The baseline evaluates CPRKS seeds 1–4, a namespace distinct from HSN root seeds and PCG white salt seeds; matching numbers are not paired independent realizations. Raw output is the top 24 bits, then it is mapped to the same 8-bit bin centers used by the other development flat-field comparisons. The NumPy implementation is checked bit-for-bit against 180 samples from the independent pinned JavaScript `hashRd` at three coordinates and five frames per development seed and dimensionality. Sampler, hash, steps and integrand sources are hash-checked.

The 10 scalar and 14 two-value historical integrands, continuous-domain truth, prefix and reset methods match the other flat-field baselines: 64² unfiltered prefix, 128² Gaussian σ=1 with normalized EMA α=0.1, reset starts 0, 8, 16, 24 and ages 1, 2, 4, 8. Entries in `cprks-baseline.json` retain every per-integrand MSE and pooled RMSE. The table reports the mean of the four seed means and the range of those seed means (each seed mean averages its four overlapping start windows):

| Values | Frames after reset | Mean pooled RMSE (range over seed means) |
| ---: | ---: | ---: |
| 1 | 1 | 0.110232 (0.109163–0.111117) |
| 1 | 2 | 0.059824 (0.059326–0.060104) |
| 1 | 4 | 0.036226 (0.036037–0.036354) |
| 1 | 8 | 0.016461 (0.016438–0.016488) |
| 2 | 1 | 0.110980 (0.110586–0.111208) |
| 2 | 2 | 0.069454 (0.069305–0.069538) |
| 2 | 4 | 0.037622 (0.037582–0.037666) |
| 2 | 8 | 0.025137 (0.025056–0.025209) |

The 256-frame unfiltered prefix mean is 0.00276744 (range 0.00273860–0.00279877) for one value and 0.00525637 (0.00524323–0.00526919) for two. These are descriptive development ranges, not confidence intervals. An independent rerun reproduced all JSON exactly; `python -m unittest discover -s research/baked-hsn -p test_cprks_baseline.py` checks pooling, seed/window coverage and tabulated means. This flat-field comparison does not establish scene quality, parity, a GPU cost, or Phase 1 completion; it uses no held-out roots or scenes.
