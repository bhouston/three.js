# Candidate scalar threshold comparison

The one-value Tier A screening metric calls for threshold integrands, while the existing candidate flat-field result pools seven thresholds with three smooth integrands. `candidate_scalar_comparison.py` extracts the seven threshold MSEs and compares their pooled RMSE with the condition-matched, fixed FAST development atlas. It is a development probe, not a full Tier A or statistical parity result.

```text
python research/baked-hsn/candidate_flatfield.py HSN_CHECKOUT MY_PLUGIN.py | Out-File -Encoding utf8 candidate-flatfield.json
python research/baked-hsn/candidate_scalar_comparison.py candidate-flatfield.json | Out-File -Encoding utf8 candidate-scalar-comparison.json
```

The existing candidate evaluation uses matched 8-bit bin centers, 128² fields, Gaussian σ=1 truncated at 4σ with periodic boundaries and normalized EMA α=.1. This comparison pools the seven historical thresholds, checks roots 1–4, starts 0/8/16/24 and ages 1/2/4/8, and verifies the candidate protocol, integrand and plug-in hashes, complete condition set, all scalar per-integrand MSEs and ten-integrand pooled consistency. It pins the `one-value-quantized.json` FAST baseline hash. Malformed, duplicate, missing or held-out conditions and zero FAST denominators fail. The output retains 64 matched conditions and 16 root summaries; candidate plug-in transitive dependencies must still be independently recorded and validated.

For each condition, threshold-only RMSE is the square root of the mean of the seven threshold MSEs; relative difference is `(candidate−FAST)/FAST`. Each root summary averages candidate and FAST RMSE separately across the four starts and then computes the relative difference of those means. It is not the mean of per-window relative differences. The FAST atlas is fixed and the windows overlap, so candidate roots do not constitute independent FAST realizations.

The supplied `candidate-hsn-scalar-comparison.json` is an integration check using the previously validated HSN reference. The average of four root summaries is +34.86%, +21.08%, +19.57% and +9.93% for ages 1/2/4/8 respectively; the root-summary ranges are +34.59–35.49%, +20.52–21.45%, +18.45–20.34% and +9.54–10.23%. These descriptive ranges are not confidence intervals, a held-out result or a parity claim. The metric does not include scene rendering, spectrum, runtime, bake cost or optimizer evaluation.

`python -m unittest discover -s research/baked-hsn -p test_candidate_scalar_comparison.py` tests threshold-only pooling, window aggregation, malformed or held-out rows and missing FAST conditions. Recompute the example by passing `candidate-hsn-equivalence.json` to the comparison script.
