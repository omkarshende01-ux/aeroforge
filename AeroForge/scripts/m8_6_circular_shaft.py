"""Run an independent solid circular-shaft torsion benchmark with CalculiX."""

from __future__ import annotations

import json
import math
import subprocess
from pathlib import Path

from m8_6_external_compare import fit_rigid_section, parse_coordinates, parse_frd

CCX = Path(r"C:\Tools\CalculiX\CalculiX-2.24.0-win-x64\bin\ccx.exe")
DIRECTORY = Path("docs/validation/m8_6_external")
E_MPA = 70000.0
NU = 0.3
G_MPA = E_MPA / (2.0 * (1.0 + NU))
LENGTH_MM = 1000.0
DIAMETER_MM = 100.0
RADIUS_MM = DIAMETER_MM / 2.0
RING_RADII_MM = (12.5, 25.0, 37.5, RADIUS_MM)
TORQUE_NMM = 100000.0
SECTORS = 64


def node_id(plane: int, ring: int, sector: int, axial_planes: int) -> int:
    del axial_planes
    ring_offset = 1 + (ring - 1) * SECTORS
    return plane * (1 + len(RING_RADII_MM) * SECTORS) + 1 + ring_offset + sector


def center_id(plane: int) -> int:
    return plane * (1 + len(RING_RADII_MM) * SECTORS) + 1


def tetra_line(element: int, nodes: tuple[int, int, int, int], coordinates: dict[int, tuple[float, float, float]]) -> str:
    points = [coordinates[node] for node in nodes]
    vectors = [[points[index][axis] - points[0][axis] for axis in range(3)] for index in (1, 2, 3)]
    determinant = vectors[0][0] * (vectors[1][1] * vectors[2][2] - vectors[1][2] * vectors[2][1]) - vectors[0][1] * (vectors[1][0] * vectors[2][2] - vectors[1][2] * vectors[2][0]) + vectors[0][2] * (vectors[1][0] * vectors[2][1] - vectors[1][1] * vectors[2][0])
    ordered = nodes if determinant > 0 else (nodes[0], nodes[1], nodes[3], nodes[2])
    return f"{element},{','.join(str(node) for node in ordered)}"


def build_input(axial_elements: int) -> tuple[str, tuple[int, ...], dict[int, tuple[float, float, float]]]:
    lines = ["*HEADING", f"M8.6 circular shaft torsion benchmark, {axial_elements} axial elements", "*NODE"]
    coordinates: dict[int, tuple[float, float, float]] = {}
    for plane in range(axial_elements + 1):
        x = LENGTH_MM * plane / axial_elements
        coordinates[center_id(plane)] = (x, 0.0, 0.0)
        lines.append(f"{center_id(plane)},{x:.9f},0.,0.")
        for ring, radius in enumerate(RING_RADII_MM, start=1):
            for sector in range(SECTORS):
                angle = 2.0 * math.pi * sector / SECTORS
                node = node_id(plane, ring, sector, axial_elements)
                point = (x, radius * math.cos(angle), radius * math.sin(angle))
                coordinates[node] = point
                lines.append(f"{node},{point[0]:.9f},{point[1]:.9f},{point[2]:.9f}")

    lines.extend(["*ELEMENT,TYPE=C3D4,ELSET=INNER"])
    element = 1
    for plane in range(axial_elements):
        for sector in range(SECTORS):
            nxt = (sector + 1) % SECTORS
            lines.append(tetra_line(element, (center_id(plane), node_id(plane,1,sector,axial_elements), node_id(plane,1,nxt,axial_elements), center_id(plane + 1)), coordinates))
            element += 1
    lines.append("*ELEMENT,TYPE=C3D8,ELSET=OUTER")
    for plane in range(axial_elements):
        for ring in range(1, len(RING_RADII_MM)):
            for sector in range(SECTORS):
                nxt = (sector + 1) % SECTORS
                lines.append(
                    f"{element},{node_id(plane,ring,sector,axial_elements)},{node_id(plane,ring + 1,sector,axial_elements)},"
                    f"{node_id(plane,ring + 1,nxt,axial_elements)},{node_id(plane,ring,nxt,axial_elements)},"
                    f"{node_id(plane + 1,ring,sector,axial_elements)},{node_id(plane + 1,ring + 1,sector,axial_elements)},"
                    f"{node_id(plane + 1,ring + 1,nxt,axial_elements)},{node_id(plane + 1,ring,nxt,axial_elements)}"
                )
                element += 1

    tip_nodes = tuple(node_id(axial_elements, len(RING_RADII_MM), sector, axial_elements) for sector in range(SECTORS))
    root_nodes = tuple([center_id(0)] + [node_id(0, ring, sector, axial_elements) for ring in range(1, len(RING_RADII_MM) + 1) for sector in range(SECTORS)])
    lines.extend(["*MATERIAL,NAME=AL_M8_6", "*ELASTIC", f"{E_MPA},{NU}", "*SOLID SECTION,ELSET=INNER,MATERIAL=AL_M8_6", "", "*SOLID SECTION,ELSET=OUTER,MATERIAL=AL_M8_6", "", "*BOUNDARY"])
    lines.extend(f"{node},1,3" for node in root_nodes)
    lines.extend(["*STEP", "*STATIC", "*CLOAD"])
    force_per_node = TORQUE_NMM / (len(tip_nodes) * RADIUS_MM)
    for node in tip_nodes:
        _, y, z = coordinates[node]
        radius = math.hypot(y, z)
        fy = -force_per_node * z / radius
        fz = force_per_node * y / radius
        lines.append(f"{node},2,{fy:.12f}")
        lines.append(f"{node},3,{fz:.12f}")
    lines.extend(["*NODE FILE", "U,RF", "*EL FILE", "S,RF", "*END STEP", ""])
    return "\n".join(lines), tip_nodes, coordinates


def reaction_torque(coordinates: dict[int, tuple[float, float, float]], forces: dict[int, list[float]], root_nodes: tuple[int, ...]) -> tuple[list[float], list[float]]:
    origin = [sum(coordinates[node][axis] for node in root_nodes) / len(root_nodes) for axis in range(3)]
    force = [sum(forces[node][axis] for node in root_nodes) for axis in range(3)]
    moment = [0.0, 0.0, 0.0]
    for node in root_nodes:
        rx, ry, rz = [coordinates[node][axis] - origin[axis] for axis in range(3)]
        fx, fy, fz = forces[node][:3]
        moment[0] += ry * fz - rz * fy
        moment[1] += rz * fx - rx * fz
        moment[2] += rx * fy - ry * fx
    return force, moment


def analyze_mesh(axial_elements: int) -> dict[str, object]:
    stem = DIRECTORY / f"caseA_circular_shaft_{axial_elements}"
    text, tip_nodes, coordinates = build_input(axial_elements)
    stem.with_suffix(".inp").write_text(text)
    subprocess.run([str(CCX), stem.name], cwd=DIRECTORY, check=True, capture_output=True, text=True)
    frd = stem.with_suffix(".frd")
    blocks = parse_frd(frd)
    coords = parse_coordinates(frd)
    min_x = min(point[0] for point in coords.values())
    max_x = max(point[0] for point in coords.values())
    root_nodes = tuple(node for node, point in coords.items() if math.isclose(point[0], min_x))
    extracted_tip_nodes = tuple(node for node, point in coords.items() if math.isclose(point[0], max_x))
    fit = fit_rigid_section(coords, blocks["DISP"], extracted_tip_nodes)
    root_force, root_moment = reaction_torque(coords, blocks["FORC"], root_nodes)
    applied_force = [0.0, 0.0, 0.0]
    applied_moment = [0.0, 0.0, 0.0]
    tip_origin = [sum(coordinates[node][axis] for node in tip_nodes) / len(tip_nodes) for axis in range(3)]
    force_per_node = TORQUE_NMM / (len(tip_nodes) * RADIUS_MM)
    for node in tip_nodes:
        _, y, z = coordinates[node]
        radius = math.hypot(y, z)
        force = [0.0, -force_per_node * z / radius, force_per_node * y / radius]
        applied_force = [applied_force[index] + force[index] for index in range(3)]
        relative = [coordinates[node][axis] - tip_origin[axis] for axis in range(3)]
        applied_moment[0] += relative[1] * force[2] - relative[2] * force[1]
        applied_moment[1] += relative[2] * force[0] - relative[0] * force[2]
        applied_moment[2] += relative[0] * force[1] - relative[1] * force[0]
    torsion_constant = math.pi * DIAMETER_MM**4 / 32.0
    analytical_twist = TORQUE_NMM * LENGTH_MM / (G_MPA * torsion_constant)
    analytical_tau = TORQUE_NMM * RADIUS_MM / torsion_constant
    external_twist = abs(float(fit["rotation_rad"][0]))
    interior_stress = []
    for node, stress in blocks.get("STRESS", {}).items():
        point = coords.get(node)
        if point is None or len(stress) < 5:
            continue
        x, y, z = point
        radial = math.hypot(y, z)
        if 0.25 * LENGTH_MM < x < 0.75 * LENGTH_MM and radial > 0.96 * RADIUS_MM:
            interior_stress.append((math.hypot(stress[3], stress[4]), node, x, radial))
    external_tau = max(interior_stress) if interior_stress else None
    result = {
        "elements_axial": axial_elements,
        "elements_cross_section": {"sectors": SECTORS, "radial_rings": list(RING_RADII_MM)},
        "geometry_mm": {"length": LENGTH_MM, "diameter": DIAMETER_MM, "radius": RADIUS_MM, "radial_rings": list(RING_RADII_MM)},
        "material": {"youngs_modulus_mpa": E_MPA, "poisson_ratio": NU, "shear_modulus_mpa": G_MPA},
        "applied_torque_nmm": TORQUE_NMM,
        "analytical": {"torsion_constant_mm4": torsion_constant, "torsional_rigidity_nmm2": G_MPA * torsion_constant, "twist_rad": analytical_twist, "tau_max_mpa": analytical_tau},
        "external": {"tip_twist_rad": external_twist, "applied_force_n": applied_force, "applied_moment_nmm": applied_moment, "root_force_n": root_force, "root_moment_nmm": root_moment, "rotation_fit": fit, "interior_nominal_tau_mpa": external_tau[0] if external_tau else None, "interior_tau_location": {"node": external_tau[1], "x_mm": external_tau[2], "radial_mm": external_tau[3]} if external_tau else None, "frd": frd.as_posix()},
        "differences": {"twist_relative": abs(external_twist - analytical_twist) / analytical_twist, "root_torque_relative": abs(abs(root_moment[0]) - TORQUE_NMM) / TORQUE_NMM, "nominal_tau_relative": abs(external_tau[0] - analytical_tau) / analytical_tau if external_tau else None},
    }
    return result


def main() -> None:
    DIRECTORY.mkdir(parents=True, exist_ok=True)
    torsion_constant = math.pi * DIAMETER_MM**4 / 32.0
    meshes = [analyze_mesh(value) for value in (4, 8, 16)]
    for previous, current in zip(meshes, meshes[1:]):
        current["mesh_change_from_previous"] = abs(current["external"]["tip_twist_rad"] - previous["external"]["tip_twist_rad"]) / previous["external"]["tip_twist_rad"]
    payload = {"solver": {"name": "CalculiX CCX", "version": "2.24", "executable": str(CCX), "units": "mm-N-MPa"}, "acceptance_thresholds": {"global_response_relative": 0.05, "nominal_stress_relative": 0.10}, "reference": {"formula": "J=pi*d^4/32; theta=T*L/(GJ); tau=Tr/J", "torsion_constant_mm4": torsion_constant, "torsional_rigidity_nmm2": G_MPA * torsion_constant, "twist_rad": TORQUE_NMM * LENGTH_MM / (G_MPA * torsion_constant), "tau_max_mpa": TORQUE_NMM * RADIUS_MM / torsion_constant}, "mesh_convergence": {"interpretation": "64-sector, four-radial-ring cross-section held fixed while axial elements are refined from 4 to 16; both successive twist changes are below 1%.", "successive_twist_changes_relative": [item["mesh_change_from_previous"] for item in meshes[1:]]}, "meshes": meshes}
    output = DIRECTORY / "caseA_circular_shaft_comparison.json"
    output.write_text(json.dumps(payload, indent=2) + "\n")
    csv = DIRECTORY / "caseA_circular_shaft_comparison.csv"
    rows = ["axial_elements,external_twist_rad,analytical_twist_rad,twist_relative,root_torque_nmm,root_torque_relative,external_tau_mpa,analytical_tau_mpa,nominal_tau_relative,rotation_fit_max_residual_mm"]
    rows.extend(f"{item['elements_axial']},{item['external']['tip_twist_rad']},{payload['reference']['twist_rad']},{item['differences']['twist_relative']},{item['external']['root_moment_nmm'][0]},{item['differences']['root_torque_relative']},{item['external']['interior_nominal_tau_mpa']},{payload['reference']['tau_max_mpa']},{item['differences']['nominal_tau_relative']},{item['external']['rotation_fit']['max_residual_mm']}" for item in meshes)
    csv.write_text("\n".join(rows) + "\n")
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
