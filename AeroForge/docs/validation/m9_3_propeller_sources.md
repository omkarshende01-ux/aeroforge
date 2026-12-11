# M9.3 propeller source boundary

The initial library contains three traceable experimental propeller identities and selected source files from the [UIUC Propeller Database](https://m-selig.ae.illinois.edu/props/propDB.html):

| Dataset | Classification | Source page | Coverage used |
| --- | --- | --- | --- |
| APC 10x6 Slow Flyer | Experimental | [UIUC Volume 1](https://m-selig.ae.illinois.edu/props/volume-1/propDB-volume-1.html) | Static RPM samples and 4006 RPM forward-flight coefficients |
| APC 10x5 Slow Flyer | Experimental | [UIUC Volume 1](https://m-selig.ae.illinois.edu/props/volume-1/propDB-volume-1.html) | Static RPM samples and 4005/5003 RPM forward-flight coefficients |
| APC Thin Electric 12x6 | Experimental | [UIUC Volume 4](https://m-selig.ae.illinois.edu/props/volume-4/propDB-volume-4.html) | Static RPM samples, 4030/5042/5993/6044 RPM interpolation sweeps, and withheld 5007 RPM assessment source |

The exact file URLs, byte counts and SHA-256 values are in [`m9_3_propeller_sources.json`](m9_3_propeller_sources.json). The raw text files are not committed; reproducible downloads are recorded in each source reference and selected observations are represented in [`m9_3PropellerFixtures.ts`](../../src/validation/m9_3PropellerFixtures.ts).

The import boundary supports UIUC static `RPM CT CP`, UIUC forward-flight `J CT CP eta`, and documented generic CSV `J CT CP [CQ] [eta]` or `RPM CT CP` forms. APC computational data were not acquired for M9.3, so no APC/UIUC computational comparison is claimed.

UIUC Volume 1 describes fixed-RPM advancing-flow measurements and static sweeps; Volume 4 identifies APC Thin Electric fixed two-blade propellers and notes that coefficients use the measured true diameter. AeroForge retains those source conditions and does not infer blade geometry, structural RPM safety, Reynolds/Mach scaling, or missing test conditions.
