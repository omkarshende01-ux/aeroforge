"""Generate independent M8.6 analytical reference values.

This script intentionally contains standalone equations instead of importing
or reproducing AeroForge section/beam assembly code. It writes a compact JSON
fixture consumed by the M8.6 verification tests and documentation.
"""

from __future__ import annotations

import json
import math
from pathlib import Path


def rectangle(width: float, height: float, x: float = 0.0, z: float = 0.0, density: float = 2700.0):
    area = width * height
    return {
        "area_m2": area,
        "centroid_m": [x, z],
        "ixx_m4": width * height**3 / 12,
        "izz_m4": height * width**3 / 12,
        "ixz_m4": 0.0,
        "mass_per_length_kg_m": density * area,
    }


def hollow_rectangle(outer_width: float, outer_height: float, inner_width: float, inner_height: float, x: float = 0.0, z: float = 0.0, density: float = 2700.0):
    outer = rectangle(outer_width, outer_height, x, z, density)
    inner = rectangle(inner_width, inner_height, x, z, density)
    return {
        "area_m2": outer["area_m2"] - inner["area_m2"],
        "centroid_m": [x, z],
        "ixx_m4": outer["ixx_m4"] - inner["ixx_m4"],
        "izz_m4": outer["izz_m4"] - inner["izz_m4"],
        "ixz_m4": 0.0,
        "mass_per_length_kg_m": density * (outer["area_m2"] - inner["area_m2"]),
    }


def circle(radius: float, density: float = 2700.0):
    area = math.pi * radius**2
    inertia = math.pi * radius**4 / 4
    return {"area_m2": area, "centroid_m": [0.0, 0.0], "ixx_m4": inertia, "izz_m4": inertia, "ixz_m4": 0.0, "mass_per_length_kg_m": density * area}


def annulus(outer_radius: float, inner_radius: float, density: float = 2700.0):
    area = math.pi * (outer_radius**2 - inner_radius**2)
    inertia = math.pi * (outer_radius**4 - inner_radius**4) / 4
    return {"area_m2": area, "centroid_m": [0.0, 0.0], "ixx_m4": inertia, "izz_m4": inertia, "ixz_m4": 0.0, "mass_per_length_kg_m": density * area}


def assembled_rectangles(items, youngs_moduli):
    area = sum(item["width"] * item["height"] for item in items)
    x = sum(item["width"] * item["height"] * item["x"] for item in items) / area
    z = sum(item["width"] * item["height"] * item["z"] for item in items) / area
    ixx = sum(item["width"] * item["height"]**3 / 12 + item["width"] * item["height"] * (item["z"] - z) ** 2 for item in items)
    izz = sum(item["height"] * item["width"]**3 / 12 + item["width"] * item["height"] * (item["x"] - x) ** 2 for item in items)
    ixz = sum(item["width"] * item["height"] * (item["x"] - x) * (item["z"] - z) for item in items)
    ea = sum(E * item["width"] * item["height"] for item, E in zip(items, youngs_moduli))
    k01 = sum(-E * item["width"] * item["height"] * (item["z"] - z) for item, E in zip(items, youngs_moduli))
    k02 = sum(E * item["width"] * item["height"] * (item["x"] - x) for item, E in zip(items, youngs_moduli))
    k11 = sum(E * (item["width"] * item["height"]**3 / 12 + item["width"] * item["height"] * (item["z"] - z) ** 2) for item, E in zip(items, youngs_moduli))
    k22 = sum(E * (item["height"] * item["width"]**3 / 12 + item["width"] * item["height"] * (item["x"] - x) ** 2) for item, E in zip(items, youngs_moduli))
    k12 = sum(-E * item["width"] * item["height"] * (item["x"] - x) * (item["z"] - z) for item, E in zip(items, youngs_moduli))
    return {"area_m2": area, "centroid_m": [x, z], "ixx_m4": ixx, "izz_m4": izz, "ixz_m4": ixz, "ea_n": ea, "elastic_neutral_axis_m": [x + k02 / ea, z - k01 / ea], "bending_about_x_nm2": k11 - k01**2 / ea, "bending_about_z_nm2": k22 - k02**2 / ea, "product_xz_nm2": -(k12 - k01 * k02 / ea)}


def beam_references(length: float, EA: float, EI: float, GJ: float):
    force = 1200.0
    load = 300.0
    moment = 850.0
    torque = 420.0
    return {
        "axial_end_force": {"force_n": force, "tip_displacement_m": force * length / EA, "root_reaction_n": -force},
        "tip_transverse_force": {"force_n": force, "tip_displacement_m": force * length**3 / (3 * EI), "tip_rotation_rad": force * length**2 / (2 * EI), "root_shear_n": -force, "root_moment_nm": -force * length},
        "uniform_load": {"load_n_per_m": load, "tip_displacement_m": load * length**4 / (8 * EI), "tip_rotation_rad": load * length**3 / (6 * EI), "root_shear_n": -load * length, "root_moment_nm": -load * length**2 / 2},
        "triangular_root_max_load": {"load_n_per_m": load, "tip_displacement_m": load * length**4 / (30 * EI), "tip_rotation_rad": load * length**3 / (24 * EI), "root_shear_n": -load * length / 2, "root_moment_nm": -load * length**2 / 6},
        "end_moment": {"moment_nm": moment, "tip_displacement_m": moment * length**2 / (2 * EI), "tip_rotation_rad": moment * length / EI, "root_moment_nm": -moment},
        "pure_torque": {"torque_nm": torque, "tip_twist_rad": torque * length / GJ, "root_torque_nm": -torque},
    }


def main():
    E = 70e9
    G = E / (2 * (1 + 0.3))
    # Width/height are median-line dimensions, matching the thin-wall input
    # convention used by the independent TypeScript comparison test.
    cell_width = 1.0
    cell_height = 0.5
    thickness = 0.003
    median_width = cell_width
    median_height = cell_height
    median_area = median_width * median_height
    perimeter_resistance = 2 * median_width / (G * thickness) + 2 * median_height / (G * thickness)
    references = {
        "model": "M8.6-independent-reference-v1",
        "units": "SI",
        "section_cases": {
            "solid_rectangle": rectangle(0.3, 0.2),
            "hollow_rectangle": hollow_rectangle(0.4, 0.3, 0.3, 0.2, 0.1, -0.05),
            "circle": circle(0.15),
            "annulus": annulus(0.2, 0.12),
            "asymmetric_mixed_rectangles": assembled_rectangles([
                {"width": 0.08, "height": 0.02, "x": -0.22, "z": 0.12},
                {"width": 0.04, "height": 0.16, "x": 0.18, "z": -0.03},
                {"width": 0.06, "height": 0.025, "x": 0.31, "z": 0.17},
            ], [70e9, 45e9, 70e9]),
            "single_cell_uniform": {"median_area_m2": median_area, "torsional_stiffness_nm2": 4 * median_area**2 / perimeter_resistance, "torsion_constant_m4": 4 * median_area**2 / (2 * median_width / thickness + 2 * median_height / thickness)},
        },
        "beam_cases": beam_references(6.0, 2.4e8, 1.8e6, 8.0e5),
        "buckling_case": {"youngs_modulus_pa": E, "poisson_ratio": 0.3, "coefficient": 4.0, "thickness_m": 0.003, "width_m": 0.5, "critical_stress_pa": 4 * math.pi**2 * E / (12 * (1 - 0.3**2)) * (0.003 / 0.5) ** 2},
        "tolerances": {"exact_relative": 1e-10, "beam_matched_relative": 0.01, "higher_fidelity_global_relative": 0.05, "nominal_stress_relative": 0.10, "equilibrium_normalized": 1e-8, "mesh_successive_relative": 0.01},
    }
    output = Path(__file__).resolve().parents[1] / "docs" / "validation" / "m8_6_analytical_reference.json"
    output.write_text(json.dumps(references, indent=2) + "\n", encoding="utf-8")
    print(output)


if __name__ == "__main__":
    main()
