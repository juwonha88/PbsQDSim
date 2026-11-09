"""Independent scalar checks for the research memo; not a simulation engine.

Run with Python 3 (standard library only). Output numbers are not paper presets.
Source IDs and assumptions are documented in the companion Korean memo.
"""
import json
import math

q = 1.602176634e-19  # S06, exact SI value
field = 4e8  # S02 Fig. 6 [V/m]
electron = 6.138e7 * math.exp(-((6.656e8 / field) ** 1.562))
hole = 4.181e8 * math.exp(-((1.181e9 / field) ** 1.244))
dead = 3.5 / field
width = 100e-9  # supplied worked example; NOT the original Fig. 7 geometry
gamma = 2e5 * 100  # S02, absorption [cm^-1] -> [m^-1]

out = {
    "coefficient_check_S02": {
        "field_V_per_m": field,
        "alpha_enabled_per_m": electron,
        "beta_enabled_per_m": hole,
        "dead_space_nm": dead * 1e9,
        "worked_example_width_nm_not_paper_geometry": width * 1e9,
        "electron_first_II_probability": -math.expm1(-electron * (width - dead)),
        "hole_first_II_probability": -math.expm1(-hole * (width - dead)),
    },
    "absorption_check_S02": {
        "assumptions": "single pass; constant absorption; no reflection/interference",
        "absorption_per_m": gamma,
        "e_folding_length_nm": 1e9 / gamma,
        "fraction_in_first_50nm": -math.expm1(-gamma * 50e-9),
        "fraction_in_first_100nm": -math.expm1(-gamma * 100e-9),
        "depth_for_95pct_nm": -math.log(0.05) / gamma * 1e9,
    },
    "current_unit_check_S06_S10": {
        "assumptions": "illustrative 1nA primary current, complete collection, planar weighting",
        "primary_A_not_measurement": 1e-9,
        "pairs_per_second": 1e-9 / q,
        "pair_charge_in_units_of_q": (1 - 0.37) + 0.37,
    },
    "identifiability_counterexample_own_derivation": {
        "scope": "local uniform field, zero dead space; illustration, NOT material constants",
        "width_m": width,
        "case_A": {"alpha_per_m": math.log(2) / width, "beta_per_m": 0.0,
                   "Me": math.exp(math.log(2)), "Mh": 1.0},
        "case_B": {"alpha_per_m": 0.5 / width, "beta_per_m": 0.5 / width,
                   "Me": 1 / (1 - 0.5), "Mh": 1 / (1 - 0.5)},
    },
}
assert abs(out["identifiability_counterexample_own_derivation"]["case_A"]["Me"] - 2) < 1e-14
assert out["identifiability_counterexample_own_derivation"]["case_B"]["Me"] == 2
print(json.dumps(out, ensure_ascii=False, indent=2))
