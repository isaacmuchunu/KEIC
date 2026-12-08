# E09-C–E: reviewed geographic boundary import
Candidate source: geoBoundaries gbOpen Kenya ADM1, boundary ID KEN-ADM1-32016919, 47 units, represented 2020, RCMRD GeoPortal/Africa GeoPortal, Public Domain per metadata https://www.geoboundaries.org/api/current/gbOpen/KEN/ADM1/. Build date 2026-11-02. Pinned candidate simplified file: https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/KEN/ADM1/geoBoundaries-KEN-ADM1_simplified.geojson . Metadata verified; bytes not retrieved or independently validated. Obtain file from upstream and verify provenance/license.

From apps/api after build, on a disposable seeded database:
```sh
pnpm --silent geo:import plan kenya-adm1.geojson > candidate-mapping.json
# Review every county ID/name/geometry, file SHA, provenance, effective interval and license.
# Replace reviewedBy with local reviewer reference.
pnpm geo:import apply kenya-adm1.geojson candidate-mapping.json
```
Plan emits candidate name matching only; mismatches fail, not fuzzy guesses. Apply checks SHA-256, one-to-one source ID/jurisdiction mapping, exact 47-county registry coverage, size and structural polygon validity, no overlapping effective versions, version conflict; transaction creates administrative boundary, provisional crosswalk, provisional proxy geometry, audit. Existing active boundaries require separately reviewed retirement/new version migration; no silent overwrite. Subcounty import requires explicit reviewed mapping manifest tier SUBCOUNTY and actual educational jurisdiction codes, never name or electoral boundary inference. All imported polygons remain PROVISIONAL proxy, even with local review; no official approval implied. Full topological validity (self intersections, gaps/overlaps), authoritative source agreement, current education subcounty mapping and verified 47 actual polygons remain release gates. No synthetic shapes in default seed. CI fixtures are test-only.