# Historical table disposition: Phase 1

This is a coverage audit, not a gate pass. Historical table families are identified from the pinned HSN reference repository at commit `2eaaf62332f1f8c8abe7c9c39ca74f821dfeaa45`, especially `results/spatial/tables.md`, `results/temporal/tables_*.md`, `results/gpu/`, and `results/steps/tables_steps.md`. Paths below without an HSN prefix refer to this research directory. Status applies only to the explicitly stated rows and columns, never automatically to all methods or all columns in the same table. Descriptive matched-quantization experiments with different kernels, averaging, samplers, or precision are not historical reproduction.

**Reproduced** means a same-protocol recorded numerical comparison exists for the stated cells. **Development subset only** means related development measurements or a restricted same-formula check exist but do not reproduce the complete historical family. **Missing** means no same-protocol numerical reproduction was identified in the current research tree. **Held out** means executing that part would consume the preregistered held-out seeds/scenes; it is deferred until configuration freeze, with exposure recorded. Where a family has more than one disposition, the row explicitly partitions it. Status does not imply independent replications, confidence intervals, or FAST parity.

## Single-frame spatial tables

| Original table / row family | Disposition | Evidence and limits |
| --- | --- | --- |
| A histogram/uniformity, eight-realization HSN and seeded PCG rows | Held out | `phase1-timing-gate.md` explains the eight seeded fields include reserved labels 5–8; `spectral-ensemble-dev.json` gives a four-field histogram diagnostic, not the original aggregate. |
| A other samplers | Missing | HSN `analysis/spatial/README.md` defines each original sampler and realization source; no complete historical A-table replay identified. Some seeded alternatives also need split review. |
| D1 low-frequency power | Reproduced subset | `spatial-d1-development.md` matches the fixed FAST row and verifies the original formula for four development HSN/white fields. The historical eight-realization HSN/white rows include held-out inputs; other samplers remain missing. |
| D2 FAST spatial row, eight columns | Reproduced | `fast-spatial-d2.md` checks the fixed FAST spatial atlas, original slice selection and all eight reported fields. Its slices are correlated views of one atlas. |
| D2 HSN/seeded white eight-realization rows | Held out | `spectral-ensemble-dev.json` and `verify_spectral_ensemble_original.py` verify original formulas on four development fields only; the historical eight-field numerical result remains reserved. |
| D2 other sampler rows | Missing | `spectral-shape-matched.md` is a different single-field/four-seed matched-quantization protocol; it is not an original-row replay. |
| E1 value-filter error, five filters | Development subset only | `one-value-quantized.md` and `filter-histories-notes.md` measure related fields with different quantization/temporal protocols. Original eight-realization HSN/seeded white entries include held-out inputs. |
| E2 threshold error, Gaussian σ=1, HSN/PCG/FAST spatial | Reproduced | `reproduce_spatial.py` and `spatial-reproduction.json` match the original four-realization 16-threshold pooled RMSE. Other E2 filters/methods are not established by that check. |
| E2 other filter/method cells | Missing | `reproduce_spatial.py` computes only σ=1 for three samplers; no original-protocol comparison for the remaining cells found. |
| E3 value-filter Gaussian width sweep | Development subset only | `filter-histories-notes.md` is a related matched-protocol grid rather than the historical width sweep. Original seeded HSN/white aggregate includes held-out inputs. |
| E4 threshold-filter Gaussian width sweep | Development subset only | `reproduce_spatial.py` reproduces the σ=1 HSN/PCG/FAST cells only; other widths and methods remain unverified. |
| F1 window means and offset classes | Development subset only | `invariant-audit.test.mjs` verifies aligned hierarchy guarantees on selected development inputs; it does not reproduce the original aligned/all-offset/worst-class RMSE table. Original seeded HSN/white aggregate includes held-out inputs. |
| F2 lattice/comb spectral power | Missing | `spectral-shape-matched.md` and `spectral-ensemble-dev.json` cover different statistics. Original seeded HSN/white aggregate includes held-out inputs. |
| G autocorrelation lags | Missing | The temporal F neighbour-drift metric in `spatial-over-time-reproduction.md` is a different quantity. Original seeded HSN/white aggregate includes held-out inputs. |
| HSN details: construction/guarantees and other reported details | Development subset only | `invariant-audit.test.mjs` and `check-assumptions.mjs` check selected algebraic guarantees; no claim that every historical detail is numerically reproduced. |

## Temporal and multidimensional tables

| Original table / row family | Disposition | Evidence and limits |
| --- | --- | --- |
| AB: 1-value prefix groups/slopes and per-integrand N=256 | Reproduced | `one-value-convergence-reproduction.md` matches HSN, PCG white and FAST group curves, slopes and per-integrand N=64/256. `ign-baseline.md`, `stbn-baseline.md`, `sobol-temporal-reference.md` additionally reproduce their stated per-integrand N=256 cells (Sobol also N=64). Other sampler curves and slopes remain unverified. |
| AB: 2-value prefix groups/slopes and integrands | Reproduced | `two-value-convergence-reproduction.md` reproduces the listed group curves, slopes and per-integrand N=64/256 for HSN, PCG white and FAST only. `ign-baseline.md`, `stbn-baseline.md`, `sobol-temporal-reference.md` additionally reproduce their stated N=256 per-integrand cells. Other methods and aggregate columns remain missing. |
| AB: 4-value groups/slopes and per-integrand N=64/256 | Reproduced subset | `four-value-convergence-reproduction.md` matches HSN, white and fixed FAST; other sampler rows remain missing. |
| C/H: 2- and 4-value L2 star discrepancy | Missing | `pair-dependence.md` reports joint occupancy and correlation, not L2 star discrepancy. |
| C/H: two-/four-value pair and joint correlation/chi-square | Development subset only | `pair-dependence.md` probes two dimensions, different 256-frame and spatial settings, and chi-square against joint uniformity; it is not the original C/H table or a conditional-independence test. Four-value projections and joint histogram remain missing. |
| D: scalar steady-state EMA α=.05/.1/.2 and filter matrix | Reproduced | `steady-ema-reproduction.md` matches HSN/PCG/FAST scalar group and per-integrand original raw values; other samplers are not covered. |
| D: two-/four-value steady-state EMA | Reproduced subset | `steady-ema-two-value-reproduction.md` and `steady-ema-four-reproduction.md` match HSN, white and fixed FAST raw cells; other sampler rows remain missing. |
| D: five-window box histories and spatial filters | Reproduced subset | `box-history-reproduction.md`, `box-history-two-reproduction.md` and `box-history-four-value-reproduction.md` match HSN, white and fixed FAST for one, two and four values; other sampler rows remain missing. |
| D: temporal stability flicker/fixed/total | Reproduced subset | `temporal-stability-reproduction.md` matches the original HSN, white and fixed FAST cells for one, two and four values; other sampler rows remain missing. |
| E: temporal spectra, raw value and threshold | Reproduced | `temporal-spectrum-reproduction.md`: six cells each for HSN, white and fixed FAST, 18 total; other original sampler rows remain missing. |
| F: frame-index threshold/value spatial spectra and temporal residuals, neighbour drift, mask correlation | Reproduced | `spatial-over-time-reproduction.md`: 54 cells for HSN, white and fixed FAST; other sampler rows remain missing. The protocol differs from the proposed Tier A frequency definition. |
| G: long-index 64-frame window errors and value diversity | Development subset only | `check-assumptions.mjs` and `invariant-audit.test.mjs` check selected integer-wrap properties; they do not reproduce window-error or diversity table. In particular 4×10⁹ is not the 2³² period. |
| X1: alternate 2-value construction prefix, filters, EMA and per-integrand ablation | Development subset only | `two-value-convergence-reproduction.md` covers the ordinary AB HSN/white/FAST rows, not the X1 alternate phase/bit-reversal ablation. |
| X3: one-, two-, and four-value step combinations | Missing | `steps.js` and initializer validation are implementation checks, not the original step-quality ablation table. |
| X4: A/B/HSN phase × one/two/four dimensions, prefix, box, EMA, filters and ratios | Development subset only | `temporal-x4-reproduction.md` reproduces 138 HSN and hash-phase cells; other X4 rows remain missing. `cprks-baseline.md` evaluates a seedable PCG-offset Weyl construction under a different matched-8-bit development protocol. |
| X5: HSN phase versus plain hash phase, 1/2 values | Development subset only | `cprks-baseline.md` and matched flat-field baselines are related but use different inputs and protocol; no same-condition X5 ratios verified. |

## Engine, cost and step-search families

| Original result family | Disposition | Evidence and limits |
| --- | --- | --- |
| Static SSR error, bias, temporal flicker and sampler variants | Development subset only | `ssr-reference-4096.md`, `ssr-candidate-interface.md`, `ssr-reference-device-binding.md`: corrected-clock exploratory HSN/FAST comparisons use a different reference and frame clock from the original. Earlier recorded adapter was separately queried; actual renderer device was not established. Other original variants are not reproduced. |
| VXGI error/flicker, static and disturbed performance | Held out | VXGI is a reserved scene under `evaluation-protocol.md`; do not inspect or rerun it before freeze. |
| SSR-only and full-scene FPS / isolated runtime | Development subset only | Existing throughput records use completed-frame methodology, but earlier captures did not bind recorded adapter to renderer device (`ssr-candidate-interface.md`). Changed hardware, clock and workload preclude historical numeric reproduction. |
| GPU bake/sensitivity and stationarity tables | Missing | `bake-timer-probe` is synthetic, not a bHSN baker or a historical bake reproduction; `check-assumptions.mjs` is not the GPU stationarity experiment. |
| Step search: 1-, 2-, 4-value candidate tables | Missing | HSN `results/steps/tables_steps.md` and `analysis/steps/README.md` identify the search tables; `steps.js` is not a rerun or a numerical reproduction. |
| Step search: supplementary held-out 2-value integrands | Held out | Explicitly labeled held-out in HSN `results/steps/tables_steps.md`; do not evaluate during development. |

The archived tables contain many more sampler-specific cells than these families. The status column must not be read as saying unmentioned cells are reproduced. For precise experiment provenance and known missing data use `observation-log.md`, `run-log.md`, and the source JSON; rows in those indexes are recorded conditions, not independent experimental invocations. No held-out scene or per-seed result was opened and no reserved seed was generated for this audit; the archive’s aggregate table headers and existing committed reproduction notes were used to classify row families.

Historical X1 bit-reversed pairing (`x1-reproduction.md`) and X5 phase-versus-hash (`temporal-x5-reproduction.md`) now reproduce their archived raw values. These fixed historical inputs do not establish matched-precision parity or held-out performance.

The historical G long-index table is reproduced for HSN, white and fixed FAST; see `temporal-g-reproduction.md`. These are fixed original inputs, not independent runs.

Historical spatial E2/E4 threshold filter sweeps reproduce 561 raw values for HSN, white and fixed FAST; see `spatial-threshold-sweep.md`. Other sampler rows remain unverified.

Historical F1/G spatial windows and autocorrelations reproduce 1,120 raw values for seed-free FAST, IGN, R2 and Bayer inputs; see `spatial-window-reproduction.md`. Seeded eight-field rows remain held out.

Historical temporal C two-value discrepancy and joint correlation reproduce 39 HSN/white/FAST cells; see `temporal-c-two-reproduction.md`. A joint-uniformity chi-square is not a conditional independence test.
