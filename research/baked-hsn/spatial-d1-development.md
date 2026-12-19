# Historical spatial D1: development subset and FAST row

`python research/baked-hsn/spatial_d1_development.py HSN_CHECKOUT` reproduces the original value-field low-frequency D1 formula on four development fields each for HSN and PCG white, and all eight fixed FAST spatial-atlas slices. It hashes the pinned original spatial code, helper, atlas and results archive. It calls the original `fields`, `power`, `radius` and cutoff definitions and checks the independently written measurement formula against the original calculation for every requested sampler/cutoff; the maximum difference is zero. Only FAST is compared to the historical eight-field archive: all four low fractions and four ideal-white normalizers match within `1e-12` relative tolerance.

For HSN and PCG, `fields(..., count=4)` explicitly selects only historical spatial seed labels 1–4, a 256² domain at origin (1024,1024), using original 24-bit outputs. The historical eight-field rows include labels 5–8 and therefore cannot be regenerated or treated as reproduced under the current held-out split. The four-field subset is not compared to those eight-field archive cells. FAST uses 128² native-period fields from spatial atlas slices 0, 4, …, 28, with 8-bit bin-center samples; these are correlated slices of one fixed atlas. Mixing four and eight fields and different precisions limits direct quality inference.

For each sampler, subtract each field's mean, average their 2D DFT power spectra, and divide the power in `0 < radial frequency < cutoff` by total non-DC power. The D1 ratio further divides by the ideal white fraction, the number of selected bins over `(N²−1)`. These are value spectra, not thresholded-mask spectra. The published table uses cutoffs 1/32, 1/16, 1/8 and 1/4 cycles per pixel.

| Sampler | 1/32 | 1/16 | 1/8 | 1/4 |
| --- | ---: | ---: | ---: | ---: |
| HSN, 4 development fields | 0.028965 | 0.066607 | 0.188037 | 0.453832 |
| PCG white, 4 development fields | 0.951507 | 0.976734 | 0.986560 | 0.993144 |
| FAST spatial, 8 fixed slices | 0.000236 | 0.000342 | 0.001088 | 0.029661 |

These are descriptive aggregate ratios rather than independent scene or atlas replications, and do not establish FAST parity, short-history error or the complete D1 table. `python -m unittest discover -s research/baked-hsn -p test_spatial_d1_development.py` checks synthetic band selection and normalization, zero-power rejection, reported formula agreement and subset status. The main command checks the original formula and the permitted FAST archive cells on recomputation.
