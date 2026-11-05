# PbS avalanche validation contract

Status: source-text and original-page visual audit complete for supplement PDF pp9,10,14,15,37,38 at 216 dpi; Fig6b raster digitization and overlay QA complete. This document is for development validation, not a product feature. Only the two authorized source directories and new `fresh_sim` artifacts are evidence.

## Targets and evidence classification

| Target | Source | Observable | Valid validation class |
|---|---|---|---|
| Supplementary Fig.6b | supplement PDF p14, printed p13 | electron-initiated Mn(V), hole-initiated Mp(V) | digitized measured curves; calibration plus genuinely withheld voltages possible |
| Supplementary Fig.6a | same page | dark/light current densities in selective devices | current-to-M extraction only if baseline, subtraction and injection details are fixed |
| Supplementary Table1 | supplement PDF pp9–10, printed pp8–9 | scalar CQD/ZnO alpha,beta values | reported simulation inputs, not a complete field-dependent coefficient law |
| Supplementary Fig.17 | supplement PDF p37, printed p36 | ligand-dependent dark/light J(V), linear main plot/log insets | current-density validation requiring transport/contact/photogeneration model |
| Supplementary Table4 | supplement PDF p38, printed p37 | VBR,dark and nominal field per ligand | independently extractable threshold/geometry arithmetic check, not avalanche-curve prediction |

Mn/Mp are not the same observable as the per-hopping microscopic multiplication M in main Fig.3d, overall device current gain in Fig.4c, or an EQE ratio. Different labels are mandatory.

## Fig.6 experimental definition and conditions

The p14 text describes carrier-initiated devices made by adding an insulating oleic-acid-capped CQD layer to block extraction of uninitiated carriers. Mn/Mp are described as the ratio of multiplied current to photocurrent derived from the J–V characteristics. The text states electron multiplication starts above approximately 12 V, hole multiplication above approximately 17 V; at 25 V Mn reaches 39 and Mp is approximately 3.

The figure caption says 940 nm illumination (24 microW); the body says a calibrated 940 nm source and optical intensity 24 microW/cm². The conflict is retained and must not be silently converted into an area or photon generation rate.

Not specified sufficiently in the located section:

- the exact numerical baseline photocurrent as a function of voltage and subtraction procedure;
- insulating layer thickness, complete selective-device layer order and electrical width;
- quantitative injection purity or residual opposite-carrier contamination;
- actual field profile across each selective device and voltage partition at contacts/blocking layer;
- measurement error bars, raw repeated measurements, numerical Mn/Mp table;
- whether electron/hole curves share exactly the same effective multiplication width.

The Fig6a inset visually labels Glass/ITO → CQD-OA → CQD-PDT → Au, with no ZnO layer labeled. This selective-device schematic differs from the nominal ordinary-device architecture ITO(75 nm)/ZnO(30 nm)/CQD(585 nm)/Au(50 nm), given supplement PDF p3. Setting W=585 nm for the selective devices is a **conditional modeling assumption**, not a fully reported fact about their added blocking layers.

## Coefficient extraction and circularity

Supplement PDF p15 says electron and hole impact-ionization coefficients were calculated using Mn and Mp based on Okuto–Crowell and Chynoweth models and earlier literature/Atlas manual. It does not give the full algebra, field-dependent prefactors, characteristic fields, exponents, temperature parameters or complete Atlas command deck in that paragraph.

Thus:

1. Taking digitized Mn,Mp, inverting them to alpha,beta under a local uniform-field model, and forwarding the same equations back to Mn,Mp is **inverse self-consistency only**.
2. Fitting A/Ecrit/m to a training voltage subset and evaluating untouched voltages is **conditional model calibration plus holdout**. It is useful, but does not prove the physical origin or independently measure alpha,beta.
3. Predicting Mn,Mp from independently measured/material parameters, known geometry and boundary conditions with no use of these target curves would be **independent forward prediction**. Currently necessary inputs are incomplete.
4. Table1 scalar alpha,beta were extracted from experimental results according to Note1 and Fig6 discussion. Evaluating a model with them against the same measured curves is not automatically independent prediction.

Fitting may use both carrier curves jointly, but validation voltage blocks must be withheld from **both**. Choosing hyperparameters, model variants or bounds after seeing the holdout creates leakage. At most label those results exploratory unless another untouched set remains.

## ATLAS forward model boundary

Supplement PDF p9 Note1 identifies a two-dimensional Poisson+electron/hole continuity solution with Fermi–Dirac statistics, modified geminate Onsager recombination, Poole–Frenkel mobility, a nonlocal treatment of generation/recombination, band-to-band tunnelling, trap-assisted tunnelling and Selberherr impact ionization. It specifies 0.5 nm ordinary mesh and 0.36 nm near the CQD/ZnO interface at 580–590 nm.

Table1 explicitly says unspecified parameters use Atlas defaults. The following remain needed for an exact reimplementation: Atlas version and full deck, dimensional geometry, contacts/work functions and boundary conditions, doping and incomplete-ionization settings, permittivity and effective DOS, recombination/binding/dissociation and Poole–Frenkel parameters, trap distribution and tunnelling settings, complete Selberherr law parameters, optical generation profile, and selective-device blocking-layer details. Some could be elsewhere in the sources; do not invent values to fill the contract.

The mobility table is printed in m²/(V·s): CQD electron=0.04, hole=0.008, ZnO electron=60, hole=10. Main mobility measurements elsewhere use cm²/(V·s). Preserve printed units and flag the discrepancy rather than silently reinterpreting table numbers.

Table1 reported alpha,beta [cm⁻¹]: CQD 6.23e6/2.71e5, ZnO 1.25e6/3.2e3. These are not a complete generalized-Chynoweth parameter set.

## Fig.17 and threshold checks

Fig17 uses current density, not M. Its caption distinguishes dark (black) and 940 nm illuminated traces: EthaneDT red, PropaneDT yellow, PentaneDT blue, OctaneDT cyan. Main plot is linear with log-scale insets. Curves carry signed current; extracting log magnitude requires restoring sign and mA/cm² units. No active area should be invented to convert into amperes.

Table4 values:

| Ligand | VBR,dark (V) | field (kV/cm) | VBR,light (V) | PL threshold (V) |
|---|---:|---:|---:|---:|
| EthaneDT | 17.8 | 304.3 | 12.7 | 13 |
| PropaneDT | 25.2 | 431 | 21.3 | 21 |
| PentaneDT | 32.3 | 552 | 25.2 | 24.5 |
| OctaneDT | 45.1 | 771 | 38 | 38.5 |

Reported fields closely equal VBR,dark / 585 nm. This is an arithmetic consistency check on nominal average field, not evidence that the local actual field is uniform. It is a useful small independently verifiable source-data test.

## Digitization contract

Completed fixture: `digitized/supplement_fig6b_v1.csv`, with calibration, source/raster/CSV hashes and selection rules in `digitized/supplement_fig6b_v1.json`. Original PDF p14 was visually reviewed; overlay `digitized/supplement_fig6b_v1_overlay.png` confirms the extracted centers follow cyan Mn and red Mp. Axes are linear: x0=1002 px, x25=1547 px, M0 at y714 px, M40 at y306 px on the fixed 1786×2526 raster (3×, 216 dpi). Sampling is 10–24.5 V at 0.5 V increments plus 24.9 V. Five-column strips use fixed RGB predicates and median accepted y; no model or fitted interpolation is used. Excluded legend rectangle is x<1300 and y<375; the plot region extends to y307 so high-voltage Mn is preserved. The immutable CSV has 31 rows. Versioned replacement is required for a calibration correction.

Graph-pixel uncertainty is not experimental statistical uncertainty. A point-wise pixel sensitivity envelope does not include model discrepancy, systematic plotting errors or uncertainty from the photocurrent normalization. Report all separately.


### Fixed first benchmark split

- Vertical sensitivity: ±2 px = ±0.1960784314 in M; horizontal sensitivity: ±2 px = ±0.0917431193 V. These are sensitivity ranges, not fitted observational sigmas.
- Inverse-eligible requires **both** Mn−1 and Mp−1 to exceed the two-y-pixel sensitivity. This admits 20.0–24.9 V and excludes all lower sampled voltages.
- Calibration is 20,20.5,21,21.5,22 V (5 paired observations). Holdout is 23,23.5,24,24.5,24.9 V (5 paired observations). 22.5 V is a reserved buffer. This was fixed before optimizer evaluation.
- The last raster sample at **24.9 V** is Mn=39.0196078431 and Mp=3.0392156863. Do not relabel it as the text statement at exactly 25 V.
- At most six generalized coefficient parameters are candidates for the first local-model calibration. With only five training voltage pairs and uncertain effective width, parameter uniqueness is not established by finding a small residual. Report bounds, active boundaries, multi-start spread and sensitivity/identifiability limits.
- The first run tests whether a conditional uniform-field generalized-coefficient model can extrapolate the held-out part of these curves. It is not exact Atlas reproduction, independently measured PbS coefficients, or proof of impact-ionization origin.

Original-page visual QA also confirmed the m²/(V·s) mobility units and Atlas-default footnote in Table1, the Mn/Mp-derived alpha/beta statement on p15, Fig17 current-density/log-inset definitions on p37, and Table4 threshold numbers on p38. No silent source-text correction was needed.
