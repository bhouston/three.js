# FAST and PCG white in the common candidate evaluator

The development flat-field interface now accepts pinned FAST and PCG white plug-ins as well as HSN:

```text
python research/baked-hsn/candidate_flatfield.py HSN_CHECKOUT research/baked-hsn/candidate_fast_plugin.py | Out-File -Encoding utf8 fast-candidate.json
python research/baked-hsn/candidate_flatfield.py HSN_CHECKOUT research/baked-hsn/candidate_white_plugin.py | Out-File -Encoding utf8 white-candidate.json
python research/baked-hsn/candidate_baseline_equivalence.py HSN_CHECKOUT fast
python research/baked-hsn/candidate_baseline_equivalence.py HSN_CHECKOUT white
```

These plug-ins pin the original HSN temporal sampler source; FAST also pins the original temporal FAST atlas. They return native samples and the common evaluator applies its shared 8-bit bin-center quantization. The interface calls its required seed argument `root_seed`, but the semantics depend on the sampler: white uses it as a PCG salt 1–4 (not an HSN root seed), while FAST ignores it and uses the **same fixed atlas** for all four labels. In a direct 8×8 sample check for both one and two values, FAST labels 1 and 4 were identical and white salts 1 and 4 differed. The check does not prove statistical independence of white streams. These plug-ins do not implement GPU generation or an optimized bHSN candidate.

`candidate_baseline_equivalence.py` regenerates each candidate's scalar and two-value 64² prefix and 128² Gaussian σ=1 normalized-EMA reset metrics, then compares per-integrand MSE and pooled RMSE exactly with the committed, hash-checked `one-value-quantized.json`, `two-value-quantized.json` or `white-baseline.json`. It checks all 40 dimension/seed-label/prefix-or-start conditions for each sampler; the recorded `candidate-fast-equivalence.json` and `candidate-white-equivalence.json` contain the successful check summaries. Four repeated FAST labels represent one sample source, not four independent atlases. The candidate evaluator and original baseline scripts share the pinned source, so metric agreement validates the integration and common protocol, not an independent proof of the underlying sampler or every individual sample.

`python -m unittest discover -s research/baked-hsn -p test_candidate_baseline_equivalence.py` verifies baseline comparison coverage, altered or held-out candidate conditions and rejection of modified source files. This is development harness preparation; no Phase 2 optimization, quality experiment on a new candidate, held-out root or scene is evaluated. Other filters, spectra, scene capture, bake and runtime remain separate checks.
