// Evidence-based release status, separate from software capability flags.
// Update only after rerunning the fixed completion contract.
export const fullBandValidationStatus=Object.freeze({
 status:'failed_reference_validation',
 gammaMesh:'failed',timeConvergence:'not_demonstrated',kernelProjection:'source_bias_fixed_descendants_unvalidated',paperGraphReproduction:'not_passed',
 evidence:['research/gamma-validation.json','research/raw-epm-gamma-audit.json','research/completion-numerics.json','research/s16-bulk-comparison.json'],
 note:'N7/N9/N13 low-energy Gamma velocities differ strongly from direct EPM; source SOC/nonlocal and low-energy treatment remain unmatched. Computed outputs are diagnostics, not validated predictions.'
});
