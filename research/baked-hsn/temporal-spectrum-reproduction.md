# Historical temporal-spectrum reproduction

This development-only check reproduces the three HSN, PCG white, and FAST rows in the archived temporal analysis, section E, from the pinned HSN checkout. Run:

```sh
python research/baked-hsn/temporal_spectrum_reproduction.py /path/to/houston-stratified-noise
```

The script checks hashes of the original sampler, FAST spatiotemporal atlas, and archived raw data. It recreates each signal at a 64×64 pixel grid for 256 frames, removes each pixel's temporal mean, averages periodograms across pixels, and normalizes their sum over the 128 non-DC bins. It measures the share in bins 1–15 (<1/16 cycles/frame), bins 1–7 (<1/32), and the weighted pass of an infinite EMA with α=0.1. It evaluates raw sample values and the indicator `u < 0.3`. All 18 individual values for HSN, white, and FAST match the historical raw JSON with worst relative difference 6.7×10⁻¹⁶. The original HSN call uses historical root seed 0, which maps to **effective per-dimension seed 1**; the other results use the original PCG salt 0 and a single deterministic FAST atlas. Root seed 0 is a supplementary historical probe, not one of the numbered root-seed development trials. The [evaluation protocol](evaluation-protocol.md) distinguishes root and dimension seed namespaces.

For the raw value signal, HSN effective development seeds 1–4 give mean low-frequency share below 1/16 of 0.0170279 (range 0.0170193–0.0170386) and mean EMA pass of 0.00862598 (range 0.00862443–0.00862841). For the threshold, the corresponding means are 0.0175359 (range 0.0175330–0.0175398) and 0.00818800 (range 0.00818642–0.00818950). The narrow observed ranges are descriptive, not confidence intervals; these realizations use the same 64×64 pixels and temporal sequence design. Historical single-realization values for white and FAST are recorded in the JSON, without claiming independent atlas realizations.

This checks one historical temporal metric family, not the entire Phase 1 table or the short-history reset metric. It preserves the original quantization and playback, which differ between the procedural samplers and the FAST atlas, and should not be used as a same-quantization parity comparison. It is a temporal-frequency measure, not spatial low-frequency suppression. It cannot establish scene quality or a Phase 1 gate pass.
