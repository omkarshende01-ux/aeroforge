# M9.2 physical reference sources

These sources establish component-specification applicability for the M9.2 contracts. They are recorded as manufacturer-supplied references, not as quantitative validation data for the equivalent-circuit or internal-resistance models.

| Component | Manufacturer reference | Values used as bounded applicability evidence | M9.2 treatment |
| --- | --- | --- | --- |
| Lithium-ion cell | [Molicel INR-21700-P42A product page](https://www.molicel.com/product/inr-21700-p42a/) and [official data sheet](https://www.molicel.com/cn/wp-content/uploads/INR21700P42A_1.7_Product-Data-Sheet-of-INR-21700-P42A-80092.pdf) | Nominal 3.6 V, typical 4.2 Ah, continuous discharge 45 A, maximum mass 70 g; the data sheet also specifies charge/discharge voltage boundaries and test conditions. | Source-reference example for cell fields, pack scaling, current limits and mass provenance. No discharge curve is copied into the M9.2 benchmark fixture. |
| Electric motor | [T-Motor AT5220A manufacturer listing](https://tmotorhobby.com/goods.php?id=948) | 220 KV / 380 KV variants, 6S–12S applicability, and published current/power guidance. | Applicability evidence for KV, bus-voltage and operating-limit contracts. No motor torque-speed map is claimed from this page. |
| ESC | [Castle Creations Air ESC range](https://home.castlecreations.com/air) and [Talon HV 120 listing](https://home.castlecreations.com/air) | Published high-voltage aircraft ESC range and current/power ratings; ratings are application and thermal-condition dependent. | Applicability evidence for ESC voltage/current/power-limit fields. No switching-loss or thermal transient calibration is claimed. |

## Evidence boundary

The executable M9.2 benchmarks intentionally use manufactured numerical fixtures. The physical references above are retained with provenance fields so a future measured or manufacturer map can be added without changing the contracts. M9.2 does not claim physical validation of motor efficiency, ESC efficiency, battery usable energy, voltage sag, endurance, aging, balancing, temperature effects, or propeller operating-point matching.
