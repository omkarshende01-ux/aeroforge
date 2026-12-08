"""Summarize executed CalculiX Case B/C resultants and tip response."""

from __future__ import annotations

import json
from pathlib import Path

from m8_6_external_compare import analyze, parse_frd


def main() -> None:
    directory = Path("docs/validation/m8_6_external")
    summaries = []
    for case, filename in (("variable_stiffness_cantilever", "caseB_variable.frd"), ("conventional_wing_box_shell", "caseC_wingbox.frd")):
        result = analyze("axial", directory / filename)
        blocks = parse_frd(directory / filename)
        result.pop("comparisons", None)
        result["case"] = case
        result["reported_force_records"] = len(blocks.get("FORC", {}))
        result["comparison_status"] = "external_execution_and_equilibrium_recorded; no_mathematically_identical_AeroForge_production_model_for_direct_match"
        summaries.append(result)
    output = directory / "caseBC_execution_summary.json"
    output.write_text(json.dumps({"solver": {"name": "CalculiX CCX", "version": "2.24", "units": "mm-N-MPa"}, "cases": summaries}, indent=2) + "\n")
    print(output)
    print(json.dumps(summaries, indent=2))


if __name__ == "__main__":
    main()
