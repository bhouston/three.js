# Candidate low-frequency spectrum interface

`candidate_spectra.py` uses the same sampler plug-in contract and validation as [the development flat-field evaluator](candidate-flatfield.md). It requires pinned committed `scalar-spectrum.json` and `development-spectra.json`; their normalized SHA-256 hashes are checked before use. The optional HSN check compares every scalar and threshold observation exactly with those recorded development baselines.

```text
python research/baked-hsn/candidate_spectra.py HSN_CHECKOUT research/baked-hsn/candidate_hsn_plugin.py --check-hsn
python research/baked-hsn/candidate_spectra.py HSN_CHECKOUT MY_PLUGIN.py
```

Both metrics sample scalar dimension 1 at 128², map values to 8-bit bin centers, use an unwindowed periodic DFT, exclude DC, and average the 128 bins at `0 < radial frequency < 0.05` cycles/pixel. The older scalar script uses an inclusive boundary `<= 0.05`; no integer FFT bin lies exactly at 6.4 so both select the same set. A zero measured low-band power is represented as JSON `null` dB (negative infinity); this avoids emitting invalid JSON. The two protocols differ:

- **Scalar value:** the white reference is the theoretical variance of an 8-bit uniform bin-center distribution. The 32 measurements pair roots 1–4 with starts 0/8/16/24 respectively and measure eight successive frames per pair, matching `scalar-spectrum.json`.
- **Threshold:** the binary integrand is `u < 0.5`. Its white reference is the empirical mean low-band power of four PCG salt seeds at the same frame from the pinned `development-spectra.json`. Four HSN roots are crossed with frames 0/1/7/100, matching that dataset. These white salt seeds are a separate namespace, and frame observations are correlated.

`candidate-hsn-spectra.json` records all 32 scalar and 16 threshold HSN results, which exactly matched their respective committed sources. The test `python -m unittest discover -s research/baked-hsn -p test_candidate_spectra.py` checks the band on known sinusoids, zero-power handling, invalid values, and recorded coverage. Plug-in source hashes do not capture transitive provenance; candidates must validate their own dependencies. Neither spectrum proves parity, a complete Tier A result or correctness for other thresholds, warps, frames, scenes or held-out roots. No Phase 2 experiments or held-out inputs are included.
