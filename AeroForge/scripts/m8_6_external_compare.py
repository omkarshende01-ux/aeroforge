"""Parse CalculiX FRD beam output and compare Case A with independent references."""

from __future__ import annotations

import argparse
import csv
import json
import math
import re
from pathlib import Path

FLOAT = re.compile(r"[-+]?\d\.\d+E[-+]?\d{3}")
TIP_NODES = (56, 57, 58, 59)
ROOT_NODES = (8, 9, 10, 11)


def parse_frd(path: Path) -> dict[str, dict[int, list[float]]]:
    blocks: dict[str, dict[int, list[float]]] = {}
    block = ""
    for line in path.read_text(errors="replace").splitlines():
        if line.startswith(" -4"):
            block = line[4:].split()[0]
            blocks.setdefault(block, {})
        elif line.startswith(" -1") and block in {"DISP", "FORC", "STRESS"}:
            try:
                node = int(line[3:13])
                values = [float(value) for value in FLOAT.findall(line[13:])]
            except ValueError:
                continue
            if values:
                blocks[block][node] = values
    return blocks


def parse_coordinates(path: Path) -> dict[int, tuple[float, float, float]]:
    coordinates: dict[int, tuple[float, float, float]] = {}
    in_geometry = False
    for line in path.read_text(errors="replace").splitlines():
        if line.startswith("    2C"):
            in_geometry = True
            continue
        if in_geometry and line.startswith(" -3"):
            break
        if in_geometry and line.startswith(" -1"):
            try:
                node = int(line[3:13])
                values = [float(value) for value in FLOAT.findall(line[13:])]
            except ValueError:
                continue
            if len(values) >= 3:
                coordinates[node] = (values[0], values[1], values[2])
    return coordinates


def mean_vector(records: dict[int, list[float]], nodes: tuple[int, ...]) -> list[float]:
    return [sum(records[node][axis] for node in nodes) / len(nodes) for axis in range(3)]


def vector_sum(records: dict[int, list[float]], nodes: tuple[int, ...]) -> list[float]:
    return [sum(records[node][axis] for node in nodes) for axis in range(3)]


def _solve_linear(matrix: list[list[float]], rhs: list[float]) -> list[float]:
    augmented = [row[:] + [value] for row, value in zip(matrix, rhs)]
    for column in range(len(rhs)):
        pivot = max(range(column, len(rhs)), key=lambda row: abs(augmented[row][column]))
        if abs(augmented[pivot][column]) <= 1.0e-18:
            raise ValueError("Rigid-section fit is rank deficient.")
        augmented[column], augmented[pivot] = augmented[pivot], augmented[column]
        scale = augmented[column][column]
        augmented[column] = [value / scale for value in augmented[column]]
        for row in range(len(rhs)):
            if row == column:
                continue
            factor = augmented[row][column]
            augmented[row] = [left - factor * right for left, right in zip(augmented[row], augmented[column])]
    return [augmented[row][-1] for row in range(len(rhs))]


def fit_rigid_section(coordinates: dict[int, tuple[float, float, float]], displacements: dict[int, list[float]], nodes: tuple[int, ...]) -> dict[str, object]:
    reference = [sum(coordinates[node][axis] for node in nodes) / len(nodes) for axis in range(3)]
    rows: list[list[float]] = []
    values: list[float] = []
    for node in nodes:
        rx, ry, rz = [coordinates[node][axis] - reference[axis] for axis in range(3)]
        ux, uy, uz = displacements[node][:3]
        rows.extend([
            [1.0, 0.0, 0.0, 0.0, rz, -ry],
            [0.0, 1.0, 0.0, -rz, 0.0, rx],
            [0.0, 0.0, 1.0, ry, -rx, 0.0],
        ])
        values.extend([ux, uy, uz])
    normal = [[sum(row[i] * row[j] for row in rows) for j in range(6)] for i in range(6)]
    projected = [sum(row[i] * value for row, value in zip(rows, values)) for i in range(6)]
    solution = _solve_linear(normal, projected)
    residuals = []
    for row, value in zip(rows, values):
        residuals.append(sum(coefficient * unknown for coefficient, unknown in zip(row, solution)) - value)
    return {"translation_mm": solution[:3], "rotation_rad": solution[3:], "max_residual_mm": max(abs(value) for value in residuals), "rms_residual_mm": math.sqrt(sum(value * value for value in residuals) / len(residuals)), "node_count": len(nodes)}


def reference(case: str) -> dict[str, float | list[float]]:
    E = 70000.0
    nu = 0.3
    length = 6000.0
    width = 200.0
    height = 100.0
    area = width * height
    iy = height * width**3 / 12.0
    iz = width * height**3 / 12.0
    shear_modulus = E / (2.0 * (1.0 + nu))
    # Saint-Venant rectangular-section approximation, a >= b.
    a, b = width, height
    torsion_constant = a * b**3 * (1.0 / 3.0 - 0.21 * b / a * (1.0 - b**4 / (12.0 * a**4)))
    load = 1000.0 if case == "axial" else 1200.0 if case == "transverse" else 420000.0
    if case == "axial":
        return {"tip_d1": load * length / (E * area), "tip_d3": 0.0, "root_f1": -load, "nominal_sxx_mpa": load / area}
    if case == "transverse":
        return {
            "tip_d1": 0.0,
            "tip_d3": load * length**3 / (3.0 * E * iy),
            "root_f3": -load,
            "tip_rotation": load * length**2 / (2.0 * E * iy),
            "nominal_sxx_mpa": load * (length - 5000.0) * 100.0 / iy,
        }
    if case == "torque":
        return {"tip_d1": 0.0, "tip_d3": 0.0, "root_m1": -load, "tip_twist": load * length / (shear_modulus * torsion_constant), "nominal_sxx_mpa": 0.0}
    return {
        "tip_d1": 0.0,
        "tip_d3": -load * length**2 / (2.0 * E * iy),
        "root_m2": -load,
        "tip_rotation": load * length / (E * iy),
        "nominal_sxx_mpa": load * 100.0 / iy,
    }


def analyze(case: str, frd: Path) -> dict[str, object]:
    blocks = parse_frd(frd)
    coordinates = parse_coordinates(frd)
    if coordinates:
        min_x = min(point[0] for point in coordinates.values())
        max_x = max(point[0] for point in coordinates.values())
        root_nodes = tuple(node for node, point in coordinates.items() if math.isclose(point[0], min_x))
        tip_nodes = tuple(node for node, point in coordinates.items() if math.isclose(point[0], max_x))
    else:
        root_nodes, tip_nodes = ROOT_NODES, TIP_NODES
    disp = mean_vector(blocks["DISP"], tip_nodes)
    rotation_fit = fit_rigid_section(coordinates, blocks["DISP"], tip_nodes) if coordinates and all(node in blocks["DISP"] for node in tip_nodes) and len(tip_nodes) >= 3 else None
    root_force = vector_sum(blocks["FORC"], root_nodes)
    mid_nodes = tuple(node for node, point in coordinates.items() if math.isclose(point[0], 5000.0))
    nominal_sxx = max(abs(blocks["STRESS"][node][0]) for node in mid_nodes if node in blocks["STRESS"]) if mid_nodes else None
    ref = reference(case)
    root_coordinates = {
        8: (0.0, -50.0, -100.0),
        9: (0.0, 50.0, -100.0),
        10: (0.0, 50.0, 100.0),
        11: (0.0, -50.0, 100.0),
    }
    root_moment = [0.0, 0.0, 0.0]
    for node in root_nodes:
        x, y, z = coordinates.get(node, root_coordinates.get(node, (0.0, 0.0, 0.0)))
        fx, fy, fz = blocks["FORC"][node]
        root_moment[0] += y * fz - z * fy
        root_moment[1] += z * fx - x * fz
        root_moment[2] += x * fy - y * fx
    actual = {
        "tip_d1": disp[0],
        "tip_d3": disp[2],
        "root_f1": root_force[0],
        "root_f3": root_force[2],
        "root_m1": root_moment[0],
        "root_m2": root_moment[1],
        "nominal_sxx_mpa": nominal_sxx,
    }
    if rotation_fit:
        rotation = rotation_fit["rotation_rad"]
        if case == "torque":
            actual["tip_twist"] = abs(rotation[0])
        elif case in {"transverse", "end_moment"}:
            actual["tip_rotation"] = abs(rotation[1])
    comparisons = []
    for name, expected in ref.items():
        actual_value = actual.get(name)
        if actual_value is None:
            comparisons.append({"quantity": name, "reference": expected, "external": None, "absolute_difference": None, "relative_difference": None, "status": "pending_external_rotation_or_twist_output", "acceptance": "pending"})
            continue
        abs_diff = abs(actual_value - expected)
        if abs(expected) <= 1.0e-12:
            acceptance = "pass" if abs_diff <= 1.0e-8 else "fail"
            comparisons.append({"quantity": name, "reference": expected, "external": actual_value, "absolute_difference": abs_diff, "relative_difference": None, "status": "measured_absolute", "acceptance": acceptance})
        else:
            rel_diff = abs_diff / abs(expected)
            threshold = 0.10 if name == "nominal_sxx_mpa" else 0.05
            acceptance = "pass" if rel_diff <= threshold else "fail"
            comparisons.append({"quantity": name, "reference": expected, "external": actual_value, "absolute_difference": abs_diff, "relative_difference": rel_diff, "status": "measured", "acceptance": acceptance, "acceptance_threshold": threshold})
    return {"case": case, "solver_output": str(frd), "root_nodes": list(root_nodes), "tip_nodes": list(tip_nodes), "tip_displacement_mm": disp, "tip_rigid_section_fit": rotation_fit, "root_force_N": root_force, "root_moment_Nmm": root_moment, "comparisons": comparisons}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--directory", type=Path, default=Path("docs/validation/m8_6_external"))
    parser.add_argument("--output", type=Path, default=Path("docs/validation/m8_6_external/caseA_comparison.json"))
    args = parser.parse_args()
    cases = {"axial": "caseA_axial", "transverse": "caseA_transverse", "torque": "caseA_torque", "end_moment": "caseA_end_moment"}
    results = []
    for case, stem in cases.items():
        results.append(analyze(case, args.directory / f"{stem}.frd"))
    payload = {
        "solver": {"name": "CalculiX CCX", "version": "2.24", "executable": "C:\\Tools\\CalculiX\\CalculiX-2.24.0-win-x64\\bin\\ccx.exe", "units": "mm-N-MPa"},
        "acceptance_thresholds": {"global_response_relative": 0.05, "nominal_stress_relative": 0.10},
        "cases": results,
    }
    args.output.write_text(json.dumps(payload, indent=2) + "\n")
    csv_path = args.output.with_suffix(".csv")
    with csv_path.open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=["case", "quantity", "reference", "external", "absolute_difference", "relative_difference", "status", "acceptance", "acceptance_threshold"])
        writer.writeheader()
        for result in results:
            for row in result["comparisons"]:
                writer.writerow({"case": result["case"], **row})
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
