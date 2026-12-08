"""Run a bounded CalculiX comparison for the extracted AeroForge wingbox section.

The model is intentionally an independent physical shell-and-cap idealisation of
the extracted supported section.  It does not import AeroForge EI or GJ.  Loads
are the six-component starboard station wrenches exported by the matched load
fixture, expressed in the external (span, chord, normal) axes.
"""

from __future__ import annotations

import csv
import json
import math
import shutil
import subprocess
from pathlib import Path

from m8_6_external_compare import fit_rigid_section, parse_coordinates, parse_frd

ROOT = Path(__file__).resolve().parents[1]
DIRECTORY = ROOT / "docs" / "validation" / "m8_6_external"
SECTION_PATH = DIRECTORY / "matched_aeroforge_section.json"
LOAD_PATH = DIRECTORY / "matched_aeroforge_load_case.json"
MESHES = (6, 12)


def find_ccx() -> Path:
    configured = Path(r"C:\Tools\CalculiX\CalculiX-2.24.0-win-x64\bin\ccx.exe")
    if configured.exists():
        return configured
    discovered = shutil.which("ccx") or shutil.which("ccx.exe")
    if discovered:
        return Path(discovered)
    raise FileNotFoundError("CalculiX CCX 2.24 executable was not found in the configured location or PATH.")


def external_point(point_m: list[float], span_mm: float, centroid: list[float]) -> tuple[float, float, float]:
    """Map aircraft [chord, span, normal] section coordinates to [span,chord,normal]."""
    chord_mm = (point_m[0] - centroid[0]) * 1000.0
    normal_mm = (point_m[1] - centroid[1]) * 1000.0
    return span_mm, chord_mm, normal_mm


def section_corners(section: dict) -> list[tuple[float, float]]:
    walls = section["station"]["walls"]
    return [(wall["startM"][0], wall["startM"][1]) for wall in walls]


def solve_linear(matrix: list[list[float]], rhs: list[float]) -> list[float]:
    augmented = [row[:] + [value] for row, value in zip(matrix, rhs)]
    for column in range(len(rhs)):
        pivot = max(range(column, len(rhs)), key=lambda row: abs(augmented[row][column]))
        if abs(augmented[pivot][column]) < 1.0e-18:
            raise ValueError("Singular load distribution system")
        augmented[column], augmented[pivot] = augmented[pivot], augmented[column]
        scale = augmented[column][column]
        augmented[column] = [value / scale for value in augmented[column]]
        for row in range(len(rhs)):
            if row == column:
                continue
            factor = augmented[row][column]
            augmented[row] = [left - factor * right for left, right in zip(augmented[row], augmented[column])]
    return [augmented[index][-1] for index in range(len(rhs))]


def couple_forces(nodes: list[tuple[float, float, float]], moment: list[float]) -> list[list[float]]:
    """Return zero-resultant nodal forces whose moment about section centre is M."""
    # Four symmetric corner points allow simple, auditable force couples. The
    # factors are written by component so unequal chord/depth dimensions do not
    # distort the requested wrench.
    mean_y = sum(point[1] for point in nodes) / len(nodes)
    mean_z = sum(point[2] for point in nodes) / len(nodes)
    ys = [point[1] - mean_y for point in nodes]
    zs = [point[2] - mean_z for point in nodes]
    sum_y2 = sum(value * value for value in ys)
    sum_z2 = sum(value * value for value in zs)
    result = [[0.0, 0.0, 0.0] for _ in nodes]
    mx, my, mz = moment
    for index, (unused_x, original_y, original_z) in enumerate(nodes):
        y = original_y - mean_y
        z = original_z - mean_z
        result[index][1] += -0.5 * mx * z / sum_z2
        result[index][2] += 0.5 * mx * y / sum_y2
        result[index][0] += my * z / sum_z2
        result[index][0] += -mz * y / sum_y2
    return result


def station_wrench(load: dict, centroid: list[float]) -> tuple[list[float], list[float]]:
    force_air = load["forceN"]
    moment_air = load["momentNmAboutReference"]
    force = [force_air[1], force_air[0], force_air[2]]
    moment_reference = [moment_air[1] * 1000.0, moment_air[0] * 1000.0, moment_air[2] * 1000.0]
    section_position = [load["spanPositionM"] * 1000.0, centroid[0] * 1000.0, centroid[1] * 1000.0]
    couple = [
        moment_reference[0] - (section_position[1] * force[2] - section_position[2] * force[1]),
        moment_reference[1] - (section_position[2] * force[0] - section_position[0] * force[2]),
        moment_reference[2] - (section_position[0] * force[1] - section_position[1] * force[0]),
    ]
    return force, couple


def build_input(axial_elements: int, section: dict, loads: list[dict]) -> tuple[str, dict[int, tuple[float, float, float]], tuple[int, ...], tuple[int, ...]]:
    station = section["station"]
    centroid = station["section"]["centroidM"]
    corners = section_corners(section)
    lines = ["*HEADING", f"M8.6 matched AeroForge wingbox independent model, {axial_elements} longitudinal elements", "*NODE"]
    coordinates: dict[int, tuple[float, float, float]] = {}
    nodes_by_plane: list[tuple[int, ...]] = []
    for plane in range(axial_elements + 1):
        span_mm = 6000.0 * plane / axial_elements
        ids = []
        for corner_index, point in enumerate(corners):
            node = plane * 4 + corner_index + 1
            coordinates[node] = external_point(point, span_mm, centroid)
            ids.append(node)
            x, y, z = coordinates[node]
            lines.append(f"{node},{x:.9f},{y:.9f},{z:.9f}")
        nodes_by_plane.append(tuple(ids))

    lines.extend(["*ELEMENT,TYPE=S4R,ELSET=UPPER_SKIN", "*ELEMENT,TYPE=S4R,ELSET=REAR_WEB", "*ELEMENT,TYPE=S4R,ELSET=LOWER_SKIN", "*ELEMENT,TYPE=S4R,ELSET=FRONT_WEB"])
    element = 1
    shell_elements: dict[str, list[str]] = {"UPPER_SKIN": [], "REAR_WEB": [], "LOWER_SKIN": [], "FRONT_WEB": []}
    for plane in range(axial_elements):
        a = nodes_by_plane[plane]
        b = nodes_by_plane[plane + 1]
        for name, conn in (
            ("UPPER_SKIN", (a[0], b[0], b[1], a[1])),
            ("REAR_WEB", (a[1], b[1], b[2], a[2])),
            ("LOWER_SKIN", (a[2], b[2], b[3], a[3])),
            ("FRONT_WEB", (a[3], b[3], b[0], a[0])),
        ):
            shell_elements[name].append(f"{element},{','.join(str(node) for node in conn)}")
            element += 1
    lines = lines[: lines.index("*ELEMENT,TYPE=S4R,ELSET=UPPER_SKIN")]
    for name in shell_elements:
        lines.append(f"*ELEMENT,TYPE=S4R,ELSET={name}")
        lines.extend(shell_elements[name])

    cap_elements: dict[str, list[str]] = {}
    area_names = ("UPPER_FRONT_CAP", "UPPER_REAR_CAP", "LOWER_REAR_CAP", "LOWER_FRONT_CAP")
    for corner, name in enumerate(area_names):
        cap_elements[name] = []
        for plane in range(axial_elements):
            n1 = nodes_by_plane[plane][corner]
            n2 = nodes_by_plane[plane + 1][corner]
            cap_elements[name].append(f"{element},{n1},{n2}")
            element += 1
    for name, entries in cap_elements.items():
        lines.append(f"*ELEMENT,TYPE=B31,ELSET={name}")
        lines.extend(entries)

    lines.extend(["*MATERIAL,NAME=AERO_AL_M8_6", "*ELASTIC", "70000.,0.3"])
    thickness = {"UPPER_SKIN": 3.0, "LOWER_SKIN": 4.0, "REAR_WEB": 4.0, "FRONT_WEB": 4.0}
    for name, value in thickness.items():
        lines.extend([f"*SHELL SECTION,ELSET={name},MATERIAL=AERO_AL_M8_6", f"{value}"])
    member_areas = station["memberAreasM2"]
    for name, source in (("UPPER_FRONT_CAP", "upper-front-spar-cap"), ("UPPER_REAR_CAP", "upper-rear-spar-cap"), ("LOWER_REAR_CAP", "lower-rear-spar-cap"), ("LOWER_FRONT_CAP", "lower-front-spar-cap")):
        side = math.sqrt(member_areas[source]) * 1000.0
        lines.extend([f"*BEAM SECTION,SECTION=RECT,MATERIAL=AERO_AL_M8_6,ELSET={name}", f"{side:.9f},{side:.9f}", "0.,0.,1."])

    root_nodes = nodes_by_plane[0]
    tip_nodes = nodes_by_plane[-1]
    lines.extend(["*NSET,NSET=ROOT", ",".join(str(node) for node in root_nodes), "*NSET,NSET=TIP", ",".join(str(node) for node in tip_nodes)])
    lines.append("*BOUNDARY")
    lines.extend(f"{node},1,6" for node in root_nodes)
    lines.extend(["*STEP", "*STATIC", "*CLOAD"])
    for load, nodes in zip(loads, (root_nodes, tip_nodes)):
        force, moment = station_wrench(load, centroid)
        couple = couple_forces([coordinates[node] for node in nodes], moment)
        for node, pair in zip(nodes, couple):
            values = [force[index] / 4.0 + pair[index] for index in range(3)]
            for dof, value in enumerate(values, start=1):
                lines.append(f"{node},{dof},{value:.12f}")
    lines.extend(["*NODE FILE", "U,RF", "*NODE PRINT,NSET=TIP", "U", "*NODE PRINT,NSET=ROOT", "RF", "*EL FILE", "S,RF", "*END STEP", ""])
    return "\n".join(lines), coordinates, root_nodes, tip_nodes


def reaction(coordinates: dict[int, tuple[float, float, float]], forces: dict[int, list[float]], nodes: tuple[int, ...]) -> tuple[list[float], list[float]]:
    origin = [sum(coordinates[node][axis] for node in nodes) / len(nodes) for axis in range(3)]
    force = [sum(forces[node][axis] for node in nodes) for axis in range(3)]
    moment = [0.0, 0.0, 0.0]
    for node in nodes:
        r = [coordinates[node][axis] - origin[axis] for axis in range(3)]
        f = forces[node][:3]
        moment[0] += r[1] * f[2] - r[2] * f[1]
        moment[1] += r[2] * f[0] - r[0] * f[2]
        moment[2] += r[0] * f[1] - r[1] * f[0]
    return force, moment


def parse_dat_node_output(path: Path) -> tuple[dict[int, list[float]], dict[int, list[float]]]:
    displacements: dict[int, list[float]] = {}
    reactions: dict[int, list[float]] = {}
    section = ""
    for raw in path.read_text(errors="replace").splitlines():
        line = raw.strip()
        if "displacements" in line.lower():
            section = "u"
            continue
        if "reaction forces" in line.lower() or line.lower().startswith("forces "):
            section = "rf"
            continue
        parts = line.split()
        if section not in {"u", "rf"} or len(parts) < 4:
            continue
        try:
            node = int(parts[0])
            values = [float(value.replace("D", "E")) for value in parts[1:4]]
        except ValueError:
            continue
        if section == "u":
            displacements[node] = values
        else:
            reactions[node] = values
    return displacements, reactions


def analyze(mesh: int, ccx: Path, section: dict, load_case: dict) -> dict:
    loads = load_case["structural"]["starboard"]
    text, expected_coordinates, root_nodes, tip_nodes = build_input(mesh, section, loads)
    stem = DIRECTORY / f"caseC_matched_aeroforge_wingbox_{mesh}"
    stem.with_suffix(".inp").write_text(text)
    subprocess.run([str(ccx), stem.name], cwd=DIRECTORY, check=True, capture_output=True, text=True)
    frd = stem.with_suffix(".frd")
    blocks = parse_frd(frd)
    coordinates = parse_coordinates(frd)
    min_x = min(point[0] for point in coordinates.values())
    max_x = max(point[0] for point in coordinates.values())
    root = tuple(node for node, point in coordinates.items() if math.isclose(point[0], min_x))
    tip = tuple(node for node, point in coordinates.items() if math.isclose(point[0], max_x))
    fit = fit_rigid_section(coordinates, blocks["DISP"], tip)
    dat_displacements, dat_reactions = parse_dat_node_output(stem.with_suffix(".dat"))
    base_tip_nodes = tuple(tip_nodes)
    base_root_nodes = tuple(root_nodes)
    tip_translation = [sum(dat_displacements[node][axis] for node in base_tip_nodes) / len(base_tip_nodes) for axis in range(3)]
    base_root_coordinates = {node: expected_coordinates[node] for node in base_root_nodes}
    root_force, root_moment = reaction(base_root_coordinates, dat_reactions, base_root_nodes)
    production = load_case["productionBeam"]
    expected_translation = production["tipNode"]["displacementGlobalM"]
    expected_rotation = production["tipNode"]["rotationGlobalRad"]
    # Production aircraft axes [chord, span, normal] -> external [span,chord,normal].
    expected_external_translation = [expected_translation[1] * 1000.0, expected_translation[0] * 1000.0, expected_translation[2] * 1000.0]
    expected_external_rotation = [expected_rotation[1], expected_rotation[0], expected_rotation[2]]
    ext_rotation = fit["rotation_rad"]
    differences = {
        "tip_translation_relative_norm": math.dist(tip_translation, expected_external_translation) / max(math.dist(expected_external_translation, [0.0, 0.0, 0.0]), 1.0e-12),
        "tip_rotation_relative_norm": math.dist(ext_rotation, expected_external_rotation) / max(math.dist(expected_external_rotation, [0.0, 0.0, 0.0]), 1.0e-12),
    }
    return {"mesh_longitudinal_elements": mesh, "solver_output": frd.as_posix(), "raw_solver_dat": stem.with_suffix(".dat").as_posix(), "frd_expanded_output_nodes": len(tip), "base_root_nodes": list(base_root_nodes), "base_tip_nodes": list(base_tip_nodes), "tip_translation_mm": tip_translation, "tip_rotation_rad": ext_rotation, "rotation_fit": fit, "root_reaction_force_n": root_force, "root_reaction_moment_nmm_about_section_centroid": root_moment, "reference_production_tip_translation_mm": expected_external_translation, "reference_production_tip_rotation_rad": expected_external_rotation, "differences": differences, "stress_extraction": "pending: mixed S4R/B31 nodal stress records require element-integration-point filtering before nominal comparison", "extraction_notes": "FRD shell coordinates/displacements are expanded surface nodes; base-node U/RF are read from DAT NSET output."}


def main() -> None:
    section = json.loads(SECTION_PATH.read_text())
    load_case = json.loads(LOAD_PATH.read_text())
    ccx = find_ccx()
    meshes = [analyze(mesh, ccx, section, load_case) for mesh in MESHES]
    for previous, current in zip(meshes, meshes[1:]):
        previous_twist = previous["tip_rotation_rad"][0]
        current_twist = current["tip_rotation_rad"][0]
        current["mesh_successive_twist_change_relative"] = abs(current_twist - previous_twist) / max(abs(previous_twist), 1.0e-12)
    payload = {"solver": {"name": "CalculiX CCX", "version": "2.24", "executable": str(ccx), "units": "mm-N-MPa"}, "model": {"source_section": SECTION_PATH.as_posix(), "source_load_case": LOAD_PATH.as_posix(), "geometry": "four independent S4R walls plus B31 cap members; prismatic section at AeroForge span 3 m over 6 m external span", "idealization": "constant extracted section; production is variable-section beam, so this is a bounded matched physical section comparison"}, "acceptance_thresholds": {"global_response_relative": 0.05, "nominal_stress_relative": 0.10}, "meshes": meshes, "status": "limited_pending_stress_and_variable_section_effects"}
    (DIRECTORY / "caseC_matched_aeroforge_wingbox_comparison.json").write_text(json.dumps(payload, indent=2) + "\n")
    with (DIRECTORY / "caseC_matched_aeroforge_wingbox_comparison.csv").open("w", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["mesh", "tip_translation_relative_norm", "tip_rotation_relative_norm", "tip_twist_external_rad", "mesh_successive_twist_change_relative", "rotation_fit_max_residual_mm"])
        for item in meshes:
            writer.writerow([item["mesh_longitudinal_elements"], item["differences"]["tip_translation_relative_norm"], item["differences"]["tip_rotation_relative_norm"], item["tip_rotation_rad"][0], item.get("mesh_successive_twist_change_relative"), item["rotation_fit"]["max_residual_mm"]])
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
