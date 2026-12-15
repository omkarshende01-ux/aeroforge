# AeroForge

**A browser-based workspace for preliminary aircraft design.**

AeroForge connects mission requirements, aircraft sizing, parametric geometry, aerodynamics, and preliminary wing structures in one interactive tool. Change the aircraft, see it in 3D, run the analysis, and inspect the engineering results without moving data between separate spreadsheets and scripts.

![AeroForge workspace](docs/images/aeroforge-workspace.png)

> AeroForge is a conceptual-design and learning tool. Its results are preliminary engineering estimates, not CFD, certification evidence, or proof that an aircraft is flightworthy.

## What it does

| Stage | What you can do |
|---|---|
| **1. Define the mission** | Enter payload, range, speed, altitude, and other requirements. |
| **2. Size the aircraft** | Explore wing loading and power loading, then estimate takeoff mass, wing area, installed power, and fuel or battery mass. |
| **3. Shape the aircraft** | Edit the wing, fuselage, and tail parametrically and view the result in 3D. |
| **4. Choose airfoils** | Generate NACA four-digit sections or import airfoil coordinates and polar data. |
| **5. Run aerodynamics** | Generate a vortex-lattice mesh and calculate lift, induced drag, moments, circulation, and spanwise loading. |
| **6. Check the wing structure** | Transfer aerodynamic loads into a preliminary two-spar wing-box model and inspect displacement, stress screening, and structural mass. |

## How it works

```mermaid
flowchart LR
    A[Mission requirements] --> B[Preliminary sizing]
    B --> C[Parametric 3D geometry]
    C --> D[Airfoil data]
    D --> E[Vortex-lattice aerodynamics]
    E --> F[Wing structural analysis]
    F --> G[Results, plots and exports]
    G -. revise the design .-> A
```

One shared aircraft model feeds both the 3D viewport and the calculations. That keeps the geometry on screen consistent with the geometry being analyzed.

### Aerodynamics

The vortex lattice method divides the lifting surfaces into panels, solves for circulation, and recovers forces, moments, and spanwise loads.

![Vortex lattice mesh](docs/images/vortex-lattice-mesh.png)

![Spanwise aerodynamic loading](docs/images/spanwise-loading.png)

### Structures

Aerodynamic loads can be passed into a preliminary wing-box and beam model for structural screening.

![Preliminary structural analysis](docs/images/structural-analysis.png)

## Technical reports

The reports document the engineering methods, verification cases, results, and limitations behind each part of AeroForge.

| Report | Subject |
|---|---|
| [TR-001](docs/technical-reports/AeroForge_TR-001_LaTeX.pdf) | System Architecture and Engineering Methodology |
| [TR-002](docs/technical-reports/AeroForge_TR-002_LaTeX.pdf) | Mission-Driven Preliminary Aircraft Sizing |
| [TR-003](docs/technical-reports/AeroForge_TR-003_LaTeX.pdf) | Parametric Aircraft Geometry and Computational Discretization |
| [TR-004](docs/technical-reports/AeroForge_TR-004_LaTeX.pdf) | Airfoil Data Processing and Aerodynamic Modeling |
| [TR-005](docs/technical-reports/AeroForge_TR-005_LaTeX.pdf) | Vortex Lattice Method Development and Experimental Validation |
| [TR-006](docs/technical-reports/AeroForge_TR-006_LaTeX.pdf) | Aircraft Structural Analysis and Aerodynamic Load Coupling |

## Run locally

Requires Node.js LTS.

```bash
npm install
npm run dev
```

Open the URL printed by Vite, normally `http://127.0.0.1:5173/`.

## Validate

```bash
npm run typecheck
npm test
npm run build
```

## Built with

React, TypeScript, Vite, React Three Fiber, Zustand, Tailwind CSS, and Vitest.

## Engineering scope and limitations

AeroForge currently focuses on conventional fixed-wing aircraft at the preliminary-design stage. It includes parametric geometry, mission sizing, airfoil-data handling, vortex-lattice aerodynamics, performance estimates, and preliminary wing structural screening.

It does **not** provide CFD, viscous stall prediction, detailed FEA, aeroelastic analysis, or certification-level validation. Model equations, assumptions, benchmarks, and unresolved limitations are documented in the technical reports and in [`docs/ENGINEERING_MODELS.md`](docs/ENGINEERING_MODELS.md) and [`docs/BENCHMARKS.md`](docs/BENCHMARKS.md).
