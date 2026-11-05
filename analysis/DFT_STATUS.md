# Actual DFT preparation

## Confirmed client constraints
- Calculate the whole 7 nm cuboctahedral PbS QD; do not silently replace it with a slab or small cluster.
- Compare OLA, 1,2-ethanedithiol (EDT) and FPA-S surface electronic states.
- Client identifies the relevant defect category as oxidized surface. `질문 답.png` is a slide showing Pb-O assignments after 72 h air exposure for OLA and little visible change for FPA-S. Oxide species/amount/coordinates cannot be extracted uniquely from that slide.
- Client reports that 365 nm UV opens the FPA-S S–S ring.
- The opened ligand's protonation, charge and Pb–S connectivity are not yet specified.
- Surface termination, ligand coverage, precise atomic coordinates and defect identity remain unspecified.

## Engine
- Official CP2K source: https://github.com/cp2k/cp2k, support/v2025.2, checkout c3a8adfec55aed817436b8b681645390fd0dd801.
- Portable executable: third-party Cygwin build https://github.com/brhr-iwao/CP2K_for_Windows/releases/tag/0.0.250920.
- Executable reports CP2K 2025.2, revision git:3158929. This is not claimed to be built from our separate source checkout.
- Downloaded archive SHA256: BCAAA293A14D263D833C7918BF6B49C47A76E2F70503CF037C76E6F68152BCD3.
- Original executable has no extension; an identical .exe copy enables direct PowerShell launch.
- No global PATH modification, system installation or remote hosting required.

## Verification
`cp2k_smoke.inp` is a water PBE ENERGY calculation in a periodic 12 Å cell, solely for testing executable/library/data operation. It is not a PbS model, a converged scientific benchmark or evidence about traps.
Run log: `tmp/cp2k-smoke/output.log`.

## Pending before scientific model construction
Obtain atomic structure or explicit construction rules (diameter definition, lattice parameter, facet termination, stoichiometry), ligand count/placement and charge/spin. Specify the opened FPA-S binding configuration and the defect to compare. Then count atoms/basis functions and estimate resources for the whole QD. The current 16 GB PC is not certified sufficient for production calculations. Numerical convergence, relativistic/SOC treatment and level alignment must be chosen and validated before interpreting near-gap states.

The older React quantum-transport panel remains illustrative. The separate structure application now connects to a loopback CP2K service, supports optimize -> electronic analysis, and has a portable Windows runtime package. See DFT_PIPELINE_COMPLETE.md. No production PbS DFT result has been generated; actual end-to-end engine verification used water, explicitly identified as such.
