"""Independent manufactured-field verification for the expanded-section fit."""

from __future__ import annotations

import json
from pathlib import Path

from m8_6_external_compare import fit_rigid_section


def main() -> None:
    coordinates = {1: (0.0, -1.0, -2.0), 2: (0.0, 1.0, -2.0), 3: (0.0, 1.0, 2.0), 4: (0.0, -1.0, 2.0)}
    translation = (0.4, -0.2, 0.7)
    rotation = (0.01, -0.02, 0.03)
    reference = [sum(point[axis] for point in coordinates.values()) / len(coordinates) for axis in range(3)]
    displacements = {}
    for node, point in coordinates.items():
        relative = [point[axis] - reference[axis] for axis in range(3)]
        displacements[node] = [translation[0] + rotation[1] * relative[2] - rotation[2] * relative[1], translation[1] + rotation[2] * relative[0] - rotation[0] * relative[2], translation[2] + rotation[0] * relative[1] - rotation[1] * relative[0]]
    result = fit_rigid_section(coordinates, displacements, tuple(coordinates))
    errors = [abs(actual - expected) for actual, expected in zip(result["translation_mm"], translation)] + [abs(actual - expected) for actual, expected in zip(result["rotation_rad"], rotation)]
    payload = {"manufactured_translation_mm": translation, "manufactured_rotation_rad": rotation, "recovered": result, "maximum_parameter_error": max(errors), "pass": max(errors) < 1.0e-12 and result["max_residual_mm"] < 1.0e-12}
    output = Path("docs/validation/m8_6_external/rotation_recovery.json")
    output.write_text(json.dumps(payload, indent=2) + "\n")
    print(json.dumps(payload, indent=2))
    if not payload["pass"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
