"""Compare the supplemental closed thin-wall torsion shell model with Bredt--Batho."""

from __future__ import annotations

import json
from pathlib import Path

from m8_6_external_compare import analyze, parse_coordinates, parse_frd, fit_rigid_section


def main() -> None:
    directory = Path("docs/validation/m8_6_external")
    frd = directory / "caseA_thinwall_torsion.frd"
    coordinates = parse_coordinates(frd)
    blocks = parse_frd(frd)
    min_x = min(point[0] for point in coordinates.values())
    max_x = max(point[0] for point in coordinates.values())
    root_nodes = tuple(node for node, point in coordinates.items() if point[0] == min_x)
    tip_nodes = tuple(node for node, point in coordinates.items() if point[0] == max_x)
    fit = fit_rigid_section(coordinates, blocks["DISP"], tip_nodes)
    E = 70000.0
    G = E / (2 * (1 + 0.3))
    length = 6000.0
    torque = 420000.0
    median_area = 196.0 * 96.0
    median_perimeter = 2 * (196.0 + 96.0)
    torsion_constant = 4 * median_area**2 * 2.0 / median_perimeter
    reference_twist = torque * length / (G * torsion_constant)
    actual_twist = abs(fit["rotation_rad"][0])
    relative_difference = abs(actual_twist - reference_twist) / reference_twist
    result = {"case": "supplemental_thinwall_torsion", "geometry_mm": {"outer_width": 200, "outer_depth": 100, "wall_thickness": 2, "median_area": median_area}, "tip_rigid_section_fit": fit, "reference_twist_rad": reference_twist, "external_twist_rad": actual_twist, "absolute_difference_rad": abs(actual_twist - reference_twist), "relative_difference": relative_difference, "acceptance_threshold": 0.05, "root_nodes": list(root_nodes), "tip_nodes": list(tip_nodes), "status": "pass" if relative_difference <= 0.05 else "fail_model_or_mesh_review"}
    output = directory / "caseA_thinwall_torsion_comparison.json"
    output.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
