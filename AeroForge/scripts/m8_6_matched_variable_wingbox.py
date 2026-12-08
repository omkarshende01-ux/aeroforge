"""Compare CalculiX against AeroForge's supported variable-section wingbox."""

from __future__ import annotations

import csv
import json
import math
import subprocess
from pathlib import Path

from m8_6_external_compare import fit_rigid_section, parse_coordinates, parse_frd
from m8_6_matched_wingbox import couple_forces, find_ccx, external_point, parse_dat_node_output, station_wrench

ROOT = Path(__file__).resolve().parents[1]
DIRECTORY = ROOT / "docs" / "validation" / "m8_6_external"
SECTIONS = DIRECTORY / "default_aeroforge_sections.json"
LOADS = DIRECTORY / "matched_aeroforge_load_case.json"
MESHES = (6, 12)


def interpolate(a: list[float], b: list[float], t: float) -> list[float]:
    return [left + (right - left) * t for left, right in zip(a, b)]


def section_at(sections: list[dict], span: float) -> tuple[list[list[float]], list[float]]:
    t = span / 6.0
    if t <= 0.5:
        left, right, local = sections[0], sections[1], t * 2.0
    else:
        left, right, local = sections[1], sections[2], (t - 0.5) * 2.0
    corners = [interpolate(w1["startM"], w2["startM"], local) for w1, w2 in zip(left["walls"], right["walls"])]
    centroid = interpolate(left["section"]["centroidM"], right["section"]["centroidM"], local)
    return corners, centroid


def build_input(elements: int, sections: list[dict], loads: list[dict]) -> tuple[str, dict[int, tuple[float, float, float]], tuple[int, ...], tuple[int, ...]]:
    lines = ["*HEADING", f"M8.6 matched variable AeroForge wingbox, {elements} longitudinal elements", "*NODE"]
    coordinates: dict[int, tuple[float, float, float]] = {}
    planes: list[tuple[int, ...]] = []
    centroids: list[list[float]] = []
    for plane in range(elements + 1):
        span = 6.0 * plane / elements
        corners, centroid = section_at(sections, span)
        centroids.append(centroid)
        ids = []
        for index, point in enumerate(corners):
            node = plane * 4 + index + 1
            coordinates[node] = external_point(point, span * 1000.0, centroid)
            ids.append(node)
            lines.append(f"{node},{coordinates[node][0]:.9f},{coordinates[node][1]:.9f},{coordinates[node][2]:.9f}")
        planes.append(tuple(ids))
    shell_groups = {"UPPER_SKIN": [], "REAR_WEB": [], "LOWER_SKIN": [], "FRONT_WEB": []}
    element = 1
    for plane in range(elements):
        a, b = planes[plane], planes[plane + 1]
        for name, conn in (("UPPER_SKIN", (a[0], b[0], b[1], a[1])), ("REAR_WEB", (a[1], b[1], b[2], a[2])), ("LOWER_SKIN", (a[2], b[2], b[3], a[3])), ("FRONT_WEB", (a[3], b[3], b[0], a[0]))):
            shell_groups[name].append(f"{element},{','.join(str(node) for node in conn)}")
            element += 1
    for name, entries in shell_groups.items():
        lines.extend([f"*ELEMENT,TYPE=S4R,ELSET={name}", *entries])
    cap_groups = {"UPPER_FRONT_CAP": [], "UPPER_REAR_CAP": [], "LOWER_REAR_CAP": [], "LOWER_FRONT_CAP": []}
    for corner, name in enumerate(cap_groups):
        for plane in range(elements):
            cap_groups[name].append(f"{element},{planes[plane][corner]},{planes[plane + 1][corner]}")
            element += 1
    for name, entries in cap_groups.items():
        lines.extend([f"*ELEMENT,TYPE=B31,ELSET={name}", *entries])
    lines.extend(["*MATERIAL,NAME=AERO_AL_M8_6", "*ELASTIC", "70000.,0.3"])
    for name, thickness in (("UPPER_SKIN", 3.0), ("LOWER_SKIN", 4.0), ("REAR_WEB", 4.0), ("FRONT_WEB", 4.0)):
        lines.extend([f"*SHELL SECTION,ELSET={name},MATERIAL=AERO_AL_M8_6", str(thickness)])
    area = sections[1]["memberAreasM2"]
    for name, source in (("UPPER_FRONT_CAP", "upper-front-spar-cap"), ("UPPER_REAR_CAP", "upper-rear-spar-cap"), ("LOWER_REAR_CAP", "lower-rear-spar-cap"), ("LOWER_FRONT_CAP", "lower-front-spar-cap")):
        side = math.sqrt(area[source]) * 1000.0
        lines.extend([f"*BEAM SECTION,SECTION=RECT,MATERIAL=AERO_AL_M8_6,ELSET={name}", f"{side:.9f},{side:.9f}", "0.,0.,1."])
    root, tip = planes[0], planes[-1]
    lines.extend(["*NSET,NSET=ROOT", ",".join(map(str, root)), "*NSET,NSET=TIP", ",".join(map(str, tip)), "*BOUNDARY", *[f"{node},1,6" for node in root], "*STEP", "*STATIC", "*CLOAD"])
    for load, nodes, centroid in ((loads[0], root, centroids[0]), (loads[1], tip, centroids[-1])):
        force, moment = station_wrench(load, centroid)
        couples = couple_forces([coordinates[node] for node in nodes], moment)
        for node, couple in zip(nodes, couples):
            for dof, value in enumerate([force[index] / 4.0 + couple[index] for index in range(3)], 1):
                lines.append(f"{node},{dof},{value:.12f}")
    lines.extend(["*NODE FILE", "U,RF", "*NODE PRINT,NSET=TIP", "U", "*NODE PRINT,NSET=ROOT", "RF", "*EL FILE", "S,RF", "*END STEP", ""])
    return "\n".join(lines), coordinates, root, tip


def analyze(elements: int, ccx: Path, sections: list[dict], load_case: dict) -> dict:
    text, expected, root_nodes, tip_nodes = build_input(elements, sections, load_case["structural"]["starboard"])
    stem = DIRECTORY / f"caseB_matched_variable_wingbox_{elements}"
    stem.with_suffix(".inp").write_text(text)
    subprocess.run([str(ccx), stem.name], cwd=DIRECTORY, check=True, capture_output=True, text=True)
    frd = stem.with_suffix(".frd")
    blocks, coordinates = parse_frd(frd), parse_coordinates(frd)
    expanded_tip = tuple(node for node, point in coordinates.items() if point[0] > 5900.0)
    fit = fit_rigid_section(coordinates, blocks["DISP"], expanded_tip)
    displacements, reactions = parse_dat_node_output(stem.with_suffix(".dat"))
    translation = [sum(displacements[node][axis] for node in tip_nodes) / len(tip_nodes) for axis in range(3)]
    production = load_case["productionBeam"]["tipNode"]
    reference_translation = [production["displacementGlobalM"][1] * 1000.0, production["displacementGlobalM"][0] * 1000.0, production["displacementGlobalM"][2] * 1000.0]
    reference_rotation = [production["rotationGlobalRad"][1], production["rotationGlobalRad"][0], production["rotationGlobalRad"][2]]
    return {"mesh_longitudinal_elements": elements, "solver_output": frd.as_posix(), "raw_solver_dat": stem.with_suffix(".dat").as_posix(), "tip_translation_mm": translation, "tip_rotation_rad": fit["rotation_rad"], "rotation_fit": fit, "reference_production_tip_translation_mm": reference_translation, "reference_production_tip_rotation_rad": reference_rotation, "differences": {"tip_translation_relative_norm": math.dist(translation, reference_translation) / max(math.dist(reference_translation, [0, 0, 0]), 1e-12), "tip_rotation_relative_norm": math.dist(fit["rotation_rad"], reference_rotation) / max(math.dist(reference_rotation, [0, 0, 0]), 1e-12)}, "root_rf_base_nodes_n": [sum(reactions[node][axis] for node in root_nodes) for axis in range(3)], "status": "limited_pending_nominal_stress_extraction"}


def main() -> None:
    sections = json.loads(SECTIONS.read_text())["stations"]
    load_case = json.loads(LOADS.read_text())
    ccx = find_ccx()
    meshes = [analyze(mesh, ccx, sections, load_case) for mesh in MESHES]
    for previous, current in zip(meshes, meshes[1:]):
        current["mesh_successive_twist_change_relative"] = abs(current["tip_rotation_rad"][0] - previous["tip_rotation_rad"][0]) / max(abs(previous["tip_rotation_rad"][0]), 1e-12)
    payload = {"solver": {"name": "CalculiX CCX", "version": "2.24", "executable": str(ccx), "units": "mm-N-MPa"}, "model": {"source_sections": SECTIONS.as_posix(), "source_load_case": LOADS.as_posix(), "geometry": "independently constructed four-wall S4R box with B31 caps; root/mid/tip physical section geometry varies with the supported AeroForge stations", "load_application": "root and tip six-component station wrenches; root fixed; no EI/GJ imported"}, "acceptance_thresholds": {"global_response_relative": 0.05, "nominal_stress_relative": 0.10}, "meshes": meshes, "status": "limited_pending_nominal_stress_extraction_and_reference_axis_review"}
    (DIRECTORY / "caseB_matched_variable_wingbox_comparison.json").write_text(json.dumps(payload, indent=2) + "\n")
    with (DIRECTORY / "caseB_matched_variable_wingbox_comparison.csv").open("w", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["mesh", "tip_translation_relative_norm", "tip_rotation_relative_norm", "tip_twist_external_rad", "mesh_successive_twist_change_relative", "rotation_fit_max_residual_mm"])
        for item in meshes:
            writer.writerow([item["mesh_longitudinal_elements"], item["differences"]["tip_translation_relative_norm"], item["differences"]["tip_rotation_relative_norm"], item["tip_rotation_rad"][0], item.get("mesh_successive_twist_change_relative"), item["rotation_fit"]["max_residual_mm"]])
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
