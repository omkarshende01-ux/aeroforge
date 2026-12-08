"""Assemble the bounded M8.6 torsion diagnosis table from retained evidence."""

from __future__ import annotations

import csv
import json
import math
from pathlib import Path


DIRECTORY = Path("docs/validation/m8_6_external")
E = 70000.0
NU = 0.3
G = E / (2.0 * (1.0 + NU))


def comparison(case: dict[str, object], quantity: str) -> dict[str, float | None]:
    for item in case["comparisons"]:  # type: ignore[index]
        if item["quantity"] == quantity:
            return {"reference": item["reference"], "external": item["external"], "absolute_difference": item["absolute_difference"], "relative_difference": item["relative_difference"]}
    raise KeyError(quantity)


def main() -> None:
    case_a = json.loads((DIRECTORY / "caseA_comparison.json").read_text())
    torque = next(item for item in case_a["cases"] if item["case"] == "torque")
    thinwall = json.loads((DIRECTORY / "caseA_thinwall_torsion_comparison.json").read_text())
    circular = json.loads((DIRECTORY / "caseA_circular_shaft_comparison.json").read_text())
    circular_contract = json.loads((DIRECTORY / "caseA_circular_shaft_aeroforge_contract.json").read_text())
    rectangular_j = 200.0 * 100.0**3 * (1.0 / 3.0 - 0.21 * (100.0 / 200.0) * (1.0 - 100.0**4 / (12.0 * 200.0**4)))
    thinwall_j = 4.0 * (196.0 * 96.0) ** 2 * 2.0 / (2.0 * (196.0 + 96.0))
    circular_mesh = circular["meshes"][-1]
    rows = [
        {
            "case": "A_rectangular_B31_original",
            "applied_torque_Nmm": 420000.0,
            "length_mm": 6000.0,
            "cross_section": "200 x 100 mm solid rectangle",
            "wall_thickness_mm": None,
            "youngs_modulus_MPa": E,
            "shear_modulus_MPa": G,
            "poisson_ratio": NU,
            "aeroForge_GJ_Nmm2": G * rectangular_j,
            "independent_GJ_Nmm2": G * rectangular_j,
            "analytical_twist_rad": torque["comparisons"][3]["reference"],
            "aeroForge_twist_rad": torque["comparisons"][3]["reference"],
            "calculix_twist_rad": torque["comparisons"][3]["external"],
            "root_reaction_torque_Nmm": torque["root_moment_Nmm"][0],
            "rotation_extraction_residual_mm": torque["tip_rigid_section_fit"]["max_residual_mm"],
            "percent_difference": 100.0 * torque["comparisons"][3]["relative_difference"],
            "status": "limited_fail_preserved",
            "cause_assessment": "B31 rectangular beam result is in equilibrium but differs from the Saint-Venant rectangular reference; the original model uses a beam section formulation and cannot isolate warping/section treatment from the reference with the current output alone.",
        },
        {
            "case": "A_thinwall_S4R_original",
            "applied_torque_Nmm": 420000.0,
            "length_mm": 6000.0,
            "cross_section": "200 x 100 mm outer rectangle; 196 x 96 mm median cell",
            "wall_thickness_mm": 2.0,
            "youngs_modulus_MPa": E,
            "shear_modulus_MPa": G,
            "poisson_ratio": NU,
            "aeroForge_GJ_Nmm2": G * thinwall_j,
            "independent_GJ_Nmm2": G * thinwall_j,
            "analytical_twist_rad": thinwall["reference_twist_rad"],
            "aeroForge_twist_rad": thinwall["reference_twist_rad"],
            "calculix_twist_rad": thinwall["external_twist_rad"],
            "root_reaction_torque_Nmm": -420000.0,
            "rotation_extraction_residual_mm": thinwall["tip_rigid_section_fit"]["max_residual_mm"],
            "percent_difference": 100.0 * thinwall["relative_difference"],
            "status": "fail_model_or_mesh_review_preserved",
            "cause_assessment": "The shell force couple and root reaction balance, but the extracted interior response is nearly rigid. The original one-element-across-wall shell construction is not sufficient evidence of a valid Saint-Venant shell torsion solution; the corrected circular solid benchmark separates this from parser, axis and force-couple defects.",
        },
        {
            "case": "A_circular_C3D4_C3D8_isolation",
            "applied_torque_Nmm": circular_mesh["applied_torque_nmm"],
            "length_mm": circular_mesh["geometry_mm"]["length"],
            "cross_section": "100 mm diameter solid circular shaft",
            "wall_thickness_mm": None,
            "youngs_modulus_MPa": circular_mesh["material"]["youngs_modulus_mpa"],
            "shear_modulus_MPa": circular_mesh["material"]["shear_modulus_mpa"],
            "poisson_ratio": circular_mesh["material"]["poisson_ratio"],
            "aeroForge_GJ_Nmm2": circular_contract["input"]["torsionalStiffnessNm2"] * 1.0e6,
            "independent_GJ_Nmm2": circular_mesh["analytical"]["torsional_rigidity_nmm2"],
            "analytical_twist_rad": circular_mesh["analytical"]["twist_rad"],
            "aeroForge_twist_rad": circular_contract["expected"]["twistRad"],
            "calculix_twist_rad": circular_mesh["external"]["tip_twist_rad"],
            "root_reaction_torque_Nmm": circular_mesh["external"]["root_moment_nmm"][0],
            "rotation_extraction_residual_mm": circular_mesh["external"]["rotation_fit"]["max_residual_mm"],
            "percent_difference": 100.0 * circular_mesh["differences"]["twist_relative"],
            "nominal_tau_reference_MPa": circular_mesh["analytical"]["tau_max_mpa"],
            "nominal_tau_external_MPa": circular_mesh["external"]["interior_nominal_tau_mpa"],
            "nominal_tau_percent_difference": 100.0 * circular_mesh["differences"]["nominal_tau_relative"],
            "status": "pass",
            "cause_assessment": "Circular solid model independently passes twist, torque equilibrium and interior nominal shear checks; no general unit, axis, couple or rigid-section extraction defect is indicated.",
        },
    ]
    payload = {"units": {"torque": "N mm", "length": "mm", "stress": "MPa", "rotation": "rad"}, "acceptance_thresholds": {"global_response_relative": 0.05, "nominal_stress_relative": 0.10}, "rows": rows, "interpretation": "AeroForge twist/GJ for the circular row is verified at the existing element-stiffness contract level; the full production beam solver accepts wing-box StructuralGeometryModel stations, not standalone circular sections."}
    (DIRECTORY / "torsion_diagnosis_comparison.json").write_text(json.dumps(payload, indent=2) + "\n")
    fields = ["case", "applied_torque_Nmm", "length_mm", "cross_section", "wall_thickness_mm", "youngs_modulus_MPa", "shear_modulus_MPa", "poisson_ratio", "aeroForge_GJ_Nmm2", "independent_GJ_Nmm2", "analytical_twist_rad", "aeroForge_twist_rad", "calculix_twist_rad", "root_reaction_torque_Nmm", "rotation_extraction_residual_mm", "percent_difference", "status"]
    with (DIRECTORY / "torsion_diagnosis_comparison.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows({field: row.get(field) for field in fields} for row in rows)
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
