# M8.6 external solver comparison package

## Status

External solver execution is **pending**. No CalculiX, Code_Aster, OpenSees, Abaqus, or Gmsh executable was available in the verification environment on 2026-12-07. No external result is claimed, and no production dependency is added.

The included [caseA_cantilever.inp](caseA_cantilever.inp) is a reproducible CalculiX-style linear beam input for the first required comparison case. It uses millimetres, newtons, megapascals and seconds consistently:

- 6 m constant rectangular beam;
- homogeneous isotropic material, `E = 70,000 MPa`, `nu = 0.3`;
- rectangular section `200 mm x 100 mm`;
- fixed root at node 1;
- 1,200 N transverse tip force, 1,000 N axial tip force and 420 N m tip torque;
- output requested at the free tip and for element forces.

The input is intentionally separate from the production frontend. Before accepting a comparison, record the solver name/version, element formulation, mesh, constraints, load totals, reference axis, output locations, warnings, and matched AeroForge result. Compare nominal beam-section quantities away from support singularities. Do not compare a support peak stress to an AeroForge nominal member stress.

Owner reproduction, after installing a compatible CalculiX distribution:

```text
ccx caseA_cantilever
```

Then extract `U`, `RF`, `S`, and element-force output from the generated result files and record the comparison in `docs/STRUCTURAL_BENCHMARKS.md`. Cases B and C remain pending because they require a documented variable-section and shell wing-box model rather than an unverified input generated here.
