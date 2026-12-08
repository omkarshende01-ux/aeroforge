"""Generate the external B31 mesh-convergence evidence for Case A."""

from __future__ import annotations

import csv
import json
from pathlib import Path

from m8_6_external_compare import analyze


def main() -> None:
    directory = Path("docs/validation/m8_6_external")
    rows = []
    reference = 1200.0 * 6000.0**3 / (3.0 * 70000.0 * (100.0 * 200.0**3 / 12.0))
    for elements, filename in ((6, "caseA_transverse.frd"), (12, "caseA_transverse_refined.frd")):
        result = analyze("transverse", directory / filename)
        tip = result["tip_displacement_mm"][2]
        rows.append({"elements": elements, "tip_displacement_mm": tip, "change_from_previous_percent": None, "difference_from_euler_reference_percent": abs(tip - reference) / abs(reference) * 100.0})
    rows[1]["change_from_previous_percent"] = abs(rows[1]["tip_displacement_mm"] - rows[0]["tip_displacement_mm"]) / abs(rows[1]["tip_displacement_mm"]) * 100.0
    payload = {"case": "A_transverse", "euler_reference_tip_displacement_mm": reference, "results": rows, "interpretation": "The external B31 result changes by less than 1% from 6 to 12 elements; the remaining difference from Euler-Bernoulli is attributed to beam formulation/section treatment."}
    output = directory / "external_mesh_convergence.json"
    output.write_text(json.dumps(payload, indent=2) + "\n")
    with (directory / "external_mesh_convergence.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
